// usage: node scripts/site_checks/variant_finemapping_test.mjs [site URL] [API URL]   (needs playwright)
// Variant page, "Fine-mapping" field: one table row per credible set of the variant (Phenotype, Tier, Locus, Credible
// set, PIP, Fine-mapping, Purity), Tier 1 first and then by PIP; the rows agree with the API; phenotype and locus links;
// one set and no set; at phone width each set is a block and the page does not scroll sideways.
// With an API URL the page's requests to it are relayed with a CORS header (a local build pointed at another backend).
import { chromium } from "playwright";
const U = process.argv[2] || "http://localhost:5632", API = process.argv[3] || "";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; if (!c) console.log("FAIL " + n + (x ? " | " + x : "")); };
const api = API || "http://localhost:5631";
const CASES = [["rs7741021", 3], ["rs1021188", 1], ["rs2273061", 0]];
const b = await chromium.launch();
for (const [w, mobile] of [[1440, false], [390, true]]) {
  const p = await b.newPage({ viewport: { width: w, height: 900 }, isMobile: mobile, hasTouch: mobile });
  const errs = []; p.on("pageerror", (e) => errs.push(e.message));
  if (API) await p.route(`${API}/**`, async (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" } });
    const r = await route.fetch(); await route.fulfill({ response: r, headers: { ...r.headers(), "access-control-allow-origin": "*" } });
  });
  const phen = Object.fromEntries((await (await fetch(`${api}/phenotypes`)).json()).map((x) => [x.phenotype_id, x]));
  for (const [id, min] of CASES) {
    const d = await (await fetch(`${api}/variants/${id}?celltype=Osteoblast`)).json();
    const n = d.credibleSets.length;
    ok(`${id}: API has at least ${min} set(s)`, min === 0 ? n === 0 : n >= min, String(n));
    await p.goto(`${U}/variants/${id}?celltype=Osteoblast`, { waitUntil: "networkidle", timeout: 120000 });
    await p.waitForSelector(".variant-summary", { timeout: 90000 });
    await p.waitForTimeout(1500);
    const li = (await p.locator(".variant-summary li").first().innerText()).replace(/\s+/g, " ");
    ok(`${id} ${w}: field label`, li.startsWith("Fine-mapping:"), li.slice(0, 80));
    const rows = await p.$$eval(".variant-fm-table tbody tr", (tr) => tr.map((r) => Object.fromEntries([...r.querySelectorAll("td")].map((td) => [td.dataset.label, td.innerText.trim()]))));
    if (n === 0) {
      ok(`${id} ${w}: no table, says not in a credible set`, rows.length === 0 && li.includes("not in a credible set"), li);
      continue;
    }
    ok(`${id} ${w}: one row per set`, rows.length === n, `${rows.length} vs ${n}`);
    if (!mobile) {
      const heads = await p.$$eval(".variant-fm-table thead th", (th) => th.map((x) => x.innerText.trim()));
      ok(`${id}: headers`, ["Phenotype", "Tier", "Locus", "Credible set", "PIP", "Fine-mapping", "Purity"].every((h) => heads.includes(h)), heads.join("|"));
    }
    // order: Tier 1 first, then PIP descending
    const tiers = rows.map((r) => Number(r.Tier)), pips = rows.map((r) => Number(r.PIP));
    ok(`${id} ${w}: tiers known`, tiers.every((t) => t === 1 || t === 2), tiers.join(","));
    ok(`${id} ${w}: Tier 1 first, then PIP`, rows.every((_, i) => i === 0 || tiers[i - 1] < tiers[i] || (tiers[i - 1] === tiers[i] && pips[i - 1] >= pips[i])), rows.map((r) => `${r.Tier}/${r.PIP}`).join(" "));
    // every API set appears with its locus, set number, PIP, tier and phenotype name
    for (const c of d.credibleSets) {
      const r = rows.find((x) => x.Locus === c.locus_id && x["Credible set"] === c.cs_uid.split("|").pop());
      ok(`${id} ${w}: row for ${c.cs_uid}`, !!r && r.PIP === c.pip.toFixed(2) && Number(r.Tier) === phen[c.phenotype_id].tier && r.Phenotype === phen[c.phenotype_id].name, JSON.stringify(r));
    }
    const links = await p.$$eval(".variant-fm-table a", (a) => a.map((x) => x.getAttribute("href")));
    ok(`${id} ${w}: phenotype and locus links`, d.credibleSets.every((c) => links.includes(`/phenotypes/${c.phenotype_id}`) && links.includes(`/loci/${c.locus_id}?celltype=Osteoblast`)), links.join(" "));
    if (mobile) {
      const disp = (await p.$$eval(".variant-fm-table tr", (r) => r.map((x) => getComputedStyle(x).display)))[0];
      ok(`${id} ${w}: rows are blocks on a phone`, disp === "block", disp);
    }
    const sw = await p.evaluate(() => document.documentElement.scrollWidth);
    ok(`${id} ${w}: no sideways page scroll`, sw <= w, String(sw));
  }
  ok(`no page errors (${w})`, errs.length === 0, errs.join("; "));
  await p.close();
}
await b.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
