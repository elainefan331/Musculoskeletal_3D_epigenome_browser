import ElementGene from "../models/elementGene.js";
import { PromoterContact, Loop } from "../models/hicTables.js";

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
