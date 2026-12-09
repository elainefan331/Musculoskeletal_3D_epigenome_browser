// Load the CisLink-predicted links of the five cell types (A31 site tables, MSK_browser/data/element_cislink/site/,
// files <Cell>.predicted_links.tsv.gz) into `predicted_links`, keeping the pairs in the top 2% of CisLink-Extended
// (column top2), the threshold the site shows. The TSS of each pair is the gene's TSS nearest to the element centre,
// read from frontend/public/igv/annotation/gene_tss_v29.json and checked against the distance in the table.
// Usage: node scripts/import_predicted_links.js <dir>
// Replaces the collection's documents cell type by cell type, so it can be rerun.
import fs from "fs";
import path from "path";
import readline from "readline";
import zlib from "zlib";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import { db_URI } from "../config.js";
import PredictedLink from "../models/predictedLink.js";

const dir = process.argv[2];
if (!dir) {
    console.error("usage: node scripts/import_predicted_links.js <dir>");
    process.exit(1);
}
const here = path.dirname(fileURLToPath(import.meta.url));
const tssTable = JSON.parse(fs.readFileSync(path.resolve(here, "../../frontend/public/igv/annotation/gene_tss_v29.json"), "utf8"));

const CELLS = ["hMSC", "Osteoblast", "Osteocyte", "Myoblast", "Myotube"];
const NUMBERS = ["el_start", "el_end", "cislink_extended", "extended_percentile", "extended_rank_in_gene", "n_elements_of_gene"];

await mongoose.connect(db_URI);
await PredictedLink.init();
for (const cell of CELLS) {
    const input = fs.createReadStream(path.join(dir, `${cell}.predicted_links.tsv.gz`)).pipe(zlib.createGunzip());
    let header;
    let batch = [];
    let n = 0, skipped = 0;
    const noTss = new Set();
    await PredictedLink.deleteMany({ cell });
    for await (const line of readline.createInterface({ input })) {
        const f = line.split("\t");
        if (!header) {
            header = f;
            continue;
        }
        const row = Object.fromEntries(header.map((h, i) => [h, f[i] ?? ""]));
        if (row.top2 !== "True") {
            skipped++;
            continue;
        }
        const doc = { cell, gene: row.gene, chr: row.chr, hic_status: row.hic_status };
        for (const k of NUMBERS) doc[k] = Number(row[k]);
        const centre = (doc.el_start + doc.el_end) / 2;
        doc.distance = Number(row.distance_nearest_tss);
        // CisLink also scores a few genes outside the protein-coding set of the site (polymorphic pseudogenes, IG/TR
        // genes); their links are kept without a TSS, so they are listed but not drawn
        const all = tssTable[doc.gene]?.[doc.chr] || [];
        if (all.length === 0) {
            noTss.add(doc.gene);
        } else {
            doc.tss = all.reduce((best, t) => (Math.abs(t - centre) < Math.abs(best - centre) ? t : best));
            if (Math.abs(Math.abs(doc.tss - centre) - doc.distance) > 1) {
                throw new Error(`${cell} ${doc.gene} ${doc.chr}:${doc.el_start}: nearest TSS ${doc.tss} does not give distance ${doc.distance}`);
            }
        }
        batch.push(doc);
        n++;
        if (batch.length === 5000) {
            await PredictedLink.insertMany(batch, { ordered: false });
            batch = [];
        }
    }
    if (batch.length) await PredictedLink.insertMany(batch, { ordered: false });
    console.log(`${cell}: ${n} predicted links in the top 2% (${skipped} rows of the top 5% left out); genes without a TSS in the site's table: ${[...noTss].join(", ") || "none"}`);
}
await mongoose.disconnect();
