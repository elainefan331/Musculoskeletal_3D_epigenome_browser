import express from "express";
import { Phenotype, Locus, CredibleSetVariant, LocusGene, LocusGeneAll, LocusAssoc } from "../models/phenotypeSearch.js";
import ElementGene from "../models/elementGene.js";
import { PromoterContact } from "../models/hicTables.js";
import PredictedLink from "../models/predictedLink.js";
import VariantGeneCislink from "../models/variantGeneCislink.js";
import { attachObmarks } from "../models/osteocyteObmarks.js";
import { unranked } from "../models/purity.js";
import { flankingGenes } from "./hic.js";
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
    // a name with two records on one chromosome (GENCODE v29 has a few, e.g. PRSS50): one gene, the longer record, so
    // that the plot names it once
    for (const [c, list] of Object.entries(out)) {
        const byName = new Map();
        for (const g of list) if (!byName.has(g.name) || g.end - g.start > byName.get(g.name).end - byName.get(g.name).start) byName.set(g.name, g);
        out[c] = list.filter((g) => byName.get(g.name) === g);
    }
    genesByChrom = out;
    return out;
};

// Phenotype search (see MSK_atlas_manuscript PHENOTYPE_SEARCH.md):
//   GET /phenotypes                -> all phenotypes
//   GET /phenotypes/:id            -> one phenotype with its loci and each locus's top-ranked gene per cell type
//   GET /phenotypes/loci/:locusId  -> one locus: credible sets, credible-set variants, candidate genes x cell types,
//                                     and the Hi-C evidence between each credible set's variants and its candidate genes
//   GET /phenotypes/loci/:locusId/assoc -> association data for the locus plot (p-values, r2, PIP)
//   GET /phenotypes/loci/:locusId/genes -> protein-coding genes in the plotted window (?start=&end= to widen it), with exons
//   GET /phenotypes/genes/:gene     -> credible sets in which the gene is a listed candidate, all phenotypes

const router = express.Router();

// Hi-C evidence between the variants of each credible set of a locus and its candidate genes, the best per credible
// set, gene and cell type. Each variant is treated as on the variant page: if it lies in a candidate element that has
// element-gene pairs, its genes are those pairs (promoter element, then distal with high confidence, distal standard,
// proximal); otherwise, the significant promoter contacts of its 5-kb bin. Variants are matched by position, so the
// allele order of the fine-mapping names does not matter here.
const HIC_CELLS = { hMSC: "hMSC", Osteoblast: "osteoblast", Osteocyte: "osteocyte", Myoblast: "myoblast", Myotube: "myotube" };
const hicLevel = (r) => r.level === "bin" ? 4 : r.class === "promoter" ? 0 : r.class === "proximal" ? 3 : r.confidence === "high" ? 1 : 2;
const binOf = (p) => Math.floor((p - 1) / 5000) * 5000;
const locusHic = async (variants, genes) => {
    if (variants.length === 0 || genes.length === 0) return [];
    const chr = variants[0].chr38;
    const positions = [...new Set(variants.map((v) => v.pos38))].sort((a, b) => a - b);
    const names = [...new Set(genes.map((g) => g.gene))];
    const cells = Object.keys(HIC_CELLS);
    const fields = { _id: 0, cell: 1, gene: 1, class: 1, confidence: 1, hic_ratio: 1, q: 1, el_start: 1, el_end: 1, bin_start: 1 };
    const [elements, contacts] = await Promise.all([
        // candidate elements are at most 2.4 kb long; all pairs of an element are needed to tell whether a variant
        // lies in an element with pairs, so the query is not restricted to the candidate genes
        ElementGene.find({ chr, cell: { $in: cells },
            el_start: { $gt: positions[0] - 5001, $lt: positions[positions.length - 1] } }, fields).lean(),
        PromoterContact.find({ chr, cell: { $in: cells }, gene: { $in: names },
            bin_start: { $in: [...new Set(positions.map(binOf))] } }, fields).lean(),
    ]);
    const wanted = new Set(names);
    const best = new Map();
    for (const cell of cells) {
        const els = elements.filter((e) => e.cell === cell);
        const bins = contacts.filter((c) => c.cell === cell);
        for (const v of variants) {
            // el_start is 0-based (BED), pos38 is 1-based
            const inEl = els.filter((e) => v.pos38 > e.el_start && v.pos38 <= e.el_end);
            const rows = inEl.length > 0 ? inEl.map((e) => ({ ...e, level: "element" }))
                : bins.filter((c) => c.bin_start === binOf(v.pos38)).map((c) => ({ ...c, level: "bin" }));
            for (const r of rows) {
                if (!wanted.has(r.gene)) continue;
                const key = `${v.cs_uid}|${cell}|${r.gene}`;
                const old = best.get(key);
                if (!old || hicLevel(r) < hicLevel(old) || (hicLevel(r) === hicLevel(old) && (r.q ?? 1) < (old.q ?? 1))
                    || (hicLevel(r) === hicLevel(old) && (r.q ?? 1) === (old.q ?? 1) && v.pip > old.pip)) {
                    best.set(key, { ...r, cs_uid: v.cs_uid, variant: v.rsid || v.variant_hg38, pip: v.pip });
                }
            }
        }
    }
    return [...best.values()].map(({ el_start, el_end, bin_start, cell, ...r }) => ({ ...r, cell: HIC_CELLS[cell] }));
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

// CisLink-Extended of each listed gene of a credible set, per cell (A36 design, decision 4): the highest score among the
// variants the ranking uses (PIP above 0.1, or all variants when the set has none), with that variant; for
// osteocyte-lineage cells also with the osteoblast's measured marks. { cs_uid: { gene: { <cell>: [score, variant] } } }
const EXT_CELLS = ["hMSC", "osteoblast", "osteocyte", "osteocyte_obmarks", "myoblast", "myotube"];
const locusExtended = async (variants, genes) => {
    const strong = new Set(variants.filter((v) => v.pip > 0.1).map((v) => v.cs_uid));
    const used = variants.filter((v) => v.pip > 0.1 || !strong.has(v.cs_uid));
    const sets = {};
    for (const v of used) (sets[v.variant_hg38] ??= []).push(v.cs_uid);
    const wanted = new Set(genes.map((g) => `${g.cs_uid}|${g.gene}`));
    const rows = await VariantGeneCislink.find({ variant_hg38: { $in: Object.keys(sets) }, gene: { $in: [...new Set(genes.map((g) => g.gene))] } },
        { _id: 0, variant_hg38: 1, gene: 1, ...Object.fromEntries(EXT_CELLS.map((c) => [`ext_${c}`, 1])) }).lean();
    const out = {};
    for (const r of rows) {
        for (const cs of sets[r.variant_hg38]) {
            if (!wanted.has(`${cs}|${r.gene}`)) continue;
            const e = ((out[cs] ??= {})[r.gene] ??= {});
            for (const c of EXT_CELLS) {
                const s = r[`ext_${c}`];
                if (s !== undefined && (e[c] === undefined || s > e[c][0])) e[c] = [s, r.variant_hg38];
            }
        }
    }
    return out;
};

router.get("/loci/:locusId", async (req, res) => {
    const { locusId } = req.params;
    try {
        const locus = await Locus.findOne({ locus_id: locusId }, { _id: 0 }).lean();
        if (!locus) {
            return res.status(404).send("Locus not found");
        }
        locus.lead_pos38 = leadPos(locus);
        const [phenotype, variants, genes, all] = await Promise.all([
            Phenotype.findOne({ phenotype_id: locus.phenotype_id }, { _id: 0 }).lean(),
            CredibleSetVariant.find({ locus_id: locusId }, { _id: 0 }).sort({ pip: -1 }).lean(),
            LocusGene.find({ locus_id: locusId }, { _id: 0, __v: 0 }).sort({ rank: 1, score: -1 }).lean(),
            LocusGeneAll.find({ locus_id: locusId }, { _id: 0, __v: 0 }).sort({ rank: 1, score: -1 }).lean(),
        ]);
        // a set without a gene ranking (low purity, or more than 1,000 variants in exports made before the purity
        // rule) sends none of its gene rows; candidate genes below the first four or five of their set and cell type
        // go to more_genes
        const noRanking = new Set((locus.credible_sets || []).filter(unranked).map((s) => s.cs_uid));
        const ranked = genes.filter((g) => !noRanking.has(g.cs_uid));
        const listed = new Set(ranked.map((g) => `${g.cs_uid}|${g.cell}|${g.gene}`));
        const more_genes = all.filter((g) => !noRanking.has(g.cs_uid) && !listed.has(`${g.cs_uid}|${g.cell}|${g.gene}`));
        const [hic, extended] = await Promise.all([locusHic(variants, [...ranked, ...more_genes]), locusExtended(variants, [...ranked, ...more_genes])]);
        // the nearest protein-coding gene on each side of the locus, so that its 3D view can open on a gene in a cell type
        // without listed candidate genes (gene deserts, low-purity sets)
        const flanking = flankingGenes(locus.chrom, locus.start, locus.end);
        return res.status(200).json({ phenotype, locus, variants, genes: ranked, more_genes, hic, extended, flanking_genes: flanking });
    } catch (error) {
        console.error(error);
        return res.status(500).send("Server error");
    }
});

// The plotted window: the locus's association window, widened by ?start=&end= to show the genes the evidence points
// to, within 1 Mb of the association window and at most MAX_WINDOW in all.
const MAX_WINDOW = 2_000_000;
const plotWindow = (assoc, q) => {
    let start = Number(q.start) || assoc.start;
    let end = Number(q.end) || assoc.end;
    start = Math.max(Math.min(start, assoc.start), assoc.start - 1_000_000, 1);
    end = Math.min(Math.max(end, assoc.end), assoc.end + 1_000_000);
    if (end - start > MAX_WINDOW) return { start: assoc.start, end: assoc.end };
    return { start, end };
};

router.get("/loci/:locusId/genes", async (req, res) => {
    try {
        const assoc = await LocusAssoc.findOne({ locus_id: req.params.locusId }, { _id: 0, chrom: 1, start: 1, end: 1 }).lean();
        if (!assoc) {
            return res.status(404).send("Locus not found");
        }
        const w = plotWindow(assoc, req.query);
        const genes = (await loadGenes())[String(assoc.chrom)] || [];
        return res.status(200).json(genes.filter((g) => g.end >= w.start && g.start <= w.end));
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
        const w = plotWindow(assoc, req.query);
        const window = { chr: `chr${assoc.chrom}`, cell, el_start: { $gte: w.start - 5000, $lte: w.end } };
        const [rows, predictedRows] = await Promise.all([
            ElementGene.find(window,
                { _id: 0, gene: 1, tss: 1, tss_contact: 1, el_start: 1, el_end: 1, class: 1, hic_ratio: 1, q: 1, loop: 1, confidence: 1 }).lean(),
            PredictedLink.find(window,
                { _id: 0, gene: 1, tss: 1, el_start: 1, el_end: 1, extended_percentile: 1, extended_rank_in_gene: 1, n_elements_of_gene: 1, hic_status: 1 }).lean(),
        ]);
        await attachObmarks(cell, predictedRows.map((r) => Object.assign(r, { chr: window.chr })));
        const predicted = predictedRows.map((r) => ({ gene: r.gene, tss: r.tss, start: r.el_start, end: r.el_end,
            extended_percentile: r.extended_percentile, extended_rank_in_gene: r.extended_rank_in_gene, n_elements_of_gene: r.n_elements_of_gene, hic_status: r.hic_status,
            ...(r.obmarks ? { obmarks: r.obmarks } : {}) }));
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
            // a known locus without plot data (e.g. PICS phenotypes): 204, so that the page shows its note without a
            // failed request in the browser console; an unknown locus: 404
            const known = await Locus.exists({ locus_id: req.params.locusId });
            return known ? res.status(204).end() : res.status(404).send("Locus not found");
        }
        return res.status(200).json(assoc);
    } catch (error) {
        console.error(error);
        return res.status(500).send("Server error");
    }
});

// GRCh38 position of a locus's lead (needed to name a lead that has neither an rsID nor a normalised ID): loci.tsv's
// lead_pos38, else the position in the lead's chr-pos-ref-alt ID, else (older exports, where the locus lead was a set
// lead) that of the credible set whose lead has the largest chi-square
const leadPos = (l) => {
    if (typeof l.lead_pos38 === "number") return l.lead_pos38;
    const m = /^(?:chr)?[0-9XYM]+-(\d+)-/.exec(String(l.lead_variant_hg38 ?? ""));
    if (m) return Number(m[1]);
    const s = (l.credible_sets || []).filter((x) => typeof x.lead_pos38 === "number")
        .sort((a, b) => (b.lead_chisq_marginal ?? 0) - (a.lead_chisq_marginal ?? 0))[0];
    return s?.lead_pos38;
};

router.get("/genes/:gene", async (req, res) => {
    try {
        const found = await LocusGene.find({ gene: req.params.gene }, { _id: 0 }).lean();
        const [phenotypes, loci] = await Promise.all([
            Phenotype.find({ phenotype_id: { $in: [...new Set(found.map((r) => r.phenotype_id))] } },
                { _id: 0, phenotype_id: 1, name: 1, tier: 1, ranking: 1, default_cell: 1 }).lean(),
            Locus.find({ locus_id: { $in: [...new Set(found.map((r) => r.locus_id))] } },
                { _id: 0, locus_id: 1, chrom: 1, start: 1, end: 1, lead_rsid: 1, lead_variant_hg38: 1, top_log_pvalue: 1, credible_sets: 1 }).lean(),
        ]);
        // a credible set without a gene ranking (low purity; size cap of older exports) does not list the gene
        const noRanking = new Set(loci.flatMap((l) => l.credible_sets || []).filter(unranked).map((s) => s.cs_uid));
        const rows = found.filter((r) => !noRanking.has(r.cs_uid));
        for (const l of loci) {
            l.lead_pos38 = leadPos(l);
            delete l.credible_sets;
        }
        return res.status(200).json({ rows, phenotypes, loci: loci.filter((l) => rows.some((r) => r.locus_id === l.locus_id)) });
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
        // credible sets are read only for whether they have a gene ranking and left out of the answer
        const loci = await Locus.find({ phenotype_id: id }, { _id: 0 }).sort({ top_log_pvalue: -1 }).lean();
        const noRanking = loci.flatMap((l) => l.credible_sets || []).filter(unranked).map((s) => s.cs_uid);
        // top-ranked gene of each locus in each cell type: the first-ranked gene of its ranked credible sets (default
        // ranking of the phenotype); with several credible sets, the one with the strongest evidence
        const top = await LocusGene.aggregate([
            { $match: { phenotype_id: id, rank: 1, cs_uid: { $nin: noRanking } } },
            { $sort: { combined: -1, cislink_pip: -1, score: -1 } },
            { $group: { _id: { locus_id: "$locus_id", cell: "$cell" }, gene: { $first: "$gene" }, score: { $first: "$score" }, used_all_variants: { $first: "$used_all_variants" } } },
        ]);
        const candidates = await LocusGene.aggregate([
            { $match: { phenotype_id: id, cs_uid: { $nin: noRanking } } },
            { $group: { _id: "$locus_id", genes: { $addToSet: "$gene" } } },
        ]);
        const genesByLocus = Object.fromEntries(candidates.map((c) => [c._id, c.genes]));
        const byLocus = {};
        for (const t of top) {
            (byLocus[t._id.locus_id] ??= {})[t._id.cell] = { gene: t.gene, score: t.score, used_all_variants: t.used_all_variants === true };
        }
        // methods of the phenotype's credible sets (exports with fm_* fields), for the page header
        const fmCounts = {};
        for (const s of loci.flatMap((l) => l.credible_sets || [])) {
            if (s.fm_confidence) fmCounts[s.fm_confidence] = (fmCounts[s.fm_confidence] || 0) + 1;
        }
        if (Object.keys(fmCounts).length > 0) phenotype.fm_counts = fmCounts;
        for (const l of loci) {
            // credible sets without a gene ranking: low purity, or (exports made before the purity rule) more than
            // 1,000 variants; capped_sets is kept for pages built before the purity rule
            l.lead_pos38 = leadPos(l);
            const sets = l.credible_sets || [];
            l.unranked_sets = sets.filter(unranked).length;
            l.low_purity_sets = sets.filter((s) => unranked(s) && (s.low_purity !== undefined || s.purity_status !== undefined)).length;
            l.capped_sets = l.unranked_sets;
            delete l.credible_sets;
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
