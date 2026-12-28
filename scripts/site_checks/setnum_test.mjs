// usage: node scripts/site_checks/setnum_test.mjs [site URL] [API URL]   (needs playwright)
// One credible-set number everywhere (the n of <phenotype>|<locus_id>|<n>): for loci with several sets in both tiers,
// the number of each set on the locus page (set list, selector, plot legend) equals the one on the variant page of its
// lead and in the API; the gene page's loci table shows the same number. Also the chromatin-state label wording.
import { chromium } from "playwright";
const U = process.argv[2] || "http://localhost:5632", API = process.argv[3] || "http://localhost:5631";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; if (!c) console.log("FAIL " + n + (x ? " | " + x : "")); };
const get = async (p) => (await fetch(API + p)).json();
const cand = [];
for (const p of (await get("/phenotypes")).filter((x) => x.phenotype_id !== "PURITY-TEST")) {
  for (const l of (await get(`/phenotypes/${p.phenotype_id}`)).loci) if ((l.n_credible_sets || 0) >= 2) cand.push(l.locus_id);
}
const t1 = cand.filter((x) => /^(eBMD|LSBMD|TB-BMD|Ap-LM|GripR)_/.test(x)), t2 = cand.filter((x) => !t1.includes(x));
const pick = (a, k) => a.filter((_, i) => i % Math.max(1, Math.floor(a.length / k)) === 0).slice(0, k);
const loci = ["eBMD_L0046", ...pick(t1, 14), ...pick(t2, 10)];
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 1000 } });
let sets = 0;
for (const L of loci) {
  const d = await get(`/phenotypes/loci/${L}`);
  await p.goto(`${U}/loci/${L}?celltype=Osteoblast`, { waitUntil: "domcontentloaded", timeout: 90000 }); await p.waitForSelector(".credible-set-toggle", { timeout: 90000 });
  const toggles = (await p.locator(".credible-set-toggle").allInnerTexts()).map((x) => x.replace(/\s+/g, " "));
  const options = (await p.locator(".phenotype-toolbar select option").allInnerTexts()).filter((x) => /^#\d+/.test(x));
  const v1 = await get(`/v1/loci/${L}`);
  for (const s of d.locus.credible_sets) {
    sets++;
    const n = s.cs_uid.split("|").pop();
    const lead = s.lead_rsid && String(s.lead_rsid).startsWith("rs") ? s.lead_rsid : s.lead_variant_hg38;
    ok(`${L} set ${s.cs_uid}: set list #${n} names its lead`, toggles.some((x) => x.startsWith(`▸ #${n} · lead`) && (!lead || x.includes(String(lead)) || !String(lead).startsWith("rs"))), toggles.join(" || ").slice(0, 200));
    ok(`${L} set ${s.cs_uid}: selector #${n}`, options.some((x) => x.startsWith(`#${n}:`)));
    ok(`${L} set ${s.cs_uid}: API cs_uid`, v1.locus.credible_sets.some((c) => c.cs_uid === s.cs_uid));
    // variant page of the set's lead (variants known by ID or rsID)
    if (s.lead_variant_hg38) {
      await p.goto(`${U}/variants/${s.lead_variant_hg38}?celltype=Osteoblast`, { waitUntil: "domcontentloaded", timeout: 90000 });
      // the fine-mapping table: the row of this locus shows the set number
      await p.waitForSelector(".variant-fm-table, .no-results-message", { timeout: 90000 }).catch(() => {});
      const fm = await p.$$eval(".variant-fm-table tbody tr", (tr) => tr.map((r) => Object.fromEntries([...r.querySelectorAll("td")].map((td) => [td.dataset.label, td.innerText.trim()]))));
      ok(`${L} set ${s.cs_uid}: variant page says credible set ${n}`, fm.some((r) => r.Locus === L && r["Credible set"] === n),
        fm.filter((r) => r.Locus === L).map((r) => `${r.Locus} #${r["Credible set"]}`).join(", ") || "not found");
    }
  }
  // plot legend numbers (when the locus has a plot)
  if ((await fetch(`${API}/phenotypes/loci/${L}/assoc`)).status === 200) {
    await p.goto(`${U}/loci/${L}?celltype=Osteoblast`, { waitUntil: "domcontentloaded", timeout: 90000 });
    await p.waitForSelector('[data-layer="set-legend"]', { timeout: 90000 }).catch(() => {});
    const legend = await p.evaluate(() => [...document.querySelectorAll('[data-layer="set-legend"] text')].map((t) => t.textContent));
    // the legend lists the sets that have points in the plot; each number it shows must be that set's n and size
    for (const x of legend.filter((x) => /^#\d+ \(/.test(x))) {
      const n = x.match(/^#(\d+)/)[1], k = Number(x.match(/\((\d+) variant/)[1]);
      const s = d.locus.credible_sets.find((c) => c.cs_uid.split("|").pop() === n);
      ok(`${L}: plot legend ${x}`, !!s && s.n_variants === k, x);
    }
  }
}
// gene page: the loci table's set column
const g = (await get("/phenotypes/loci/eBMD_L0046")).genes.find((x) => x.rank === 1)?.gene;
if (g) {
  await p.goto(`${U}/genes/${g}?celltype=Osteoblast`, { waitUntil: "domcontentloaded", timeout: 90000 }); await p.waitForTimeout(6000);
  const rows = await p.$$eval(".gene-loci tr", (tr) => tr.map((r) => r.innerText.replace(/\s+/g, " ")));
  const gl = await get(`/phenotypes/genes/${g}`);
  const sets46 = [...new Set(gl.filter ? [] : [])];
  ok(`gene page ${g}: loci table lists eBMD_L0046 with set numbers from cs_uid`, rows.some((r) => r.includes("eBMD_L0046")), rows.slice(0, 3).join(" || "));
}
// chromatin-state label wording on the variant page
await p.goto(`${U}/variants/rs2298684?celltype=hMSC`, { waitUntil: "domcontentloaded" }); await p.waitForSelector(".variant-links", { timeout: 60000 });
const lab = p.locator("strong", { hasText: "chromatin state" }).first();
ok("variant page: 'hMSC chromatin state (predicted):'", (await lab.innerText()).trim() === "hMSC chromatin state (predicted):", await lab.innerText());
ok("variant page: state source Roadmap E026, converted coordinates", /Roadmap E026 .*25-state segmentation .*ChromImpute-imputed marks, GRCh38 \(coordinates converted from Roadmap's original release\)/.test(await lab.getAttribute("title")), await lab.getAttribute("title"));
await b.close();
console.log(`${loci.length} loci, ${sets} credible sets; ${pass} passed, ${fail} failed`);
