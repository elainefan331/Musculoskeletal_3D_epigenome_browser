// Load one chromosome of the final variant annotation (A22; MSK_browser/data/variant_annotation/clean/out/chr<N>.tsv.gz)
// into the variant collection.
// Usage: node scripts/import_variants.js <chrN.tsv.gz | -> [--collection variant_v2] [--compressor zlib] [--indexes]
//   <chrN.tsv.gz>   one chromosome; its documents are replaced, so the command can be rerun
//   -               read the chromosome from standard input (gzip, bgzip or plain text), so that a file can be
//                   streamed from another machine:  ssh host 'cat chr21.tsv.gz' | node scripts/import_variants.js -
//   --collection    target collection (default variant_v2; the site is pointed at it with VARIANT_COLLECTION)
//   --indexes       build the query indexes and stop (run once, after the last chromosome)
// The files are final: one row per allele (an allele that dbSNP lists under several rsIDs is one row whose RSID
// column holds the rsIDs, comma-separated), rows of one chromosome in position order. The script does not repair
// anything: a second row for an allele, a repeated value such as "intergenic;intergenic", an unexpected header or a
// second chromosome stops the import with an error.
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
//   rsid                      rsID; an array when dbSNP has several rsIDs for the same allele
//   region                    position class from the gene annotation (GENCODE v29, protein-coding genes)
//   genes: [..]               genes the variant lies in, or within 1 kb up- or downstream of; indexed.
//                             Absent for intergenic variants, which carry instead
//   nearest: {left, right}    the flanking genes with their distance, {gene, dist}
//   dist: [..]                distance to each gene of `genes` (upstream and downstream variants)
//   detail                    transcript-level description (splicing, UTR)
//   func, aa: [..]            exonic variants: consequence and amino-acid changes per transcript
//   kg, gnomad                allele frequencies (1000 Genomes, gnomAD v3.1) by population
//   state: {hMSC,OB,OC,MB,MT} chromatin state of each cell type (25-state model; OC is predicted); a string, or an
//                             array of states in position order when the variant (an indel) spans several segments
//   element: {cell: [[start, end], ..]} candidate elements of the cell type that the variant overlaps (0-based
//                             start), in position order; usually one, several for an indel that spans more than one
// "chr21:37712236-37712442" -> [37712236, 37712442]; anything else stops the import
export const parseElement = (text) => {
    const m = /^(?:chr)?[0-9XYM]+:(\d+)-(\d+)$/.exec(text);
    if (!m) throw new Error(`unexpected candidate element: ${text}`);
    return [Number(m[1]), Number(m[2])];
};
export const toDocument = (row) => {
    const doc = { _id: row.variantID, chr: row.Chr, pos: Number(row.Start), ref: row.Ref, alt: row.Alt };
    if (Number(row.End) !== doc.pos) doc.end = Number(row.End);
    if (present(row.RSID)) doc.rsid = row.RSID.includes(",") ? row.RSID.split(",") : row.RSID;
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
        const s = row[`chromHMM_${c}`];
        if (present(s)) state[c] = s.includes(";") ? s.split(";") : s;
        const e = row[`Element_${c}`];
        if (present(e)) element[c] = e.split(";").map(parseElement);
    }
    if (Object.keys(state).length > 0) doc.state = state;
    if (Object.keys(element).length > 0) doc.element = element;
    return doc;
};

// The columns of the final annotation, in order.
export const COLUMNS = ["Chr", "Start", "End", "Ref", "Alt", "RSID", "variantID", "Region_Ensembl", "GeneName_Ensembl",
    "GeneInfo_DistNG_Ensembl", "ExonicFunc_Ensembl", "AAChange_Ensembl", "1000g_ALL", "1000g_EAS", "1000g_AMR", "1000g_AFR",
    "1000g_EUR", "1000g_SAS", "gnomAD_All", "gnomAD_EAS", "gnomAD_AMR", "gnomAD_AFR", "gnomAD_NFE", "gnomAD_SAS",
    "chromHMM_hMSC", "chromHMM_OB", "chromHMM_MB", "chromHMM_MT", "chromHMM_OC", "Element_hMSC", "Element_OB", "Element_OC",
    "Element_MB", "Element_MT"];

// true for "a;a" or "a;b;a;b": a value that is one unit written more than once. The earlier annotation order
// produced such values for rows with the same position and alleles; the final files must not contain them.
export const isRepeated = (value) => {
    const parts = value.split(";");
    for (let period = 1; period <= parts.length / 2; period++) {
        if (parts.length % period === 0 && parts.every((x, i) => x === parts[i % period])) return true;
    }
    return false;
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

// Text lines of a file or of standard input ("-"); gzip (also bgzip) is recognised by its first two bytes.
export const openLines = async (source) => {
    const raw = source === "-" ? process.stdin : fs.createReadStream(source);
    const head = await new Promise((resolve, reject) => {
        const onReadable = () => {
            const chunk = raw.read(2) ?? raw.read();
            if (chunk === null) return;
            raw.off("readable", onReadable);
            raw.off("end", onEnd);
            raw.unshift(chunk);
            resolve(chunk);
        };
        const onEnd = () => resolve(Buffer.alloc(0));
        raw.on("readable", onReadable);
        raw.once("end", onEnd);
        raw.once("error", reject);
    });
    const gz = head.length >= 2 && head[0] === 0x1f && head[1] === 0x8b;
    return readline.createInterface({ input: gz ? raw.pipe(zlib.createGunzip()) : raw, crlfDelay: Infinity });
};

// Read one chromosome and insert its rows. `begin(chr)` is called once, with the chromosome of the first data row,
// before anything is inserted. Returns the chromosome and the number of rows read (= documents inserted).
// Throws on an unexpected header, a second chromosome, a position that decreases, a second row for an allele, or a
// repeated value.
export const loadStream = async (collection, lines, begin = async () => {}, convert = toDocument) => {
    let header, chr = null, batch = [], n = 0, position = -1, here = new Set();
    const flying = new Set();
    let failure = null;
    const flush = async () => {
        const out = batch;
        batch = [];
        const p = collection.insertMany(out, { ordered: false }).catch((e) => { failure = failure || e; }).finally(() => flying.delete(p));
        flying.add(p);
        if (flying.size >= PARALLEL) await Promise.race(flying);
        if (failure) throw failure;
    };
    for await (const line of lines) {
        const f = line.split("\t");
        if (!header) {
            header = f;
            if (header.length !== COLUMNS.length || header.some((h, i) => h !== COLUMNS[i])) {
                throw new Error(`unexpected header: ${header.slice(0, 8).join(",")}... (${header.length} columns)`);
            }
            continue;
        }
        if (f.length !== header.length) throw new Error(`row ${n + 1}: ${f.length} columns instead of ${header.length}`);
        const row = {};
        for (let i = 0; i < header.length; i++) row[header[i]] = f[i];
        n++;
        if (chr === null) {
            chr = row.Chr;
            await begin(chr);
        } else if (row.Chr !== chr) {
            throw new Error(`row ${n}: chromosome ${row.Chr} in a file of chromosome ${chr}`);
        }
        const start = Number(row.Start);
        if (start < position) throw new Error(`row ${n} (${row.variantID}): position decreases`);
        if (start !== position) {
            position = start;
            here = new Set();
        }
        if (here.has(row.variantID)) throw new Error(`row ${n}: a second row for allele ${row.variantID}`);
        here.add(row.variantID);
        for (const column of ["Region_Ensembl", "ExonicFunc_Ensembl"]) {
            if (present(row[column]) && isRepeated(row[column])) throw new Error(`row ${n} (${row.variantID}): repeated value in ${column}: ${row[column]}`);
        }
        batch.push(convert(row));
        if (batch.length >= BATCH) await flush();
    }
    if (batch.length > 0) await flush();
    await Promise.all(flying);
    if (failure) throw failure;
    if (chr === null) throw new Error("no data rows");
    return { chr, rows: n };
};

const main = async () => {
    const args = process.argv.slice(2);
    const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
    const name = option("--collection", "variant_v2");
    const source = args.find((a) => a === "-" || a.endsWith(".tsv.gz") || a.endsWith(".tsv"));
    if (!source && !args.includes("--indexes")) {
        console.error("usage: node scripts/import_variants.js <chrN.tsv.gz | -> [--collection variant_v2] [--compressor zlib] [--indexes]");
        process.exit(1);
    }
    await mongoose.connect(db_URI);
    const db = mongoose.connection.db;
    const collection = await openCollection(db, name, option("--compressor", "zlib"));
    const log = db.collection(`${name}_import_log`);
    if (source) {
        const started = Date.now();
        let removed = 0;
        // the chromosome is read from the first data row, not from the file name; its earlier documents go first
        const begin = async (chr) => {
            await log.updateOne({ _id: chr }, { $set: { file: source === "-" ? "standard input" : source, started: new Date(), done: false } }, { upsert: true });
            removed = (await collection.deleteMany({ chr })).deletedCount;
        };
        const r = await loadStream(collection, await openLines(source), begin);
        const stored = await collection.countDocuments({ chr: r.chr });
        if (stored !== r.rows) {
            throw new Error(`chr${r.chr}: ${r.rows} rows read, ${stored} documents stored`);
        }
        const seconds = (Date.now() - started) / 1000;
        await log.updateOne({ _id: r.chr }, { $set: { rows: r.rows, docs: stored, seconds, finished: new Date(), done: true } });
        console.log(`chr${r.chr}: ${r.rows} rows -> ${stored} documents in ${seconds.toFixed(0)} s (${Math.round(r.rows / seconds)} rows per second)` +
            `${removed ? `; ${removed} earlier documents replaced` : ""}`);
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
