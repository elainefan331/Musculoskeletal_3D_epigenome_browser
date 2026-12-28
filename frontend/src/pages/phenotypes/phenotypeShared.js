// Shared settings for the phenotype search pages.

// key: cell name in the phenotype-search data; label: shown on the page; igv: cell-type folder of the IGV tracks
export const CELLS = [
    { key: "hMSC", label: "hMSC", igv: "hMSC" },
    { key: "osteoblast", label: "Osteoblast", igv: "Osteoblast" },
    { key: "osteocyte", label: "Osteocyte-lineage", igv: "Osteocyte" },
    { key: "myoblast", label: "Myoblast", igv: "Myoblast" },
    { key: "myotube", label: "Myotube", igv: "Myotube" },
];

// the cell type of a ?celltype= value: the identifier (CELLS igv, any case), or an alias of the display name
// (Osteocyte-lineage, OCL; user decision 2026-12-21; the backend accepts the same aliases)
const CELL_ALIASES = { "osteocyte-lineage": "Osteocyte", "osteocyte lineage": "Osteocyte", ocl: "Osteocyte" };
export const canonicalCell = (v) => {
    if (!v) return v;
    const k = String(v).trim().toLowerCase();
    return CELL_ALIASES[k] ?? CELLS.find((c) => c.igv.toLowerCase() === k)?.igv ?? v;
};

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
//
// short labels of the sets without a gene ranking (phenotype page cells)
export const LOW_PURITY_TEXT = "Low purity — genes not ranked";
export const CAPPED_SHORT = "> 1,000 variants — genes not ranked";

export const hasPurity = (s) => !!s && (s.low_purity !== undefined || s.purity_status !== undefined);
const isLow = (s) => s.low_purity === true || s.purity_status === "low";
// the set has no gene ranking: low purity, or the size cap of exports made before the purity rule
export const notRanked = (s) => (hasPurity(s) ? isLow(s) : !!s?.capped_gt1000);
// a multi-ancestry study's purity is approximate: population "multi-ancestry" in exports with fm_* fields; before
// them, a purity LD source marked approximate
const approx = (s) => (s?.fm_method ? s.population === "multi-ancestry" : /approximate/i.test(s?.purity_ld_source || ""));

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
// short label of each confidence level (details in the set chips' tooltips and the legend)
const FM_CONFIDENCE_TEXT = {
    "SuSiE, in-sample LD": "SuSiE, in-sample LD",
    "SuSiE, out-of-sample LD": "SuSiE, out-of-sample LD",
    "ABF, single causal variant": "ABF (approximate)",
    "PICS, lead variant and LD": "PICS (approximate)",
};
export const hasFm = (s) => !!s && s.fm_method !== undefined && s.fm_method !== null;
export const fmFlags = (s) => String(s?.fm_flags ?? "").split(";").map((f) => f.trim()).filter(Boolean);
// the PIP column of a set's variant table names the method that gave the PIPs
export const pipHeader = (s) => `PIP (${hasFm(s) ? s.fm_method : "SuSiE"})`;
// methods of a phenotype's credible sets, for the phenotype page, e.g. "SuSiE, out-of-sample LD: 40 · ABF (approximate): 12"
export const fmSummary = (counts) => Object.entries(counts || {}).sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `${FM_CONFIDENCE_TEXT[k] ?? k}: ${n.toLocaleString()}`).join(" · ");

// A credible set's fine-mapping and purity as short chips (A36; the rule set for track names: a plain short label,
// details on hover and in one legend). Each chip: { text, info, warn }; `warn` marks the approximate methods, an LD
// mismatch and low purity. Exports without fm_* fields give only the purity (or size cap) chip. Chips about the set's
// purity or size (whether its genes are ranked) carry `purity: true`, so a table can show them in their own column.
const POP_TEXT = { "multi-ancestry": "multi-ancestry" };
export const setChips = (s) => {
    const chips = [];
    const flags = fmFlags(s);
    const flagInfo = (codes) => codes.filter((f) => flags.includes(f)).map((f) => FM_FLAG_TEXT[f]);
    if (hasFm(s)) {
        const ld = s.fm_ld_source ? `LD: ${s.fm_ld_source}` : "";
        if (s.fm_method === "SuSiE") {
            const mvp = /^MVP/.test(s.fm_ld_source || "") || flags.includes("locus_from_mvp");
            chips.push({ text: `SuSiE, ${s.fm_ld === "in-sample" ? "in-sample" : "out-of-sample"} LD${mvp ? " (MVP)" : ""}`,
                info: [ld, ...flagInfo(["ld_same_cohort", "ld_ukb_40k", "locus_from_mvp"])].filter(Boolean).join("; ") });
        } else if (s.fm_method === "ABF") {
            chips.push({ text: "ABF (approximate)", warn: true, info: "single causal variant assumed; multiple signals may be missed" });
        } else if (s.fm_method === "PICS") {
            chips.push({ text: "PICS (approximate)", warn: true, info: ["lead variant and LD", ld].filter(Boolean).join("; ") });
        }
        if (flags.includes("ld_mismatch_abf")) chips.push({ text: "LD mismatch", warn: true, info: FM_FLAG_TEXT.ld_mismatch_abf });
        if (flags.includes("sumstats_not_genome_wide")) chips.push({ text: "partial summary statistics", warn: true, info: FM_FLAG_TEXT.sumstats_not_genome_wide });
        if (flags.includes("in_ld_mismatch_abf_locus")) chips.push({ text: "in an LD-mismatch locus", warn: true, info: FM_FLAG_TEXT.in_ld_mismatch_abf_locus });
        if (flags.includes("ukb_release_hwe") || s.low_conf === true) chips.push({ text: "UKB release flag", warn: true, info: FM_FLAG_TEXT.ukb_release_hwe });
        if (s.population) chips.push({ text: POP_TEXT[s.population] ?? s.population, info: ["population of the study", ...flagInfo(["multi_ancestry_eur_ld"])].join("; ") });
    } else if (s?.ld_source?.startsWith("UKB 40k")) {
        chips.push({ text: "LD: 40k UKB subsample", info: FM_FLAG_TEXT.ld_ukb_40k });
    }
    if (hasPurity(s)) {
        const p = typeof s.purity === "number" ? s.purity.toFixed(2) : null;
        const ap = approx(s) ? "approximate: single-ancestry LD for a multi-ancestry study" : "";
        const what = "purity: the smallest |r| between two variants of the set";
        if (isLow(s)) chips.push({ text: `low purity${p ? ` ${p}` : ""} — genes not ranked`, warn: true, purity: true,
            info: [`${what}; below 0.5, so candidate genes are not ranked`, s.purity_ld_source ? `LD: ${s.purity_ld_source}` : "", ap].filter(Boolean).join("; ") });
        else if (s.purity_status === "not_assessable") chips.push({ text: "purity not assessable", purity: true, info: "LD missing for variants carrying > 20% of the PIP; the set is ranked" });
        else if (p) chips.push({ text: `purity ${p}${ap ? " (approximate)" : ""}`, purity: true, info: [what, s.purity_ld_source ? `LD: ${s.purity_ld_source}` : "", ap].filter(Boolean).join("; ") });
    } else if (s?.capped_gt1000) {
        chips.push({ text: "> 1,000 variants — genes not ranked", warn: true, purity: true, info: CAPPED_TEXT });
    }
    return chips;
};

// the legend under a list of credible sets: what the chips mean
export const SET_CHIPS_LEGEND = "SuSiE, in-sample / out-of-sample LD: fine-mapped with SuSiE and LD from the study's own samples (in-sample; MVP: "
    + "Million Veteran Program) or from a reference panel (out-of-sample; for the atlas's own SuSiE, UK Biobank, the same cohort as the GWAS); "
    + "ABF (approximate): a single causal variant assumed, so multiple signals may be missed; PICS (approximate): from the lead variant and LD; "
    + "LD mismatch: the summary statistics did not fit the LD panel, so the locus was fine-mapped with ABF; population: of the study (multi-ancestry: "
    + "no single group of 90% or more); purity: the smallest |r| between two variants of the set, below 0.5 = low purity, genes not ranked; "
    + "approximate purity: single-ancestry LD for a multi-ancestry study; purity not assessable: LD missing for variants carrying more than 20% "
    + "of the PIP (the set is ranked). Hover a label for the set's details.";

// How a lead or driving variant is named on the site: its rsID, or, when it has none, the A22-normalised variant ID
// (e.g. 17-44347931-TTAACTCAGGCA-T), never the ID as the fine-mapping wrote it (e.g. 17:44347931_TTAACTCAGGCA_T)
export const variantName = (rsid, id) => (typeof rsid === "string" && /^rs\d+$/.test(rsid) ? rsid : id || "");
// a variant known only by its position (a PICS lead missing from the LD panel, so never normalised): "chr6:137,678,426"
export const positionName = (chrom, pos) => (chrom && typeof pos === "number" ? `${String(chrom).startsWith("chr") ? chrom : `chr${chrom}`}:${pos.toLocaleString("en-US")}` : "");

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

// the number of a credible set within its locus, from its ID <phenotype>|<locus_id>|<n> (the #n of the locus page)
export const setNumber = (csUid) => String(csUid ?? "").split("|").pop();

// "Tier 1 (9 phenotypes)"; the counts come from the phenotype list
export const tierHeading = (tier, n) => `Tier ${tier}${n === undefined ? "" : ` (${n} phenotype${n === 1 ? "" : "s"})`}`;
