// Load one chromosome of the final variant annotation (A22; MSK_browser/data/variant_annotation/final/chr<N>.tsv.gz)
// into the variant collection.
// Usage: node scripts/import_variants.js <chrN.tsv.gz> [--collection variant_v2] [--compressor zlib] [--indexes]
//   <chrN.tsv.gz>   one chromosome; its documents are replaced, so the command can be rerun
//   --collection    target collection (default variant_v2; rename it to `variant` when all chromosomes are loaded)
//   --indexes       build the query indexes and stop (run once, after the last chromosome)
// The collection is created with block compression and a (chr, pos) index, which the reload of a chromosome needs
// and which costs little while loading because rows arrive in position order. The other indexes are built at the
// end: maintaining them during the load is slower.
import fs from "fs";
import readline from "readline";
import zlib from "zlib";
import mongoose from "mongoose";
import { db_URI } from "../config.js";

const BATCH = 5000;
const PARALLEL = 4; // batches in flight

// column of the annotation file -> key of the per-cell objects (`state`, `element`)
const CELL_KEYS = ["hMSC", "OB", "OC", "MB", "MT"];
const FREQ = {
    kg: { all: "1000g_ALL", eas: "1000g_EAS", amr: "1000g_AMR", afr: "1000g_AFR", eur: "1000g_EUR", sas: "1000g_SAS" },
    gnomad: { all: "gnomAD_All", eas: "gnomAD_EAS", amr: "gnomAD_AMR", afr: "gnomAD_AFR", nfe: "gnomAD_NFE", sas: "gnomAD_SAS" },
};

const present = (v) => v !== undefined && v !== "" && v !== "NA";
const number = (v) => (Number.isNaN(Number(v)) ? v : Number(v));
const distances = (v) => v.split(";").map((d) => d.replace(/^dist=/, "")).map((d) => (d === "NONE" ? null : Number(d)));

// One row of the annotation file (object keyed by the header) -> document. Missing values are left out.
//   _id                       variantID, "chr-pos-ref-alt" (unique; the _id index serves look-ups by variantID)
//   chr, pos, end (only when it differs from pos), ref, alt
//   rsid                      rsID; an array when dbSNP has several rsIDs for the same allele (see mergeRows)
//   region                    position class from the gene annotation (GENCODE v29, protein-coding genes)
//   genes: [..]               genes the variant lies in, or within 1 kb up- or downstream of; indexed.
//                             Absent for intergenic variants, which carry instead
//   nearest: {left, right}    the flanking genes with their distance, {gene, dist}
//   dist: [..]                distance to each gene of `genes` (upstream and downstream variants)
//   detail                    transcript-level description (splicing, UTR)
//   func, aa: [..]            exonic variants: consequence and amino-acid changes per transcript
//   kg, gnomad                allele frequencies (1000 Genomes, gnomAD v3.1) by population
//   state: {hMSC,OB,OC,MB,MT} chromatin state of each cell type (25-state model; OC is predicted)
//   element: {cell: [start, end]} candidate element of the cell type that the variant overlaps (0-based start)
export const toDocument = (row) => {
    const doc = { _id: row.variantID, chr: row.Chr, pos: Number(row.Start), ref: row.Ref, alt: row.Alt };
    if (Number(row.End) !== doc.pos) doc.end = Number(row.End);
    if (present(row.RSID)) doc.rsid = row.RSID;
    if (present(row.Region_Ensembl)) {
        doc.region = row.Region_Ensembl;
        const names = present(row.GeneName_Ensembl) ? row.GeneName_Ensembl.split(/[,;]/) : [];
        const info = present(row.GeneInfo_DistNG_Ensembl) ? row.GeneInfo_DistNG_Ensembl : null;
        if (doc.region === "intergenic") {
            const d = info ? distances(info) : [];
            const nearest = {};
            if (names[0] && names[0] !== "NONE") nearest.left = { gene: names[0], dist: d[0] };
            if (names[1] && names[1] !== "NONE") nearest.right = { gene: names[1], dist: d[1] };
            if (nearest.left || nearest.right) doc.nearest = nearest;
        } else {
            const genes = [...new Set(names.filter((g) => g !== "NONE"))];
            if (genes.length > 0) doc.genes = genes;
            if (info && info.startsWith("dist=")) doc.dist = distances(info);
            else if (info) doc.detail = info;
        }
    }
    if (present(row.ExonicFunc_Ensembl)) doc.func = row.ExonicFunc_Ensembl;
    if (present(row.AAChange_Ensembl)) doc.aa = row.AAChange_Ensembl.split(",");
    for (const [source, columns] of Object.entries(FREQ)) {
        const f = {};
        for (const [pop, column] of Object.entries(columns)) {
            if (present(row[column])) f[pop] = number(row[column]);
        }
        if (Object.keys(f).length > 0) doc[source] = f;
    }
    const state = {}, element = {};
    for (const c of CELL_KEYS) {
        if (present(row[`chromHMM_${c}`])) state[c] = row[`chromHMM_${c}`];
        const e = row[`Element_${c}`];
        if (present(e)) element[c] = e.slice(e.indexOf(":") + 1).split("-").map(Number);
    }
    if (Object.keys(state).length > 0) doc.state = state;
    if (Object.keys(element).length > 0) doc.element = element;
    return doc;
};

// "a;b;a;b" -> "a;b": the annotation step repeats the value of a row once for every row with the same position and
// alleles, so rows that dbSNP lists under several rsIDs carry e.g. "intergenic;intergenic".
export const collapseRepeats = (value) => {
    const parts = value.split(";");
    for (let period = 1; period <= parts.length / 2; period++) {
        if (parts.length % period === 0 && parts.every((x, i) => x === parts[i % period])) return parts.slice(0, period).join(";");
    }
    return value;
};

// dbSNP has some alleles under two or three rsIDs: rows with the same variantID. They become one document that
// lists every rsID. Their annotation is the same except for the repeated values, which are collapsed first.
export const mergeRows = (rows) => {
    const fixed = rows.map((r) => ({
        ...r,
        Region_Ensembl: present(r.Region_Ensembl) ? collapseRepeats(r.Region_Ensembl) : r.Region_Ensembl,
        ExonicFunc_Ensembl: present(r.ExonicFunc_Ensembl) ? collapseRepeats(r.ExonicFunc_Ensembl) : r.ExonicFunc_Ensembl,
    }));
    const doc = toDocument(fixed[0]);
    const rsids = [...new Set(fixed.map((r) => r.RSID).filter(present))];
    if (rsids.length > 1) doc.rsid = rsids;
    // the rows must agree on everything but the rsID
    const key = (r) => JSON.stringify({ ...r, RSID: null });
    const differ = fixed.some((r) => key(r) !== key(fixed[0]));
    return { doc, differ };
};

// Query indexes built after loading (look-ups by variantID use _id). `genes` is a partial index: most variants are
// intergenic and have no `genes`.
export const QUERY_INDEXES = [
    [{ rsid: 1 }, { partialFilterExpression: { rsid: { $exists: true } } }],
    [{ genes: 1, region: 1 }, { partialFilterExpression: { genes: { $exists: true } } }],
];

export const openCollection = async (db, name, compressor = "zlib") => {
    const exists = (await db.listCollections({ name }).toArray()).length > 0;
    if (!exists) {
        await db.createCollection(name, { storageEngine: { wiredTiger: { configString: `block_compressor=${compressor}` } } });
    }
    const collection = db.collection(name);
    await collection.createIndex({ chr: 1, pos: 1 });
    return collection;
};

// Read the file and insert its rows. Rows are in position order, so rows with the same variantID are found by
// holding the rows of one position at a time. Returns the numbers of rows read, documents inserted, rows merged
// into another row's document, and merged groups whose rows disagreed on something other than the rsID.
export const loadFile = async (collection, file, convert = toDocument) => {
    const input = fs.createReadStream(file).pipe(zlib.createGunzip());
    let header, batch = [], n = 0, docs = 0, merged = 0, disagreeing = 0;
    let position = null, here = new Map();
    const flying = new Set();
    const flush = async () => {
        const out = batch;
        batch = [];
        const p = collection.insertMany(out, { ordered: false }).finally(() => flying.delete(p));
        flying.add(p);
        if (flying.size >= PARALLEL) await Promise.race(flying);
    };
    const emit = async () => {
        for (const rows of here.values()) {
            if (rows.length === 1) batch.push(convert(rows[0]));
            else {
                const m = mergeRows(rows);
                batch.push(m.doc);
                merged += rows.length - 1;
                if (m.differ) disagreeing++;
            }
            docs++;
            if (batch.length >= BATCH) await flush();
        }
        here = new Map();
    };

    for await (const line of readline.createInterface({ input, crlfDelay: Infinity })) {
        const f = line.split("\t");
        if (!header) {
            header = f;
            continue;
        }
        const row = {};
        for (let i = 0; i < header.length; i++) row[header[i]] = f[i];
        n++;
        if (row.Start !== position) {
            await emit();
            position = row.Start;
        }
        const same = here.get(row.variantID);
        if (same) same.push(row);
        else here.set(row.variantID, [row]);
    }
    await emit();
    if (batch.length > 0) await flush();
    await Promise.all(flying);
    return { rows: n, docs, merged, disagreeing };
};

const main = async () => {
    const args = process.argv.slice(2);
    const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
    const name = option("--collection", "variant_v2");
    const file = args.find((a) => a.endsWith(".tsv.gz"));
    if (!file && !args.includes("--indexes")) {
        console.error("usage: node scripts/import_variants.js <chrN.tsv.gz> [--collection variant_v2] [--compressor zlib] [--indexes]");
        process.exit(1);
    }
    await mongoose.connect(db_URI);
    const db = mongoose.connection.db;
    const collection = await openCollection(db, name, option("--compressor", "zlib"));
    const log = db.collection(`${name}_import_log`);
    if (file) {
        // the chromosome is read from the first data row, not from the file name
        const first = await new Promise((resolve, reject) => {
            const rl = readline.createInterface({ input: fs.createReadStream(file).pipe(zlib.createGunzip()) });
            let seen = 0;
            rl.on("line", (line) => {
                if (++seen === 2) {
                    resolve(line.split("\t")[0]);
                    rl.close();
                }
            });
            rl.on("close", () => resolve(null));
            rl.on("error", reject);
        });
        if (!first) throw new Error(`${file} has no data rows`);
        const chr = first;
        const started = Date.now();
        const removed = (await collection.deleteMany({ chr })).deletedCount;
        await log.updateOne({ _id: chr }, { $set: { file, started: new Date(), done: false } }, { upsert: true });
        const r = await loadFile(collection, file);
        const stored = await collection.countDocuments({ chr });
        if (stored !== r.docs || r.docs + r.merged !== r.rows) {
            throw new Error(`chr${chr}: ${r.rows} rows read, ${r.docs} documents made, ${r.merged} rows merged, ${stored} documents stored`);
        }
        const seconds = (Date.now() - started) / 1000;
        await log.updateOne({ _id: chr }, { $set: { ...r, seconds, finished: new Date(), done: true } });
        console.log(`chr${chr}: ${r.rows} rows -> ${r.docs} documents in ${seconds.toFixed(0)} s (${Math.round(r.rows / seconds)} rows per second); ` +
            `${r.merged} rows merged into the document of the same allele (several rsIDs)` +
            `${r.disagreeing ? `; ${r.disagreeing} merged groups disagree beyond the rsID` : ""}${removed ? `; ${removed} earlier documents replaced` : ""}`);
    }
    if (args.includes("--indexes")) {
        for (const [keys, options] of QUERY_INDEXES) {
            const started = Date.now();
            await collection.createIndex(keys, options);
            console.log(`index ${Object.keys(keys).join(",")}: ${((Date.now() - started) / 1000).toFixed(0)} s`);
        }
    }
    await mongoose.disconnect();
};

if (import.meta.url === `file://${process.argv[1]}`) {
    await main();
}
