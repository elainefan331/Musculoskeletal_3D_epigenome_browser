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
// a multi-ancestry study's purity is approximate: population "multi-ancestry" in exports with fm_* fields; before
// them, a purity LD source marked approximate
const approx = (s) => (s?.fm_method ? s.population === "multi-ancestry" : /approximate/i.test(s?.purity_ld_source || ""));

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

// Fine-mapping of a credible set (A36 design, decision 7): fixed fields written by the exports of both tiers, turned
// into page text here and nowhere else. fm_method SuSiE | ABF | PICS; fm_ld in-sample | out-of-sample | none;
// fm_ld_source the LD panel; fm_confidence one of four levels (Open Targets' credible-set confidence); fm_flags
// ';'-separated codes; population EUR | AFR | AMR | EAS | SAS | multi-ancestry. Exports made before these fields have
// none of them, and the phenotype's `finemapping` text stays the only description.
export const FM_FLAG_TEXT = {
    ld_mismatch_abf: "LD mismatch; fine-mapped with ABF",
    sumstats_not_genome_wide: "summary statistics not genome-wide; fine-mapped with ABF",
    in_ld_mismatch_abf_locus: "inside an LD-mismatch ABF locus",
    locus_from_mvp: "locus from MVP fine-mapping",
    ld_ukb_40k: "LD from a 40k UK Biobank subsample",
    ld_same_cohort: "UK Biobank LD reference, same cohort as the GWAS",
    ukb_release_hwe: "contains a variant flagged in the UK Biobank release (LD with an HWE-failing variant)",
    multi_ancestry_eur_ld: "multi-ancestry study; LD from 1000 Genomes EUR",
};
const FM_CONFIDENCE_TEXT = {
    "SuSiE, in-sample LD": "SuSiE, in-sample LD",
    "SuSiE, out-of-sample LD": "SuSiE, out-of-sample LD",
    "ABF, single causal variant": "ABF, single causal variant assumed (approximate; multiple signals may be missed)",
    "PICS, lead variant and LD": "PICS, lead variant and LD (approximate)",
};
export const hasFm = (s) => !!s && s.fm_method !== undefined && s.fm_method !== null;
export const fmFlags = (s) => String(s?.fm_flags ?? "").split(";").map((f) => f.trim()).filter(Boolean);
// e.g. "SuSiE, out-of-sample LD (UKB 337k (Broad)); UK Biobank LD reference, same cohort as the GWAS; EUR"
export const fmLabel = (s) => {
    if (!hasFm(s)) return "";
    const conf = FM_CONFIDENCE_TEXT[s.fm_confidence] ?? s.fm_confidence ?? s.fm_method;
    const ld = s.fm_ld_source ? ` (LD: ${s.fm_ld_source})` : "";
    const flags = fmFlags(s).map((f) => FM_FLAG_TEXT[f] ?? f);
    return [`${conf}${ld}`, ...flags, s.population ? `population ${s.population}` : ""].filter(Boolean).join("; ");
};
// the PIP column of a set's variant table names the method that gave the PIPs
export const pipHeader = (s) => `PIP (${hasFm(s) ? s.fm_method : "SuSiE"})`;
// methods of a phenotype's credible sets, for the phenotype page, e.g. "SuSiE, out-of-sample LD: 40 sets; ABF: 12 sets"
export const fmSummary = (counts) => Object.entries(counts || {}).sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${FM_CONFIDENCE_TEXT[k] ?? k}: ${n.toLocaleString()} set${n === 1 ? "" : "s"}`).join("; ");
