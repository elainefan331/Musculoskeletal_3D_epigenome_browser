import mongoose from "mongoose";
import { VARIANT_COLLECTION } from "../config.js";
const { Schema } = mongoose;

// Variant annotation, one document per allele. The fields are described in scripts/import_variants.js, which also
// creates the collection and its indexes; no index is declared here, so that starting the backend never builds one
// on a collection of this size.
// `_id` is the variantID (a string) in the final annotation and an ObjectId in the January test load.
const variantSchema = new Schema({ _id: Schema.Types.Mixed }, { collection: VARIANT_COLLECTION, strict: false, autoIndex: false });

const VariantModel = mongoose.model("Variant", variantSchema);

// cell type name of the site -> key of the per-cell fields of a variant (`state`, `element`)
export const VARIANT_CELL = { hMSC: "hMSC", Osteoblast: "OB", Osteocyte: "OC", Myoblast: "MB", Myotube: "MT" };

// The collection holds either the final annotation ("v2": chr, pos, genes[...], state{...}, element{...}) or the
// test load of January 2026 ("v1": the columns of the old annotation file, chr7 only). Which one is found by
// looking at one document, and looked at again after a minute, so the backend follows a switch of the collection
// without a restart.
let shape = null, checked = 0;
export const variantShape = async () => {
  if (!shape || Date.now() - checked > 60000) {
    const doc = await VariantModel.findOne({}, { pos: 1, Start: 1 }).lean();
    shape = doc && doc.pos === undefined && doc.Start !== undefined ? "v1" : "v2";
    checked = Date.now();
  }
  return shape;
};

// field names of the two shapes for the look-ups that differ
export const VARIANT_FIELDS = {
  v1: { rsid: "RSID", variantID: "variantID" },
  v2: { rsid: "rsid", variantID: "_id" },
};

const present = (v) => v !== undefined && v !== null && v !== "" && v !== "NA";
const distances = (v) => String(v).split(";").map((d) => d.replace(/^dist=/, "")).map((d) => (d === "NONE" ? null : Number(d)));

// A v1 document in the form of a v2 document, as far as the old annotation allows: it has no candidate elements,
// and no chromatin state for osteocyte-lineage cells.
const fromV1 = (d) => {
  const v = { variantID: d.variantID, chr: String(d.Chr), pos: d.Start, ref: d.Ref, alt: d.Alt, legacy: true };
  if (d.End !== d.Start) v.end = d.End;
  if (present(d.RSID)) v.rsid = d.RSID;
  if (present(d.Region_Ensembl)) {
    v.region = d.Region_Ensembl;
    const names = present(d.GeneName_ID_Ensembl) ? String(d.GeneName_ID_Ensembl).split(/[,;]/) : [];
    const info = present(d.GeneInfo_DistNG_Ensembl) ? String(d.GeneInfo_DistNG_Ensembl) : null;
    if (v.region === "intergenic") {
      const dist = info ? distances(info) : [];
      const nearest = {};
      if (names[0] && names[0] !== "NONE") nearest.left = { gene: names[0], dist: dist[0] };
      if (names[1] && names[1] !== "NONE") nearest.right = { gene: names[1], dist: dist[1] };
      if (nearest.left || nearest.right) v.nearest = nearest;
    } else {
      if (names.length > 0) v.genes = [...new Set(names.filter((g) => g !== "NONE"))];
      if (info && info.startsWith("dist=")) v.dist = distances(info);
      else if (info) v.detail = info;
    }
  }
  if (present(d.ExonicFunc_Ensembl)) v.func = d.ExonicFunc_Ensembl;
  if (present(d.AAChange_Ensembl)) v.aa = String(d.AAChange_Ensembl).split(",");
  const kg = {}, gnomad = {};
  for (const p of ["ALL", "EAS", "AMR", "AFR", "EUR", "SAS"]) {
    if (present(d[`1000g_${p}`])) kg[p.toLowerCase()] = Number(d[`1000g_${p}`]);
  }
  for (const p of ["All", "EAS", "AMR", "AFR", "NFE", "SAS"]) {
    if (present(d[`gnomAD_${p}`])) gnomad[p.toLowerCase()] = Number(d[`gnomAD_${p}`]);
  }
  if (Object.keys(kg).length > 0) v.kg = kg;
  if (Object.keys(gnomad).length > 0) v.gnomad = gnomad;
  const state = {};
  for (const c of Object.values(VARIANT_CELL)) {
    // "chr7:1000:1200:19_DNase" -> "19_DNase"
    if (present(d[`chromHMM_${c}`])) state[c] = String(d[`chromHMM_${c}`]).replace(/^.*:/, "");
  }
  if (Object.keys(state).length > 0) v.state = state;
  return v;
};

// What the API returns for a variant: the v2 fields, with `variantID` in place of `_id`.
// Per-cell fields of a stored document in the form the pages use: `element[cell]` is the first candidate element
// ([start, end]) and `elements[cell]` all of them; `state[cell]` is the state, or the states joined with "; " when
// the variant spans several segments, and `states[cell]` the list. Documents imported before elements were stored
// as lists ([start, end]) are read as they are.
const perCell = (doc) => {
  const out = {};
  if (doc.element) {
    const element = {}, elements = {};
    for (const [c, v] of Object.entries(doc.element)) {
      const list = Array.isArray(v[0]) ? v : [v];
      element[c] = list[0];
      elements[c] = list;
    }
    out.element = element;
    out.elements = elements;
  }
  if (doc.state) {
    const state = {}, states = {};
    for (const [c, v] of Object.entries(doc.state)) {
      states[c] = Array.isArray(v) ? v : [v];
      state[c] = states[c].join("; ");
    }
    out.state = state;
    out.states = states;
  }
  return out;
};

export const toApiVariant = (doc) => {
  if (doc.pos === undefined && doc.Start !== undefined) return fromV1(doc);
  // an allele that dbSNP lists under several rsIDs has them as an array: `rsid` is the first, `rsids` all of them
  const { _id, rsid, ...rest } = doc;
  const base = Array.isArray(rsid) ? { variantID: _id, rsid: rsid[0], rsids: rsid, ...rest } : { variantID: _id, rsid, ...rest };
  return { ...base, ...perCell(doc) };
};

export default VariantModel;
