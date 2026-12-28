// usage: node scripts/site_checks/default_cell_test.mjs [site URL] [API URL]   (needs playwright)
// The cell type a locus page opens in (user decision 2026-12-28): Myotube for muscle phenotypes (categories "Muscle
// mass and strength" and "Muscle"), Osteoblast for all others; celltype= in the URL still overrides. The API's
// default_cell follows the category for every phenotype, the locus page shows the note, the About page the rule.
import { chromium } from "playwright";
const U = process.argv[2] || "http://localhost:5632", API = process.argv[3] || "http://localhost:5631";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; if (!c) console.log("FAIL " + n + (x ? " | " + x : "")); };
const MUSCLE = ["Muscle mass and strength", "Muscle"];
const NOTE = "The page opens in Myotube for muscle phenotypes and in Osteoblast for all others; choose another cell type under “Rank in”.";
const phen = await (await fetch(`${API}/phenotypes`)).json();
for (const p of phen) ok(`${p.phenotype_id}: default_cell follows the category (${p.category})`,
  (p.default_cell ?? "") === (MUSCLE.includes(p.category) ? "myotube" : ""), String(p.default_cell));
const muscle = phen.filter((p) => MUSCLE.includes(p.category)).map((p) => p.phenotype_id);
ok("10 muscle phenotypes", muscle.length === 10, muscle.join(","));
const b = await chromium.launch(); const pg = await b.newPage({ viewport: { width: 1400, height: 1000 } });
const errs = []; pg.on("pageerror", (e) => errs.push(e.message));
const firstLocus = async (id) => (await (await fetch(`${API}/phenotypes/${encodeURIComponent(id)}`)).json()).loci[0].locus_id;
const rankIn = async (path) => {
  await pg.goto(U + path, { waitUntil: "domcontentloaded", timeout: 90000 });
  const sel = pg.locator("label", { hasText: "Rank in" }).locator("select");
  await sel.waitFor({ timeout: 60000 }); await pg.waitForTimeout(1500);
  return sel.inputValue();
};
for (const id of [...muscle, "eBMD", "LSBMD", "Fracture"]) {
  const l = await firstLocus(id), want = muscle.includes(id) ? "myotube" : "osteoblast";
  ok(`${id} (${l}) opens in ${want}`, (await rankIn(`/loci/${encodeURIComponent(l)}`)) === want);
  if (id === "EFO_0004995" || id === "eBMD") {
    ok(`${id}: celltype=hMSC overrides`, (await rankIn(`/loci/${encodeURIComponent(l)}?celltype=hMSC`)) === "hMSC");
    ok(`${id}: note next to the selector`, (await pg.innerText("body")).includes(NOTE));
  }
}
await pg.goto(U + "/about", { waitUntil: "networkidle", timeout: 120000 }).catch(() => {});
const a = (await pg.innerText("body")).replace(/\s+/g, " ");
ok("About states the rule", a.includes("Locus pages open in myotubes for muscle phenotypes (categories “Muscle mass and strength” and “Muscle”) and in osteoblasts for all other phenotypes; another cell type can be chosen on the page, and a link with celltype= opens the page in that cell type."));
ok("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
