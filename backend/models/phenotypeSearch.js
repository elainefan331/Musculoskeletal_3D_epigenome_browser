import mongoose from "mongoose";
const { Schema } = mongoose;

// Phenotype search: fine-mapped GWAS loci and their predicted target genes in the 5 cell types.
// Documents are loaded by scripts/import_phenotype.js from the analysis exports; fields not listed here are kept as is.

const phenotypeSchema = new Schema({
    phenotype_id: { type: String, index: true, unique: true },
}, { collection: 'phenotypes', strict: false });

const locusSchema = new Schema({
    phenotype_id: { type: String, index: true },
    locus_id: { type: String, index: true, unique: true },
}, { collection: 'loci', strict: false });

const credibleSetVariantSchema = new Schema({
    locus_id: { type: String, index: true },
    variant_hg38: { type: String, index: true },
}, { collection: 'credible_sets', strict: false });
credibleSetVariantSchema.index({ chr38: 1, pos38: 1 });

const locusGeneSchema = new Schema({
    locus_id: { type: String, index: true },
    gene: { type: String, index: true },
}, { collection: 'locus_genes', strict: false });
locusGeneSchema.index({ driver_variant: 1 });

// every candidate gene of every credible set and cell type (locus_genes keeps the first four or five); used to list
// all genes on request and genes with Hi-C evidence that rank lower
const locusGeneAllSchema = new Schema({
    locus_id: { type: String, index: true },
}, { collection: 'locus_genes_all', strict: false });

const locusAssocSchema = new Schema({
    locus_id: { type: String, index: true, unique: true },
}, { collection: 'locus_assoc', strict: false });

export const Phenotype = mongoose.model('Phenotype', phenotypeSchema);
export const Locus = mongoose.model('Locus', locusSchema);
export const CredibleSetVariant = mongoose.model('CredibleSetVariant', credibleSetVariantSchema);
export const LocusGene = mongoose.model('LocusGene', locusGeneSchema);
export const LocusGeneAll = mongoose.model('LocusGeneAll', locusGeneAllSchema);
export const LocusAssoc = mongoose.model('LocusAssoc', locusAssocSchema);
