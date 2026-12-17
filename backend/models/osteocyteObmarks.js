import mongoose from "mongoose";
import { OBMARKS_PAIRS_COLLECTION, OBMARKS_ONLY_COLLECTION } from "../config.js";
const { Schema } = mongoose;

// Osteocyte-lineage CisLink-Extended with the osteoblast's measured histone marks in place of the five
// ChromImpute-predicted ones (A36 design, sections 5 and 10, decision 1), for the element-gene pairs the website shows.
// Loaded by scripts/import_osteocyte_obmarks.js from MSK_browser/data/element_cislink/site/.
//   osteocyte_obmarks_pairs: one document per shown pair (A29 rows and CisLink-predicted links): the osteoblast-mark
//     percentile, rank in gene, top2_obmarks, and marks_sensitive with its reason ("top2", "rank1", "top2;rank1"): the
//     pair is in the top 2% of the cell type, or the gene's first-ranked element, in one version and not the other
//   osteocyte_obmarks_only_links: pairs A29 does not list that reach the top 2% only with osteoblast marks
const pairSchema = new Schema({ chr: String, el_start: Number, gene: String }, { collection: OBMARKS_PAIRS_COLLECTION, strict: false, autoIndex: false });
pairSchema.index({ gene: 1 });
pairSchema.index({ chr: 1, el_start: 1 });
const onlySchema = new Schema({ gene: String }, { collection: OBMARKS_ONLY_COLLECTION, strict: false, autoIndex: false });
onlySchema.index({ gene: 1 });

export const ObmarksPair = mongoose.model("ObmarksPair", pairSchema);
export const ObmarksOnly = mongoose.model("ObmarksOnly", onlySchema);

const key = (r) => `${r.chr}|${r.el_start}|${r.gene}`;
const FIELDS = { _id: 0, chr: 1, el_start: 1, gene: 1, extended_percentile_obmarks: 1, extended_rank_in_gene_obmarks: 1,
    n_elements_of_gene_obmarks: 1, top2_obmarks: 1, marks_sensitive: 1, marks_sensitive_reason: 1 };

// add `obmarks` (the osteoblast-mark values and the marker) to osteocyte-lineage element-gene rows with chr, el_start
// and gene; other cell types are left as they are
export const attachObmarks = async (cell, rows) => {
    if (cell !== "Osteocyte" || rows.length === 0) return rows;
    const found = await ObmarksPair.find({ chr: { $in: [...new Set(rows.map((r) => r.chr))] },
        el_start: { $in: [...new Set(rows.map((r) => r.el_start))] }, gene: { $in: [...new Set(rows.map((r) => r.gene))] } }, FIELDS).lean();
    const byKey = new Map(found.map((f) => [key(f), f]));
    for (const r of rows) {
        const f = byKey.get(key(r));
        if (f) r.obmarks = { percentile: f.extended_percentile_obmarks, rank: f.extended_rank_in_gene_obmarks, n: f.n_elements_of_gene_obmarks,
            top2: f.top2_obmarks, sensitive: f.marks_sensitive, reason: f.marks_sensitive_reason || "" };
    }
    return rows;
};
