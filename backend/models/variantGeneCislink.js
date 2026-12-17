import mongoose from "mongoose";
import { CISLINK_VARIANT_COLLECTION } from "../config.js";
const { Schema } = mongoose;

// CisLink-Base and CisLink-Extended scores of every credible-set variant (both tiers) for every protein-coding gene
// within 1 Mb, in the five cell types (A36 design, section 4): one document per variant and gene, loaded by
// scripts/import_variant_gene_cislink.js from phenotype_search/variant_gene_scores.tsv.gz. Fields: variant_hg38 (A22
// normalised ID), gene, gene_id, distance, base_<cell>, ext_<cell> (cells hMSC, osteoblast, osteocyte, myoblast,
// myotube), ext_osteocyte_obmarks (osteocyte-lineage CisLink-Extended with the osteoblast's measured marks), tiers.
// A cell without a score has no field. Highest score over the gene's transcripts.
const variantGeneCislinkSchema = new Schema({
    variant_hg38: { type: String, index: true },
    gene: { type: String, index: true },
}, { collection: CISLINK_VARIANT_COLLECTION, strict: false, autoIndex: false });

export default mongoose.model("VariantGeneCislink", variantGeneCislinkSchema);
