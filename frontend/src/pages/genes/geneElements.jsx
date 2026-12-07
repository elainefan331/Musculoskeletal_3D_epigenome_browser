import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Pagination from "../../components/Pagination/Pagination";

const CLASSES = [
    { key: "promoter", label: "Promoter" },
    { key: "proximal", label: "Proximal" },
    { key: "distal", label: "Distal" },
];
const PAGE = 20;

const fmtInt = (x) => Number(x).toLocaleString("en-US");
const fmtDistance = (d) => (d >= 1000 ? `${(d / 1000).toFixed(d >= 100000 ? 0 : 1)} kb` : `${d} bp`);
const fmtQ = (q) => (q < 0.001 ? q.toExponential(1) : q.toFixed(3));

// Cis-regulatory elements of the gene in one cell type: candidate elements at the promoter, proximal elements
// (1-10 kb from the TSS) and distal elements with a significant Hi-C interaction with the promoter.
const GeneElements = ({ gene, celltype, cellLabel, data }) => {
    const [shown, setShown] = useState("all");
    const [offset, setOffset] = useState(0);

    useEffect(() => {
        setShown("all");
        setOffset(0);
    }, [gene, celltype]);

    if (!data) return <div>Loading cis-regulatory elements...</div>;
    const { counts, elements } = data;
    const rows = shown === "all" ? elements : shown === "high" ? elements.filter((e) => e.confidence === "high") : elements.filter((e) => e.class === shown);

    const downloadCSV = () => {
        const headers = ["class", "chr", "element_start", "element_end", "distance_to_tss", "element_signal", "hic_contacts", "observed_over_expected", "q_value", "on_loop", "confidence", "credible_set_variants"];
        const lines = elements.map((e) => [
            e.class, e.chr, e.el_start, e.el_end, e.distance, e.el_signal ?? "", e.hic_count ?? "", e.hic_ratio ?? "", e.q ?? "",
            e.class === "distal" ? (e.loop ? "yes" : "no") : "", e.confidence ?? "",
            (e.variants || []).map((v) => `${v.rsid || v.variant_hg38}(${v.phenotype_id})`).join(";"),
        ].join(","));
        const url = URL.createObjectURL(new Blob([[headers.join(","), ...lines].join("\n")], { type: "text/csv" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = `${gene}_${celltype}_cis_regulatory_elements.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="gene-elements">
            <button onClick={downloadCSV} className="csv-download-button" disabled={elements.length === 0}>
                <i className="fa-solid fa-download"></i>
                Download cis-regulatory elements CSV
            </button>
            <h3 className="gene-section-title">Cis-regulatory elements of {gene} in {cellLabel}</h3>
            {elements.length === 0 ? (
                <p className="phenotype-note">No candidate element is assigned to {gene} in {cellLabel}.</p>
            ) : (
                <>
                    <p className="phenotype-note">
                        Candidate elements are open-chromatin regions of {cellLabel}. <strong>Promoter</strong>: within 1 kb of the
                        transcription start site (TSS). <strong>Proximal</strong>: 1-10 kb from the TSS; Hi-C cannot separate
                        contacts this close from the background, so these are listed by distance with the contact count
                        (2-kb bins) and no test. <strong>Distal</strong>: 10 kb - 1 Mb, with a Hi-C interaction with the promoter
                        that is significant for the distance (5-kb bins, q &lt; 0.05); <em>high confidence</em> when q &lt; 0.01
                        and the pair lies on a chromatin loop. Elements in the same 5-kb bin share one test, so they show the same Hi-C values.
                    </p>
                    <div className="gene-elements-filter">
                        {[{ key: "all", label: "All", n: elements.length }, ...CLASSES.map((c) => ({ ...c, n: counts[c.key] })),
                            { key: "high", label: "Distal, high confidence", n: counts.high }].map((c) => (
                            <button key={c.key} className={shown === c.key ? "active-tab" : "tab"} disabled={c.n === 0}
                                onClick={() => { setShown(c.key); setOffset(0); }}>
                                {c.label} ({c.n})
                            </button>
                        ))}
                    </div>
                    <div className="phenotype-table-wrapper">
                        <table className="phenotype-table">
                            <thead>
                                <tr>
                                    <th>Class</th>
                                    <th>Element (GRCh38)</th>
                                    <th>Distance to TSS</th>
                                    <th title="Signal of the open-chromatin peak">Element signal</th>
                                    <th title="Hi-C contacts between the promoter bin and the element bin">Hi-C contacts</th>
                                    <th title="Contacts relative to the expectation for the distance">Observed / expected</th>
                                    <th>q value</th>
                                    <th title="The pair lies on a chromatin loop (HiCCUPS)">Loop</th>
                                    <th>Confidence</th>
                                    <th>Fine-mapped variants in the element</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.slice(offset, offset + PAGE).map((e) => (
                                    <tr key={`${e.el_start}-${e.el_end}`} className={`gene-element-${e.class}`}>
                                        <td>{CLASSES.find((c) => c.key === e.class)?.label}</td>
                                        <td>{e.chr}:{fmtInt(e.el_start + 1)}-{fmtInt(e.el_end)}</td>
                                        <td>{fmtDistance(e.distance)}</td>
                                        <td>{e.el_signal === undefined ? "" : e.el_signal.toFixed(1)}</td>
                                        <td>{e.hic_count === undefined ? "" : fmtInt(e.hic_count)}</td>
                                        <td>{e.hic_ratio === undefined ? "" : e.hic_ratio.toFixed(2)}</td>
                                        <td>{e.class === "distal" ? fmtQ(e.q) : e.class === "proximal" ? <span className="gene-elements-muted">not tested</span> : ""}</td>
                                        <td>{e.class === "distal" ? (e.loop ? "yes" : "—") : ""}</td>
                                        <td>{e.confidence === "high" ? <span className="gene-elements-high">High confidence</span> : e.confidence === "standard" ? "Standard" : ""}</td>
                                        <td>
                                            {(e.variants || []).map((v, i) => (
                                                <span key={`${v.variant_hg38}-${v.locus_id}-${v.cs_id}`}>
                                                    {i > 0 ? "; " : ""}
                                                    <Link className="phenotype-link" to={`/loci/${v.locus_id}?celltype=${celltype}`}
                                                        title={`${v.phenotype_id}, credible set ${v.cs_id}, PIP ${v.pip.toFixed(2)}`}>
                                                        {v.rsid || v.variant_hg38}
                                                    </Link>{" "}
                                                    <span className="gene-elements-muted">({v.phenotype_id}, PIP {v.pip.toFixed(2)})</span>
                                                </span>
                                            ))}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <div className="pagination-container">
                        <Pagination key={`${shown}-${celltype}`} itemsPerPage={PAGE} items={rows} onPageChange={setOffset} />
                        <div className="items-per-page-options-container">
                            <span>
                                Showing {rows.length === 0 ? 0 : offset + 1} to {Math.min(offset + PAGE, rows.length)} of {rows.length} elements
                            </span>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default GeneElements;
