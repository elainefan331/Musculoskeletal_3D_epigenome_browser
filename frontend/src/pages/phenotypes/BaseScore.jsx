import { T70, T50, fmtScore } from "./phenotypeShared.js";

// A CisLink-Base score with the atlas's markers (A36 design): bold at or above the 70%-recall threshold, ★ at or above
// the 50%-recall threshold, † when the credible set has no variant with PIP above 0.1 (all its variants used).
// The same markers on every page; CisLink-Extended has its own thresholds and is never marked on this scale.
const BaseScore = ({ score, allVariants = false, digits = 2 }) => {
    if (score === undefined || score === null) return null;
    return (
        <span style={{ fontWeight: score >= T70 ? "bold" : "normal" }}>
            {digits === 2 ? fmtScore(score) : score.toFixed(digits)}{score >= T50 ? " ★" : ""}{allVariants ? " †" : ""}
        </span>
    );
};

export default BaseScore;
