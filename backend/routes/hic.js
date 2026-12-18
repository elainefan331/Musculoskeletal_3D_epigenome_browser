import path from "path";
import { fileURLToPath } from "url";
import fs from "fs";
import ElementGene from "../models/elementGene.js";
import PredictedLink from "../models/predictedLink.js";
import { PromoterContact, Loop } from "../models/hicTables.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Hi-C evidence looked up by position. Positions (`pos`) are 1-based; elements, bins and loop anchors are 0-based,
// half-open intervals.

export const CELLTYPES = ["hMSC", "Osteoblast", "Osteocyte", "Myoblast", "Myotube"];
const BIN = 5000;
const MAX_ELEMENT = 5000;   // longest candidate element is 2.4 kb
const MAX_ANCHOR = 10000;   // loops are called at 5 and 10 kb

const FIELDS = { _id: 0, __v: 0, cell: 0 };

// element-gene pairs of the candidate elements that contain the position
export const elementPairsAt = async (cell, chr, pos) => {
    const rows = await ElementGene.find({ chr, cell, el_start: { $gt: pos - 1 - MAX_ELEMENT, $lt: pos } }, FIELDS).lean();
    return rows.filter((e) => e.el_end >= pos);
};

// CisLink-predicted links (top 2% of CisLink-Extended, no significant Hi-C interaction) of the candidate elements
// that contain the position
export const predictedAt = async (cell, chr, pos) => {
    const rows = await PredictedLink.find({ chr, cell, el_start: { $gt: pos - 1 - MAX_ELEMENT, $lt: pos } }, { ...FIELDS, cislink_extended: 0 }).lean();
    return rows.filter((e) => e.el_end >= pos).map((e) => ({ ...e, class: "predicted" }));
};

// significant promoter contacts of the 5-kb bin that contains the position
export const binContactsAt = (cell, chr, pos) =>
    PromoterContact.find({ chr, cell, bin_start: Math.floor((pos - 1) / BIN) * BIN }, FIELDS).lean();

// loops with an anchor that overlaps [start, end); with `spanning`, also loops lying within the window
export const loopsIn = async (cell, chr, start, end, spanning = false) => {
    const range = { $gt: start - MAX_ANCHOR, $lt: end };
    const [x, y] = await Promise.all([
        Loop.find({ chr, cell, x1: spanning ? { $gte: start, $lt: end } : range }, FIELDS).lean(),
        spanning ? [] : Loop.find({ chr, cell, y1: range }, FIELDS).lean(),
    ]);
    if (spanning) return x.filter((l) => l.y2 <= end);
    const seen = new Set();
    return [...x.filter((l) => l.x2 > start), ...y.filter((l) => l.y2 > start)].filter((l) => {
        const key = `${l.x1}-${l.y1}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
};

// Transcription start sites of every transcript of each protein-coding gene (GENCODE v29, the set used by CisLink
// and by the Hi-C tables), kept next to the IGV annotation files as {gene: {chr: [tss, ...]}}.
let tssTable = null;
const loadTss = () => {
    if (!tssTable) {
        const file = path.resolve(__dirname, "../../frontend/public/igv/annotation/gene_tss_v29.json");
        tssTable = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
    }
    return tssTable;
};

// the protein-coding genes whose TSS lies nearest to the left of `start` and to the right of `end` on `chr` (one each,
// either may be missing), as {gene, tss}; for views of loci that have no candidate gene (gene deserts)
export const flankingGenes = (chr, start, end) => {
    let left = null, right = null;
    for (const [gene, byChr] of Object.entries(loadTss())) {
        for (const t of byChr[chr] || []) {
            if (t < start && (!left || t > left.tss)) left = { gene, tss: t };
            if (t > end && (!right || t < right.tss)) right = { gene, tss: t };
        }
    }
    return [left, right].filter(Boolean);
};

// the TSS of the gene nearest to the position; undefined when the gene is not in the table
export const nearestTss = (gene, chr, pos) => {
    const all = loadTss()[gene]?.[chr];
    if (!all || all.length === 0) return undefined;
    return all.reduce((best, t) => (Math.abs(t - pos) < Math.abs(best - pos) ? t : best));
};
