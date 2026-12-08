import express from "express";
import { Phenotype, Locus, CredibleSetVariant, LocusGene, LocusAssoc } from "../models/phenotypeSearch.js";
import ElementGene from "../models/elementGene.js";
import { PromoterContact } from "../models/hicTables.js";
import PredictedLink from "../models/predictedLink.js";
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Protein-coding genes with exons (GENCODE v29, the annotation used by CisLink), read once from the BED12 file that
// the genome views also use; keyed by chromosome without the "chr" prefix.
let genesByChrom = null;
const loadGenes = async () => {
    if (genesByChrom) return genesByChrom;
    const file = path.resolve(__dirname, "../../frontend/public/igv/annotation/gencode_v29_protein_coding_genes.bed.gz");
    const out = {};
    if (fs.existsSync(file)) {
        const text = zlib.gunzipSync(await fs.promises.readFile(file)).toString("utf8");
        for (const line of text.split("\n")) {
            const f = line.split("\t");
            if (f.length < 12) continue;
            const start = Number(f[1]);
            const sizes = f[10].split(",").filter(Boolean).map(Number);
            const starts = f[11].split(",").filter(Boolean).map(Number);
            (out[f[0].replace(/^chr/, "")] ??= []).push({
                name: f[3], start, end: Number(f[2]), strand: f[5],
                exons: starts.map((s, i) => [start + s, start + s + sizes[i]]),
            });
        }
    }
    genesByChrom = out;
    return out;
};

// Phenotype search (see MSK_atlas_manuscript PHENOTYPE_SEARCH.md):
//   GET /phenotypes                -> all phenotypes
//   GET /phenotypes/:id            -> one phenotype with its loci and each locus's top-ranked gene per cell type
//   GET /phenotypes/loci/:locusId  -> one locus: credible sets, credible-set variants, candidate genes x cell types,
//                                     and the Hi-C evidence between its variants and its candidate genes
//   GET /phenotypes/loci/:locusId/assoc -> association data for the locus plot (p-values, r2, PIP)
//   GET /phenotypes/loci/:locusId/genes -> protein-coding genes in the plotted window, with exons
//   GET /phenotypes/genes/:gene     -> credible sets in which the gene is a listed candidate, all phenotypes

const router = express.Router();

// Hi-C evidence between the credible-set variants of a locus and its candidate genes, the best per gene and cell
// type: a variant in a candidate element paired with the gene (promoter element, then distal with high confidence,
// distal standard, proximal), otherwise a significant promoter contact of a variant's 5-kb bin.
const HIC_CELLS = { hMSC: "hMSC", Osteoblast: "osteoblast", Osteocyte: "osteocyte", Myoblast: "myoblast", Myotube: "myotube" };
const hicLevel = (r) => r.level === "bin" ? 4 : r.class === "promoter" ? 0 : r.class === "proximal" ? 3 : r.confidence === "high" ? 1 : 2;
const locusHic = async (variants, genes) => {
    if (variants.length === 0 || genes.length === 0) return [];
    const chr = variants[0].chr38;
    const positions = [...new Set(variants.map((v) => v.pos38))].sort((a, b) => a - b);
    const names = [...new Set(genes.map((g) => g.gene))];
    const cells = Object.keys(HIC_CELLS);
    const fields = { _id: 0, cell: 1, gene: 1, class: 1, confidence: 1, hic_ratio: 1, q: 1, el_start: 1, el_end: 1 };
    const [elements, contacts] = await Promise.all([
        // candidate elements are at most 2.4 kb long
        ElementGene.find({ chr, cell: { $in: cells }, gene: { $in: names },
            el_start: { $gt: positions[0] - 5001, $lt: positions[positions.length - 1] } }, fields).lean(),
        PromoterContact.find({ chr, cell: { $in: cells }, gene: { $in: names },
            bin_start: { $in: [...new Set(positions.map((p) => Math.floor((p - 1) / 5000) * 5000))] } }, fields).lean(),
    ]);
    const best = new Map();
    const keep = (r) => {
        const key = `${r.cell}|${r.gene}`;
        const old = best.get(key);
        if (!old || hicLevel(r) < hicLevel(old) || (hicLevel(r) === hicLevel(old) && (r.q ?? 1) < (old.q ?? 1))) best.set(key, r);
    };
    // el_start is 0-based (BED), pos38 is 1-based
    for (const e of elements) {
        if (positions.some((p) => p > e.el_start && p <= e.el_end)) keep({ ...e, level: "element" });
    }
    for (const c of contacts) keep({ ...c, level: "bin" });
    return [...best.values()].map(({ el_start, el_end, cell, ...r }) => ({ ...r, cell: HIC_CELLS[cell] }));
};

router.get("/", async (req, res) => {
    try {
        const phenotypes = await Phenotype.find({}, { _id: 0 }).sort({ category: 1, name: 1 }).lean();
        return res.status(200).json(phenotypes);
    } catch (error) {
        console.error(error);
        return res.status(500).send("Server error");
    }
});

router.get("/loci/:locusId", async (req, res) => {
    const { locusId } = req.params;
    try {
        const locus = await Locus.findOne({ locus_id: locusId }, { _id: 0 }).lean();
        if (!locus) {
            return res.status(404).send("Locus not found");
        }
        const [phenotype, variants, genes] = await Promise.all([
            Phenotype.findOne({ phenotype_id: locus.phenotype_id }, { _id: 0 }).lean(),
            CredibleSetVariant.find({ locus_id: locusId }, { _id: 0 }).sort({ pip: -1 }).lean(),
            LocusGene.find({ locus_id: locusId }, { _id: 0 }).sort({ rank: 1, score: -1 }).lean(),
        ]);
        const hic = await locusHic(variants, genes);
        return res.status(200).json({ phenotype, locus, variants, genes, hic });
    } catch (error) {
        console.error(error);
        return res.status(500).send("Server error");
    }
});

router.get("/loci/:locusId/genes", async (req, res) => {
    try {
        const assoc = await LocusAssoc.findOne({ locus_id: req.params.locusId }, { _id: 0, chrom: 1, start: 1, end: 1 }).lean();
        if (!assoc) {
            return res.status(404).send("Locus not found");
        }
        const genes = (await loadGenes())[String(assoc.chrom)] || [];
        return res.status(200).json(genes.filter((g) => g.end >= assoc.start && g.start <= assoc.end));
    } catch (error) {
        console.error(error);
        return res.status(500).send("Server error");
    }
});

// Candidate elements with a gene link in the plotted window of a locus, their distal interactions, and the
// CisLink-predicted links (top 2% of CisLink-Extended, no significant Hi-C interaction), in one cell type; drawn as
// tracks under the regional plot. `elements` lists the elements with a measured pair (promoter, proximal, distal).
router.get("/loci/:locusId/elements", async (req, res) => {
    try {
        const assoc = await LocusAssoc.findOne({ locus_id: req.params.locusId }, { _id: 0, chrom: 1, start: 1, end: 1 }).lean();
        if (!assoc) {
            return res.status(404).send("Locus not found");
        }
        const cell = String(req.query.celltype || "");
        const window = { chr: `chr${assoc.chrom}`, cell, el_start: { $gte: assoc.start - 5000, $lte: assoc.end } };
        const [rows, predictedRows] = await Promise.all([
            ElementGene.find(window,
                { _id: 0, gene: 1, tss: 1, tss_contact: 1, el_start: 1, el_end: 1, class: 1, hic_ratio: 1, q: 1, loop: 1, confidence: 1 }).lean(),
            PredictedLink.find(window,
                { _id: 0, gene: 1, tss: 1, el_start: 1, el_end: 1, extended_percentile: 1, extended_rank_in_gene: 1, n_elements_of_gene: 1, hic_status: 1 }).lean(),
        ]);
        const predicted = predictedRows.map((r) => ({ gene: r.gene, tss: r.tss, start: r.el_start, end: r.el_end,
            extended_percentile: r.extended_percentile, extended_rank_in_gene: r.extended_rank_in_gene, n_elements_of_gene: r.n_elements_of_gene, hic_status: r.hic_status }));
        const elements = {};
        const interactions = [];
        for (const r of rows) {
            elements[`${r.el_start}:${r.el_end}`] = { start: r.el_start, end: r.el_end };
            if (r.class === "distal") {
                interactions.push({ gene: r.gene, tss: r.tss_contact ?? r.tss, start: r.el_start, end: r.el_end, hic_ratio: r.hic_ratio, q: r.q, confidence: r.confidence });
            }
        }
        return res.status(200).json({ cell, elements: Object.values(elements).sort((a, b) => a.start - b.start), interactions, predicted });
    } catch (error) {
        console.error(error);
        return res.status(500).send("Server error");
    }
});

router.get("/loci/:locusId/assoc", async (req, res) => {
    try {
        const assoc = await LocusAssoc.findOne({ locus_id: req.params.locusId }, { _id: 0 }).lean();
        if (!assoc) {
            return res.status(404).send("Locus not found");
        }
        return res.status(200).json(assoc);
    } catch (error) {
        console.error(error);
        return res.status(500).send("Server error");
    }
});

router.get("/genes/:gene", async (req, res) => {
    try {
        const rows = await LocusGene.find({ gene: req.params.gene }, { _id: 0 }).lean();
        const [phenotypes, loci] = await Promise.all([
            Phenotype.find({ phenotype_id: { $in: [...new Set(rows.map((r) => r.phenotype_id))] } },
                { _id: 0, phenotype_id: 1, name: 1, tier: 1, ranking: 1, default_cell: 1 }).lean(),
            Locus.find({ locus_id: { $in: [...new Set(rows.map((r) => r.locus_id))] } },
                { _id: 0, locus_id: 1, chrom: 1, start: 1, end: 1, lead_rsid: 1, top_log_pvalue: 1 }).lean(),
        ]);
        return res.status(200).json({ rows, phenotypes, loci });
    } catch (error) {
        console.error(error);
        return res.status(500).send("Server error");
    }
});

router.get("/:id", async (req, res) => {
    const { id } = req.params;
    try {
        const phenotype = await Phenotype.findOne({ phenotype_id: id }, { _id: 0 }).lean();
        if (!phenotype) {
            return res.status(404).send("Phenotype not found");
        }
        const loci = await Locus.find({ phenotype_id: id }, { _id: 0, credible_sets: 0 })
            .sort({ top_log_pvalue: -1 }).lean();
        // top-ranked gene of each locus in each cell type: the first-ranked gene of its credible sets (default
        // ranking of the phenotype); with several credible sets, the one with the strongest evidence
        const top = await LocusGene.aggregate([
            { $match: { phenotype_id: id, rank: 1 } },
            { $sort: { combined: -1, cislink_pip: -1, score: -1 } },
            { $group: { _id: { locus_id: "$locus_id", cell: "$cell" }, gene: { $first: "$gene" }, score: { $first: "$score" } } },
        ]);
        const candidates = await LocusGene.aggregate([
            { $match: { phenotype_id: id } },
            { $group: { _id: "$locus_id", genes: { $addToSet: "$gene" } } },
        ]);
        const genesByLocus = Object.fromEntries(candidates.map((c) => [c._id, c.genes]));
        const byLocus = {};
        for (const t of top) {
            (byLocus[t._id.locus_id] ??= {})[t._id.cell] = { gene: t.gene, score: t.score };
        }
        for (const l of loci) {
            l.top_genes = byLocus[l.locus_id] || {};
            l.candidate_genes = genesByLocus[l.locus_id] || [];
        }
        return res.status(200).json({ phenotype, loci });
    } catch (error) {
        console.error(error);
        return res.status(500).send("Server error");
    }
});

export default router;
