// usage: node scripts/site_checks/ld_label_test.mjs [site URL] [API URL]   (needs playwright)
// The r² legend of the locus plot names the locus lead (locusplot 0.4.0 ldReferenceLabel; user decision 2026-12-29):
// "locus lead (<rsID>)" on desktop, the rsID alone on narrow screens (plot under 600 px), the variant ID when the lead
// has no rsID; the legend stays inside the plot and covers no variant.
import { chromium } from "playwright";
const U = process.argv[2] || "http://localhost:5632", API = process.argv[3] || "http://localhost:5631";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; if (!c) console.log("FAIL " + n + (x ? " | " + x : "")); };
const loci = ["eBMD_L0046", "eBMD_L0356", "Ap-LM_L0001"];
// a locus whose lead has no rsID and that has a plot with r²
const PHEN = ["HP_0012317", "EFO_0005413", "EFO_0021525", "EFO_0005767", "EFO_0009460"];
let noRs = null;
for (const ph of PHEN) {
  const d = await (await fetch(`${API}/phenotypes/${ph}`)).json();
  for (const l of d.loci.filter((x) => !x.lead_rsid)) {
    const a = await fetch(`${API}/phenotypes/loci/${l.locus_id}/assoc`);
    if (a.status === 200 && (await a.json()).r2_status === "ok") { noRs = l.locus_id; break; }
  }
  if (noRs) break;
}
const b = await chromium.launch();
const errs = [];
for (const [dev, vp] of [["desktop", { width: 1400, height: 1000 }], ["mobile", { width: 390, height: 844 }]]) {
  const p = await b.newPage({ viewport: vp, isMobile: dev === "mobile", hasTouch: dev === "mobile" });
  p.on("pageerror", (e) => errs.push(e.message));
  for (const id of [...loci, ...(noRs ? [noRs] : [])]) {
    const locus = (await (await fetch(`${API}/phenotypes/loci/${id}`)).json()).locus;
    const name = locus.lead_rsid || locus.lead_variant_hg38;
    await p.goto(`${U}/loci/${id}`, { waitUntil: "networkidle", timeout: 120000 }).catch(() => {});
    const svg = p.locator(".locus-plot-container svg").first();
    await svg.waitFor({ timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(2000);
    const r = await svg.evaluate((s) => {
      const sb = s.getBoundingClientRect(), lg = s.querySelector('[data-layer="legend"]');
      if (!lg) return null;
      const q = lg.getBoundingClientRect();
      const under = [...s.querySelectorAll('[data-layer="markers"] *')].filter((m) => {
        const z = m.getBoundingClientRect();
        return z.width > 0 && z.left < q.right && z.right > q.left && z.top < q.bottom && z.bottom > q.top;
      }).length;
      return { text: [...lg.querySelectorAll("text")].map((t) => t.textContent), inside: q.left >= sb.left && q.right <= sb.right && q.top >= sb.top && q.bottom <= sb.bottom, under };
    }).catch(() => null);
    const want = dev === "desktop" ? `locus lead (${name})` : name;
    ok(`${dev} ${id}: legend names the lead "${want}"`, r && r.text.includes(want), r && r.text.join(" | "));
    ok(`${dev} ${id}: legend inside the plot`, r && r.inside);
    ok(`${dev} ${id}: legend covers no variant`, r && r.under === 0, r && r.under);
  }
  await p.close();
}
// in the data of 2026-12-29 no lead without an rsID has a plot (they are PICS or ABF-only loci), so this case is checked
// only when such a locus exists
if (!noRs) console.log("note: no locus whose lead lacks an rsID has a plot with r²; the variant-ID fallback is not exercised");
ok("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
console.log(`${pass} passed, ${fail} failed${noRs ? ` (lead without rsID: ${noRs})` : ""}`);
await b.close();
process.exit(fail ? 1 : 0);
