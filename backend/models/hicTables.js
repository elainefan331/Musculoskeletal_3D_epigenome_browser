import mongoose from "mongoose";
const { Schema } = mongoose;

// Hi-C tables that are joined to variants by position (they are not stored in the variant documents).
// Loaded by scripts/import_hic_tables.js from the analysis exports; fields not listed here are kept as is.

// Significant promoter contacts at 5-kb resolution: one document per (bin, gene, cell). The bin is the end of the
// pair away from the gene's promoter.
//   hic_count, hic_ratio, q  contacts, observed / expected for the distance, FitHiC2 q value (all q < 0.05)
//   loop            the pair lies on a HiCCUPS loop
//   has_element     a candidate element of the cell type touches the bin
//   other_promoter  the bin itself holds a transcription start site
const promoterContactSchema = new Schema({
    cell: String,
    gene: String,
    chr: String,
    bin_start: Number,
}, { collection: 'promoter_contacts', strict: false });
promoterContactSchema.index({ chr: 1, cell: 1, bin_start: 1 });
promoterContactSchema.index({ gene: 1, cell: 1 });

// HiCCUPS loops (5 and 10 kb): one document per loop and cell; x and y are the two anchors
const loopSchema = new Schema({
    cell: String,
    chr: String,
    x1: Number,
    y1: Number,
}, { collection: 'loops', strict: false });
loopSchema.index({ chr: 1, cell: 1, x1: 1 });
loopSchema.index({ chr: 1, cell: 1, y1: 1 });

export const PromoterContact = mongoose.model('PromoterContact', promoterContactSchema);
export const Loop = mongoose.model('Loop', loopSchema);
