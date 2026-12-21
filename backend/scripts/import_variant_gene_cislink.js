// Load phenotype_search/variant_gene_scores.tsv.gz (A36 design, section 4) into a NEW MongoDB collection, one
// document per variant and gene; cells without a score get no field. Indexes on variant_hg38 and gene are built after
// the load, and the load is checked: document count = rows, and the number of non-empty values of every score column
// in the file = documents that have that field. The collection must not exist yet; the backend reads it once
// CISLINK_VARIANT_COLLECTION points to it (see config.js), so the collection in use is never changed in place.
// Usage: node scripts/import_variant_gene_cislink.js <variant_gene_scores.tsv.gz> <collection, e.g. variant_gene_cislink_v1>
import fs from "fs";
import readline from "readline";
import zlib from "zlib";
import mongoose from "mongoose";
import { db_URI } from "../config.js";

const [file, collection] = process.argv.slice(2);
if (!file || !collection || !/^variant_gene_cislink(_v\d+)?$/.test(collection)) {
    console.error("usage: node scripts/import_variant_gene_cislink.js <variant_gene_scores.tsv.gz> <variant_gene_cislink_vN>");
    process.exit(1);
}
const TEXT = new Set(["variant_hg38", "gene", "gene_id", "tiers"]);
// allele_resolved (since addendum 15): False for the candidate alleles of PICS leads whose allele the GWAS Catalog does not resolve
const BOOL = new Set(["allele_resolved"]);
const REQUIRED = ["variant_hg38", "gene", "gene_id", "distance", "base_hMSC", "base_osteoblast", "base_osteocyte", "base_myoblast",
    "base_myotube", "ext_hMSC", "ext_osteoblast", "ext_osteocyte", "ext_osteocyte_obmarks", "ext_myoblast", "ext_myotube", "tiers"];

await mongoose.connect(db_URI);
const db = mongoose.connection.db;
if ((await db.listCollections({ name: collection }).toArray()).length > 0) {
    console.error(`${collection} exists already; load into a new collection name`);
    process.exit(1);
}
const coll = db.collection(collection);
let header, rows = 0, batch = [];
const filled = {};
const raw = fs.createReadStream(file);
for await (const line of readline.createInterface({ input: file.endsWith(".gz") ? raw.pipe(zlib.createGunzip()) : raw })) {
    const f = line.split("\t");
    if (!header) {
        header = f;
        const missing = REQUIRED.filter((c) => !header.includes(c));
        if (missing.length > 0) throw new Error(`missing columns: ${missing.join(", ")}`);
        continue;
    }
    const doc = {};
    header.forEach((h, i) => {
        const v = f[i] ?? "";
        if (v === "" || v === "NA") return;
        doc[h] = TEXT.has(h) ? v : BOOL.has(h) ? /^true$/i.test(v) : Number(v);
        filled[h] = (filled[h] || 0) + 1;
    });
    if (doc.tiers !== undefined) doc.tiers = doc.tiers.split(";");
    batch.push(doc);
    rows++;
    if (batch.length === 10000) {
        await coll.insertMany(batch, { ordered: false });
        batch = [];
    }
}
if (batch.length > 0) await coll.insertMany(batch, { ordered: false });
await coll.createIndex({ variant_hg38: 1 });
await coll.createIndex({ gene: 1 });
// checks
const problems = [];
const n = await coll.countDocuments();
if (n !== rows) problems.push(`documents ${n} != rows ${rows}`);
for (const [h, k] of Object.entries(filled)) {
    const m = await coll.countDocuments({ [h]: { $exists: true } });
    if (m !== k) problems.push(`${h}: ${m} documents, ${k} values in the file`);
}
const stats = await db.command({ collStats: collection });
console.log(`${collection}: ${n} documents; data ${(stats.size / 1e6).toFixed(1)} MB, storage ${(stats.storageSize / 1e6).toFixed(1)} MB, indexes ${(stats.totalIndexSize / 1e6).toFixed(1)} MB`);
console.log(problems.length === 0 ? "checks passed" : `CHECKS FAILED:\n${problems.join("\n")}`);
await mongoose.disconnect();
process.exit(problems.length === 0 ? 0 : 2);
