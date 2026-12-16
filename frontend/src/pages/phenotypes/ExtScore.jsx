import { EXT_T70, EXT_T50, fmtScore } from "./phenotypeShared.js";

// A CisLink-Extended score with its own markers (A36 design): bold at or above Extended's 70%-recall threshold, ★ at or
// above its 50%-recall threshold. `plain` shows the value without markers (osteocyte-lineage cells at variant level,
// A36 decision 2).
const ExtScore = ({ score, plain = false }) => {
    if (score === undefined || score === null) return null;
    if (plain) return <span>{fmtScore(score)}</span>;
    return (
        <span style={{ fontWeight: score >= EXT_T70 ? "bold" : "normal" }}>
            {fmtScore(score)}{score >= EXT_T50 ? " ★" : ""}
        </span>
    );
};

export default ExtScore;
