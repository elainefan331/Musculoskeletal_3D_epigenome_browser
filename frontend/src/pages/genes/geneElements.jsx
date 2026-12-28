import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Pagination from "../../components/Pagination/Pagination";
import MarksDiamond from "../phenotypes/MarksDiamond.jsx";
import { MARKS_TEXT, setNumber } from "../phenotypes/phenotypeShared.js";

const CLASSES = [
    { key: "promoter", label: "Promoter" },
    { key: "proximal", label: "Proximal" },
    { key: "distal", label: "Distal" },
    { key: "predicted", label: "CisLink-predicted links" },
];
// what Hi-C shows for a CisLink-predicted link
const HIC_STATUS = {
    contact_not_significant: "contact, not significant",
    no_contact: "no contact",
    gene_not_in_A29: "no promoter contact of the gene",
    significant_not_listed: "significant bin pair, element not paired with the gene",
};
const fmtPercentile = (p) => (p >= 99.95 ? ">99.9" : p.toFixed(1));
const PAGE = 20;

const fmtInt = (x) => Number(x).toLocaleString("en-US");
const fmtDistance = (d) => (d >= 1000 ? `${(d / 1000).toFixed(d >= 100000 ? 0 : 1)} kb` : `${d} bp`);
const fmtQ = (q) => (q < 0.001 ? q.toExponential(1) : q.toFixed(3));

// Cis-regulatory elements of the gene in one cell type: candidate elements at a promoter, proximal elements
// (1-10 kb from the nearest TSS) and distal elements with a significant Hi-C interaction with a promoter of the gene.
// A gene has a promoter at the TSS of every transcript, so distal rows also name the TSS that is in contact.
// Predicted rows: links of CisLink-Extended in the top 2% of the cell type without a significant Hi-C interaction.
// Every scored pair shows its CisLink-Extended percentile in the cell type and the element's rank for the gene.
const GeneElements = ({ gene, celltype, cellLabel, data }) => {
    const [shown, setShown] = useState("all");
    const [offset, setOffset] = useState(0);

    useEffect(() => {
        setShown("all");
        setOffset(0);
    }, [gene, celltype]);

    if (!data) return <div>Loading cis-regulatory elements...</div>;
    const { counts, elements, n_tss, n_promoter_bins } = data;
    const rows = shown === "all" ? elements : shown === "high" ? elements.filter((e) => e.confidence === "high") : elements.filter((e) => e.class === shown);

    const downloadCSV = () => {
        const headers = ["class", "chr", "element_start", "element_end", "nearest_tss", "distance_to_nearest_tss", "contact_tss", "distance_to_contact_tss",
            "element_signal", "hic_contacts", "observed_over_expected", "q_value", "on_loop", "confidence",
            "cislink_extended_percentile_in_cell", "cislink_extended_rank_in_gene", "elements_scored_for_gene", "hic_status_of_predicted_link", "credible_set_variants"];
        const lines = elements.map((e) => [
            e.class, e.chr, e.el_start, e.el_end, e.tss, e.distance, e.tss_contact ?? "", e.distance_contact ?? "",
            e.el_signal ?? "", e.hic_count ?? "", e.hic_ratio ?? "", e.q ?? "",
            e.class === "distal" ? (e.loop ? "yes" : "no") : "", e.confidence ?? "",
            e.extended_percentile ?? "", e.extended_rank_in_gene ?? "", e.n_elements_of_gene ?? "", e.hic_status ?? "",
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
                        Candidate elements are open-chromatin regions of {cellLabel}. A gene has a promoter at the transcription
                        start site (TSS) of every transcript, as in CisLink{n_tss > 1 ? <>; {gene} has {n_tss} TSSs in {n_promoter_bins} 5-kb
                        bin{n_promoter_bins > 1 ? "s" : ""}</> : n_tss === 1 ? <>; {gene} has one TSS</> : null}.{" "}
                        <strong>Promoter</strong>: within 1 kb of a TSS of the gene (any transcript). <strong>Proximal</strong>: 1-10 kb
                        from the nearest TSS; Hi-C cannot separate contacts this close from the background, so these are listed
                        by distance with the contact count (2-kb bins) and no test. <strong>Distal</strong>: 10 kb - 1 Mb, with a
                        Hi-C interaction with a promoter of the gene that is significant for the distance (5-kb bins, q &lt; 0.05);
                        the TSS in contact is given when it is not the nearest one; <em>high confidence</em> when q &lt; 0.01
                        and the pair lies on a chromatin loop. Elements in the same 5-kb bin share one test, so they show the same Hi-C values.{" "}
                        <strong>CisLink-Extended</strong>: the link score of the element (scored at its centre) as a percentile among all
                        element-gene pairs of {cellLabel}, and the element&apos;s rank among the elements scored for {gene}.{" "}
                        <strong>CisLink-predicted links</strong>: links in the top 2% of CisLink-Extended in {cellLabel} that have no significant
                        Hi-C interaction; they are predictions, not measured contacts.
                        {celltype === "Osteocyte" ? <>{" "}{MARKS_TEXT}: the link enters or leaves the top 2% of the cell type, or
                            the first rank among the gene&apos;s elements, when the osteoblast&apos;s observed histone marks replace the
                            five imputed by ChromImpute (hover for the values).</> : null}
                    </p>
                    <div className="gene-elements-filter">
                        {[{ key: "all", label: "All", n: elements.length }, ...CLASSES.filter((c) => c.key !== "predicted").map((c) => ({ ...c, n: counts[c.key] })),
                            { key: "high", label: "Distal, high confidence", n: counts.high },
                            { key: "predicted", label: "CisLink-predicted links", n: counts.predicted ?? 0 }].map((c) => (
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
                                    <th title="Distance from the element to the nearest TSS of the gene (any transcript)">Distance to nearest TSS</th>
                                    <th title="Distal elements: the TSS of the gene whose promoter is in contact with the element, and its distance from the element">Contact TSS</th>
                                    <th title="Signal of the open-chromatin peak">Element signal</th>
                                    <th title="Hi-C contacts between the bin of the promoter (nearest TSS for proximal elements, contact TSS for distal ones) and the element bin">Hi-C contacts</th>
                                    <th title="Contacts relative to the expectation for the distance">Observed / expected</th>
                                    <th>q value</th>
                                    <th title="The pair lies on a chromatin loop (HiCCUPS)">Loop</th>
                                    <th>Confidence</th>
                                    <th title="CisLink-Extended score of the element-gene link as a percentile among all element-gene pairs of the cell type (element-level: scored at the element centre)">CisLink-Extended (percentile in cell)</th>
                                    <th title="Rank of the element among the candidate elements scored for this gene in this cell type, by CisLink-Extended">Rank in gene</th>
                                    <th>Fine-mapped variants in the element</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.slice(offset, offset + PAGE).map((e) => (
                                    <tr key={`${e.class}-${e.el_start}-${e.el_end}`} className={`gene-element-${e.class}`}>
                                        <td>{CLASSES.find((c) => c.key === e.class)?.label}</td>
                                        <td>{e.chr}:{fmtInt(e.el_start + 1)}-{fmtInt(e.el_end)}</td>
                                        <td>{fmtDistance(e.distance)}</td>
                                        <td>
                                            {e.tss_contact === undefined ? "" : e.tss_contact === e.tss ? <span className="gene-elements-muted">nearest TSS</span> : (
                                                <span title={`TSS at ${e.chr}:${fmtInt(e.tss_contact)}`}>
                                                    {fmtInt(e.tss_contact)} <span className="gene-elements-muted">({fmtDistance(e.distance_contact)})</span>
                                                </span>
                                            )}
                                        </td>
                                        <td>{e.el_signal === undefined ? "" : e.el_signal.toFixed(1)}</td>
                                        <td>{e.hic_count === undefined ? "" : fmtInt(e.hic_count)}</td>
                                        <td>{e.hic_ratio === undefined ? "" : e.hic_ratio.toFixed(2)}</td>
                                        <td>{e.class === "distal" ? fmtQ(e.q) : e.class === "proximal" ? <span className="gene-elements-muted">not tested</span> : ""}</td>
                                        <td>{e.class === "distal" ? (e.loop ? "yes" : "—") : ""}</td>
                                        <td>{e.confidence === "high" ? <span className="gene-elements-high">High confidence</span> : e.confidence === "standard" ? "Standard"
                                            : e.class === "predicted" ? <span className="gene-elements-muted" title="What Hi-C shows for this pair">CisLink-predicted link; Hi-C: {HIC_STATUS[e.hic_status] || e.hic_status}</span> : ""}</td>
                                        <td>{e.extended_percentile === undefined ? "" : fmtPercentile(e.extended_percentile)}<MarksDiamond o={e.obmarks} /></td>
                                        <td>{e.extended_rank_in_gene === undefined ? "" : <>{e.extended_rank_in_gene} <span className="gene-elements-muted">of {e.n_elements_of_gene}</span></>}</td>
                                        <td>
                                            {(e.variants || []).map((v, i) => (
                                                <span key={`${v.variant_hg38}-${v.cs_uid}`}>
                                                    {i > 0 ? "; " : ""}
                                                    <Link className="phenotype-link" to={`/loci/${v.locus_id}?celltype=${celltype}`}
                                                        title={`${v.phenotype_id}, credible set ${setNumber(v.cs_uid)}, PIP ${v.pip.toFixed(2)}`}>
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
                    {celltype === "Osteocyte" && (data.obmarksOnly || []).length > 0 && (
                        <details className="obmarks-only">
                            <summary>Links in the top 2% only with the osteoblast&apos;s observed marks ({data.obmarksOnly.length})</summary>
                            <p className="phenotype-note">
                                Element-gene pairs without a listed Hi-C pair that reach the top 2% of CisLink-Extended in
                                osteocyte-lineage cells only when the osteoblast&apos;s observed histone marks replace the five
                                imputed ones. They are not shown in the table or the genome view, which use the imputed marks.
                            </p>
                            <div className="table-wrapper">
                                <table className="table gene-elements-table">
                                    <thead>
                                        <tr><th>Element (GRCh38)</th><th>Distance to nearest TSS</th><th>Percentile, osteoblast&apos;s observed marks</th>
                                            <th>Rank in gene, osteoblast&apos;s observed marks</th><th>Percentile, imputed marks</th><th>Hi-C</th></tr>
                                    </thead>
                                    <tbody>
                                        {data.obmarksOnly.map((o) => (
                                            <tr key={`${o.chr}:${o.el_start}`}>
                                                <td>{o.chr}:{fmtInt(o.el_start + 1)}-{fmtInt(o.el_end)}</td>
                                                <td>{o.distance_nearest_tss === undefined ? "" : fmtDistance(o.distance_nearest_tss)}</td>
                                                <td>{fmtPercentile(o.extended_percentile_obmarks)}</td>
                                                <td>{o.extended_rank_in_gene_obmarks} <span className="gene-elements-muted">of {o.n_elements_of_gene_obmarks}</span></td>
                                                <td>{fmtPercentile(o.extended_percentile)}</td>
                                                <td>{HIC_STATUS[o.hic_status] || o.hic_status}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </details>
                    )}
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
