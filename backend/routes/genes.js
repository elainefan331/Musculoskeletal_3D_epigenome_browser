import express from "express";
import geneModel from "../models/gene.js";
import Disease2variant from "../models/disease2variant.js";
import VariantModel, { variantShape, toApiVariant } from "../models/variant.js";
import ElementGene from "../models/elementGene.js";
import PredictedLink from "../models/predictedLink.js";
import { attachObmarks, ObmarksOnly } from "../models/osteocyteObmarks.js";
import { CredibleSetVariant } from "../models/phenotypeSearch.js";
import { loopsIn } from "./hic.js";
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// GENCODE v29 protein-coding genes (the gene set of CisLink and of every atlas table), {name: {ID, Chr, Start, End,
// Strand}}, written by scripts/genes/build_gencode_v29_genes.py
let v29Genes = null;
const loadV29 = () => (v29Genes ??= JSON.parse(fs.readFileSync(path.resolve(__dirname, "../data/gencode_v29_genes.json"), "utf8")));

// The gene of an atlas gene name (GENCODE v29): the gene table's entry of that name; else the entry with the same
// Ensembl ID under its current name (current_name); else a record from GENCODE v29 itself. Gene_Name stays the atlas
// name, which the atlas tables (elements, loci, scores) use. null for a name GENCODE v29 does not have either.
export const resolveGene = async (name) => {
  const doc = await geneModel.findOne({ Gene_Name: name }).lean();
  if (doc) return doc;
  const g = loadV29()[name];
  if (!g) return null;
  const cur = await geneModel.findOne({ ID: { $regex: `^${g.ID}(\\.|$)` } }).lean();
  if (cur) return { ...cur, Gene_Name: name, current_name: cur.Gene_Name };
  return { Chr: g.Chr, Start: g.Start, End: g.End, Len: g.End - g.Start + 1, Strand: g.Strand, ID: g.ID, Gene_Name: name,
    Gene_Type: "Protein Coding", source: "GENCODE v29" };
};

// helper function

const CELLTYPES = ["hMSC", "Osteoblast", "Osteocyte", "Myoblast", "Myotube"];

// match a gene symbol as a whole entry of a gene list separated by commas, semicolons or
// slashes, so that e.g. "ST7" doesn't also match "ST7-AS1", "ST7L" or "CST7"
const geneListRegex = (gene) =>
  new RegExp(
    `(^|[,;/]\\s*)${gene.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?=\\s*[,;/]|$)`,
    "i"
  );

// span of the gene, its cis-regulatory elements in one cell type and the transcription start sites they are in
// contact with, with 10 kb on each side; the gene with 100 kb on each side when it has no elements
const igvRange = async (celltype, gene) => {
  const group = { _id: null, start: { $min: "$el_start" }, end: { $max: "$el_end" },
    tssMin: { $min: { $min: ["$tss", "$tss_contact"] } }, tssMax: { $max: { $max: ["$tss", "$tss_contact"] } } };
  const match = { $match: { gene: gene.Gene_Name, cell: celltype } };
  const spans = (await Promise.all([
    ElementGene.aggregate([match, { $group: group }]),
    PredictedLink.aggregate([match, { $group: group }]),
  ])).flat();
  const span = spans.length === 0 ? null : spans.reduce((a, b) => ({
    start: Math.min(a.start, b.start), end: Math.max(a.end, b.end),
    tssMin: Math.min(a.tssMin ?? Infinity, b.tssMin ?? Infinity), tssMax: Math.max(a.tssMax ?? -Infinity, b.tssMax ?? -Infinity),
  }));
  if (!span) {
    return { locusStart: Math.max(1, gene.Start - 100000), locusEnd: gene.End + 100000 };
  }
  return {
    locusStart: Math.max(1, Math.min(gene.Start, span.start, span.tssMin ?? gene.Start) - 10000),
    locusEnd: Math.max(gene.End, span.end, span.tssMax ?? gene.End) + 10000,
  };
};

// TPM of each protein-coding gene in the five cell types (the RNA-seq used as CisLink input); built by
// phenotype_search/scripts/site_gene_expression.py and kept next to the IGV annotation files.
// The RNA-seq of the cell types comes from different pipelines and their TPM values are not on one scale (muscle
// cells are about 2.8 times lower overall), so each value is also given as a percentile within its cell type.
let expressionTable = null;
const loadExpression = async () => {
  if (!expressionTable) {
    const file = path.resolve(__dirname, "../../frontend/public/igv/annotation/gene_expression_tpm.json");
    const table = fs.existsSync(file) ? JSON.parse(await fs.promises.readFile(file, "utf8")) : {};
    if (table.genes) {
      table.sorted = table.cells.map((_, i) =>
        Object.values(table.genes).map((v) => v[i]).filter((x) => x !== null).sort((a, b) => a - b));
    }
    expressionTable = table;
  }
  return expressionTable;
};

// share of protein-coding genes of the cell type with a TPM at or below `x` (0-100)
const percentile = (sorted, x) => {
  if (x === null || sorted.length === 0) return null;
  let lo = 0, hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] <= x) lo = mid + 1; else hi = mid;
  }
  return Math.round((100 * lo) / sorted.length);
};

router.get("/:id/expression", async (req, res) => {
  try {
    const table = await loadExpression();
    const tpm = table.genes?.[req.params.id];
    if (!tpm) {
      return res.status(404).json({ message: "No expression data found" });
    }
    return res.status(200).json({ cells: table.cells, tpm, percentile: tpm.map((x, i) => percentile(table.sorted[i], x)) });
  } catch (error) {
    return res.status(500).send("Sever error");
  }
});

// Cis-regulatory elements of the gene in one cell type. A gene has a promoter at the transcription start site (TSS)
// of every transcript, as in CisLink: candidate elements at a promoter (within 1 kb of a TSS), proximal ones (1-10 kb
// from the nearest TSS, listed by distance; Hi-C cannot test contacts this close) and distal ones with a significant
// Hi-C interaction with a promoter of the gene. `distance` is to the nearest TSS; distal elements also carry the TSS
// in contact (`tss_contact`, `distance_contact`). Each element carries the fine-mapped variants lying inside it.
// `n_tss`, `n_promoter_bins`: number of TSSs of the gene and of 5-kb bins that hold one.
// Pairs scored by CisLink-Extended (A31) carry `extended_percentile` (in the cell type) and `extended_rank_in_gene`
// of `n_elements_of_gene`. Class "predicted": CisLink-Extended links in the top 2% of the cell type that have no
// element-gene pair above (no significant Hi-C interaction); `hic_status` says what Hi-C shows for them.
// `loops`: the chromatin loops of the cell type inside the window of the genome view.
const CLASS_ORDER = { promoter: 0, proximal: 1, distal: 2, predicted: 3 };
router.get("/:id/elements", async (req, res) => {
  const { celltype } = req.query;
  if (!CELLTYPES.includes(celltype)) {
    return res.status(400).send("Unknown celltype");
  }
  try {
    const fields = { _id: 0, __v: 0, cell: 0, gene: 0, cislink_extended: 0 };
    const [measured, predicted] = await Promise.all([
      ElementGene.find({ gene: req.params.id, cell: celltype }, fields).lean(),
      PredictedLink.find({ gene: req.params.id, cell: celltype }, fields).lean(),
    ]);
    const elements = [...measured, ...predicted.map((p) => ({ ...p, class: "predicted" }))];
    // osteocyte-lineage: the values with the osteoblast's measured marks and the ◇ marker of each pair (A36), and the
    // links that reach the top 2% only with those marks (listed apart on the gene page)
    await attachObmarks(celltype, elements.map((e) => Object.assign(e, { gene: req.params.id })));
    for (const e of elements) delete e.gene;
    const obmarksOnly = celltype === "Osteocyte"
      ? await ObmarksOnly.find({ gene: req.params.id }, { _id: 0, gene: 0 }).sort({ extended_percentile_obmarks: -1 }).lean() : [];
    const { n_tss, n_promoter_bins } = elements[0] || {};
    for (const e of elements) {
      delete e.n_tss;
      delete e.n_promoter_bins;
    }
    elements.sort((a, b) =>
      CLASS_ORDER[a.class] - CLASS_ORDER[b.class] ||
      (a.class === "distal" ? a.q - b.q || b.hic_ratio - a.hic_ratio
        : a.class === "predicted" ? a.extended_rank_in_gene - b.extended_rank_in_gene : a.distance - b.distance));
    const counts = { promoter: 0, proximal: 0, distal: 0, high: 0, predicted: 0 };
    for (const e of elements) {
      counts[e.class]++;
      if (e.confidence === "high") counts.high++;
    }
    if (elements.length > 0) {
      const start = Math.min(...elements.map((e) => e.el_start));
      const end = Math.max(...elements.map((e) => e.el_end));
      const variants = await CredibleSetVariant.find(
        { chr38: elements[0].chr, pos38: { $gte: start, $lte: end } },
        { _id: 0, rsid: 1, variant_hg38: 1, pos38: 1, pip: 1, phenotype_id: 1, locus_id: 1, cs_uid: 1 }
      ).sort({ pos38: 1 }).lean();
      // el_start is 0-based (BED), pos38 is 1-based
      for (const e of elements) {
        const inside = variants.filter((v) => v.pos38 > e.el_start && v.pos38 <= e.el_end);
        if (inside.length > 0) e.variants = inside.sort((a, b) => b.pip - a.pip);
      }
    }
    const gene = await resolveGene(req.params.id);
    let loops = [];
    if (gene) {
      const range = await igvRange(celltype, gene);
      loops = await loopsIn(celltype, `chr${gene.Chr}`, range.locusStart, range.locusEnd, true);
    }
    return res.status(200).json({ counts, n_tss, n_promoter_bins, elements, loops, obmarksOnly });
  } catch (error) {
    return res.status(500).send("Sever error");
  }
});

router.get("/:id", async (req, res) => {
  const id = req.params.id;
  const { celltype } = req.query;
  if (!CELLTYPES.includes(celltype)) {
    return res.status(400).send("Unknown celltype");
  }

  // console.log("id in gene route", id)
  // console.log("celltype in gene route", celltype)

  try {
    const found = await resolveGene(id);
    const gene = found ? [found] : [];
    // GWAS Catalog associations that report the gene: only the fields the gene page shows (the collection also holds
    // columns of the former pipeline, which the site no longer uses)
    const diseases = await Disease2variant.find({
      Reported_gene: geneListRegex(id),
    }, { Disease_trait: 1, "OR-Beta": 1, Pubmed: 1, "P-value": 1, Reported_gene: 1, RSID: 1, STUDY_ACCESSION: 1 }).sort({ "P-value": 1 });
    // exonic variants of the gene; the final annotation has the genes as an indexed array
    const coding = (await variantShape()) === "v1"
      ? await VariantModel.find({ GeneName_ID_Ensembl: id, Region_Ensembl: "exonic" }).lean()
      : await VariantModel.find(
          { genes: id, region: { $in: ["exonic", "exonic;splicing"] } },
          { rsid: 1, func: 1, aa: 1, pos: 1 }
        ).sort({ pos: 1 }).lean();
    const codingRegion = coding.map(toApiVariant);
    if (gene.length > 0) {
      let Igvrange = await igvRange(celltype, gene[0]);
      return res.status(200).json({
        gene: gene,
        Igvrange: Igvrange,
        diseases: diseases,
        codingRegion: codingRegion,
      });
    } else {
      return res.status(404).send("Gene not found");
    }
  } catch (error) {
    return res.status(500).send("Sever error");
  }
});

export default router;
