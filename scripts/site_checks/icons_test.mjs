// usage: node scripts/site_checks/icons_test.mjs [site URL]   (needs playwright)
// site icons: each <link rel=icon|apple-touch-icon> resolves, is image/png of the declared size; header logo still loads; no page errors
import { chromium } from "playwright";
const U = process.argv[2] || "http://localhost:5632";
let pass = 0, fail = 0; const ok = (n, c, x = "") => { c ? pass++ : fail++; if (!c) console.log("FAIL " + n + (x ? " | " + x : "")); };
const b = await chromium.launch(); const p = await b.newPage(); const errs = []; p.on("pageerror", (e) => errs.push(e.message));
await p.goto(U + "/", { waitUntil: "networkidle" });
const links = await p.locator('link[rel="icon"], link[rel="apple-touch-icon"]').evaluateAll((ls) => ls.map((l) => ({ rel: l.rel, type: l.type, sizes: l.getAttribute("sizes"), href: l.href })));
ok("three icon links", links.length === 3, JSON.stringify(links));
for (const l of links) {
  const r = await fetch(l.href); const buf = Buffer.from(await r.arrayBuffer());
  const w = buf.readUInt32BE(16), h = buf.readUInt32BE(20);
  ok(`${l.href}: 200 image/png`, r.status === 200 && /image\/png/.test(r.headers.get("content-type") || ""), `${r.status} ${r.headers.get("content-type")}`);
  ok(`${l.href}: PNG of ${l.sizes}`, buf.slice(1, 4).toString() === "PNG" && `${w}x${h}` === l.sizes, `${w}x${h}`);
  ok(`${l.href}: type attribute`, l.rel === "apple-touch-icon" || l.type === "image/png", l.type);
}
const logo = await p.locator('img[src="/dnalogo.png"]').evaluate((i) => i.complete && i.naturalWidth > 0).catch(() => false);
ok("header logo dnalogo.png loads", logo);
ok("no page errors", errs.length === 0, errs.join("; "));
await b.close(); console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
