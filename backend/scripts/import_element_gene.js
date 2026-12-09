// Load the element-gene tables of the five cell types into `element_gene`.
// Usage: node scripts/import_element_gene.js <dir>
// <dir> is either the A29 export (MSK_browser/data/hic_interactions/export_v2/, files <prefix>.element_gene.tsv.gz) or
// the A31 site tables (MSK_browser/data/element_cislink/site/, files <Cell>.element_gene.tsv.gz: the same pairs with
// the element's CisLink-Extended score, its percentile in the cell type and its rank among the gene's elements).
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
    "tss_contact", "distance_contact", "n_tss", "n_promoter_bins",
    "cislink_extended", "extended_percentile", "extended_rank_in_gene", "n_elements_of_gene"];

await mongoose.connect(db_URI);
await ElementGene.init();
for (const [prefix, cell] of Object.entries(CELLS)) {
    const site = path.join(dir, `${cell}.element_gene.tsv.gz`);
    const file = fs.existsSync(site) ? site : path.join(dir, `${prefix}.element_gene.tsv.gz`);
    const input = fs.createReadStream(file).pipe(zlib.createGunzip());
    let header;
    let batch = [];
    const counts = { promoter: 0, proximal: 0, distal: 0, high: 0, scored: 0 };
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
        if (doc.extended_percentile !== undefined) counts.scored++;
        batch.push(doc);
        if (batch.length === 5000) {
            await ElementGene.insertMany(batch, { ordered: false });
            batch = [];
        }
    }
    if (batch.length) await ElementGene.insertMany(batch, { ordered: false });
    console.log(`${cell}: promoter ${counts.promoter}, proximal ${counts.proximal}, distal ${counts.distal} (high confidence ${counts.high}); with a CisLink-Extended score ${counts.scored}`);
}
await mongoose.disconnect();
