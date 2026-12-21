// usage: node scripts/site_checks/variant_notes_test.mjs [site URL]   (needs playwright)
// Variant page, "CisLink scores of this variant" (addendum 15): a variant only in credible sets of more than 1,000
// variants says it is not scored and why; a gene-desert variant keeps the "no protein-coding gene within 1 Mb" message;
// a candidate allele of a PICS lead whose allele the GWAS Catalog does not resolve shows its scores and the allele note.
import { chromium } from "playwright";
const U = process.argv[2] || "http://localhost:5632";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; if (!c) console.log("FAIL " + n + (x ? " | " + x : "")); };
const CASES = [
  { id: "1-10000404-C-T", what: "large set", expect: "Not scored by CisLink: this variant belongs only to credible sets with more than 1,000 variants", table: false },
  { id: "4-126499625-C-T", what: "gene desert", expect: "No protein-coding gene has a transcription start site within 1 Mb", table: false },
  { id: "8-129737129-T-C", what: "unresolved allele", expect: "The GWAS Catalog does not resolve this lead variant's allele", table: true },
];
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 1000 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
for (const c of CASES) {
  await p.goto(`${U}/variants/${c.id}?celltype=Osteoblast`, { waitUntil: "domcontentloaded", timeout: 90000 });
  await p.waitForFunction(() => document.body.innerText.includes("CisLink scores of this variant") || document.body.innerText.includes("not found"), null, { timeout: 90000 }).catch(() => {});
  const sec = p.locator(".variant-cislink");
  const text = (await sec.count()) ? (await sec.first().innerText()).replace(/\s+/g, " ") : "";
  ok(`${c.what} (${c.id}): note`, text.includes(c.expect), text.slice(0, 200));
  ok(`${c.what} (${c.id}): score table ${c.table ? "shown" : "absent"}`, ((await sec.locator("table").count()) > 0) === c.table);
}
ok("no page errors", errs.length === 0, errs.join("; "));
await b.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
