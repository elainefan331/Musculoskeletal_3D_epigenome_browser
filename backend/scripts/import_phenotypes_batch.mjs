// Load many phenotypes' exports in one run (Tier 2 after the A35 exports; any tier), each with
// scripts/import_phenotype.js, then check the database against the files: per phenotype, the number of loci,
// credible-set variants, candidate genes (listed and all) and locus-plot records must equal the rows of loci.tsv,
// credible_sets.tsv, locus_genes.tsv, locus_genes_all.tsv.gz and locus_assoc.jsonl, and there must be one phenotype
// document. Also reports, per phenotype, how many credible sets carry the fine-mapping fields of the A36 design
// (fm_method ...) and the purity fields, so an export made before them is seen at once.
// One phenotype at a time; a failed import stops nothing else but is listed and makes the exit status non-zero.
// Usage: node scripts/import_phenotypes_batch.mjs <export_norm dir> [<export_norm dir> ...]
//   e.g. node scripts/import_phenotypes_batch.mjs /path/phenotype_search/tier2/EFO_*/export_norm
import fs from "fs";
import path from "path";
import zlib from "zlib";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import { db_URI } from "../config.js";
import { Phenotype, Locus, CredibleSetVariant, LocusGene, LocusGeneAll, LocusAssoc } from "../models/phenotypeSearch.js";

const dirs = process.argv.slice(2);
if (dirs.length === 0) {
    console.error("usage: node scripts/import_phenotypes_batch.mjs <export_norm dir> [...]");
    process.exit(1);
}
const here = path.dirname(fileURLToPath(import.meta.url));
const lines = (file) => {
    if (!fs.existsSync(file)) return 0;
    const text = file.endsWith(".gz") ? zlib.gunzipSync(fs.readFileSync(file)).toString() : fs.readFileSync(file, "utf8");
    return text.split("\n").filter((l) => l.length > 0).length;
};
const report = [];
await mongoose.connect(db_URI);
for (const dir of dirs) {
    const started = Date.now();
    if (!fs.existsSync(path.join(dir, "phenotypes.tsv"))) {
        report.push({ dir, id: undefined, status: "IMPORT FAILED", detail: "no phenotypes.tsv in the directory" });
        console.log(`${dir}: no phenotypes.tsv`);
        continue;
    }
    const r = spawnSync(process.execPath, [path.join(here, "import_phenotype.js"), dir], { encoding: "utf8" });
    const id = fs.existsSync(path.join(dir, "phenotypes.tsv"))
        ? fs.readFileSync(path.join(dir, "phenotypes.tsv"), "utf8").split("\n")[1]?.split("\t")[0] : undefined;
    if (r.status !== 0 || !id) {
        report.push({ dir, id, status: "IMPORT FAILED", detail: ((r.stderr || r.stdout || "").split("\n").find((l) => /Error/.test(l)) || "see the import output").trim().slice(0, 200) });
        continue;
    }
    const want = {
        loci: lines(path.join(dir, "loci.tsv")) - 1,
        credible_sets: lines(path.join(dir, "credible_sets.tsv")) - 1,
        locus_genes: lines(path.join(dir, "locus_genes.tsv")) - 1,
        locus_genes_all: Math.max(0, lines(path.join(dir, "locus_genes_all.tsv.gz")) - 1),
        locus_assoc: lines(path.join(dir, "locus_assoc.jsonl")),
    };
    const [phenotypes, loci, credible_sets, locus_genes, locus_genes_all, locus_assoc, lociDocs] = await Promise.all([
        Phenotype.countDocuments({ phenotype_id: id }), Locus.countDocuments({ phenotype_id: id }),
        CredibleSetVariant.countDocuments({ phenotype_id: id }), LocusGene.countDocuments({ phenotype_id: id }),
        LocusGeneAll.countDocuments({ phenotype_id: id }), LocusAssoc.countDocuments({ phenotype_id: id }),
        Locus.find({ phenotype_id: id }, { _id: 0, credible_sets: 1 }).lean(),
    ]);
    const got = { loci, credible_sets, locus_genes, locus_genes_all, locus_assoc };
    const wrong = Object.keys(want).filter((k) => got[k] !== want[k]).map((k) => `${k} ${got[k]}/${want[k]}`);
    if (phenotypes !== 1) wrong.push(`phenotypes ${phenotypes}`);
    const sets = lociDocs.flatMap((l) => l.credible_sets || []);
    report.push({ dir, id, status: wrong.length === 0 ? "ok" : "COUNT MISMATCH", detail: wrong.join(", "), ...got, sets: sets.length,
        sets_with_fm: sets.filter((s) => s.fm_method).length, sets_with_purity: sets.filter((s) => s.purity_status).length,
        seconds: Math.round((Date.now() - started) / 1000) });
    console.log(`${id}: ${report.at(-1).status} ${report.at(-1).detail}`);
}
await mongoose.disconnect();
console.table(report.map(({ dir, ...r }) => r));
const failed = report.filter((r) => r.status !== "ok");
console.log(`${report.length - failed.length} of ${report.length} phenotypes loaded and checked${failed.length ? `; failed: ${failed.map((f) => f.id || f.dir).join(", ")}` : ""}`);
process.exit(failed.length === 0 ? 0 : 2);
