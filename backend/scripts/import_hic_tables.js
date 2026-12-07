// Load the bin-level promoter contacts and the loops of the five cell types
// (MSK_browser/data/hic_interactions/export_v2/ for the contacts, export/ for the loops) into `promoter_contacts`
// and `loops`.
// Usage: node scripts/import_hic_tables.js <export_dir>
// Replaces each collection's documents cell type by cell type, so it can be rerun. A table whose files are not in the
// directory is left as it is.
import fs from "fs";
import path from "path";
import readline from "readline";
import zlib from "zlib";
import mongoose from "mongoose";
import { db_URI } from "../config.js";
import { PromoterContact, Loop } from "../models/hicTables.js";

const dir = process.argv[2];
if (!dir) {
    console.error("usage: node scripts/import_hic_tables.js <export_dir>");
    process.exit(1);
}

// file prefix in the export -> cell type name used by the site
const CELLS = { hMSC: "hMSC", OB13: "Osteoblast", cultOC: "Osteocyte", MB: "Myoblast", MT: "Myotube" };
const TABLES = [
    { model: PromoterContact, suffix: "promoter_contacts", strings: ["chr", "gene"], flags: ["loop", "has_element", "other_promoter", "same_gene_promoter"] },
    { model: Loop, suffix: "loops", strings: ["chr"], flags: [] },
];

await mongoose.connect(db_URI);
for (const { model, suffix, strings, flags } of TABLES) {
    await model.init();
    for (const [prefix, cell] of Object.entries(CELLS)) {
        const file = path.join(dir, `${prefix}.${suffix}.tsv.gz`);
        if (!fs.existsSync(file)) {
            console.log(`${suffix} ${cell}: no file, left unchanged`);
            continue;
        }
        const input = fs.createReadStream(file).pipe(zlib.createGunzip());
        let header;
        let batch = [];
        let n = 0;
        await model.deleteMany({ cell });
        for await (const line of readline.createInterface({ input })) {
            const f = line.split("\t");
            if (!header) {
                header = f;
                continue;
            }
            const doc = { cell };
            header.forEach((h, i) => {
                if (strings.includes(h)) doc[h] = f[i];
                else if (flags.includes(h)) doc[h] = f[i] === "True";
                else if (f[i] !== "") doc[h] = Number(f[i]);
            });
            batch.push(doc);
            n++;
            if (batch.length === 5000) {
                await model.insertMany(batch, { ordered: false });
                batch = [];
            }
        }
        if (batch.length) await model.insertMany(batch, { ordered: false });
        console.log(`${suffix} ${cell}: ${n}`);
    }
}
await mongoose.disconnect();
