// Load the element-gene tables of the five cell types (MSK_browser/data/hic_interactions/export_v2/) into `element_gene`.
// Usage: node scripts/import_element_gene.js <export_dir>
// Replaces the collection's documents cell type by cell type, so it can be rerun.
import fs from "fs";
import path from "path";
import readline from "readline";
import zlib from "zlib";
import mongoose from "mongoose";
import { db_URI } from "../config.js";
import ElementGene from "../models/elementGene.js";

const dir = process.argv[2];
if (!dir) {
    console.error("usage: node scripts/import_element_gene.js <export_dir>");
    process.exit(1);
}

// file prefix in the export -> cell type name used by the site
const CELLS = { hMSC: "hMSC", OB13: "Osteoblast", cultOC: "Osteocyte", MB: "Myoblast", MT: "Myotube" };
const NUMBERS = ["tss", "el_start", "el_end", "el_signal", "distance", "hic_count", "hic_ratio", "q",
    "tss_contact", "distance_contact", "n_tss", "n_promoter_bins"];

await mongoose.connect(db_URI);
await ElementGene.init();
for (const [prefix, cell] of Object.entries(CELLS)) {
    const input = fs.createReadStream(path.join(dir, `${prefix}.element_gene.tsv.gz`)).pipe(zlib.createGunzip());
    let header;
    let batch = [];
    const counts = { promoter: 0, proximal: 0, distal: 0, high: 0 };
    await ElementGene.deleteMany({ cell });
    for await (const line of readline.createInterface({ input })) {
        const f = line.split("\t");
        if (!header) {
            header = f;
            continue;
        }
        const row = Object.fromEntries(header.map((h, i) => [h, f[i] ?? ""]));
        const doc = { cell, gene: row.gene, chr: row.chr, class: row.class };
        for (const k of NUMBERS) {
            if (row[k] !== "") doc[k] = Number(row[k]);
        }
        if (row.class === "distal") {
            doc.loop = row.loop === "True";
            doc.confidence = doc.q < 0.01 && doc.loop ? "high" : "standard";
            if (doc.confidence === "high") counts.high++;
        }
        counts[row.class]++;
        batch.push(doc);
        if (batch.length === 5000) {
            await ElementGene.insertMany(batch, { ordered: false });
            batch = [];
        }
    }
    if (batch.length) await ElementGene.insertMany(batch, { ordered: false });
    console.log(`${cell}: promoter ${counts.promoter}, proximal ${counts.proximal}, distal ${counts.distal} (high confidence ${counts.high})`);
}
await mongoose.disconnect();
