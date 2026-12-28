// usage: node scripts/site_checks/imputed_label_test.mjs [site URL] [API URL] [gene] [variant] [locus]   (needs playwright)
// ChromImpute tracks are labelled "imputed", not "predicted" (user decision 2026-12-28), in IGV track names, the
// variant page's chromatin-state label, the ◇ marker text and the About page; observed tracks are "observed". CisLink
// keeps "predicted" for its links ("CisLink-predicted links"), and release file names (.predicted.ChromImpute...) are
// unchanged, so this checks labels only.
import { chromium } from "playwright";
const U = process.argv[2] || "http://localhost:5632", API = process.argv[3] || "http://localhost:5631";
const GENE = process.argv[4] || "DKK1", VAR = process.argv[5] || "rs2298684", LOCUS = process.argv[6] || "eBMD_L0046";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; if (!c) console.log("FAIL " + n + (x ? " | " + x : "")); };
// "predicted" as a track or marks label; "CisLink-predicted", "predicted link(s)" and file names are allowed
const OLD = /\((?:observed; )?predicted\)|predicted marks|predicted \(ChromImpute\)|Measured by ENCODE/;

const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 1000 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
const names = async () => (await p.locator(".igv-track-label, .igv-track-name, .igv-track-name-container").allInnerTexts().catch(() => []))
  .map((n) => n.trim()).filter(Boolean);
for (const cell of ["hMSC", "Osteocyte"]) {
  for (const path of [`/genes/${GENE}?celltype=${cell}`, `/variants/${VAR}?celltype=${cell}`, `/loci/${LOCUS}?celltype=${cell}`]) {
    await p.goto(U + path, { waitUntil: "networkidle", timeout: 120000 }).catch(() => {});
    if (path.startsWith("/variants")) await p.waitForSelector(".variant-links", { timeout: 60000 }).catch(() => {});
    await p.waitForTimeout(3000);
    const t = await p.innerText("body"), n = await names();
    ok(`${path}: no old label in the text`, !OLD.test(t), (t.match(OLD) || [])[0]);
    ok(`${path}: no old label in IGV track names`, !n.some((x) => OLD.test(x)), n.filter((x) => OLD.test(x)).join(" || "));
    if (!path.startsWith("/loci")) {
      const label = cell === "hMSC" ? "hMSC" : "Osteocyte-lineage";
      ok(`${path}: IGV names include '${label} chromatin states (imputed)'`, n.includes(`${label} chromatin states (imputed)`), n.join(" || "));
      if (cell === "hMSC") ok(`${path}: IGV names include 'hMSC H3K27ac (imputed)'`, n.includes("hMSC H3K27ac (imputed)"), n.join(" || "));
      else ok(`${path}: IGV names include 'Osteocyte-lineage H3K27ac (observed)'`, n.includes("Osteocyte-lineage H3K27ac (observed)"), n.join(" || "));
    }
    if (path.startsWith("/variants")) {
      const lab = cell === "hMSC" ? "hMSC chromatin state (imputed):" : "Osteocyte-lineage chromatin state (imputed):";
      ok(`${path}: '${lab}'`, t.includes(lab));
    }
    if (cell === "Osteocyte" && path.startsWith("/variants")) ok(`${path}: ◇ depends on imputed marks`, t.includes("◇ depends on imputed marks"));
    if (cell === "Osteocyte" && path.startsWith("/variants")) ok(`${path}: CisLink columns 'Extended (imputed marks)' / 'Extended (osteoblast's observed marks)'`,
      t.includes("Extended (imputed marks)") && t.includes("Extended (osteoblast's observed marks)"));
  }
}
await p.goto(U + "/about", { waitUntil: "networkidle", timeout: 120000 }).catch(() => {}); await p.waitForTimeout(2000);
await p.locator("details").evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
const a = await p.innerText("body");
ok("About: no old label", !OLD.test(a), (a.match(OLD) || [])[0]);
for (const k of ["Track names say whether a track is observed or imputed", "Chromatin states (imputed)", "“hMSC H3K27ac (imputed)”",
  "CisLink-predicted link"]) ok(`About says: ${k}`, a.includes(k));
// Downloads page: the file descriptions (from the release build) say imputed; the file names keep "predicted"
await p.goto(U + "/downloads", { waitUntil: "networkidle", timeout: 120000 }).catch(() => {}); await p.waitForTimeout(2000);
await p.locator("details").evaluateAll((ds) => ds.forEach((d) => { d.open = true; }));
const d = await p.innerText("body");
ok("Downloads: no old label", !OLD.test(d), (d.match(OLD) || [])[0]);
for (const k of ["imputed (ChromImpute)", "Osteocyte-lineage chromatin states (imputed)", "human_osteocyte_H3K27ac.predicted.ChromImpute.hg38.bigWig",
  "Model card of the imputed osteocyte-lineage tracks"]) ok(`Downloads says: ${k}`, d.includes(k));
// /v1/cells: the note wording changed, the fields did not
const c = await (await fetch(`${API}/v1/cells`)).json();
const oc = c.data.find((x) => x.cell === "Osteocyte");
ok("/v1/cells Osteocyte note says imputed", /partly imputed \(ChromImpute\)/.test(oc.note), oc.note);
ok("/v1/cells fields unchanged", JSON.stringify(Object.keys(oc)) === JSON.stringify(["cell", "name", "note"]), Object.keys(oc).join(","));
ok("no page errors", errs.length === 0, errs.slice(0, 3).join(" | "));
console.log(`${pass} passed, ${fail} failed`);
await b.close();
process.exit(fail ? 1 : 0);
