// Whether a credible set gets a gene ranking (A35 plan, section 10). Purity = the smallest |r| between two variants of
// the set; a set with purity below 0.5 (`low_purity`, `purity_status` "low") is shown without a gene ranking, a set
// that passes or whose purity cannot be assessed is ranked whatever its size. Exports made before the purity rule
// carry only `capped_gt1000` (more than 1,000 variants), which then decides.
export const hasPurity = (s) => s.low_purity !== undefined || s.purity_status !== undefined;

export const unranked = (s) => (hasPurity(s) ? s.low_purity === true || s.purity_status === "low" : s.capped_gt1000 === true);

// the purity fields of a set, as stored on the locus's set list, passed through to the pages
export const PURITY_FIELDS = ["capped_gt1000", "low_purity", "purity", "purity_ld_source", "purity_status"];
