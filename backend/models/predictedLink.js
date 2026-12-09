import mongoose from "mongoose";
const { Schema } = mongoose;

// Element-gene links predicted by CisLink-Extended that have no significant Hi-C interaction (A31): pairs in the top
// 2% of CisLink-Extended in the cell type that are not among the element-gene pairs of `element_gene` (not a promoter
// or proximal element of the gene, and no significant distal interaction). One document per pair.
// Loaded by scripts/import_predicted_links.js; fields not listed here are kept as is.
//   tss, distance          the TSS of the gene nearest to the element centre, and the distance to it
//   cislink_extended       the CisLink-Extended score of the pair (scored at the element centre); not comparable
//                          between cell types, so the site shows the two fields below
//   extended_percentile    percentile of the score among all element-gene pairs of the cell type (>= 98 here)
//   extended_rank_in_gene, n_elements_of_gene  rank of the element among the scored elements of the gene
//   hic_status             contact_not_significant, no_contact, gene_not_in_A29 (gene without promoter contacts in
//                          the Hi-C tables) or significant_not_listed (significant bin pair whose element does not
//                          take part in it as a distal pair of this gene)
const predictedLinkSchema = new Schema({
    cell: String,
    gene: String,
    chr: String,
    el_start: Number,
}, { collection: "predicted_links", strict: false });
predictedLinkSchema.index({ gene: 1, cell: 1 });
predictedLinkSchema.index({ chr: 1, cell: 1, el_start: 1 });

export default mongoose.model("PredictedLink", predictedLinkSchema);
