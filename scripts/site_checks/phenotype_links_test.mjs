// usage: node scripts/site_checks/phenotype_links_test.mjs [site URL] [API URL]   (needs playwright)
// Phenotype pages link to the Musculoskeletal Knowledge Portal only when the phenotype has an MSK-KP identifier (Tier 1,
// fracture, grip strength); no link anywhere carries "undefined". The gene route sends only the GWAS Catalog fields the
// gene page shows.
import { chromium } from "playwright";
const U = process.argv[2] || "http://localhost:5632", API = process.argv[3] || "http://localhost:5631";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; if (!c) console.log("FAIL " + n + (x ? " | " + x : "")); };
const phen = await (await fetch(`${API}/phenotypes`)).json();
const withId = phen.filter((p) => p.mskkp_phenotype).slice(0, 3), without = phen.filter((p) => !p.mskkp_phenotype && p.tier === 2).slice(0, 3);
ok("test has phenotypes with and without an MSK-KP id", withId.length > 0 && without.length > 0, `${withId.length}/${without.length}`);
const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
for (const ph of [...withId, ...without]) {
  await p.goto(`${U}/phenotypes/${ph.phenotype_id}`, { waitUntil: "domcontentloaded", timeout: 90000 });
  await p.waitForSelector(".phenotype-note", { timeout: 90000 });
  const links = await p.locator('a[href*="msk.hugeamp.org"]').evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  if (ph.mskkp_phenotype) ok(`${ph.phenotype_id} (tier ${ph.tier}): MSK-KP link`, links.length === 1 && links[0].endsWith(`phenotype=${encodeURIComponent(ph.mskkp_phenotype)}`), links.join(" "));
  else ok(`${ph.phenotype_id} (tier ${ph.tier}): no MSK-KP link`, links.length === 0, links.join(" "));
  const bad = await p.locator("a[href]").evaluateAll((as) => as.map((a) => a.getAttribute("href")).filter((h) => /undefined|null/.test(h)));
  ok(`${ph.phenotype_id}: no link with undefined`, bad.length === 0, bad.join(" "));
}
const ALLOWED = new Set(["_id", "Disease_trait", "OR-Beta", "Pubmed", "P-value", "Reported_gene", "RSID", "STUDY_ACCESSION"]);
for (const g of ["DKK1", "LRP5"]) {
  const r = await fetch(`${API}/genes/${g}?celltype=Osteoblast`);
  if (r.status !== 200) { ok(`gene ${g} route`, false, `${r.status}`); continue; }
  const d = await r.json();
  const extra = [...new Set((d.diseases || []).flatMap((x) => Object.keys(x)))].filter((k) => !ALLOWED.has(k));
  ok(`gene ${g}: GWAS Catalog rows carry only the shown fields (${(d.diseases || []).length} rows)`, extra.length === 0, extra.join(", "));
}
ok("no page errors", errs.length === 0, errs.join("; "));
await b.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
