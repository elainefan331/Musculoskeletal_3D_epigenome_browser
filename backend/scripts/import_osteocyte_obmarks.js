// Load the osteocyte-lineage osteoblast-marks tables (A36 design, sections 5 and 10) into NEW collections:
//   <dir>/Osteocyte.obmarks_pairs.tsv.gz               -> OBMARKS_PAIRS_COLLECTION (default osteocyte_obmarks_pairs)
//   <dir>/Osteocyte.predicted_links_obmarks_only.tsv.gz -> OBMARKS_ONLY_COLLECTION (default osteocyte_obmarks_only_links)
// <dir> is MSK_browser/data/element_cislink/site/ (made by analyses/A36_tables/a36_obmarks_site.py). The collections must
// not exist yet; to reload, give new names in the environment and point the backend at them. Indexes are built after
// the load and the document counts are checked against the files. The predicted links get the TSS of the gene nearest
// to the element centre from the site's TSS table, as scripts/import_predicted_links.js does.
// Usage: node scripts/import_osteocyte_obmarks.js <dir>
import fs from "fs";
import path from "path";
import readline from "readline";
import zlib from "zlib";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import { db_URI, OBMARKS_PAIRS_COLLECTION, OBMARKS_ONLY_COLLECTION } from "../config.js";

const dir = process.argv[2];
if (!dir) {
    console.error("usage: node scripts/import_osteocyte_obmarks.js <element_cislink/site dir>");
    process.exit(1);
}
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEXT = new Set(["chr", "gene", "shown", "marks_sensitive_reason", "hic_status"]);
const parse = (h, v) => (v === "" ? undefined : v === "True" ? true : v === "False" ? false : TEXT.has(h) ? v : Number(v));

const read = async (file) => {
    const rows = [];
    let header;
    for await (const line of readline.createInterface({ input: fs.createReadStream(path.join(dir, file)).pipe(zlib.createGunzip()) })) {
        const f = line.split("\t");
        if (!header) { header = f; continue; }
        const d = {};
        header.forEach((h, i) => { const v = parse(h, f[i] ?? ""); if (v !== undefined) d[h] = v; });
        rows.push(d);
    }
    return rows;
};

await mongoose.connect(db_URI);
const db = mongoose.connection.db;
for (const name of [OBMARKS_PAIRS_COLLECTION, OBMARKS_ONLY_COLLECTION]) {
    if ((await db.listCollections({ name }).toArray()).length > 0) {
        console.error(`${name} exists already; load into new collection names (OSTEOCYTE_OBMARKS_PAIRS / OSTEOCYTE_OBMARKS_ONLY)`);
        process.exit(1);
    }
}
const tss = JSON.parse(fs.readFileSync(path.resolve(__dirname, "../../frontend/public/igv/annotation/gene_tss_v29.json"), "utf8"));
const nearestTss = (gene, chr, centre) => {
    const list = tss[gene]?.[chr];
    if (!list || list.length === 0) return undefined;
    return list.reduce((a, b) => (Math.abs(b - centre) < Math.abs(a - centre) ? b : a));
};
const problems = [];
for (const [file, name, prep] of [
    ["Osteocyte.obmarks_pairs.tsv.gz", OBMARKS_PAIRS_COLLECTION, (r) => r],
    ["Osteocyte.predicted_links_obmarks_only.tsv.gz", OBMARKS_ONLY_COLLECTION, (r) => ({ ...r, tss: nearestTss(r.gene, r.chr, Math.round((r.el_start + r.el_end) / 2)) })],
]) {
    const rows = (await read(file)).map(prep);
    const coll = db.collection(name);
    for (let i = 0; i < rows.length; i += 10000) await coll.insertMany(rows.slice(i, i + 10000), { ordered: false });
    await coll.createIndex({ gene: 1 });
    if (name === OBMARKS_PAIRS_COLLECTION) await coll.createIndex({ chr: 1, el_start: 1 });
    const n = await coll.countDocuments();
    if (n !== rows.length) problems.push(`${name}: ${n} documents, ${rows.length} rows`);
    console.log(`${name}: ${n} documents (${rows.filter((r) => r.marks_sensitive).length} marked)`);
}
console.log(problems.length === 0 ? "checks passed" : `CHECKS FAILED:\n${problems.join("\n")}`);
await mongoose.disconnect();
process.exit(problems.length === 0 ? 0 : 2);
