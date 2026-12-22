import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CELLS, T70, T50, scoreColor, textColor, fmtScore, RANK_COMBINED, RANK_PIP, BASE_MARKS_TEXT, CAPPED_SHORT, LOW_PURITY_TEXT, fmSummary, SET_CHIPS_LEGEND, variantName } from "./phenotypeShared.js";
import VariantLink from "./VariantLink.jsx";
import "./phenotypes.css";

const PAGE_SIZE = 25;

// /phenotypes/:Id: the phenotype's fine-mapped loci, each with its top-ranked gene in every cell type
const Phenotype = () => {
    const { Id } = useParams();
    const [data, setData] = useState(null);
    const [error, setError] = useState("");
    const [filter, setFilter] = useState("");
    const [page, setPage] = useState(0);

    useEffect(() => {
        setData(null);
        fetch(`${import.meta.env.VITE_EXPRESS_URL}/phenotypes/${encodeURIComponent(Id)}`)
            .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
            .then(setData)
            .catch((status) => setError(status === 404 ? `Phenotype not found: ${Id}` : "Could not load the phenotype"));
    }, [Id]);

    const loci = useMemo(() => {
        if (!data) return [];
        const q = filter.trim().toUpperCase();
        if (!q) return data.loci;
        return data.loci.filter((l) => variantName(l.lead_rsid, l.lead_variant_hg38).toUpperCase().includes(q)
            || l.candidate_genes.some((g) => g.toUpperCase() === q || (q.length > 2 && g.toUpperCase().startsWith(q))));
    }, [data, filter]);

    if (error) return <h1 className="phenotype-h1">{error}</h1>;
    if (!data) return <h1 className="phenotype-h1">Loading...</h1>;
    const { phenotype } = data;
    const pages = Math.max(1, Math.ceil(loci.length / PAGE_SIZE));
    const shown = loci.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

    return (
        <div className="phenotype-page">
            <h1 className="phenotype-h1">{phenotype.name}</h1>
            <p className="phenotype-note">
                {phenotype.n_loci} loci, {phenotype.n_credible_sets} 95% credible sets. Fine-mapping: {phenotype.finemapping}
                {" "}(N = {phenotype.finemapping_n?.toLocaleString()}).
                {phenotype.fm_counts ? <>{" "}<span title={SET_CHIPS_LEGEND}>Credible sets by method: {fmSummary(phenotype.fm_counts)}.</span></> : ""}
                {" "}Locus plots: {phenotype.locus_plot_sumstats}.
                {/* only phenotypes curated by MSK-KP have a portal page (Tier 1, fracture, grip strength) */}
                {phenotype.mskkp_phenotype && <>{" "}<a className="phenotype-link" target="_blank" rel="noreferrer"
                    href={`https://msk.hugeamp.org/phenotype.html?phenotype=${encodeURIComponent(phenotype.mskkp_phenotype)}`}>
                    View in the Musculoskeletal Knowledge Portal</a></>}
            </p>
            <p className="phenotype-note">
                Each cell shows the top-ranked target gene of the locus in that cell type, ranked by{" "}
                <strong>{phenotype.ranking === "combined" ? RANK_COMBINED : RANK_PIP}</strong> (colour = CisLink-Base
                score of the driving variant; {BASE_MARKS_TEXT}; † the credible set has no variant with PIP above 0.1, so
                all its variants are used). Scores rank candidate genes; they are not probabilities in these cells.
                {phenotype.tier === 2 && phenotype.tier_note ? ` Tier 2: ${phenotype.tier_note}.` : ""}
            </p>
            <div className="phenotype-toolbar">
                <input className="phenotype-filter" placeholder="Filter by candidate gene or lead rsID" value={filter}
                    onChange={(e) => { setFilter(e.target.value); setPage(0); }} />
                <span>{loci.length} loci</span>
            </div>
            <div className="table-wrapper phenotype-table-wrapper">
                <table className="table phenotype-table">
                    <thead>
                        <tr>
                            <th>LOCUS</th>
                            <th>REGION (GRCh38)</th>
                            <th>LEAD</th>
                            <th>-LOG10 P</th>
                            <th>CREDIBLE SETS</th>
                            {CELLS.map((c) => <th key={c.key}>{c.label.toUpperCase()}</th>)}
                        </tr>
                    </thead>
                    <tbody>
                        {shown.map((l) => (
                            <tr key={l.locus_id}>
                                <td><Link className="phenotype-link" to={`/loci/${l.locus_id}`}>{l.locus_id}</Link></td>
                                <td>{l.chrom}:{l.start.toLocaleString()}-{l.end.toLocaleString()}</td>
                                <td><VariantLink rsid={l.lead_rsid} id={l.lead_variant_hg38} chrom={l.chrom} pos={l.lead_pos38} /></td>
                                <td>{l.top_log_pvalue?.toFixed(1)}</td>
                                <td>{l.n_credible_sets}</td>
                                {(l.unranked_sets ?? l.capped_sets) > 0 && (l.unranked_sets ?? l.capped_sets) === l.n_credible_sets && Object.keys(l.top_genes).length === 0
                                    ? (() => {
                                        // every credible set of the locus is without a gene ranking: low purity (or the
                                        // size cap of exports made before the purity rule)
                                        const text = l.low_purity_sets > 0 ? LOW_PURITY_TEXT : CAPPED_SHORT;
                                        return <td colSpan={CELLS.length} className="capped-set-note" title={text}>{text}</td>;
                                    })()
                                    : CELLS.map((c) => {
                                    const t = l.top_genes[c.key];
                                    return (
                                        <td key={c.key} className="heat-cell"
                                            style={{ background: scoreColor(t?.score), color: textColor(t?.score),
                                                     fontWeight: t && t.score >= T70 ? "bold" : "normal" }}
                                            title={t ? `${t.gene}: CisLink-Base ${fmtScore(t.score)}` : ""}>
                                            {t?.gene}{t && t.score >= T50 ? " ★" : ""}{t?.used_all_variants ? " †" : ""}
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div className="phenotype-pager">
                <button disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
                <span>Page {page + 1} of {pages}</span>
                <button disabled={page + 1 >= pages} onClick={() => setPage(page + 1)}>Next</button>
            </div>
        </div>
    );
};

export default Phenotype;
