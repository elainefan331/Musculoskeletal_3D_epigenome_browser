// Load one phenotype's exports into the phenotype-search collections.
// Usage: node scripts/import_phenotype.js <export_dir>
// <export_dir> is MSK_browser/data/phenotype_search/<trait>/export_norm/: the exports with every variant ID also
// written in the normalised form of the variant annotation (A22 section 11: left-aligned on GRCh38, shared bases
// trimmed), in `*_norm` columns. The normalised IDs become the keys the routes use (variant_hg38, pos38,
// lead_variant_hg38, driver_variant; `variant` in locus_assoc); the IDs as the fine-mapping wrote them are kept in
// `*_orig` fields for reference only. A directory without `*_norm` columns stops the import.
// Replaces that phenotype's existing documents, so it can be rerun. Also adds the phenotype (name and synonyms) to
// api_category so the home-page autocomplete offers it.
import fs from "fs";
import path from "path";
import readline from "readline";
import zlib from "zlib";
import mongoose from "mongoose";
import { db_URI } from "../config.js";
import Api_category from "../models/api_category.js";
import { Phenotype, Locus, CredibleSetVariant, LocusGene, LocusGeneAll, LocusAssoc } from "../models/phenotypeSearch.js";

const dir = process.argv[2];
if (!dir) {
    console.error("usage: node scripts/import_phenotype.js <export_dir>");
    process.exit(1);
}

const NUMERIC = /^-?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;
const value = (v) => (v === "" || v === "NA" ? null : v === "True" || v === "true" ? true : v === "False" || v === "false" ? false
    : NUMERIC.test(v) ? Number(v) : v);

const readTsv = async (file) => {
    const rows = [];
    let header;
    const raw = fs.createReadStream(path.join(dir, file));
    for await (const line of readline.createInterface({ input: file.endsWith(".gz") ? raw.pipe(zlib.createGunzip()) : raw })) {
        const f = line.split("\t");
        if (!header) {
            header = f;
            continue;
        }
        rows.push(Object.fromEntries(header.map((h, i) => [h, value(f[i] ?? "")])));
    }
    return rows;
};

// Use the normalised ID of `field` as the key and keep the original as `${field}_orig`.
const normalised = (row, field, file) => {
    const norm = row[`${field}_norm`];
    if (norm === undefined) throw new Error(`${file}: no ${field}_norm column; give the export_norm/ directory`);
    const { [`${field}_norm`]: _, ...rest } = row;
    return norm === null ? rest : { ...rest, [field]: norm, [`${field}_orig`]: row[field] };
};

const insert = async (Model, docs, label) => {
    for (let i = 0; i < docs.length; i += 5000) {
        await Model.insertMany(docs.slice(i, i + 5000), { ordered: false });
    }
    console.log(`${label}: ${docs.length}`);
};

await mongoose.connect(db_URI);
const [phenotype] = await readTsv("phenotypes.tsv");
const id = phenotype.phenotype_id;
for (const M of [Phenotype, Locus, CredibleSetVariant, LocusGene, LocusGeneAll, LocusAssoc]) {
    await M.init();
    await M.deleteMany({ phenotype_id: id });
}

// locus plot data: one JSON per locus; the locus table takes its top -log10 p from it. A phenotype without it (Tier 2
// PICS terms, which have only lead variants) has no locus plot; its top -log10 p then comes from p_marginal of the
// credible-set variants (below).
const assoc = [];
const topLogP = {};
const assocFile = path.join(dir, "locus_assoc.jsonl");
for await (const line of fs.existsSync(assocFile) ? readline.createInterface({ input: fs.createReadStream(assocFile) }) : []) {
    const a = JSON.parse(line);
    if (!Array.isArray(a.variant_norm)) throw new Error("locus_assoc.jsonl: no variant_norm; give the export_norm/ directory");
    const { variant_norm, ...rest } = a;
    assoc.push({ ...rest, variant: variant_norm });
    topLogP[a.locus_id] = Math.max(...a.log_pvalue);
}

// -log10 of the two-sided normal p for |z|: erfc(z / sqrt 2) with the Numerical Recipes erfcc approximation (fractional
// error below 1.2e-7 everywhere), computed in logs so that large z do not underflow
const log10TwoSidedP = (z) => {
    const x = z / Math.SQRT2;
    const s = 1 / (1 + 0.5 * x);
    const lnErfc = Math.log(s) - x * x - 1.26551223 + s * (1.00002368 + s * (0.37409196 + s * (0.09678418 + s * (-0.18628806
        + s * (0.27886807 + s * (-1.13520398 + s * (1.48851587 + s * (-0.82215223 + s * 0.17087277))))))));
    return -lnErfc / Math.LN10;
};
const variantRows = await readTsv("credible_sets.tsv");
if (!fs.existsSync(assocFile)) {
    for (const v of variantRows) {
        // -log10 p from p_marginal, else from z_marginal or chisq_marginal (1 df) as a two-sided normal tail
        const z = typeof v.z_marginal === "number" ? Math.abs(v.z_marginal) : typeof v.chisq_marginal === "number" ? Math.sqrt(v.chisq_marginal) : null;
        const lp = typeof v.p_marginal === "number" && v.p_marginal > 0 ? -Math.log10(v.p_marginal) : z === null ? null : log10TwoSidedP(z);
        if (lp !== null) topLogP[v.locus_id] = Math.max(topLogP[v.locus_id] ?? 0, lp);
    }
}
const sets = (await readTsv("credible_set_summary.tsv")).map((s) => normalised(s, "lead_variant_hg38", "credible_set_summary.tsv"));
const setsByLocus = {};
for (const s of sets) {
    (setsByLocus[s.locus_id] ??= []).push(s);
}
const loci = (await readTsv("loci.tsv")).map((l) => normalised(l, "lead_variant_hg38", "loci.tsv")).map((l) => ({
    ...l,
    phenotype_id: id,
    // the locus lead's own -log10 p (lead_log_pvalue, written by the export; the locus lead is the lowest-p variant of the
    // plotted summary statistics). Older exports without it: the largest -log10 p in the locus
    top_log_pvalue: typeof l.lead_log_pvalue === "number" ? l.lead_log_pvalue : topLogP[l.locus_id] ?? null,
    // in the order of their number, the n of <phenotype>|<locus_id>|<n> (older exports: largest PIP first)
    credible_sets: (setsByLocus[l.locus_id] || []).sort((a, b) => (Number(String(a.cs_uid).split("|").pop()) - Number(String(b.cs_uid).split("|").pop())) || b.max_pip - a.max_pip),
}));
const variants = variantRows
    .map((v) => normalised(normalised(v, "variant_hg38", "credible_sets.tsv"), "pos38", "credible_sets.tsv"))
    .map((v) => ({ ...v, phenotype_id: id }));
const genes = (await readTsv("locus_genes.tsv")).map((g) => ({ ...normalised(g, "driver_variant", "locus_genes.tsv"), phenotype_id: id }));
const genesAll = fs.existsSync(path.join(dir, "locus_genes_all.tsv.gz"))
    ? (await readTsv("locus_genes_all.tsv.gz")).map((g) => ({ ...normalised(g, "driver_variant", "locus_genes_all.tsv.gz"), phenotype_id: id })) : [];

await insert(Phenotype, [phenotype], "phenotypes");
await insert(Locus, loci, "loci");
await insert(CredibleSetVariant, variants, "credible_sets");
await insert(LocusGene, genes, "locus_genes");
await insert(LocusGeneAll, genesAll, "locus_genes_all");
await insert(LocusAssoc, assoc, "locus_assoc");

const names = [phenotype.name, ...String(phenotype.synonyms || "").split("|")].filter(Boolean);
await Api_category.collection.deleteMany({ category: "phenotype", phenotype_id: id });
await Api_category.collection.insertMany(names.map((name) => ({ name, category: "phenotype", phenotype_id: id })));
console.log(`api_category: ${names.length} names`);
await mongoose.disconnect();
