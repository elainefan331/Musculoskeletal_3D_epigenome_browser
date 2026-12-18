import express from "express";
import cors from "cors";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import phenotypeRouter from "./phenotypes.js";
import geneRouter from "./genes.js";
import variantRouter from "./variants.js";
import { CELLTYPES, loopsIn } from "./hic.js";
import ElementGene from "../models/elementGene.js";
import { PromoterContact } from "../models/hicTables.js";
import geneModel from "../models/gene.js";
import VariantModel, { variantShape, toApiVariant } from "../models/variant.js";

// Public, versioned, read-only API (/v1). It answers from the same route logic as the website: each endpoint calls
// the site's route in process and reshapes the answer, so /v1 and the pages always show the same values. Only the
// region queries are new. Changes that break a response go to /v2; /v1 stays as documented in
// frontend/public/api/openapi.json.

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const API_VERSION = "1.0.0";
const MAX_LIMIT = 1000;
const MAX_REGION = 2_000_000;
const MAX_VARIANT_REGION = 100_000;
const RATE_LIMIT = Number(process.env.V1_RATE_LIMIT || 120); // requests per minute and client address

const router = express.Router();

router.use(cors({ origin: "*", methods: ["GET", "HEAD", "OPTIONS"] }));

// A fixed one-minute window per client address. Behind the reverse proxy the client address is the first entry of
// X-Forwarded-For (or X-Real-IP) when the request comes from the proxy itself.
const hits = new Map();
const clientAddress = (req) => {
  const direct = req.socket?.remoteAddress || "";
  const fromProxy = direct === "127.0.0.1" || direct === "::1" || direct === "::ffff:127.0.0.1";
  const forwarded = fromProxy && (req.headers["x-forwarded-for"] || req.headers["x-real-ip"]);
  return forwarded ? String(forwarded).split(",")[0].trim() : direct;
};
router.use((req, res, next) => {
  const now = Date.now();
  const window = Math.floor(now / 60000);
  const key = clientAddress(req);
  const h = hits.get(key);
  const count = h && h.window === window ? h.count + 1 : 1;
  hits.set(key, { window, count });
  if (hits.size > 50000) {
    for (const [k, v] of hits) if (v.window !== window) hits.delete(k);
  }
  res.set("X-RateLimit-Limit", String(RATE_LIMIT));
  res.set("X-RateLimit-Remaining", String(Math.max(0, RATE_LIMIT - count)));
  if (count > RATE_LIMIT) {
    res.set("Retry-After", String(60 - Math.floor((now % 60000) / 1000)));
    return error(res, 429, "Too many requests; for bulk access see the download page (/downloads)");
  }
  next();
});

const error = (res, status, message, extra = {}) => res.status(status).json({ error: { status, message, ...extra } });

// cell type: required where the data depend on it; one of CELLTYPES
const cellParam = (req, res, required = true) => {
  const cell = req.query.cell;
  if (cell === undefined || cell === "") {
    if (required) error(res, 400, "Missing parameter cell", { allowed: CELLTYPES });
    return required ? null : undefined;
  }
  if (!CELLTYPES.includes(cell)) {
    error(res, 400, `Unknown cell '${cell}'`, { allowed: CELLTYPES });
    return null;
  }
  return cell;
};

// limit / offset for list endpoints
const pageParams = (req, res) => {
  const limit = req.query.limit === undefined ? 100 : Number(req.query.limit);
  const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) {
    error(res, 400, `limit must be an integer from 1 to ${MAX_LIMIT}`);
    return null;
  }
  if (!Number.isInteger(offset) || offset < 0) {
    error(res, 400, "offset must be a non-negative integer");
    return null;
  }
  return { limit, offset };
};
const page = (items, { limit, offset }) => ({ total: items.length, limit, offset, data: items.slice(offset, offset + limit) });

// Call a route of the website in process and return { status, body }. The fake response collects what the route
// sends; text bodies (the site's plain error messages) are returned as { message }.
const callRoute = (siteRouter, url, query = {}) =>
  new Promise((resolve, reject) => {
    const req = { method: "GET", url, originalUrl: url, path: url, query, params: {}, headers: {}, get: () => undefined };
    const res = {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      set() { return this; },
      setHeader() {},
      json(body) { resolve({ status: this.statusCode, body }); },
      send(body) { resolve({ status: this.statusCode, body: typeof body === "string" ? { message: body } : body }); },
      end() { resolve({ status: this.statusCode, body: null }); },
    };
    siteRouter.handle(req, res, (err) => (err ? reject(err) : resolve({ status: 404, body: { message: "Not found" } })));
  });

// pass a site answer through; errors become the /v1 error shape
const relay = (res, r, shape = (b) => b) => (r.status >= 400 ? error(res, r.status, r.body?.message || "Error") : res.status(200).json(shape(r.body)));

const handler = (fn) => (req, res) => fn(req, res).catch((e) => {
  console.error(e);
  error(res, 500, "Server error");
});

// ---------------------------------------------------------------------------------------------------------------
// meta

let manifest = null;
const loadManifest = () => {
  if (manifest === null) {
    const file = path.resolve(__dirname, "../../frontend/public/downloads/manifest.json");
    manifest = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  }
  return manifest;
};

router.get("/version", (req, res) => {
  const m = loadManifest();
  res.json({ api: API_VERSION, data_release: m.release || null, genome: "GRCh38", gene_annotation: "GENCODE v29 protein-coding", cells: CELLTYPES });
});

router.get("/cells", (req, res) => {
  res.json({
    data: [
      { cell: "hMSC", name: "Human mesenchymal stem cells" },
      { cell: "Osteoblast", name: "Osteoblasts (differentiated from hMSC)" },
      { cell: "Osteocyte", name: "Osteocyte-lineage cells", note: "immature, SOST-negative; chromatin tracks partly predicted (ChromImpute)" },
      { cell: "Myoblast", name: "Myoblasts" },
      { cell: "Myotube", name: "Myotubes" },
    ],
  });
});

// ---------------------------------------------------------------------------------------------------------------
// phenotypes and loci

router.get("/phenotypes", handler(async (req, res) => {
  const p = pageParams(req, res);
  if (!p) return;
  const r = await callRoute(phenotypeRouter, "/");
  return relay(res, r, (b) => page(b, p));
}));

// GRCh38 only (API changelog 2026-12-18): `region` of a locus, and of each of its credible sets, is the locus span
// chrN:start-end (GRCh38, as start-end), `region_build` is "GRCh38"; fields of other builds are never sent (the
// exports no longer have them; dropped here too, so an older document cannot leak one).
const NON_GRCH38 = new Set(["pos19", "lead_pos19", "cs_id", "variant"]);
const withoutOld = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !NON_GRCH38.has(k)));
const labelLocus = (l) => {
  if (!l) return l;
  const region = `${String(l.chrom).startsWith("chr") ? l.chrom : `chr${l.chrom}`}:${l.start}-${l.end}`;
  return { ...withoutOld(l), region, region_build: "GRCh38",
    ...(l.credible_sets ? { credible_sets: l.credible_sets.map((s) => ({ ...withoutOld(s), region, region_build: "GRCh38" })) } : {}) };
};
const setVariants = (vs) => (vs || []).map(withoutOld);

router.get("/phenotypes/:id", handler(async (req, res) => {
  const r = await callRoute(phenotypeRouter, `/${encodeURIComponent(req.params.id)}`);
  // the site collects the candidate genes of a locus in no fixed order; /v1 sorts them so answers are stable
  return relay(res, r, (b) => ({ ...b, loci: b.loci.map((l) => ({ ...labelLocus(l), candidate_genes: [...l.candidate_genes].sort() })) }));
}));

router.get("/loci/:id", handler(async (req, res) => {
  const r = await callRoute(phenotypeRouter, `/loci/${encodeURIComponent(req.params.id)}`);
  // the candidate genes have their own endpoint; credible-set variants and the per-set Hi-C evidence stay here
  return relay(res, r, ({ genes, ...rest }) => ({ ...rest, locus: labelLocus(rest.locus), variants: setVariants(rest.variants), n_candidate_gene_rows: genes.length }));
}));

router.get("/loci/:id/assoc", handler(async (req, res) => {
  const r = await callRoute(phenotypeRouter, `/loci/${encodeURIComponent(req.params.id)}/assoc`);
  // /v1 keeps its documented answer for a locus without plot data: 404
  if (r.status === 204) return error(res, 404, "No association data for this locus (its fine-mapping has no locus plot)");
  return relay(res, r);
}));

// candidate genes of the locus with CisLink, PoPS and the website ranking; optional cell filter
router.get("/loci/:id/genes", handler(async (req, res) => {
  const p = pageParams(req, res);
  if (!p) return;
  const cell = cellParam(req, res, false);
  if (cell === null) return;
  const r = await callRoute(phenotypeRouter, `/loci/${encodeURIComponent(req.params.id)}`);
  const PHENOTYPE_CELL = { hMSC: "hMSC", Osteoblast: "osteoblast", Osteocyte: "osteocyte", Myoblast: "myoblast", Myotube: "myotube" };
  return relay(res, r, (b) => page(cell ? b.genes.filter((g) => g.cell === PHENOTYPE_CELL[cell]) : b.genes, p));
}));

// ---------------------------------------------------------------------------------------------------------------
// genes

// a gene symbol, or an Ensembl gene ID (with or without version) resolved to the symbol
const geneSymbol = async (id) => {
  if (!/^ENSG\d+/i.test(id)) return id;
  const doc = await geneModel.findOne({ ID: { $regex: `^${id.toUpperCase().replace(/\..*$/, "")}(\\.|$)` } }, { Gene_Name: 1 }).lean();
  return doc ? doc.Gene_Name : null;
};

router.get("/genes/:id", handler(async (req, res) => {
  const symbol = await geneSymbol(req.params.id);
  if (!symbol) return error(res, 404, "Gene not found");
  const [g, loci] = await Promise.all([
    callRoute(geneRouter, `/${encodeURIComponent(symbol)}`, { celltype: "Osteoblast" }),
    callRoute(phenotypeRouter, `/genes/${encodeURIComponent(symbol)}`),
  ]);
  if (g.status >= 400) return relay(res, g);
  // the site route returns mongoose documents here; take their plain JSON form
  const plain = (x) => JSON.parse(JSON.stringify(x));
  const { _id, __v, ...gene } = plain(g.body.gene[0] || {});
  return res.json({
    gene,
    coding_variants: g.body.codingRegion,
    gwas_catalog: plain(g.body.diseases).map(({ _id, __v, ...d }) => d),
    candidate_loci: loci.status < 400 ? loci.body : { rows: [], phenotypes: [], loci: [] },
  });
}));

router.get("/genes/:id/elements", handler(async (req, res) => {
  const cell = cellParam(req, res);
  if (!cell) return;
  const p = pageParams(req, res);
  if (!p) return;
  const symbol = await geneSymbol(req.params.id);
  if (!symbol) return error(res, 404, "Gene not found");
  const r = await callRoute(geneRouter, `/${encodeURIComponent(symbol)}/elements`, { celltype: cell });
  return relay(res, r, ({ elements, ...rest }) => ({ gene: symbol, cell, ...rest, ...page(elements, p) }));
}));

router.get("/genes/:id/expression", handler(async (req, res) => {
  const symbol = await geneSymbol(req.params.id);
  if (!symbol) return error(res, 404, "Gene not found");
  const r = await callRoute(geneRouter, `/${encodeURIComponent(symbol)}/expression`);
  return relay(res, r, (b) => ({ gene: symbol, cells: b.cells, tpm: b.tpm, percentile: b.percentile }));
}));

// ---------------------------------------------------------------------------------------------------------------
// variants

router.get("/variants/:id", handler(async (req, res) => {
  const cell = cellParam(req, res);
  if (!cell) return;
  const r = await callRoute(variantRouter, `/${encodeURIComponent(req.params.id)}`, { celltype: cell });
  return relay(res, r, ({ igv, igvLoops, ...rest }) => ({ cell, ...rest }));
}));

// ---------------------------------------------------------------------------------------------------------------
// regions: chr:start-end, 1-based inclusive in the URL (as genome browsers write it)

const parseRegion = (text, res, max) => {
  const m = String(text).replace(/,/g, "").match(/^(?:chr)?([0-9]{1,2}|X|Y):(\d+)-(\d+)$/i);
  if (!m) {
    error(res, 400, "Region must be chr:start-end, e.g. chr11:68300000-68500000");
    return null;
  }
  const chr = m[1].toUpperCase();
  const start = Number(m[2]), end = Number(m[3]);
  if (start < 1 || end < start) {
    error(res, 400, "Region start must be at least 1 and not after its end");
    return null;
  }
  if (end - start + 1 > max) {
    error(res, 400, `Region longer than ${max.toLocaleString("en-US")} bp; use the download files for larger regions`);
    return null;
  }
  // 0-based half-open window for the interval tables
  return { chr, chrName: `chr${chr}`, start, end, start0: start - 1, end0: end };
};

const FIELDS = { _id: 0, __v: 0, cell: 0 };

// element-gene pairs whose candidate element overlaps the region
router.get("/regions/:region/elements", handler(async (req, res) => {
  const cell = cellParam(req, res);
  if (!cell) return;
  const p = pageParams(req, res);
  if (!p) return;
  const g = parseRegion(req.params.region, res, MAX_REGION);
  if (!g) return;
  const rows = (await ElementGene.find({ chr: g.chrName, cell, el_start: { $gt: g.start0 - 5000, $lt: g.end0 } }, FIELDS).lean())
    .filter((e) => e.el_end > g.start0)
    .sort((a, b) => a.el_start - b.el_start || a.gene.localeCompare(b.gene));
  return res.json({ region: `${g.chrName}:${g.start}-${g.end}`, cell, ...page(rows, p) });
}));

// significant promoter contacts (5-kb bins) whose bin overlaps the region
router.get("/regions/:region/interactions", handler(async (req, res) => {
  const cell = cellParam(req, res);
  if (!cell) return;
  const p = pageParams(req, res);
  if (!p) return;
  const g = parseRegion(req.params.region, res, MAX_REGION);
  if (!g) return;
  const rows = (await PromoterContact.find({ chr: g.chrName, cell, bin_start: { $gt: g.start0 - 5000, $lt: g.end0 } }, FIELDS).lean())
    .sort((a, b) => a.bin_start - b.bin_start || a.gene.localeCompare(b.gene));
  return res.json({ region: `${g.chrName}:${g.start}-${g.end}`, cell, ...page(rows, p) });
}));

// loops with an anchor overlapping the region
router.get("/regions/:region/loops", handler(async (req, res) => {
  const cell = cellParam(req, res);
  if (!cell) return;
  const p = pageParams(req, res);
  if (!p) return;
  const g = parseRegion(req.params.region, res, MAX_REGION);
  if (!g) return;
  const rows = (await loopsIn(cell, g.chrName, g.start0, g.end0)).sort((a, b) => a.x1 - b.x1 || a.y1 - b.y1);
  return res.json({ region: `${g.chrName}:${g.start}-${g.end}`, cell, ...page(rows, p) });
}));

// annotated variants in the region (final annotation only: it has a (chr, pos) index)
router.get("/regions/:region/variants", handler(async (req, res) => {
  const p = pageParams(req, res);
  if (!p) return;
  const g = parseRegion(req.params.region, res, MAX_VARIANT_REGION);
  if (!g) return;
  if ((await variantShape()) === "v1") {
    return error(res, 503, "Variant queries by region are available once the final variant annotation is loaded");
  }
  const total = await VariantModel.countDocuments({ chr: g.chr, pos: { $gte: g.start, $lte: g.end } });
  const docs = await VariantModel.find({ chr: g.chr, pos: { $gte: g.start, $lte: g.end } })
    .sort({ chr: 1, pos: 1, _id: 1 }).skip(p.offset).limit(p.limit).lean();
  return res.json({ region: `${g.chrName}:${g.start}-${g.end}`, total, limit: p.limit, offset: p.offset, data: docs.map(toApiVariant) });
}));

router.use((req, res) => error(res, 404, "Unknown endpoint; see /api"));

export default router;
