// Shared settings for the phenotype search pages.

// key: cell name in the phenotype-search data; label: shown on the page; igv: cell-type folder of the IGV tracks
export const CELLS = [
    { key: "hMSC", label: "hMSC", igv: "hMSC" },
    { key: "osteoblast", label: "Osteoblast", igv: "Osteoblast" },
    { key: "osteocyte", label: "Osteocyte-lineage", igv: "Osteocyte" },
    { key: "myoblast", label: "Myoblast", igv: "Myoblast" },
    { key: "myotube", label: "Myotube", igv: "Myotube" },
];

// CisLink recall-based thresholds (CisLink v1.5; Supplementary Information, Thresholds): the scores at which
// cross-validated predictions for the K562 training pairs reach 70% recall (bold) and 50% recall (★). Each model has
// its own; values are never compared across the two models.
export const T70 = 0.23;    // CisLink-Base
export const T50 = 0.476;
export const EXT_T70 = 0.269;   // CisLink-Extended
export const EXT_T50 = 0.565;

// the ranking names: both rankings use CisLink-Base
export const RANK_COMBINED = "CisLink-Base × PoPS";
export const RANK_PIP = "CisLink-Base × PIP";

// the legend of the markers, the same wherever a CisLink-Base score is shown
export const BASE_MARKS_TEXT = `bold, CisLink-Base at or above its 70%-recall threshold (${T70.toFixed(3)}); ★, at or above its 50%-recall threshold (${T50.toFixed(3)})`;

// white -> dark blue by CisLink score (0-1)
export const scoreColor = (s) => {
    if (s === undefined || s === null) return "#f5f5f5";
    const t = Math.max(0, Math.min(1, s));
    const c = (a, b) => Math.round(a + (b - a) * t);
    return `rgb(${c(255, 34)}, ${c(255, 78)}, ${c(255, 140)})`;
};

export const textColor = (s) => (s !== undefined && s !== null && s > 0.55 ? "white" : "black");

export const fmtScore = (s) => (s === undefined || s === null ? "" : s.toFixed(2));

// credible sets of more than 1,000 variants (`capped_gt1000`) were exported with their variants and PIPs but without a
// gene ranking (A35 plan, section 9); exports made since the purity rule (section 10) decide by purity instead
export const CAPPED_TEXT = "Credible set too large (> 1,000 variants); candidate genes not ranked";

// Purity (A35 plan, section 10): the smallest |r| between two variants of a credible set. Below 0.5 the set keeps its
// variants, PIPs and Hi-C contacts but gets no gene ranking; a set that passes is ranked whatever its size; a set whose
// purity cannot be assessed (LD missing for variants carrying more than 20% of the PIP) is ranked and labelled.
export const LOW_PURITY_TEXT = "Low-purity credible set; candidate genes not ranked";
export const NOT_ASSESSABLE_TEXT = "Purity not assessable (LD missing for variants carrying > 20% of the PIP)";
export const APPROX_LD_TEXT = "approximate (single-ancestry LD for a multi-ancestry study)";

export const hasPurity = (s) => !!s && (s.low_purity !== undefined || s.purity_status !== undefined);
const isLow = (s) => s.low_purity === true || s.purity_status === "low";
// the set has no gene ranking: low purity, or the size cap of exports made before the purity rule
export const notRanked = (s) => (hasPurity(s) ? isLow(s) : !!s?.capped_gt1000);
export const notRankedText = (s) => (hasPurity(s) ? LOW_PURITY_TEXT : CAPPED_TEXT);
const fmtPurity = (p) => (typeof p === "number" ? p.toFixed(2) : null);
// a multi-ancestry study's purity uses the LD of one ancestry (A35 plan, section 11.4) and is marked approximate in
// its LD source
const approx = (s) => /approximate/i.test(s?.purity_ld_source || "");

// how a credible set's purity is shown next to its size, e.g. "purity 0.83", "purity 0.71, approximate (single-
// ancestry LD for a multi-ancestry study)", "Low-purity credible set (purity 0.21); candidate genes not ranked"; "" when the export has no purity
// (then the size cap text is used for capped sets)
export const purityLabel = (s) => {
    if (!hasPurity(s)) return s?.capped_gt1000 ? CAPPED_TEXT : "";
    const p = fmtPurity(s.purity);
    const ld = approx(s) ? `, ${APPROX_LD_TEXT}` : "";
    if (isLow(s)) return `Low-purity credible set (purity ${p ?? "below 0.5"}${ld}); candidate genes not ranked`;
    if (s.purity_status === "not_assessable") return NOT_ASSESSABLE_TEXT;
    return p ? `purity ${p}${ld}` : "";
};

// the label of a set that needs a note: not ranked, purity not assessable, or approximate purity (multi-ancestry study)
export const purityNote = (s) => (notRanked(s) || s?.purity_status === "not_assessable" || approx(s) ? purityLabel(s) : "");

// Osteocyte-lineage element-gene pairs whose display depends on the histone marks used (A36 decision 1, strict rule):
// in the top 2% of the cell type, or the gene's first-ranked element, with the ChromImpute-predicted marks and not with
// the osteoblast's measured marks, or the reverse. `o` is the `obmarks` field the backend adds to such rows.
export const MARKS_TEXT = "◇ depends on predicted marks";
export const obmarksTitle = (o) => {
    if (!o) return "";
    const p = typeof o.percentile === "number" ? o.percentile.toFixed(1) : "?";
    const why = o.reason === "top2" ? "the top 2% changes" : o.reason === "rank1" ? "the gene's first-ranked element changes"
        : o.reason === "top2;rank1" ? "the top 2% and the gene's first-ranked element change" : "";
    return `${o.sensitive ? `${MARKS_TEXT}: ${why}. ` : ""}With the osteoblast's measured marks: percentile ${p}, rank ${o.rank} of ${o.n}${o.top2 ? " (in the top 2%)" : " (not in the top 2%)"}.`;
};
