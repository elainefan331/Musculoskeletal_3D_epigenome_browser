// Cell-type identifiers stay as they are (celltype=Osteocyte in URLs and the API; database values unchanged); the
// display name is "Osteocyte-lineage" (user decision 2026-12-21). The names below are accepted as aliases of the
// identifier on every route that takes a cell type (`celltype` on the site's routes, `cell` on /v1), in any case.
const ALIASES = { "osteocyte-lineage": "Osteocyte", "osteocyte lineage": "Osteocyte", ocl: "Osteocyte" };

export const canonicalCell = (v) => (typeof v === "string" ? ALIASES[v.trim().toLowerCase()] ?? v : v);

// Express middleware: rewrite the alias in req.query before the routers read it (Express 4 parses req.query once)
export const cellAliases = (req, res, next) => {
  for (const key of ["celltype", "cell"]) {
    if (req.query[key] !== undefined) req.query[key] = canonicalCell(req.query[key]);
  }
  next();
};
