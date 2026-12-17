import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CELLS, scoreColor, textColor, fmtScore, BASE_MARKS_TEXT } from "../phenotypes/phenotypeShared";
import BaseScore from "../phenotypes/BaseScore.jsx";
import VariantLink from "../phenotypes/VariantLink.jsx";

// Fine-mapped loci at which the gene is a listed candidate target gene: one row per credible set, with the gene's
// rank and CisLink score in each of the five cell types.
const GeneLoci = ({ gene, celltype }) => {
    const [data, setData] = useState(null);

    useEffect(() => {
        let cancelled = false;
        setData(null);
        fetch(`${import.meta.env.VITE_EXPRESS_URL}/phenotypes/genes/${gene}`)
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => { if (!cancelled) setData(d || { rows: [], phenotypes: [], loci: [] }); })
            .catch(() => { if (!cancelled) setData({ rows: [], phenotypes: [], loci: [] }); });
        return () => { cancelled = true; };
    }, [gene]);

    if (!data) return null;
    const phenotype = Object.fromEntries(data.phenotypes.map((p) => [p.phenotype_id, p]));
    const locus = Object.fromEntries(data.loci.map((l) => [l.locus_id, l]));
    const sets = {};
    for (const r of data.rows) {
        const s = (sets[r.cs_uid] ??= { cs_uid: r.cs_uid, locus_id: r.locus_id, phenotype_id: r.phenotype_id, cells: {} });
        s.cells[r.cell] = r;
        s.pops_z = r.pops_z;
    }
    const best = (s) => Math.min(...Object.values(s.cells).map((c) => c.rank ?? Infinity));
    const top = (s) => Math.max(...Object.values(s.cells).map((c) => c.score ?? 0));
    const list = Object.values(sets).sort((a, b) => best(a) - best(b) || top(b) - top(a));
    const current = CELLS.find((c) => c.igv === celltype)?.key;

    return (
        <div className="gene-loci">
            <h3 className="gene-section-title">GWAS loci with {gene} as a candidate target gene</h3>
            {list.length === 0 ? (
                <p className="phenotype-note">
                    {gene} is not among the candidate genes listed for any fine-mapped credible set of the atlas phenotypes.
                </p>
            ) : (
                <>
                    <p className="phenotype-note">
                        Each row is a fine-mapped credible set. Cells show the rank of {gene} among the candidate genes of the set
                        in that cell type (default ranking of the phenotype: CisLink-Base × PoPS, or CisLink-Base × PIP for a
                        phenotype without PoPS scores) and its CisLink-Base score (also as colour; {BASE_MARKS_TEXT}; † the credible
                        set has no variant with PIP above 0.1, so all its variants are used). Empty: the gene is not among the
                        listed candidates in that cell type.
                    </p>
                    <div className="phenotype-table-wrapper">
                        <table className="phenotype-table">
                            <thead>
                                <tr>
                                    <th>Phenotype</th>
                                    <th>Locus</th>
                                    <th>Credible set</th>
                                    <th>Region (GRCh38)</th>
                                    <th>Lead variant</th>
                                    {CELLS.map((c) => (
                                        <th key={c.key} className={c.key === current ? "gene-current-cell" : undefined}>{c.label}</th>
                                    ))}
                                    <th title="Polygenic Priority Score of the gene for the phenotype as a z-score among the phenotype's candidate genes. Below 0 means less like the genes associated with the phenotype, not an effect in the other direction. The default ranking is CisLink-Base × PoPS">PoPS z</th>
                                </tr>
                            </thead>
                            <tbody>
                                {list.map((s) => {
                                    const l = locus[s.locus_id];
                                    return (
                                        <tr key={s.cs_uid}>
                                            <td><Link className="phenotype-link" to={`/phenotypes/${s.phenotype_id}`}>{phenotype[s.phenotype_id]?.name || s.phenotype_id}</Link></td>
                                            <td><Link className="phenotype-link" to={`/loci/${s.locus_id}?celltype=${celltype}`}>{s.locus_id}</Link></td>
                                            <td>{s.cs_uid.split("|").pop()}</td>
                                            <td>{l ? `${l.chrom}:${Number(l.start).toLocaleString("en-US")}` : ""}</td>
                                            <td>{l ? <VariantLink rsid={l.lead_rsid} id={l.lead_variant_hg38} celltype={celltype} chrom={l.chrom} pos={l.lead_pos38} /> : ""}</td>
                                            {CELLS.map((c) => {
                                                const r = s.cells[c.key];
                                                return (
                                                    <td key={c.key} style={r ? { background: scoreColor(r.score), color: textColor(r.score) } : undefined}
                                                        title={r ? `CisLink-Base score ${fmtScore(r.score)}` : undefined}>
                                                        {r ? <>#{r.rank} <span className="gene-loci-score"><BaseScore score={r.score} allVariants={r.used_all_variants === true} /></span></> : ""}
                                                    </td>
                                                );
                                            })}
                                            <td>{s.pops_z === undefined || s.pops_z === null || s.pops_z === "" ? "" : Number(s.pops_z).toFixed(2)}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </div>
    );
};

export default GeneLoci;
