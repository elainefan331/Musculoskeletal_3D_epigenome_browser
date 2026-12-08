import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import LocusPlotPanel from "../../components/LocusPlotPanel.jsx";
import IgvLocus from "../../components/IgvLocus.jsx";
import { CELLS, T70, T50, scoreColor, textColor, fmtScore } from "./phenotypeShared.js";
import "./phenotypes.css";

const VARIANTS_SHOWN = 10;

// /loci/:Id: locus plot, candidate genes ranked in one cell type (scores in all 5), credible sets, and the 3D view
const Locus = () => {
    const { Id } = useParams();
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const [data, setData] = useState(null);
    const [assoc, setAssoc] = useState(null);
    const [plotGenes, setPlotGenes] = useState([]);
    const [plotTracks, setPlotTracks] = useState(null);
    const [error, setError] = useState("");
    const [csFilter, setCsFilter] = useState("all");
    const cellParam = CELLS.find((c) => c.igv.toLowerCase() === (params.get("celltype") || "").toLowerCase())?.key;
    const [cellKey, setCellKey] = useState(cellParam || "osteoblast");
    const [sortKey, setSortKey] = useState("rank");
    const [openSets, setOpenSets] = useState({});

    useEffect(() => {
        setData(null);
        setAssoc(null);
        const api = import.meta.env.VITE_EXPRESS_URL;
        fetch(`${api}/phenotypes/loci/${encodeURIComponent(Id)}`)
            .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
            .then((d) => {
                setData(d);
                // without a cell type in the URL, start in the phenotype's own cell type (e.g. myotube for lean mass)
                if (!cellParam && CELLS.some((c) => c.key === d.phenotype.default_cell)) setCellKey(d.phenotype.default_cell);
            })
            .catch((status) => setError(status === 404 ? `Locus not found: ${Id}` : "Could not load the locus"));
        fetch(`${api}/phenotypes/loci/${encodeURIComponent(Id)}/assoc`)
            .then((res) => (res.ok ? res.json() : null))
            .then(setAssoc);
        setPlotGenes([]);
        fetch(`${api}/phenotypes/loci/${encodeURIComponent(Id)}/genes`)
            .then((res) => (res.ok ? res.json() : []))
            .then(setPlotGenes)
            .catch(() => setPlotGenes([]));
    }, [Id]);

    const cell = CELLS.find((c) => c.key === cellKey);

    // candidate elements and Hi-C interactions of the chosen cell type, drawn under the regional plot
    useEffect(() => {
        let current = true;
        setPlotTracks(null);
        fetch(`${import.meta.env.VITE_EXPRESS_URL}/phenotypes/loci/${encodeURIComponent(Id)}/elements?celltype=${cell.igv}`)
            .then((res) => (res.ok ? res.json() : null))
            .then((d) => { if (current) setPlotTracks(d); })
            .catch(() => {});
        return () => { current = false; };
    }, [Id, cell.igv]);

    // genes ranked first for a credible set of the locus in the chosen cell type, emphasised in the plot
    const topGenes = useMemo(
        () => [...new Set((data?.genes || []).filter((g) => g.cell === cellKey && g.rank === 1).map((g) => g.gene))],
        [data, cellKey],
    );

    // One row per gene. Ranks and scores are those of the chosen cell type; with "All credible sets", a gene takes the
    // credible set in which it ranks best. The five cell columns show the CisLink score of the driving variant.
    const geneRows = useMemo(() => {
        if (!data) return [];
        // evidence behind a rank, to order genes that hold the same rank in different credible sets
        const ev = (g) => g.combined ?? g.cislink_pip ?? g.score;
        const better = (a, b) => !b || a.rank < b.rank || (a.rank === b.rank && ev(a) > ev(b));
        const rows = {};
        for (const g of data.genes) {
            if (csFilter !== "all" && g.cs_uid !== csFilter) continue;
            const r = (rows[g.gene] ??= { gene: g.gene, cells: {} });
            if (better(g, r.cells[g.cell])) r.cells[g.cell] = g;
            r.is_nearest = r.is_nearest || g.is_nearest;
        }
        const list = Object.values(rows).map((r) => ({ ...r, sel: r.cells[cellKey] })).filter((r) => r.sel);
        const by = {
            rank: (a, b) => a.sel.rank - b.sel.rank || ev(b.sel) - ev(a.sel),
            cislink: (a, b) => (b.sel.cislink_pip ?? b.sel.score) - (a.sel.cislink_pip ?? a.sel.score),
            score: (a, b) => b.sel.score - a.sel.score || ev(b.sel) - ev(a.sel),
            pops: (a, b) => (b.sel.pops ?? -Infinity) - (a.sel.pops ?? -Infinity),
        };
        return list.sort(by[sortKey]);
    }, [data, csFilter, cellKey, sortKey]);

    // Hi-C evidence between the variants of one credible set and a gene in the chosen cell type; a row takes the
    // credible set it shows (with "All credible sets", the set in which the gene ranks best)
    const hicBySetGene = useMemo(() => {
        const m = {};
        for (const h of data?.hic || []) if (h.cell === cellKey) m[`${h.cs_uid}|${h.gene}`] = h;
        return m;
    }, [data, cellKey]);
    const hicFor = (r) => hicBySetGene[`${r.sel.cs_uid}|${r.gene}`];
    const hicText = (h) => {
        if (!h) return "";
        const ratio = h.hic_ratio === undefined ? "" : ` ${h.hic_ratio.toFixed(1)}×`;
        if (h.level === "bin") return `Bin contact${ratio}`;
        if (h.class === "promoter") return "Promoter element";
        if (h.class === "proximal") return "Proximal element";
        return `Distal${h.confidence === "high" ? ", high confidence" : ""}${ratio}`;
    };
    const hicTitle = (h) => !h ? "" : (h.level === "bin"
        ? `${h.variant} (PIP ${h.pip?.toFixed(2)}) lies in a 5-kb bin with a significant Hi-C contact with a promoter of the gene (q ${h.q}); the variant is not in a candidate element with a gene pair`
        : h.class === "distal"
        ? `${h.variant} (PIP ${h.pip?.toFixed(2)}) lies in a candidate element with a significant Hi-C interaction with a promoter of the gene (q ${h.q})`
        : `${h.variant} (PIP ${h.pip?.toFixed(2)}) lies in a ${h.class} candidate element of the gene`) + "; from the credible set shown in this row";

    const variantsBySet = useMemo(() => {
        const m = {};
        for (const v of data?.variants || []) (m[v.cs_uid] ??= []).push(v);
        return m;
    }, [data]);

    if (error) return <h1 className="phenotype-h1">{error}</h1>;
    if (!data) return <h1 className="phenotype-h1">Loading...</h1>;
    const { phenotype, locus, variants, genes } = data;
    const combined = phenotype.ranking === "combined";   // the phenotype has PoPS scores
    const pad = 50000;
    const view = { start: Math.max(1, locus.start - pad), end: locus.end + pad };
    const toVariant = (rsid) => navigate(`/variants/${rsid}?celltype=${cell.igv}`);

    return (
        <div className="phenotype-page">
            <h1 className="phenotype-h1">
                <Link className="phenotype-link" to={`/phenotypes/${phenotype.phenotype_id}`}>{phenotype.name}</Link>
                {" "}· {locus.locus_id}
            </h1>
            <p className="phenotype-note">
                {locus.chrom}:{locus.start.toLocaleString()}-{locus.end.toLocaleString()} (GRCh38) · lead {locus.lead_rsid}
                {" "}· -log10 p {locus.top_log_pvalue?.toFixed(1)} · {locus.n_credible_sets} credible set(s)
            </p>

            <h2 className="phenotype-h2">Regional association</h2>
            <p className="phenotype-note">
                Colour: r² to the lead variant (1000 Genomes EUR, for display); marker shape: credible set. Second panel:
                posterior inclusion probability (PIP) of credible-set variants. Tracks: candidate elements of {cell.label}{" "}
                that are linked to a gene, and their significant Hi-C interactions with promoters. Genes ranked first for a
                credible set in {cell.label} are in red. Drag to pan; use the buttons, a double-click, the keyboard, or
                Ctrl/Cmd with the mouse wheel to zoom. Click a variant with an rsID to open its variant page, or a gene to
                open its gene page. The SVG and PNG buttons save the plot as shown.
            </p>
            {assoc ? (
                <LocusPlotPanel
                    assoc={assoc} genes={plotGenes} csVariants={variants} credibleSets={locus.credible_sets}
                    tracks={plotTracks} cellLabel={cell.label} topGenes={topGenes} fileName={`${locus.locus_id}_${cell.igv}`}
                    onVariantClick={toVariant} onGeneClick={(g) => navigate(`/genes/${g}?celltype=${cell.igv}`)}
                />
            ) : <p>Loading the locus plot...</p>}

            <h2 className="phenotype-h2">Candidate target genes</h2>
            <div className="phenotype-toolbar">
                <label>Credible set{" "}
                    <select value={csFilter} onChange={(e) => setCsFilter(e.target.value)}>
                        <option value="all">All credible sets</option>
                        {locus.credible_sets.map((s, i) => (
                            <option key={s.cs_uid} value={s.cs_uid}>
                                {`#${i + 1}: lead ${s.lead_rsid}, ${s.n_variants} variant${s.n_variants === 1 ? "" : "s"}, max PIP ${s.max_pip.toFixed(2)}`}
                            </option>
                        ))}
                    </select>
                </label>
                <label>Rank in{" "}
                    <select value={cellKey} onChange={(e) => setCellKey(e.target.value)}>
                        {CELLS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                    </select>
                </label>
                <label>Sort by{" "}
                    <select value={sortKey} onChange={(e) => setSortKey(e.target.value)}>
                        <option value="rank">{combined ? "Combined rank (PoPS × CisLink)" : "Rank (CisLink)"}</option>
                        <option value="cislink">CisLink × PIP</option>
                        <option value="score">CisLink score (driving variant)</option>
                        {combined && <option value="pops">PoPS</option>}
                    </select>
                </label>
            </div>
            <div className="table-wrapper phenotype-table-wrapper">
                <table className="table phenotype-table">
                    <thead>
                        <tr>
                            <th title={combined ? "Rank of the gene among the credible set's candidates by PoPS × CisLink" : "Rank by CisLink weighted by PIP"}>RANK</th>
                            <th>GENE</th>
                            <th title="Sum over the credible set's variants of PIP × CisLink-Base score, in the chosen cell type">CISLINK × PIP</th>
                            {combined && <th title="Polygenic Priority Score of the gene for this phenotype (the same in every cell type)">PoPS</th>}
                            {CELLS.map((c) => <th key={c.key}>{c.label.toUpperCase()}</th>)}
                            <th title={`Strongest Hi-C evidence in ${cell.label} between a variant of the credible set shown in the row and the gene; observed / expected contacts`}>HI-C</th>
                            <th>DRIVING VARIANT</th>
                            <th>PIP</th>
                            <th>DISTANCE TO TSS</th>
                            <th>NEAREST</th>
                        </tr>
                    </thead>
                    <tbody>
                        {geneRows.map((r) => (
                            <tr key={r.gene}>
                                <td title={combined && r.sel.combined !== undefined ? `Combined score ${r.sel.combined?.toPrecision(3)}; rank by CisLink alone ${r.sel.rank_cislink}` : ""}>
                                    {r.sel.rank}{r.sel.used_all_variants ? " †" : ""}
                                </td>
                                <td>
                                    <Link className="phenotype-link" to={`/genes/${r.gene}?celltype=${cell.igv}`}>{r.gene}</Link>
                                    {r.sel.agree_top2 ? <span title="In the top two by CisLink and by PoPS"> ✓</span> : ""}
                                </td>
                                <td>{(r.sel.cislink_pip ?? r.sel.score)?.toFixed(3)}</td>
                                {combined && <td>{r.sel.pops?.toFixed(2)}</td>}
                                {CELLS.map((c) => {
                                    const s = r.cells[c.key]?.score;
                                    return (
                                        <td key={c.key} className={`heat-cell${c.key === cellKey ? " heat-cell-selected" : ""}`}
                                            style={{ background: scoreColor(s), color: textColor(s), fontWeight: s >= T70 ? "bold" : "normal" }}>
                                            {fmtScore(s)}{s >= T50 ? " ★" : ""}
                                        </td>
                                    );
                                })}
                                <td title={hicTitle(hicFor(r))}>{hicText(hicFor(r))}</td>
                                <td>{r.sel.driver_variant}</td>
                                <td>{r.sel.driver_pip?.toFixed(3)}</td>
                                <td>{r.sel.distance?.toLocaleString()}</td>
                                <td>{r.is_nearest ? "yes" : ""}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <p className="phenotype-note">
                Genes are ranked within a credible set, in the chosen cell type, from the set's variants with PIP above
                0.1.{" "}
                {combined
                    ? "Combined rank: PoPS × CisLink-Base, exp(PoPS z-score) × Σ PIP × s / (1 − s), where s is the CisLink score of a variant for the gene. PoPS is a gene-level score and is the same in every cell type. ✓ in the top two by both CisLink and PoPS."
                    : "Rank: Σ PIP × CisLink-Base score (PoPS scores are not available for this phenotype yet)."}
                {" "}† the credible set has no variant with PIP above 0.1, so all its variants are used.
                The table can also be sorted by CisLink × PIP, by the CisLink score of the driving variant (the value
                in the cell-type columns, which ignores PIP){combined ? " or by PoPS" : ""}.
                Cell columns: CisLink-Base score of the driving variant; bold, above the 70%-recall threshold ({T70});
                ★ above the 50%-recall threshold ({T50}). Hi-C: the strongest measured evidence in the chosen cell type
                between a variant of the credible set shown in the row and the gene, as on the variant page: the
                variant lies in a candidate element of the gene (promoter; distal with a significant interaction,
                × observed / expected; proximal), or, for a variant outside the elements with gene pairs, its 5-kb
                bin is in contact with a promoter of the gene (a promoter at the TSS of every transcript). Scores rank candidates (K562 CRISPR scale) and are not
                probabilities in these cells. Osteocyte-lineage: H9-derived, in vitro differentiated cells.
            </p>

            <h2 className="phenotype-h2">Credible sets</h2>
            {locus.credible_sets.map((s, i) => {
                const vs = variantsBySet[s.cs_uid] || [];
                const open = openSets[s.cs_uid];
                const hasFinemap = vs.some((v) => v.pip_finemap !== null && v.pip_finemap !== undefined);
                return (
                    <div key={s.cs_uid} className="credible-set">
                        <button className="credible-set-toggle"
                            onClick={() => setOpenSets({ ...openSets, [s.cs_uid]: !open })}>
                            {open ? "▾" : "▸"} #{i + 1}: lead {s.lead_rsid} · {s.n_variants} variant{s.n_variants === 1 ? "" : "s"} · max PIP {s.max_pip.toFixed(3)}
                            {" "}· span {s.span_kb.toFixed(1)} kb{s.nearest_gene ? ` · nearest gene ${s.nearest_gene}` : ""}
                            {s.ld_source?.startsWith("UKB 40k") ? " · LD from a 40k UK Biobank subsample" : ""}
                        </button>
                        {open && (
                            <table className="table phenotype-table">
                                <thead>
                                    <tr><th>RSID</th><th>VARIANT (GRCh38)</th><th>PIP (SuSiE)</th>{hasFinemap && <th>PIP (FINEMAP)</th>}<th>MAF</th></tr>
                                </thead>
                                <tbody>
                                    {vs.slice(0, VARIANTS_SHOWN).map((v) => (
                                        <tr key={v.variant_hg38}>
                                            <td><Link className="phenotype-link" to={`/variants/${v.rsid}?celltype=${cell.igv}`}>{v.rsid}</Link></td>
                                            <td>{v.variant_hg38}</td>
                                            <td>{v.pip.toFixed(3)}</td>
                                            {hasFinemap && <td>{v.pip_finemap?.toFixed(3)}</td>}
                                            <td>{v.maf?.toFixed(4)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                        {open && vs.length > VARIANTS_SHOWN && (
                            <p className="phenotype-note">Top {VARIANTS_SHOWN} of {vs.length} variants by PIP.</p>
                        )}
                    </div>
                );
            })}

            <h2 className="phenotype-h2">3D view</h2>
            <div className="phenotype-toolbar">
                <label>Cell type{" "}
                    <select value={cellKey} onChange={(e) => setCellKey(e.target.value)}>
                        {CELLS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                    </select>
                </label>
            </div>
            <IgvLocus chrom={locus.chrom.replace("chr", "")} start={view.start} end={view.end}
                variants={variants} genes={genes} cell={cell} />
        </div>
    );
};

export default Locus;
