// usage: node scripts/site_checks/tiers_about_test.mjs [site URL] [API URL]   (needs playwright)
// Phenotypes page: Tier 1 then Tier 2 sections, headings and category counts from the API, the shared tier wording.
// About page: anchors, collapsible details (closed by default, mouse and keyboard toggle, opened by their anchor),
// key sentences that must match the manuscript, and no genome build other than GRCh38 in the text.
import { chromium } from "playwright";
const U = process.argv[2] || "http://localhost:5632", API = process.argv[3] || "http://localhost:5631";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; if (!c) console.log("FAIL " + n + (x ? " | " + x : "")); };
const flat = (s) => s.replace(/\s+/g, " ");
const OTHER_BUILD = /GRCh37|hg19|hg18|\bb37\b|pos19|GRCh36/i;

const phen = await (await fetch(API + "/phenotypes")).json();
const tierN = (t) => phen.filter((p) => p.tier === t).length;
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 1000 } });

// ---- Phenotypes page
await p.goto(`${U}/phenotypes`, { waitUntil: "domcontentloaded", timeout: 90000 });
await p.waitForSelector(".phenotype-tier-h2", { timeout: 90000 });
const h2 = await p.locator(".phenotype-tier-h2").allInnerTexts();
const tiers = [...new Set(phen.map((x) => x.tier))].sort();
ok("one section per tier, Tier 1 first", h2.length === tiers.length && h2[0].startsWith("Tier 1") && (tiers.length < 2 || h2[1].startsWith("Tier 2")), h2.join(" / "));
for (const t of tiers) {
  const n = tierN(t);
  ok(`Tier ${t} heading count`, h2.some((h) => h === `Tier ${t} (${n} phenotype${n === 1 ? "" : "s"})`), h2.join(" / "));
  const sec = p.locator(`#tier-${t}`);
  ok(`Tier ${t} links`, (await sec.locator(".phenotype-list a").count()) === n);
  const cats = {}; for (const x of phen.filter((x) => x.tier === t)) cats[x.category] = (cats[x.category] || 0) + 1;
  const h3 = await sec.locator(".phenotype-h3").allInnerTexts();
  ok(`Tier ${t} categories`, h3.length === Object.keys(cats).length && Object.entries(cats).every(([c, k]) => h3.includes(`${c} (${k})`)), h3.join(" / "));
  const sorted = [...h3].sort((a, c) => a.localeCompare(c, "en", { sensitivity: "base" }));
  ok(`Tier ${t} categories alphabetical`, JSON.stringify(sorted) === JSON.stringify(h3));
  const metas = await sec.locator(".phenotype-meta").allInnerTexts();
  ok(`Tier ${t} entries all Tier ${t}`, metas.every((m) => m.startsWith(`Tier ${t} ·`)));
}
const pbody = flat(await p.innerText("body"));
ok("intro: differ in", pbody.includes(`The atlas presents ${phen.length} musculoskeletal phenotypes in two tiers that differ in how their credible sets were obtained.`));
ok("intro: no 'differ only'", !pbody.includes("differ only"));
ok("Tier 1 text", pbody.includes("published in-sample fine-mapping for heel bone mineral density (eBMD), and our own SuSiE-RSS for the others."));
ok("Tier 2 text", pbody.includes("Tier 2 credible sets are approximate and meant for exploration."));
ok("Phenotypes: no other build", !OTHER_BUILD.test(pbody), pbody.match(OTHER_BUILD)?.[0]);
ok("no filter box", (await p.locator(".phenotype-page input").count()) === 0);

// the intro link opens About at #tiers
await p.click('a[href="/about#tiers"]');
await p.waitForSelector("#tiers", { timeout: 30000 });
await p.waitForTimeout(500);
ok("link lands on /about#tiers", p.url().endsWith("/about#tiers"));
ok("#tiers in view", await p.locator("#tiers").evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= -5 && r.top < innerHeight; }));

// ---- About page
await p.goto(`${U}/about`, { waitUntil: "domcontentloaded", timeout: 90000 });
await p.waitForFunction((n) => document.body.innerText.includes(`Tier 1 (${n} phenotype`), tierN(1), { timeout: 30000 });
for (const id of ["data-sources", "tiers", "finemapping", "genes", "use", "data", "tracks", "grch38", "loci", "set-ids", "ranking", "osteocyte"])
  ok(`anchor #${id}`, (await p.locator(`#${id}`).count()) === 1);
const details = ["tracks", "grch38", "loci", "set-ids", "ranking", "osteocyte"];
for (const id of details) ok(`#${id} closed by default`, !(await p.locator(`#${id}`).evaluate((e) => e.open)));
// mouse
await p.click("#loci > summary");
ok("click opens", await p.locator("#loci").evaluate((e) => e.open));
await p.click("#loci > summary");
ok("click closes", !(await p.locator("#loci").evaluate((e) => e.open)));
// keyboard
await p.focus("#ranking > summary"); await p.keyboard.press("Enter");
ok("Enter opens", await p.locator("#ranking").evaluate((e) => e.open));
await p.keyboard.press("Space");
ok("Space closes", !(await p.locator("#ranking").evaluate((e) => e.open)));
// anchors open their block, on load and on in-page navigation
for (const id of ["osteocyte", "set-ids"]) {
  await p.goto(`${U}/about#${id}`, { waitUntil: "domcontentloaded", timeout: 90000 });
  await p.waitForFunction((id) => document.getElementById(id)?.open === true, id, { timeout: 15000 }).catch(() => {});
  ok(`/about#${id} opens it`, await p.locator(`#${id}`).evaluate((e) => e.open));
  ok(`/about#${id} in view`, await p.locator(`#${id}`).evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= -5 && r.top < innerHeight; }));
}
await p.goto(`${U}/about`, { waitUntil: "domcontentloaded", timeout: 90000 });
await p.waitForFunction((n) => document.body.innerText.includes(`Tier 1 (${n} phenotype`), tierN(1), { timeout: 30000 });
await p.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
const a = flat(await p.innerText("body"));
const KEY = [
  `The atlas presents ${phen.length} musculoskeletal phenotypes in two tiers that differ in how their credible sets were obtained.`,
  `Tier 1 (${tierN(1)} phenotypes)`, `Tier 2 (${tierN(2)} phenotypes)`,
  "it is not genetically correlated at 0.9 or more with a phenotype already included.",
  "makes up at least 90% of the sample",
  "uses the cell type's chromatin accessibility and gene expression with a Hi-C reference pooled from many tissues",
  "adds the cell type's own Hi-C map (5 kb), eleven histone marks and CTCF",
  "Base 0.230, Extended 0.269", "(★: 0.476 and 0.565)",
  "if these carry less than 80% of the set's PIP, purity is not assessable, and the set is ranked with that label.",
  "within 1 Mb of each other on a chromosome are grouped into loci of at most 3 Mb",
  "coloured by r² to the locus lead in the European 1000 Genomes panel",
  "eBMD|eBMD_L0046|2",
  "Locus identifiers have the form <phenotype>_L<number> (for example, eBMD_L0046). Within a phenotype, loci are numbered from 1 in order of chromosome, in text order (chr1, chr10, …, chr19, chr2, …, chr9, chrX), and then of GRCh38 position.",
  "the upstream release v0.2 (FinucaneLab/pops), with scores predicted leave-one-chromosome-out from gene-level statistics of MAGMA v1.09a",
  `The ${phen.filter((x) => x.ranking === "cislink").length} Tier 2 phenotypes fine-mapped with PICS have no summary statistics and so no PoPS`,
  "\"<cell type> <data> (observed|imputed)\"".replace(/"/g, "“").replace(/“$/, "”"),
  "bone-marrow-derived mesenchymal stem cells (E026)",
  "marked ◇ (“depends on imputed marks”)",
  "1,391,346,639 alleles",
  "use one genome build, GRCh38",
  "will be available on the Downloads page on publication",
  "CC BY 4.0", "under the MIT licence", "locusplot 0.4.0", "doi:10.5281/zenodo.25736020",
];
for (const k of KEY) ok(`About says: ${k.slice(0, 70)}`, a.includes(k));
ok("About: no 'differ only'", !a.includes("differ only"));
ok("About: no other build", !OTHER_BUILD.test(a), a.match(OTHER_BUILD)?.[0]);
ok("contact links to Team", (await p.locator('a[href="/team"]').count()) >= 1);
await b.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
