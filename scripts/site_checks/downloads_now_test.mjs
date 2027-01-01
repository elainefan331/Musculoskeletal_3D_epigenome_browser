// usage: node scripts/site_checks/downloads_now_test.mjs [site URL]   (needs playwright)
// Downloads page before publication: only a file marked available_now (the model card of the imputed
// osteocyte-lineage tracks) is linked, at its website url, with its size and md5; every other file stays unlinked and
// "on publication". If the served manifest has no such entry yet, the page is checked with one added to it.
import { chromium } from "playwright";
const U = process.argv[2] || "http://localhost:5632";
let pass = 0, fail = 0;
const ok = (n, c, x = "") => { c ? pass++ : fail++; if (!c) console.log("FAIL " + n + (x ? " | " + x : "")); };
const REL = "tracks/osteocyte_lineage_all_marks/MODEL_CARD.md", URL_NOW = "/downloads/osteocyte_lineage_model_card.md";

const served = await (await fetch(`${U}/downloads/manifest.json`)).json();
let manifest = served, injected = false;
if (!served.files.some((f) => f.path === REL)) {
  injected = true;
  manifest = structuredClone(served);
  manifest.files.splice(manifest.files.findIndex((f) => f.category === "Osteocyte-lineage tracks"), 0, {
    path: REL, category: "Osteocyte-lineage tracks", description: "Model card of the imputed osteocyte-lineage tracks: data, method, validation, limitations and intended use",
    format: "Markdown", analysis: "A6 (model card)", licence: "CC BY 4.0", third_party: [], status: "included", size: 34567,
    md5: "0123456789abcdef0123456789abcdef", date: "2026-12-18", available_now: true, url: URL_NOW, columns: [] });
}
const card = manifest.files.find((f) => f.path === REL);
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 1000 } });
if (injected) await p.route("**/downloads/manifest.json", (r) => r.fulfill({ json: manifest }));
await p.goto(`${U}/downloads`, { waitUntil: "domcontentloaded", timeout: 90000 });
await p.waitForSelector(".downloads-section", { timeout: 90000 });
const body = (await p.innerText("body")).replace(/\s+/g, " ");
ok("still 'on publication'", body.includes("Data files will be available on publication."));
ok("note names the document available now", (await p.locator(`.downloads-unpublished a[href="${URL_NOW}"]`).count()) === 1);
const links = await p.locator(".downloads-file a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
ok("only the model card is linked", links.length === 1 && links[0] === URL_NOW, links.join(" "));
const row = p.locator("tr", { has: p.locator(`a[href="${URL_NOW}"]`) });
ok("row under Osteocyte-lineage tracks", (await p.locator(".downloads-section", { has: row }).locator("h2").innerText()) === "Osteocyte-lineage tracks");
const cells = await row.locator("td").allInnerTexts();
ok("status 'available now'", cells[5] === "available now", cells[5]);
ok("full md5 shown as text", (await row.locator(".downloads-md5-value").innerText()).replace(/\s/g, "") === card.md5);
// every file with an MD5 shows all 32 hexadecimal characters as text (not truncated, no hover needed)
const md5s = await p.locator(".downloads-md5-value").allInnerTexts();
ok(`all ${md5s.length} MD5s are full 32-hex text`, md5s.length > 0 && md5s.every((m) => /^[0-9a-f]{32}$/.test(m.replace(/\s/g, ""))),
  md5s.filter((m) => !/^[0-9a-f]{32}$/.test(m.replace(/\s/g, ""))).slice(0, 3).join(" "));
ok("every manifest MD5 is on the page", manifest.files.filter((f) => f.md5).every((f) => md5s.map((m) => m.replace(/\s/g, "")).includes(f.md5)));
// phones: no sideways page scroll, MD5 still fully visible
const m = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true });
if (injected) await m.route("**/downloads/manifest.json", (r) => r.fulfill({ json: manifest }));
await m.goto(`${U}/downloads`, { waitUntil: "domcontentloaded", timeout: 90000 });
await m.waitForSelector(".downloads-md5-value", { timeout: 90000 });
ok("mobile: no horizontal page scroll", await m.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
ok("mobile: every MD5 inside the viewport", await m.locator(".downloads-md5-value").evaluateAll((es) => es.every((e) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth + 1; })));
await m.close();
ok("size shown", cells[3].trim().length > 0);
const others = await p.locator("tbody tr").evaluateAll((rs) => rs.map((r) => r.lastElementChild.innerText));
ok("every other file on publication or pending", others.filter((s) => s !== "available now").every((s) => s === "on publication" || s === "pending"));
if (!injected) {
  const r = await fetch(`${U}${URL_NOW}`);
  const txt = await r.text();
  const crypto = await import("crypto");
  ok("served card md5 = manifest", crypto.createHash("md5").update(txt).digest("hex") === card.md5);
}
await b.close();
console.log(`${pass} passed, ${fail} failed${injected ? " (model card entry added to the manifest for the test)" : ""}`);
process.exit(fail ? 1 : 0);
