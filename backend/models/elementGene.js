import mongoose from "mongoose";
const { Schema } = mongoose;

// Cis-regulatory elements of each gene in each cell type: one document per element-gene pair.
// Loaded by scripts/import_element_gene.js from the analysis exports; fields not listed here are kept as is.
// A gene has one promoter for every transcript start site (TSS), as in CisLink.
//   class      promoter (element within 1 kb of a TSS of the gene), proximal (1-10 kb from the nearest TSS) or
//              distal (significant Hi-C interaction with a promoter of the gene, 10 kb - 1 Mb)
//   tss, distance                  the TSS of the gene nearest to the element, and the distance to it
//   tss_contact, distance_contact  distal pairs: the TSS whose promoter bin is in contact, and the distance to it
//   n_tss, n_promoter_bins         number of TSSs of the gene and of 5-kb bins that hold one
//   hic_count  Hi-C contacts between the promoter and the element (5-kb bins for distal, 2-kb bins for proximal)
//   hic_ratio  observed / expected for the distance
//   q          FitHiC2 q value; distal pairs only, and only those with q < 0.05 are listed
//   loop       the pair lies on a HiCCUPS loop
//   confidence distal pairs: "high" when q < 0.01 and on a loop, otherwise "standard"
const elementGeneSchema = new Schema({
    cell: String,
    gene: String,
    chr: String,
    el_start: Number,
}, { collection: 'element_gene', strict: false });
elementGeneSchema.index({ gene: 1, cell: 1 });
elementGeneSchema.index({ chr: 1, cell: 1, el_start: 1 });

export default mongoose.model('ElementGene', elementGeneSchema);
