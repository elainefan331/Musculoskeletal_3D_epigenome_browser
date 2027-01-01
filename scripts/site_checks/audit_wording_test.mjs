// usage: node scripts/site_checks/audit_wording_test.mjs [site URL] [API URL]   (needs playwright)
// Final-audit wording (2026-12-29): Tier 1 criterion 2 (LD reference from the same cohort), data sources as in the
// manuscript's Table 1 (in-house; first released with this atlas or with CisLink; muscle RNA-seq from ENCODE and
// GSE230047), the osteocyte-lineage inflation ratio, Tier 2 notes derived from the fine-mapping methods, and no
// pre-specification wording.
import { chromium } from "playwright";
const U = process.argv[2] || "http://localhost:5632", API = process.argv[3] || "http://localhost:5631";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; if (!c) console.log("FAIL " + n + (x ? " | " + x : "")); };
const OLD = /fixed in advance|written before|is in-sample;|from this study|public data|this study, day|about twice as many|with approximate sets where noted/;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 1000 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const text = async (path, sel) => {
  await p.goto(U + path, { waitUntil: "networkidle", timeout: 120000 }).catch(() => {});
  if (sel) await p.waitForSelector(sel, { timeout: 60000 }).catch(() => {});
  await p.waitForTimeout(2000);
  await p.locator("details").evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
  return (await p.innerText("body")).replace(/\s+/g, " ");
};
const a = await text("/about");
ok("About: no old wording", !OLD.test(a), (a.match(OLD) || [])[0]);
for (const k of [
  "A phenotype enters Tier 1 if it meets four criteria:",
  "so that the linkage disequilibrium (LD) reference (UK Biobank) comes from the same cohort as the GWAS;",
  "The full rules are given in the atlas paper.",
  "Hi-C, ATAC-seq and poly(A) RNA-seq of primary MSC, in-house and first released with this atlas", "day 1 is the atlas's hMSC input",
  "Hi-C (day 13), ATAC-seq and poly(A) RNA-seq (day 15), in-house and first released with CisLink",
  "Hi-C of cultured cells, in-house and first released with this atlas",
  "Hi-C and ATAC-seq, in-house and first released with CisLink",
  "poly(A) RNA-seq from ENCODE for myoblasts (ENCSR000COY, mean of biological replicates 1 and 2) and from GEO GSE230047 for myotubes (mean of nine control libraries)",
  "In-house, day 1 (first released with this atlas)", "In-house, day 15 (first released with CisLink)", "In-house (first released with CisLink)",
  "H3K27ac, H3K4me1, H3K4me3 (observed; imputed for hMSC)", "Roadmap Epigenomics, imputed (ChromImpute), bone-marrow MSC (E026)",
  "ENCODE, H9-derived cells, snATAC-seq pseudo-bulk made for this atlas (ENCSR146VJA)", "ChromImpute, made for this atlas",
]) ok(`About says: ${k.slice(0, 80)}`, a.includes(k));
const v = await text("/variants/rs2298684?celltype=Osteocyte", ".variant-links");
ok("variant page: inflation ratio", v.includes("about 1.7 times as many variant–gene pairs pass the 70%-recall threshold as with the osteoblast's observed marks, and 1.7–2.7 times as many as in the other cell types."));
ok("variant page: no old wording", !OLD.test(v), (v.match(OLD) || [])[0]);
// Tier 2 notes follow the methods of the phenotype's credible sets
const phen = await (await fetch(`${API}/v1/phenotypes?limit=1000`)).json();
ok("no tier_note says 'with approximate sets where noted'", !phen.data.some((x) => /approximate sets where noted/.test(x.tier_note || "")));
const t2 = phen.data.filter((x) => x.tier === 2 && !["GripR", "Fracture"].includes(x.phenotype_id));
let checked = 0;
for (const x of t2) {
  // `finemapping` lists the sources with their set counts, e.g. "ABF, approximate (11); MVP SuSiE, in-sample LD, EUR (1); GCST..."
  const parts = [...x.finemapping.matchAll(/([^;]+?) \((\d+)\)/g)].map((m) => [m[1], Number(m[2])]);
  const n = parts.reduce((t, [, k]) => t + k, 0), s = parts.filter(([w]) => /SuSiE/.test(w)).reduce((t, [, k]) => t + k, 0);
  ok(`${x.phenotype_id}: set counts add up to n_credible_sets`, n === x.n_credible_sets, `${n} vs ${x.n_credible_sets}`);
  const want = s === n ? "Fine-mapped credible sets (SuSiE)" : s ? `SuSiE for ${s} of ${n} credible sets; the other ${n - s} ${n - s === 1 ? "is" : "are"} approximate (`
    : "Approximate credible sets, for exploration only";
  ok(`${x.phenotype_id}: tier_note matches its methods (${s}/${n} SuSiE)`, x.tier_note.startsWith(want), x.tier_note);
  checked++;
}
console.log(`tier notes checked against credible sets: ${checked}`);
const ph = await text("/phenotypes/EFO_0009470", ".phenotype-page");
ok("phenotype page shows the derived note", ph.includes("Tier 2: SuSiE for 1 of 12 credible sets; the other 11 are approximate (ABF 11), for exploration only"));
ok("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
