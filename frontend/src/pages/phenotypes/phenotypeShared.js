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

// credible sets of more than 1,000 variants (`capped_gt1000`) are exported with their variants and PIPs but without a
// gene ranking (A35 plan, section 9; both tiers)
export const CAPPED_TEXT = "Credible set too large (> 1,000 variants); candidate genes not ranked";
