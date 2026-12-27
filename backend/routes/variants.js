import express from "express";
import VariantModel, { variantShape, toApiVariant, VARIANT_FIELDS, VARIANT_CELL } from "../models/variant.js";
import Api_category from "../models/api_category.js";
import { CredibleSetVariant, LocusGene, Locus, Phenotype } from "../models/phenotypeSearch.js";
import { unranked, PURITY_FIELDS, FM_FIELDS } from "../models/purity.js";
import VariantGeneCislink from "../models/variantGeneCislink.js";
import { attachObmarks } from "../models/osteocyteObmarks.js";
import { CELLTYPES, elementPairsAt, predictedAt, binContactsAt, loopsIn, nearestTss } from "./hic.js";

const router = express.Router();

// cell type name of the site -> name in the phenotype-search collections
const PHENOTYPE_CELL = { hMSC: "hMSC", Osteoblast: "osteoblast", Osteocyte: "osteocyte", Myoblast: "myoblast", Myotube: "myotube" };
const CLASS_ORDER = { promoter: 0, proximal: 1, distal: 2, predicted: 3 };

// Genes linked to a position in one cell type, one row per gene, from the strongest evidence available:
//   tier "element": the position lies in a candidate element, and the row is that element's pair with the gene
//                   (promoter, proximal, distal with a significant Hi-C interaction, or "predicted": a link in the
//                   top 2% of CisLink-Extended without a significant interaction). Element rows carry the element's
//                   CisLink-Extended percentile in the cell type and rank among the gene's elements (element-level:
//                   scored at the element centre, not at the variant);
//   tier "bin":     otherwise, the significant promoter contacts of the position's 5-kb bin.
// A gene has a promoter at the TSS of every transcript. `variant_distance` is from the position to the nearest TSS of
// the gene; rows with a Hi-C interaction also carry the TSS in contact (`tss_contact`, `variant_distance_contact`).
// Rows of fine-mapped variants also carry the CisLink-Base score of the genes for which the variant is the driving
// variant of its credible set (tier "cislink" when the gene has no Hi-C row).
// Variants are named by one ID everywhere: the variant annotation and the phenotype tables use the same normalised
// representation (A22 section 11: left-aligned on GRCh38, shared bases trimmed), so a look-up is an exact match.
const linkedGenes = async (celltype, chr, pos, variantIDs) => {
  const [measured, predicted, cislink] = await Promise.all([
    elementPairsAt(celltype, chr, pos),
    predictedAt(celltype, chr, pos),
    LocusGene.find(
      { driver_variant: { $in: variantIDs }, cell: PHENOTYPE_CELL[celltype] },
      { _id: 0, gene: 1, tss: 1, score: 1, rank: 1, locus_id: 1, phenotype_id: 1, used_all_variants: 1 }
    ).lean(),
  ]);
  const pairs = await attachObmarks(celltype, [...measured, ...predicted]);
  const rows = new Map();
  for (const e of pairs) {
    const old = rows.get(e.gene);
    // a position in two overlapping elements: keep the pair of the stronger class
    if (!old || CLASS_ORDER[e.class] < CLASS_ORDER[old.class] || (e.class === old.class && (e.q ?? 1) < (old.q ?? 1))) {
      rows.set(e.gene, { ...e, tier: "element" });
    }
  }
  // bin-level contacts when the position has no measured element pair (CisLink-predicted links do not count)
  if (measured.length === 0) {
    for (const c of await binContactsAt(celltype, chr, pos)) {
      // the TSS of a bin-level row is the one in the promoter bin in contact
      if (!rows.has(c.gene)) rows.set(c.gene, { ...c, tss_contact: c.tss, tier: "bin" });
    }
  }
  for (const g of cislink.sort((a, b) => b.score - a.score)) {
    const row = rows.get(g.gene) || { gene: g.gene, tss: g.tss, chr, tier: "cislink" };
    row.cislink ??= { score: g.score, rank: g.rank, locus_id: g.locus_id, phenotype_id: g.phenotype_id, used_all_variants: g.used_all_variants === true };
    rows.set(g.gene, row);
  }
  const TIER_ORDER = { element: 0, bin: 1, cislink: 2 };
  return [...rows.values()]
    .map((r) => {
      const tss = nearestTss(r.gene, chr, pos) ?? r.tss;
      return {
        ...r, tss, variant_distance: Math.abs(pos - tss),
        ...(r.tss_contact === undefined ? {} : { variant_distance_contact: Math.abs(pos - r.tss_contact) }),
      };
    })
    .sort((a, b) =>
      TIER_ORDER[a.tier] - TIER_ORDER[b.tier] ||
      (CLASS_ORDER[a.class] ?? 2) - (CLASS_ORDER[b.class] ?? 2) ||
      (a.q ?? 1) - (b.q ?? 1) || (b.cislink?.score ?? 0) - (a.cislink?.score ?? 0) || a.variant_distance - b.variant_distance);
};

// Variant suggestions for the search box. They use a case-sensitive prefix anchored at the
// start of an indexed field, sorted by that field and limited, so MongoDB reads only a few
// index keys however many variants are loaded. (A case-insensitive regex would scan the
// whole index: about 37 s on the chr7 test load.)
const VARIANT_SUGGESTION_LIMIT = 10;

// Turn the search text into a prefix of an indexed field, or null if it doesn't look like
// a variant. rsIDs need at least 3 digits and positions at least 4, so a short entry such
// as "rs1" or "7-1" doesn't list arbitrary variants.
const variantPrefix = (query) => {
  const text = query.trim();
  const rsid = text.match(/^rs(\d{3,})$/i);
  if (rsid) return { field: "rsid", prefix: `rs${rsid[1]}` };

  // variantID is "chr-pos-ref-alt", e.g. 7-121337680-G-A; also accept chr7:121337680:G>A
  const id = text
    .toUpperCase()
    .replace(/^CHR/, "")
    .replace(/[:_>/]/g, "-");
  if (/^([0-9]{1,2}|X|Y|MT?)-\d{4,}(-[ACGT]*(-[ACGT]*)?)?$/.test(id)) {
    return { field: "variantID", prefix: id };
  }
  return null;
};

// Phenotypes of the atlas whose name, abbreviation or a synonym contains the search text; one suggestion per
// phenotype. `matched` is the synonym that matched when the name and abbreviation did not; `exact` marks a search
// text that is the whole name, abbreviation or synonym, so the search can go to the page without a pick.
const findPhenotypeSuggestions = async (query) => {
  const text = query.trim().toLowerCase();
  if (text.length < 2) return [];
  const phenotypes = await Phenotype.find({}, { phenotype_id: 1, name: 1, synonyms: 1, tier: 1 }).lean();
  const hits = [];
  for (const p of phenotypes) {
    const id = String(p.phenotype_id), name = String(p.name || id);
    const own = [name, id].map((x) => x.toLowerCase());
    const synonyms = String(p.synonyms || "").split("|").filter(Boolean);
    const synonym = synonyms.find((s) => s.toLowerCase().includes(text));
    const inOwn = own.some((x) => x.includes(text));
    if (!inOwn && !synonym) continue;
    const starts = own.some((x) => x.startsWith(text)) || (synonym || "").toLowerCase().startsWith(text);
    const exact = own.includes(text) || synonyms.some((s) => s.toLowerCase() === text);
    hits.push({
      _id: `phenotype:${id}`, name, category: "phenotype", phenotype_id: id,
      ...(inOwn ? {} : { matched: synonym }),
      ...(exact ? { exact: true } : {}),
      rank: exact ? 0 : starts ? 1 : 2, tier: p.tier ?? 9,
    });
  }
  hits.sort((a, b) => a.rank - b.rank || a.tier - b.tier || a.name.localeCompare(b.name));
  return hits.map(({ rank, tier, ...s }) => s);
};

// rsIDs that are the typed prefix followed by up to RSID_SHORT_EXTRA_DIGITS more digits, shortest first and then by
// number (rs229, rs2290, rs2291, ...), so the short, usually better-known rsIDs come first. Each length is a list of
// exact values (at most 1,000) looked up in the rsid index, not a range, because in the index's string order the
// longer IDs sit between them (rs2290, rs22900, ..., rs2291).
const RSID_SHORT_EXTRA_DIGITS = 3;

const shortRsidSuggestions = async (prefix, field) => {
  const names = [];
  for (let extra = 0; extra <= RSID_SHORT_EXTRA_DIGITS && names.length < VARIANT_SUGGESTION_LIMIT; extra++) {
    const n = 10 ** extra;
    const candidates = Array.from({ length: n }, (_, i) => prefix + (extra ? String(i).padStart(extra, "0") : ""));
    const wanted = new Set(candidates);
    const docs = await VariantModel.find({ [field]: { $in: candidates } }, { [field]: 1 }).hint({ [field]: 1 }).lean();
    // an allele with several rsIDs has them as an array; keep the ones of this length, once each
    const found = [...new Set(docs.flatMap((d) => d[field]).map(String).filter((x) => wanted.has(x)))]
      .sort((a, b) => Number(a.slice(2)) - Number(b.slice(2)));
    names.push(...found);
  }
  return names.slice(0, VARIANT_SUGGESTION_LIMIT);
};

const findVariantSuggestions = async (query) => {
  const p = variantPrefix(query);
  if (!p) return [];
  const shape = await variantShape();
  const field = VARIANT_FIELDS[shape][p.field];
  if (shape === "v2" && p.field === "rsid") {
    const short = await shortRsidSuggestions(p.prefix, field);
    if (short.length >= VARIANT_SUGGESTION_LIMIT) {
      return short.map((name) => ({ _id: `variant:${name}`, name, category: "variant" }));
    }
    // fewer than 10 short ones: fill with the longer rsIDs in index order (below), after the short ones
    const rest = await prefixSuggestions(p, field, shape);
    const names = [...new Set([...short, ...rest])].slice(0, VARIANT_SUGGESTION_LIMIT);
    return names.map((name) => ({ _id: `variant:${name}`, name, category: "variant" }));
  }
  const names = await prefixSuggestions(p, field, shape);
  return names.map((name) => ({ _id: `variant:${name}`, name, category: "variant" }));
};

const prefixSuggestions = async (p, field, shape) => {
  const escaped = p.prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Read a few extra rows (one rsID can have several alleles) in the order of the field's index, and sort the matching
  // names here. `rsid` holds an array for an allele with several rsIDs, which makes its index multikey; a .sort() on
  // it then became an in-memory sort of every match (rs229: about 4,800 documents, 2-3 s in production). Without
  // .sort(), the hinted index scan stops after the first rows, which hold the smallest matching keys, so the sorted
  // first names are the same.
  let cursor = VariantModel.find({ [field]: { $regex: `^${escaped}` } }, { [field]: 1 });
  // the final collection has indexes on rsid and _id (scripts/import_variants.js); the January test load is sorted
  cursor = shape === "v2" ? cursor.hint({ [field]: 1 }) : cursor.sort({ [field]: 1 });
  const docs = await cursor.limit(VARIANT_SUGGESTION_LIMIT * 3).lean();
  // an allele with several rsIDs has them as an array; keep the ones that match, once each
  return [...new Set(docs.flatMap((d) => d[field]).map(String).filter((x) => x.startsWith(p.prefix)))]
    .sort()
    .slice(0, VARIANT_SUGGESTION_LIMIT);
};

router.get("/autocomplete", async (req, res) => {
  let { query } = req.query;

  if (!query) {
    return res.status(400).send("Query parameter is required");
  }
  console.log(`Received query: ${query}`);

  try {
    // const regex = new RegExp(query, 'i'); // 'i' for case-insensitive
    // const results = await Api_category.find({
    //     name: regex
    // }).limit(5)

    // let results;
    // if (regex !== "") {
    //     results = await Api_category.find({
    //         name: regex
    //     }).limit(5).lean().exec();
    // } else {
    //     results = await Api_category.find({
    //         $text: { $search: `"${query}"` }
    //     }).limit(5);
    // }

    // original find method
    // const results = await Api_category.find({
    //     $text: { $search: `"${query}"` }
    // }, {
    //     score: { $meta: "textScore" }
    // }).sort({
    //     score: { $meta: "textScore" }
    // }).limit(10).lean().exec()
    const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

    // Create a regex pattern anchored at the beginning
    const regex = new RegExp("^" + escapedQuery, "i");

    // Perform the regex search on the 'name' field, autocompleted even type only 1 letter
    // const results = await Api_category.find(
    //     {
    //         name: regex
    //     }
    // )
    // .limit(10)
    // .lean()
    // .exec();
    // Use the aggregation pipeline to match and sort results
    const results = await Api_category.aggregate([
      {
        $match: {
          name: { $regex: regex }, // Use regex for initial match
          // genes only: phenotypes come from the `phenotypes` collection (below), and the names of the former
          // disease search (whole GWAS Catalog) are no longer offered
          category: { $nin: ["disease", "phenotype"] },
        },
      },
      {
        $addFields: {
          isExactMatch: {
            $cond: [
              {
                // Use $eq with $toLower to ensure case-insensitive exact match
                $eq: [{ $toLower: "$name" }, query.toLowerCase()],
              },
              1,
              0,
            ],
          },
        },
      },
      {
        $sort: {
          isExactMatch: -1, // Exact matches first
          name: 1, // Then sort alphabetically
        },
      },
      {
        $limit: 10,
      },
      {
        // Optionally project only necessary fields
        $project: {
          _id: 1,
          name: 1,
          category: 1,
          phenotype_id: 1,
        },
      },
    ]);
    // const results = await Api_category.aggregate([
    //     // Match names that start with the query, case-insensitive
    //     {
    //         $match: {
    //             name: { $regex: regex }
    //         }
    //     },
    //     // Add fields for trimmed name and exact match
    //     {
    //         $addFields: {
    //             trimmedName: { $trim: { input: "$name" } },
    //             isExactMatch: {
    //                 $cond: [
    //                     {
    //                         $eq: [ { $toLower: "$trimmedName" }, query.toLowerCase() ]
    //                     },
    //                     1,
    //                     0
    //                 ]
    //             }
    //         }
    //     },
    //     // Sort with exact matches first
    //     {
    //         $sort: {
    //             isExactMatch: -1, // Exact matches first
    //             name: 1           // Then sort alphabetically
    //         }
    //     },
    //     // Limit to top 10 results
    //     {
    //         $limit: 10
    //     },
    //     // Project the necessary fields
    //     {
    //         $project: {
    //             _id: 1,
    //             name: "$trimmedName"
    //         }
    //     }
    // ]);

    const phenotypes = await findPhenotypeSuggestions(query);
    const variants = await findVariantSuggestions(query);
    const suggestions = [...phenotypes, ...results, ...variants].slice(0, VARIANT_SUGGESTION_LIMIT);
    console.log(`Search results for "${query}":`, suggestions);
    return res.status(200).json(suggestions);
  } catch (error) {
    console.log(`Error: ${error.message}`);
    return res.status(500).send("Server error");
  }
});

// The allele with this variantID, accepted as chr-pos-ref-alt or chr7:121337680:G>A; exact match on the index.
const findByVariantID = async (fields, text) => {
  const id = text.toUpperCase().replace(/^CHR/, "").replace(/[:_>/]/g, "-");
  const parts = id.split("-");
  if (parts.length !== 4 || !/^([0-9]{1,2}|X|Y|MT?)$/.test(parts[0]) || !/^\d+$/.test(parts[1]) || !/^[ACGT]+$/.test(parts[2] + parts[3])) {
    return [];
  }
  return VariantModel.find({ [fields.variantID]: id }).lean();
};

// One variant (all alleles of an rsID, or one variantID) with, for the chosen cell type: the credible sets it belongs
// to, the candidate element it lies in, the genes linked to it (see linkedGenes), the loops anchored at its position,
// and the window of the genome view with the loops inside it.
router.get("/:id", async (req, res) => {
  const id = req.params.id;
  const { celltype } = req.query;
  if (!CELLTYPES.includes(celltype)) {
    return res.status(400).send("Unknown celltype");
  }

  try {
    const fields = VARIANT_FIELDS[await variantShape()];
    const found = id.startsWith("rs")
      ? await VariantModel.find({ [fields.rsid]: id }).lean()
      : await findByVariantID(fields, id);
    let variant = found.map(toApiVariant);
    if (found.length === 0) {
      // a fine-mapped variant that the variant annotation (dbSNP 157) does not have, e.g. an indel of the UK Biobank
      // release: shown from its credible-set rows (position and alleles only), so that its links from locus pages work
      const vid = id.toUpperCase().replace(/^CHR/, "").replace(/[:_>/]/g, "-");
      const cs = id.startsWith("rs") ? null : await CredibleSetVariant.findOne({ variant_hg38: vid }, { _id: 0, rsid: 1 }).lean();
      if (!cs) {
        return res.status(404).send("Variant not found");
      }
      const [c, p, ref, alt] = vid.split("-");
      variant = [{ variantID: vid, ...(String(cs.rsid).startsWith("rs") ? { rsid: cs.rsid } : {}), chr: c, pos: Number(p), ref, alt, annotated: false }];
    }
    const chr = `chr${variant[0].chr}`;
    const pos = variant[0].pos;
    const variantIDs = variant.map((v) => v.variantID);
    // CisLink-Base and CisLink-Extended of the variant (credible-set variants only) for every gene within 1 Mb, all cells
    const [genes, credibleSets, loops, cislinkScores] = await Promise.all([
      linkedGenes(celltype, chr, pos, variantIDs),
      CredibleSetVariant.find(
        { variant_hg38: { $in: variantIDs } },
        { _id: 0, phenotype_id: 1, locus_id: 1, cs_uid: 1, pip: 1, rsid: 1, variant_hg38: 1 }
      ).sort({ pip: -1 }).lean(),
      loopsIn(celltype, chr, pos - 1, pos),
      VariantGeneCislink.find({ variant_hg38: { $in: variantIDs } }, { _id: 0, __v: 0 }).lean(),
    ]);
    // whether each credible set has a gene ranking (purity, or the size cap of older exports) and its purity, from the
    // locus's set list
    if (credibleSets.length > 0) {
      const [loci, phenotypes] = await Promise.all([
        Locus.find({ locus_id: { $in: [...new Set(credibleSets.map((c) => c.locus_id))] } },
          { _id: 0, "credible_sets.cs_uid": 1, "credible_sets.cislink_scored": 1, ...Object.fromEntries([...PURITY_FIELDS, ...FM_FIELDS].map((f) => [`credible_sets.${f}`, 1])) }).lean(),
        // display name and tier of each set's phenotype, for the variant page's fine-mapping table (additive fields)
        Phenotype.find({ phenotype_id: { $in: [...new Set(credibleSets.map((c) => c.phenotype_id))] } },
          { _id: 0, phenotype_id: 1, name: 1, tier: 1 }).lean(),
      ]);
      const sets = new Map(loci.flatMap((l) => l.credible_sets || []).map((s) => [s.cs_uid, s]));
      const pheno = new Map(phenotypes.map((p) => [p.phenotype_id, p]));
      for (const c of credibleSets) {
        const p = pheno.get(c.phenotype_id);
        if (p?.name !== undefined) c.phenotype_name = p.name;
        if (p?.tier !== undefined) c.tier = p.tier;
        const s = sets.get(c.cs_uid);
        if (!s) continue;
        for (const f of [...PURITY_FIELDS, ...FM_FIELDS]) if (s[f] !== undefined) c[f] = s[f];
        c.unranked = unranked(s);
        // yes | no: <reason> | partial: <reason> (addendum 15): why a set's variants have no CisLink scores
        if (s.cislink_scored !== undefined) c.cislink_scored = s.cislink_scored;
      }
    }
    // the candidate element of the variant: the one its gene rows come from, or else the element recorded in the
    // variant's annotation, which then has no pair with a gene (`linked: false`)
    const el = genes.find((g) => g.tier === "element");
    const own = variant.map((v) => v.element?.[VARIANT_CELL[celltype]]).find(Boolean);
    const element = el
      ? { chr, el_start: el.el_start, el_end: el.el_end, el_signal: el.el_signal, linked: true,
        // false when the element's only links are CisLink predictions (no measured pair)
        measured: genes.some((g) => g.tier === "element" && g.class !== "predicted") }
      : own ? { chr, el_start: own[0], el_end: own[1], linked: false } : null;
    // window of the genome view: the variant, the nearest and the contacted TSS of its genes and its loops, with
    // 10 kb on each side
    const points = [pos, ...genes.flatMap((g) => (g.tss_contact === undefined ? [g.tss] : [g.tss, g.tss_contact])),
      ...loops.flatMap((l) => [l.x1, l.y2])];
    const padding = points.length > 1 ? 10000 : 50000;
    const igv = { start: Math.max(1, Math.min(...points) - padding), end: Math.max(...points) + padding };
    const igvLoops = await loopsIn(celltype, chr, igv.start, igv.end, true);
    return res.status(200).json({ variant, chr, pos, credibleSets, element, genes, loops, igv, igvLoops, cislinkScores });
  } catch (error) {
    console.log(error.message);
    return res.status(500).send("Server error");
  }
});

export default router;
