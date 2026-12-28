// Tests of the public /v1 API against a running backend with the atlas data (local test database).
// usage: API=http://localhost:5555 node --test test/v1.test.mjs
// The checks compare /v1 with the website's own routes, so they hold for any data load that has these examples.
import test from "node:test";
import assert from "node:assert/strict";

const API = process.env.API || "http://localhost:5555";
const CELLS = ["hMSC", "Osteoblast", "Osteocyte", "Myoblast", "Myotube"];
const get = async (path, headers = {}) => {
  const r = await fetch(API + path, { headers });
  const text = await r.text();
  let body;
  try { body = JSON.parse(text); } catch { body = text; }
  return { status: r.status, body, headers: r.headers };
};
const isPage = (b, limit, offset = 0) => {
  assert.equal(typeof b.total, "number");
  assert.equal(b.limit, limit);
  assert.equal(b.offset, offset);
  assert.ok(Array.isArray(b.data));
  assert.ok(b.data.length <= limit);
};

// /v1 adds `region` and `region_build` to loci and credible sets (API changelog 2026-12-17 and 2026-12-18: the GRCh38
// locus span chrN:start-end, build "GRCh38"); the website's routes do not carry them. These fields are part of the
// documented /v1 contract, so the expected answer is the site's data with them added, not /v1 without them.
const asV1Locus = (l) => {
  const region = `${String(l.chrom).startsWith("chr") ? l.chrom : `chr${l.chrom}`}:${l.start}-${l.end}`;
  return { ...l, region, region_build: "GRCh38",
    ...(l.credible_sets ? { credible_sets: l.credible_sets.map((s) => ({ ...s, region, region_build: "GRCh38" })) } : {}) };
};

test("version and cells", async () => {
  const v = await get("/v1/version");
  assert.equal(v.status, 200);
  assert.equal(v.body.api, "1.0.0");
  assert.equal(v.body.genome, "GRCh38");
  assert.deepEqual(v.body.cells, CELLS);
  const c = await get("/v1/cells");
  assert.deepEqual(c.body.data.map((x) => x.cell), CELLS);
});

test("CORS is open and rate-limit headers are set", async () => {
  const r = await get("/v1/cells", { Origin: "https://example.org" });
  assert.equal(r.headers.get("access-control-allow-origin"), "*");
  assert.ok(Number(r.headers.get("x-ratelimit-limit")) > 0);
});

test("phenotypes: list with pagination equals the site's list", async () => {
  const site = await get("/phenotypes");
  const all = await get("/v1/phenotypes?limit=1000");
  assert.equal(all.body.total, site.body.length);
  assert.deepEqual(all.body.data, site.body);
  const p = await get("/v1/phenotypes?limit=2&offset=1");
  isPage(p.body, 2, 1);
  assert.deepEqual(p.body.data, site.body.slice(1, 3));
});

test("phenotypes/{id} equals the site's phenotype page data", async () => {
  const site = await get("/phenotypes/eBMD");
  const v1 = await get("/v1/phenotypes/eBMD");
  assert.equal(v1.status, 200);
  const sorted = (b) => ({ ...b, loci: b.loci.map((l) => asV1Locus({ ...l, candidate_genes: [...l.candidate_genes].sort() })) });
  assert.deepEqual(v1.body, sorted(site.body));
  assert.deepEqual(v1.body.loci[0].candidate_genes, [...v1.body.loci[0].candidate_genes].sort());
  assert.equal((await get("/v1/phenotypes/NOPE")).status, 404);
});

test("loci: locus, assoc and genes", async () => {
  const site = await get("/phenotypes/loci/eBMD_L0356");
  const v1 = await get("/v1/loci/eBMD_L0356");
  assert.equal(v1.status, 200);
  assert.deepEqual(v1.body.locus, asV1Locus(site.body.locus));
  assert.deepEqual(v1.body.variants, site.body.variants);
  assert.equal(v1.body.n_candidate_gene_rows, site.body.genes.length);
  const assoc = await get("/v1/loci/eBMD_L0356/assoc");
  assert.deepEqual(assoc.body, (await get("/phenotypes/loci/eBMD_L0356/assoc")).body);
  const genes = await get("/v1/loci/eBMD_L0356/genes?limit=1000");
  assert.deepEqual(genes.body.data, site.body.genes);
  const ob = await get("/v1/loci/eBMD_L0356/genes?cell=Osteoblast&limit=1000");
  assert.deepEqual(ob.body.data, site.body.genes.filter((g) => g.cell === "osteoblast"));
  assert.equal((await get("/v1/loci/eBMD_L0356/genes?cell=bone")).status, 400);
  assert.equal((await get("/v1/loci/NOPE")).status, 404);
});

test("genes: record, elements, expression; symbol and Ensembl ID give the same answer", async () => {
  const g = await get("/v1/genes/LRP5");
  assert.equal(g.status, 200);
  assert.equal(g.body.gene.Gene_Name, "LRP5");
  assert.ok(Array.isArray(g.body.coding_variants));
  assert.ok(Array.isArray(g.body.candidate_loci.rows));
  const ens = await get("/v1/genes/ENSG00000162337/expression");
  const sym = await get("/v1/genes/LRP5/expression");
  assert.deepEqual(ens.body, sym.body);
  const site = await get("/genes/LRP5/expression");
  assert.deepEqual(sym.body.tpm, site.body.tpm);
  assert.deepEqual(sym.body.percentile, site.body.percentile);
  for (const cell of CELLS) {
    const s = await get(`/genes/LRP5/elements?celltype=${cell}`);
    const v = await get(`/v1/genes/LRP5/elements?cell=${cell}&limit=1000`);
    assert.equal(v.status, 200);
    assert.deepEqual(v.body.data, s.body.elements, cell);
    assert.deepEqual(v.body.counts, s.body.counts, cell);
  }
  const page = await get("/v1/genes/LRP5/elements?cell=Osteoblast&limit=3&offset=2");
  isPage(page.body, 3, 2);
  assert.equal((await get("/v1/genes/LRP5/elements")).status, 400);
  const bad = await get("/v1/genes/LRP5/elements?cell=Bone");
  assert.equal(bad.status, 400);
  assert.deepEqual(bad.body.error.allowed, CELLS);
  assert.equal((await get("/v1/genes/NOTAGENE1")).status, 404);
});

test("variants: same answer as the variant page, without the genome-view fields", async () => {
  const s = await get("/variants/rs2298684?celltype=Myoblast");
  const v = await get("/v1/variants/rs2298684?cell=Myoblast");
  assert.equal(v.status, 200);
  assert.deepEqual(v.body.genes, s.body.genes);
  assert.deepEqual(v.body.variant, s.body.variant);
  assert.deepEqual(v.body.credibleSets, s.body.credibleSets);
  assert.equal(v.body.igv, undefined);
  assert.equal((await get("/v1/variants/rs2298684")).status, 400);
  assert.equal((await get("/v1/variants/rs1?cell=Myoblast")).status, 404);
});

test("regions: elements, interactions, loops agree with the gene and variant views", async () => {
  const r = "chr11:68300000-68500000";
  const el = await get(`/v1/regions/${r}/elements?cell=Osteoblast&limit=1000`);
  assert.equal(el.status, 200);
  assert.ok(el.body.total > 0);
  for (const e of el.body.data) assert.ok(e.el_end > 68299999 && e.el_start < 68500000);
  // every LRP5 element pair in the window appears in the region answer
  const lrp5 = (await get("/genes/LRP5/elements?celltype=Osteoblast")).body.elements.filter((e) => e.el_end > 68299999 && e.el_start < 68500000);
  const key = (e) => `${e.el_start}:${e.el_end}:${e.class}`;
  const regionLrp5 = new Set(el.body.data.filter((e) => e.gene === "LRP5").map(key));
  for (const e of lrp5) assert.ok(regionLrp5.has(key(e)), key(e));
  const ia = await get(`/v1/regions/${r}/interactions?cell=Osteoblast&limit=1000`);
  assert.ok(ia.body.total > 0);
  for (const c of ia.body.data) assert.ok(c.bin_start + 5000 > 68299999 && c.bin_start < 68500000);
  const lp = await get(`/v1/regions/${r}/loops?cell=Osteoblast`);
  assert.ok(lp.body.total > 0);
  const pg = await get(`/v1/regions/${r}/elements?cell=Osteoblast&limit=5&offset=5`);
  isPage(pg.body, 5, 5);
  assert.deepEqual(pg.body.data, el.body.data.slice(5, 10));
});

test("regions: variants (final annotation) or 503 before it is loaded", async () => {
  const v = await get("/v1/regions/chr21:37072700-37072900/variants?limit=1000");
  if (v.status === 503) return;
  assert.equal(v.status, 200);
  assert.ok(v.body.data.some((x) => x.variantID === "21-37072795-G-A"));
  for (const x of v.body.data) assert.ok(x.pos >= 37072700 && x.pos <= 37072900);
  assert.equal((await get("/v1/regions/chr21:1-200000/variants")).status, 400);
});

test("parameter errors", async () => {
  assert.equal((await get("/v1/regions/chr11:68300000/elements?cell=Osteoblast")).status, 400);
  assert.equal((await get("/v1/regions/chr11:1-3000000/elements?cell=Osteoblast")).status, 400);
  assert.equal((await get("/v1/regions/chr11:500-100/loops?cell=Osteoblast")).status, 400);
  assert.equal((await get("/v1/phenotypes?limit=1001")).status, 400);
  assert.equal((await get("/v1/phenotypes?offset=-1")).status, 400);
  assert.equal((await get("/v1/nope")).status, 404);
});

test("the site's own routes are unchanged (still answer without /v1)", async () => {
  assert.equal((await get("/phenotypes")).status, 200);
  assert.equal((await get("/genes/LRP5/elements?celltype=Osteoblast")).status, 200);
  assert.equal((await get("/variants/rs2298684?celltype=Myoblast")).status, 200);
});
