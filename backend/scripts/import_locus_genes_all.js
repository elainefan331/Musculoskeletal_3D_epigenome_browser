// Load every candidate gene of every credible set (locus_genes_all.tsv.gz of each phenotype's export) into
// `locus_genes_all`, without re-importing the rest of the phenotype.
// Usage: node scripts/import_locus_genes_all.js <export_dir> [<export_dir> ...]
// <export_dir> is a phenotype's export_norm/ directory: `driver_variant` is taken from driver_variant_norm, the variant
// ID the variant annotation and the other phenotype tables use, and the fine-mapping's own ID is kept in
// driver_variant_orig. A file without driver_variant_norm stops the import.
// Replaces each phenotype's existing documents, so it can be rerun.
import fs from "fs";
import path from "path";
import readline from "readline";
import zlib from "zlib";
import mongoose from "mongoose";
import { db_URI } from "../config.js";
import { LocusGeneAll } from "../models/phenotypeSearch.js";

const dirs = process.argv.slice(2);
if (dirs.length === 0) {
    console.error("usage: node scripts/import_locus_genes_all.js <export_dir> [<export_dir> ...]");
    process.exit(1);
}

const NUMERIC = /^-?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i;
const value = (v) => (v === "" || v === "NA" ? null : v === "True" ? true : v === "False" ? false : NUMERIC.test(v) ? Number(v) : v);

await mongoose.connect(db_URI);
await LocusGeneAll.init();
for (const dir of dirs) {
    const phenotypeLine = fs.readFileSync(path.join(dir, "phenotypes.tsv"), "utf8").split("\n");
    const head = phenotypeLine[0].split("\t");
    const id = phenotypeLine[1].split("\t")[head.indexOf("phenotype_id")];
    const file = path.join(dir, "locus_genes_all.tsv.gz");
    if (!fs.existsSync(file)) {
        console.log(`${id}: no locus_genes_all.tsv.gz, skipped`);
        continue;
    }
    await LocusGeneAll.deleteMany({ phenotype_id: id });
    let header;
    let batch = [];
    let n = 0;
    for await (const line of readline.createInterface({ input: fs.createReadStream(file).pipe(zlib.createGunzip()) })) {
        const f = line.split("\t");
        if (!header) {
            header = f;
            if (!header.includes("driver_variant_norm")) throw new Error(`${file}: no driver_variant_norm column; give the export_norm/ directory`);
            continue;
        }
        const { driver_variant_norm: norm, ...row } = Object.fromEntries(header.map((h, i) => [h, value(f[i] ?? "")]));
        batch.push({ ...row, ...(norm === null ? {} : { driver_variant: norm, driver_variant_orig: row.driver_variant }), phenotype_id: id });
        if (batch.length === 5000) {
            await LocusGeneAll.insertMany(batch, { ordered: false });
            n += batch.length;
            batch = [];
        }
    }
    if (batch.length) await LocusGeneAll.insertMany(batch, { ordered: false });
    n += batch.length;
    console.log(`${id}: locus_genes_all ${n}`);
}
await mongoose.disconnect();
