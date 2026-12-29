import { useState } from "react";
import { Link } from "react-router-dom";
import { CELLS, T70, EXT_T70, T50, EXT_T50 } from "../phenotypes/phenotypeShared";
import BaseScore from "../phenotypes/BaseScore.jsx";
import ExtScore from "../phenotypes/ExtScore.jsx";

// CisLink-Base and CisLink-Extended of a fine-mapped variant for every protein-coding gene within 1 Mb, in the five cell
// types (A36 design, sections 3 and 10). Each model is marked against its own thresholds. Osteocyte-lineage
// CisLink-Extended is shown with both sets of histone marks and without markers (decision 2). Default rows (decision
// 5): genes where any marked score passes its 70%-recall threshold, and the first three genes of every cell type and
// score column.
const TOP = 3;
// wording of the A35 record (addendum 15)
const ALLELE_NOT_RESOLVED_TEXT = "The GWAS Catalog does not resolve this lead variant's allele; each candidate allele at the position is "
    + "listed and scored (the scores do not depend on the allele).";
const fmtDistance = (d) => (d === undefined || d === null ? "" : d >= 1000 ? `${(d / 1000).toFixed(1)} kb` : `${d} bp`);

const columns = CELLS.flatMap((c) => (c.key === "osteocyte"
    ? [{ cell: c, key: "base_osteocyte", model: "base" }, { cell: c, key: "ext_osteocyte", model: "ext", plain: true, sub: "imputed marks" },
        { cell: c, key: "ext_osteocyte_obmarks", model: "ext", plain: true, sub: "osteoblast's observed marks" }]
    : [{ cell: c, key: `base_${c.key}`, model: "base" }, { cell: c, key: `ext_${c.key}`, model: "ext" }]));

const passes = (r) => columns.some((col) => !col.plain && r[col.key] !== undefined
    && r[col.key] >= (col.model === "base" ? T70 : EXT_T70));
const maxOf = (r, model) => Math.max(-1, ...columns.filter((c) => c.model === model).map((c) => r[c.key] ?? -1));

const VariantCislink = ({ rows, celltype }) => {
    const [showAll, setShowAll] = useState(false);
    const [sortKey, setSortKey] = useState("base");
    if (!rows || rows.length === 0) return null;
    const top = new Set();
    for (const col of columns) {
        [...rows].filter((r) => r[col.key] !== undefined).sort((a, b) => b[col.key] - a[col.key]).slice(0, TOP).forEach((r) => top.add(r.gene));
    }
    const shown = (showAll ? rows : rows.filter((r) => passes(r) || top.has(r.gene))).slice()
        .sort(sortKey === "distance" ? (a, b) => a.distance - b.distance : (a, b) => maxOf(b, sortKey) - maxOf(a, sortKey));
    return (
        <div className="variant-cislink">
            <h3 className="variant-section-title">CisLink scores of this variant</h3>
            <p className="phenotype-note">
                CisLink-Base and CisLink-Extended of this fine-mapped variant for protein-coding genes within 1 Mb, in the five
                cell types (highest over the gene&apos;s transcripts). Each model is read against its own thresholds: bold at
                its 70%-recall threshold (Base {T70.toFixed(3)}, Extended {EXT_T70.toFixed(3)}), ★ at its 50%-recall
                threshold ({T50.toFixed(3)}, {EXT_T50.toFixed(3)}); the two models&apos; values are not compared.
                Osteocyte-lineage CisLink-Extended is shown with the ChromImpute-imputed marks and with the osteoblast&apos;s
                observed marks, without markers: with imputed marks, about 1.7 times as many variant–gene pairs pass the
                70%-recall threshold as with the osteoblast&apos;s observed marks, and 1.7–2.7 times as many as in the other
                cell types.
                {showAll ? "" : ` Shown: genes with a marked score at a 70%-recall threshold, and the first ${TOP} genes of each column.`}
            </p>
            {rows.some((r) => r.allele_resolved === false) && <p className="phenotype-note">{ALLELE_NOT_RESOLVED_TEXT}</p>}
            <div className="phenotype-toolbar">
                <label>
                    <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
                    {" "}Show all {rows.length} genes within 1 Mb
                </label>
                <label>Sort by{" "}
                    <select value={sortKey} onChange={(e) => setSortKey(e.target.value)}>
                        <option value="base">Highest CisLink-Base</option>
                        <option value="ext">Highest CisLink-Extended</option>
                        <option value="distance">Distance</option>
                    </select>
                </label>
            </div>
            <div className="table-wrapper phenotype-table-wrapper">
                <table className="table phenotype-table variant-cislink-table">
                    <thead>
                        <tr>
                            <th rowSpan={2}>GENE</th>
                            <th rowSpan={2}>DISTANCE</th>
                            {CELLS.map((c) => <th key={c.key} colSpan={c.key === "osteocyte" ? 3 : 2}>{c.label.toUpperCase()}</th>)}
                        </tr>
                        <tr>
                            {columns.map((col) => (
                                <th key={col.key} className="th-sub">{col.model === "base" ? "Base" : `Extended${col.sub ? ` (${col.sub})` : ""}`}</th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {shown.map((r) => (
                            <tr key={r.gene}>
                                <td><Link className="phenotype-link" to={`/genes/${r.gene}?celltype=${celltype}`}>{r.gene}</Link></td>
                                <td>{fmtDistance(r.distance)}</td>
                                {columns.map((col) => (
                                    <td key={col.key}>
                                        {col.model === "base" ? <BaseScore score={r[col.key]} /> : <ExtScore score={r[col.key]} plain={col.plain} />}
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
};

export default VariantCislink;
