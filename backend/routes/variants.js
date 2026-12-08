import express from "express";
import VariantModel, { variantShape, toApiVariant, VARIANT_FIELDS, VARIANT_CELL } from "../models/variant.js";
import Api_category from "../models/api_category.js";
import { CredibleSetVariant, LocusGene, Phenotype } from "../models/phenotypeSearch.js";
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
// The fine-mapping results name a variant chr-pos-allele1-allele2 and do not always write it as dbSNP does:
//   - allele1 is not always the reference allele (rs143384 is 20-35437976-G-A in dbSNP, A-G in its credible set);
//   - an indel in a repeat is written with the fewest bases (1-8005936-CTT-C), where dbSNP writes the whole repeat
//     (1-8005936-CTTTT-CTT).
// So a variant is looked up under all its keys: both allele orders, as written and with the bases the two alleles
// share at their end removed. Indels that dbSNP places at another position of the repeat are not matched.
const trimShared = (a, b) => {
  while (a.length > 1 && b.length > 1 && a.at(-1) === b.at(-1)) {
    a = a.slice(0, -1);
    b = b.slice(0, -1);
  }
  return [a, b];
};
export const variantKeys = (variantIDs) => [...new Set(variantIDs.flatMap((id) => {
  const [c, p, a, b] = String(id).split("-");
  if (b === undefined) return [id];
  const [ta, tb] = trimShared(a, b);
  return [id, `${c}-${p}-${b}-${a}`, `${c}-${p}-${ta}-${tb}`, `${c}-${p}-${tb}-${ta}`];
}))];

const linkedGenes = async (celltype, chr, pos, variantIDs) => {
  const [measured, predicted, cislink] = await Promise.all([
    elementPairsAt(celltype, chr, pos),
    predictedAt(celltype, chr, pos),
    LocusGene.find(
      { driver_variant: { $in: variantKeys(variantIDs) }, cell: PHENOTYPE_CELL[celltype] },
      { _id: 0, gene: 1, tss: 1, score: 1, rank: 1, locus_id: 1, phenotype_id: 1 }
    ).lean(),
  ]);
  const pairs = [...measured, ...predicted];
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
    row.cislink ??= { score: g.score, rank: g.rank, locus_id: g.locus_id, phenotype_id: g.phenotype_id };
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

const findVariantSuggestions = async (query) => {
  const p = variantPrefix(query);
  if (!p) return [];
  const field = VARIANT_FIELDS[await variantShape()][p.field];
  const escaped = p.prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // read a few extra rows: one rsID can have several alleles, listed once below
  const docs = await VariantModel.find(
    { [field]: { $regex: `^${escaped}` } },
    { [field]: 1 }
  )
    .sort({ [field]: 1 })
    .limit(VARIANT_SUGGESTION_LIMIT * 3)
    .lean();
  // an allele with several rsIDs has them as an array; keep the ones that match
  const names = [...new Set(docs.flatMap((d) => d[field]).filter((x) => String(x).startsWith(p.prefix)))].slice(
    0,
    VARIANT_SUGGESTION_LIMIT
  );
  return names.map((name) => ({ _id: `variant:${name}`, name, category: "variant" }));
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

// The alleles with this variantID. A variantID written as the fine-mapping writes it (other allele order, or an indel
// with fewer bases) finds the dbSNP allele through variantKeys; the candidates are read through an anchored prefix of
// the indexed variantID ("chr-pos-"), so the look-up stays an index range scan.
const findByVariantID = async (fields, text) => {
  const id = text.toUpperCase().replace(/^CHR/, "").replace(/[:_>/]/g, "-");
  const parts = id.split("-");
  if (parts.length !== 4 || !/^([0-9]{1,2}|X|Y|MT?)$/.test(parts[0]) || !/^\d+$/.test(parts[1]) || !/^[ACGT]+$/.test(parts[2] + parts[3])) {
    return [];
  }
  const exact = await VariantModel.find({ [fields.variantID]: id }).lean();
  if (exact.length > 0) return exact;
  const wanted = new Set(variantKeys([id]));
  const near = await VariantModel.find({ [fields.variantID]: { $regex: `^${parts[0]}-${parts[1]}-` } }).lean();
  return near.filter((d) => variantKeys([d[fields.variantID]]).some((k) => wanted.has(k)));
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
    if (found.length === 0) {
      return res.status(404).send("Variant not found");
    }
    const variant = found.map(toApiVariant);
    const chr = `chr${variant[0].chr}`;
    const pos = variant[0].pos;
    const variantIDs = variant.map((v) => v.variantID);
    const [genes, credibleSets, loops] = await Promise.all([
      linkedGenes(celltype, chr, pos, variantIDs),
      CredibleSetVariant.find(
        { variant_hg38: { $in: variantKeys(variantIDs) } },
        { _id: 0, phenotype_id: 1, locus_id: 1, cs_id: 1, pip: 1, rsid: 1, variant_hg38: 1 }
      ).sort({ pip: -1 }).lean(),
      loopsIn(celltype, chr, pos - 1, pos),
    ]);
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
    return res.status(200).json({ variant, chr, pos, credibleSets, element, genes, loops, igv, igvLoops });
  } catch (error) {
    console.log(error.message);
    return res.status(500).send("Server error");
  }
});

export default router;
