// usage: node scripts/site_checks/osteocyte_label_test.mjs [site URL] [API URL] [gene] [variant] [locus]   (needs playwright)
// "Osteocyte-lineage" as the display name of the Osteocyte cell type (user decision 2026-12-21): no visible bare
// "Osteocyte"/"OC" on the main pages (release file paths and the identifier note are allowed), in dropdown options and
// IGV track names; the identifier still works (celltype=Osteocyte) and Osteocyte-lineage / OCL are accepted as aliases
// on the site's routes and on /v1, with the same answers; an unknown cell type is still refused.
import { chromium } from "playwright";
const U = process.argv[2] || "http://localhost:5632", API = process.argv[3] || "http://localhost:5631";
const GENE = process.argv[4] || "DKK1", VAR = process.argv[5] || "rs1159798", LOCUS = process.argv[6] || "eBMD_L0046";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; if (!c) console.log("FAIL " + n + (x ? " | " + x : "")); };
// a bare label: not part of a file path or name, not "Osteocyte-lineage", not the identifier note "Osteocyte = ..."
const BARE = /(?<![\w/.-])(Osteocyte|OC)(?![\w/.-]| = )/g;
const allowed = (ctx) => /mature osteocyte markers/.test(ctx);

const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 1000 } });
const errs = []; p.on("pageerror", (e) => errs.push(e.message));
// the API page documents parameter values, where the identifier Osteocyte is the value to use; checked separately
const pages = ["/", "/phenotypes", "/about", "/downloads",
  `/genes/${GENE}?celltype=Osteocyte`, `/variants/${VAR}?celltype=Osteocyte`, `/loci/${LOCUS}?celltype=Osteocyte`];
for (const path of pages) {
  await p.goto(U + path, { waitUntil: "networkidle", timeout: 120000 }).catch(() => {});
  await p.waitForTimeout(2500);
  const t = await p.innerText("body");
  const hits = [...t.matchAll(BARE)].map((m) => t.slice(Math.max(0, m.index - 40), m.index + 30).replace(/\s+/g, " ")).filter((c) => !allowed(c));
  ok(`${path}: no bare Osteocyte/OC in the text`, hits.length === 0, hits.slice(0, 3).join(" || "));
  const opts = (await p.locator("option").allInnerTexts()).filter((o) => /^(Osteocyte|OC)$/.test(o.trim()));
  ok(`${path}: dropdown options`, opts.length === 0, opts.join(", "));
  const igv = (await p.locator(".igv-track-label, .igv-track-name, .igv-track-name-container").allInnerTexts().catch(() => [])).filter((n) => /(?<![\w/.-])Osteocyte(?!-lineage)/.test(n));
  ok(`${path}: IGV track names`, igv.length === 0, igv.slice(0, 3).join(" || "));
}
await p.goto(U + "/api", { waitUntil: "networkidle", timeout: 120000 }).catch(() => {}); await p.waitForTimeout(2000);
ok("API page names the display name and the aliases", (await p.innerText("body")).includes("Osteocyte (osteocyte-lineage cells"));
// home dropdown: the option reads Osteocyte-lineage and keeps the identifier as its value
await p.goto(U + "/", { waitUntil: "networkidle" });
const opt = await p.locator('option[value="Osteocyte"]').first().innerText().catch(() => "");
ok("home option text Osteocyte-lineage, value Osteocyte", opt.trim() === "Osteocyte-lineage", opt);
// aliases on the site's routes and on /v1
const body = async (url) => { const r = await fetch(url); return [r.status, await r.text()]; };
const [s0, g0] = await body(`${API}/genes/${GENE}?celltype=Osteocyte`);
for (const alias of ["Osteocyte-lineage", "OCL", "ocl"]) {
  const [s, g] = await body(`${API}/genes/${GENE}?celltype=${encodeURIComponent(alias)}`);
  ok(`site route alias ${alias}`, s === 200 && s0 === 200 && g === g0, `${s}`);
  const [v0s, v0] = await body(`${API}/v1/genes/${GENE}/elements?cell=Osteocyte&limit=5`);
  const [vs, v] = await body(`${API}/v1/genes/${GENE}/elements?cell=${encodeURIComponent(alias)}&limit=5`);
  ok(`/v1 alias ${alias}`, vs === 200 && v0s === 200 && v === v0, `${vs}`);
}
const [sb] = await body(`${API}/genes/${GENE}?celltype=Bone`); ok("unknown celltype refused", sb === 400, `${sb}`);
const [vb] = await body(`${API}/v1/genes/${GENE}/elements?cell=Bone`); ok("/v1 unknown cell refused", vb === 400, `${vb}`);
// pages reached with an alias in the URL: the cell-type selector shows the osteocyte-lineage cells and the page
// fetched its data for them (the elements table of the gene page; the linked-genes table of the variant page)
for (const alias of ["Osteocyte-lineage", "OCL"]) {
  await p.goto(`${U}/genes/${GENE}?celltype=${encodeURIComponent(alias)}`, { waitUntil: "networkidle", timeout: 120000 }).catch(() => {});
  await p.waitForTimeout(2500);
  const sel = await p.locator("select").first().inputValue().catch(() => "");
  const t = await p.innerText("body");
  ok(`gene page with celltype=${alias}`, sel === "Osteocyte" && !/Unknown celltype|Server error/i.test(t), `selector ${sel}`);
  await p.goto(`${U}/variants/${VAR}?celltype=${encodeURIComponent(alias)}`, { waitUntil: "networkidle", timeout: 120000 }).catch(() => {});
  await p.waitForTimeout(2500);
  const vsel = await p.locator("select").first().inputValue().catch(() => "");
  ok(`variant page with celltype=${alias}`, vsel === "Osteocyte" && !/Unknown celltype|Server error/i.test(await p.innerText("body")), `selector ${vsel}`);
}
ok("no page errors", errs.length === 0, errs.slice(0, 3).join("; "));
await b.close();
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
