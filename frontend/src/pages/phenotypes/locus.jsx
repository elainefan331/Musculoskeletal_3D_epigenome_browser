import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import LocusPlotPanel, { r2Unavailable } from "../../components/LocusPlotPanel.jsx";
import IgvLocus from "../../components/IgvLocus.jsx";
import { CELLS, scoreColor, textColor, notRanked, RANK_COMBINED, RANK_PIP, BASE_MARKS_TEXT, pipHeader, setChips, SET_CHIPS_LEGEND, variantName, positionName, setNumber } from "./phenotypeShared.js";
import VariantLink from "./VariantLink.jsx";
import SetChips from "./SetChips.jsx";
import BaseScore from "./BaseScore.jsx";
import { EXT_T70, EXT_T50, canonicalCell } from "./phenotypeShared.js";
import "./phenotypes.css";

// CisLink-Extended of a gene in one cell, under its CisLink-Base score (A36 decision 4): E (bold) at Extended's
// 70%-recall threshold, E★ at its 50%-recall threshold, nothing below; the score and its variant in the tooltip.
// the cell type a locus opens in without celltype= in the URL: the phenotype's default_cell (myotube for muscle
// phenotypes, from the category in the export), otherwise osteoblast (user decision 2026-12-28)
const DEFAULT_CELL_TEXT = "The page opens in Myotube for muscle phenotypes and in Osteoblast for all others; choose another cell type under “Rank in”.";

// Osteocyte-lineage cells: both versions' scores, without markers (decision 2).
const ExtIndicator = ({ e, cell }) => {
    if (!e) return null;
    if (cell === "osteocyte") {
        const [a, b] = [e.osteocyte?.[0], e.osteocyte_obmarks?.[0]];
        if (a === undefined && b === undefined) return null;
        return (
            <div className="ext-indicator" title="CisLink-Extended, osteocyte-lineage: with ChromImpute-imputed marks / with the osteoblast's observed marks (no threshold markers)">
                Ext {a?.toFixed(2) ?? "–"} / {b?.toFixed(2) ?? "–"}
            </div>
        );
    }
    const x = e[cell];
    if (!x || x[0] < EXT_T70) return null;
    return (
        <div className="ext-indicator" style={{ fontWeight: "bold" }} title={`CisLink-Extended ${x[0].toFixed(3)} (variant ${x[1]})`}>
            E{x[0] >= EXT_T50 ? "★" : ""}
        </div>
    );
};

const VARIANTS_SHOWN = 10;
const MAX_WINDOW = 2_000_000;   // the plot window is widened to show target genes up to this width
const GENE_PAD = 50_000;   // room around a target gene so that its name is drawn inside the window
const ASSOC_PAD = 250_000;   // the association window: the credible-set span of the locus +/- 250 kb (locus_assoc)

// /loci/:Id: locus plot, candidate genes ranked in one cell type (scores in all 5), credible sets, and the 3D view
const Locus = () => {
    const { Id } = useParams();
    const [params] = useSearchParams();
    const navigate = useNavigate();
    const [data, setData] = useState(null);
    // undefined while loading; null when the phenotype has no locus-plot data (Tier 2 PICS terms: lead variants only)
    const [assoc, setAssoc] = useState(undefined);
    const [plotGenes, setPlotGenes] = useState([]);
    const [plotTracks, setPlotTracks] = useState(null);
    const [error, setError] = useState("");
    const [csFilter, setCsFilter] = useState("all");
    const cellParam = CELLS.find((c) => c.igv === canonicalCell(params.get("celltype") || ""))?.key;
    const [cellKey, setCellKey] = useState(cellParam || "osteoblast");
    const [sortKey, setSortKey] = useState("rank");
    const [openSets, setOpenSets] = useState({});
    const [showAll, setShowAll] = useState(false);
    // "Show CisLink-Extended" (A36 decision 4): off by default
    const [showExt, setShowExt] = useState(false);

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
        // 204: the locus has no plot data
        fetch(`${api}/phenotypes/loci/${encodeURIComponent(Id)}/assoc`)
            .then((res) => (res.status === 200 ? res.json() : null))
            .then(setAssoc);
    }, [Id]);

    const cell = CELLS.find((c) => c.key === cellKey);

    // Hi-C evidence between the variants of one credible set and a gene in the chosen cell type; a row takes the
    // credible set it shows (with "All credible sets", the set in which the gene ranks best)
    const hicBySetGene = useMemo(() => {
        const m = {};
        for (const h of data?.hic || []) if (h.cell === cellKey) m[`${h.cs_uid}|${h.gene}`] = h;
        return m;
    }, [data, cellKey]);

    // The plot window: the association window, widened to include the genes the evidence points to in the chosen
    // cell type (the first-ranked gene of every credible set and the genes with Hi-C evidence from the selected set),
    // nearest first, up to MAX_WINDOW. Genes that do not fit are named under the plot.
    const plotWindow = useMemo(() => {
        if (!assoc || !data) return null;
        const rows = [...data.genes, ...(data.more_genes || [])].filter((g) => g.cell === cellKey && g.tss);
        const tss = {};
        for (const g of rows) tss[g.gene] ??= g.tss;
        const targets = new Set(rows.filter((g) => g.rank === 1).map((g) => g.gene));
        for (const g of rows) {
            if ((csFilter === "all" || g.cs_uid === csFilter) && hicBySetGene[`${g.cs_uid}|${g.gene}`]) targets.add(g.gene);
        }
        const mid = (assoc.start + assoc.end) / 2;
        let start = assoc.start, end = assoc.end;
        const outside = [];
        for (const gene of [...targets].sort((a, b) => Math.abs(tss[a] - mid) - Math.abs(tss[b] - mid))) {
            const s = Math.min(start, tss[gene] - GENE_PAD), e = Math.max(end, tss[gene] + GENE_PAD);
            if (e - s <= MAX_WINDOW) { start = s; end = e; } else outside.push(gene);
        }
        return { start: Math.max(1, Math.round(start)), end: Math.round(end), widened: start < assoc.start || end > assoc.end, outside };
    }, [assoc, data, cellKey, csFilter, hicBySetGene]);

    // genes and the chosen cell type's candidate elements and Hi-C interactions in the plot window
    const winKey = plotWindow ? `start=${plotWindow.start}&end=${plotWindow.end}` : null;
    useEffect(() => {
        if (!winKey) return;
        let current = true;
        const base = `${import.meta.env.VITE_EXPRESS_URL}/phenotypes/loci/${encodeURIComponent(Id)}`;
        fetch(`${base}/genes?${winKey}`)
            .then((res) => (res.ok ? res.json() : []))
            .then((g) => { if (current) setPlotGenes(g); })
            .catch(() => {});
        setPlotTracks(null);
        fetch(`${base}/elements?celltype=${cell.igv}&${winKey}`)
            .then((res) => (res.ok ? res.json() : null))
            .then((d) => { if (current) setPlotTracks(d); })
            .catch(() => {});
        return () => { current = false; };
    }, [Id, cell.igv, winKey]);

    // genes ranked first for a credible set of the locus in the chosen cell type, emphasised in the plot
    const topGenes = useMemo(
        () => [...new Set((data?.genes || []).filter((g) => g.cell === cellKey && g.rank === 1).map((g) => g.gene))],
        [data, cellKey],
    );

    // One row per gene. Ranks and scores are those of the chosen cell type; with "All credible sets", a gene takes the
    // credible set in which it ranks best. The five cell columns show the CisLink score of the driving variant.
    const geneRows = useMemo(() => {
        if (!data) return [];
        // genes below the first four or five of a credible set: all of them on request, otherwise only those with
        // Hi-C evidence from their credible set in the chosen cell type
        const extra = (data.more_genes || []).filter((g) => showAll
            || (g.cell === cellKey && hicBySetGene[`${g.cs_uid}|${g.gene}`]));
        // evidence behind a rank, to order genes that hold the same rank in different credible sets
        const ev = (g) => g.combined ?? g.cislink_pip ?? g.score;
        const better = (a, b) => !b || a.rank < b.rank || (a.rank === b.rank && ev(a) > ev(b));
        const rows = {};
        for (const g of [...data.genes, ...extra.map((x) => ({ ...x, unlisted: true }))]) {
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
    }, [data, csFilter, cellKey, sortKey, showAll, hicBySetGene]);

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
    // the credible sets in the order and with the number of their ID <phenotype>|<locus_id>|<n>, the one number every
    // page uses (variant and gene pages, plot legend, 3D view, API)
    const csets = [...locus.credible_sets].map((s) => ({ ...s, n: Number(setNumber(s.cs_uid)) })).sort((a, b) => a.n - b.n);
    // sets without a gene ranking (low purity; more than 1,000 variants in exports made before the purity rule): a
    // note in place of their gene ranking; the table is left out when every set shown is such a set
    const cappedShown = csets
        .filter((s) => notRanked(s) && (csFilter === "all" || s.cs_uid === csFilter));
    const nShown = csFilter === "all" ? locus.credible_sets.length : 1;
    const showRanking = cappedShown.length < nShown;
    // under the plot: the Hi-C contacts of a capped set are measured data, drawn as for any set
    const plotCaption = cappedShown.length === 0 ? null
        : nShown === 1 || cappedShown.length === nShown ? "Hi-C contacts are shown as measured data; genes are not ranked for this set."
            : `Hi-C contacts are shown as measured data; genes are not ranked for credible set${cappedShown.length === 1 ? "" : "s"} ${cappedShown.map((s) => `#${s.n}`).join(", ")}.`;
    // the set's warning label (low purity, or the size cap of older exports), e.g. "low purity 0.21 — genes not ranked"
    const cappedNotes = cappedShown.map((s) => {
        const text = setChips(s).find((c) => /genes not ranked/.test(c.text))?.text ?? "genes not ranked";
        return nShown === 1 ? `${text.charAt(0).toUpperCase()}${text.slice(1)}.` : `Credible set #${s.n}: ${text}.`;
    });
    // number (#1, #2, ...) and lead of each credible set, for the gene table's set column
    const setNo = Object.fromEntries(csets.map((s) => [s.cs_uid, { n: s.n, lead: variantName(s.lead_rsid, s.lead_variant_hg38) || positionName(s.chrom ?? locus.chrom, s.lead_pos38) }]));
    const allSets = csFilter === "all" && locus.credible_sets.length > 1;
    const rankName = combined ? RANK_COMBINED : RANK_PIP;
    // the column the rows are ordered by: shaded, so the order can be read off the table
    const sortCol = sortKey === "rank" ? (combined ? "combined" : "cislink") : sortKey;
    const sc = (col) => (col === sortCol ? "sort-col" : undefined);
    // The 3D view opens on the regional plot's window (the credible-set span +/- 250 kb, widened to the target genes),
    // the same base window for a locus without a plot, widened further to the TSS of every candidate gene listed for
    // the chosen cell type, nearest first, up to MAX_WINDOW, so that the genes and the ends of the CisLink arcs are in
    // view. The credible-set span itself is marked as a region of interest.
    const view = (() => {
        const base = plotWindow ?? { start: Math.max(1, locus.start - ASSOC_PAD), end: locus.end + ASSOC_PAD };
        let s = base.start, e = base.end;
        const mid = (locus.start + locus.end) / 2;
        const tssList = [...new Set(genes.filter((g) => g.cell === cell.key && g.tss).map((g) => g.tss))]
            .sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid));
        for (const t of tssList) {
            const s2 = Math.min(s, t - GENE_PAD), e2 = Math.max(e, t + GENE_PAD);
            if (e2 - s2 <= MAX_WINDOW) { s = s2; e = e2; }
        }
        // no listed gene of this cell type in view (a gene desert, or sets without a gene ranking): widen to the nearer
        // of the protein-coding genes flanking the locus, however far, so that the view opens on a gene
        const flank = [...(data.flanking_genes || [])].sort((a, b) => Math.abs(a.tss - mid) - Math.abs(b.tss - mid))[0];
        if (flank && !tssList.some((t) => t >= s && t <= e)) { s = Math.min(s, flank.tss - GENE_PAD); e = Math.max(e, flank.tss + GENE_PAD); }
        return { start: Math.max(1, Math.round(s)), end: Math.round(e) };
    })();
    // a variantID (or an rsID for exports without normalised IDs)
    const toVariant = (id) => { if (id) navigate(`/variants/${id}?celltype=${cell.igv}`); };

    return (
        <div className="phenotype-page">
            <h1 className="phenotype-h1">
                <Link className="phenotype-link" to={`/phenotypes/${phenotype.phenotype_id}`}>{phenotype.name}</Link>
                {" "}· {locus.locus_id}
            </h1>
            <p className="phenotype-note">
                {locus.chrom}:{locus.start.toLocaleString()}-{locus.end.toLocaleString()} (GRCh38) · lead <VariantLink rsid={locus.lead_rsid} id={locus.lead_variant_hg38} celltype={cell.igv} chrom={locus.chrom} pos={locus.lead_pos38} />
                {" "}· -log10 p {locus.top_log_pvalue?.toFixed(1)} · {locus.n_credible_sets} credible set(s)
            </p>

            <h2 className="phenotype-h2">Regional association</h2>
            <p className="phenotype-note">
                {locus.lead_source === "set_lead_no_plotted_variant_in_bounds"
                    ? <>Locus lead: no variant of the summary statistics drawn here lies within the span of the locus&apos;s
                        credible sets, so the lead is the credible-set lead with the strongest fine-mapping association
                        (named in the header; its −log10 p there is from the fine-mapping statistics, and it is not among the
                        points drawn).</>
                    : <>Locus lead: the variant with the lowest p in the summary statistics drawn here, within the span of
                        the locus&apos;s credible sets (named in the header with its −log10 p; each credible set also has its
                        own lead).</>}{" "}
                Colour: r² to the locus lead (1000 Genomes EUR, for display)
                {assoc && r2Unavailable(assoc) ? <strong> — the lead is not in the LD panel, so r² is not available and the points are grey</strong> : null};
                marker shape: credible set. Second panel:
                posterior inclusion probability (PIP) of credible-set variants. Tracks: candidate elements of {cell.label}{" "}
                that are linked to a gene, and their significant Hi-C interactions with promoters. Genes ranked first for a
                credible set in {cell.label} are in red. Drag to pan; use the buttons, a double-click, the keyboard, or
                Ctrl/Cmd with the mouse wheel to zoom. Click a variant with an rsID to open its variant page, or a gene to
                open its gene page. The SVG and PNG buttons save the plot as shown.
            </p>
            {assoc ? (
                <LocusPlotPanel
                    assoc={assoc} leadName={locus.lead_rsid || locus.lead_variant_hg38} window={plotWindow} genes={plotGenes} csVariants={variants} credibleSets={csets}
                    tracks={plotTracks} cellLabel={cell.label} topGenes={topGenes} fileName={`${locus.locus_id}_${cell.igv}`}
                    selectedSet={csFilter} caption={plotCaption}
                    exportTitle={`${phenotype.name}, ${locus.locus_id}, ${cell.label}${csFilter === "all" ? "" : `, credible set #${setNumber(csFilter)}`}`}
                    onVariantClick={toVariant} onGeneClick={(g) => navigate(`/genes/${g}?celltype=${cell.igv}`)}
                />
            ) : assoc === null ? <p className="phenotype-note">No regional association plot for this locus
                {locus.credible_sets.length > 0 && locus.credible_sets.every((s) => s.fm_method === "PICS")
                    ? ": the phenotype has no genome-wide summary statistics in the atlas (fine-mapped from its lead variants with PICS)" : ""};
                its credible sets and candidate genes are shown below.</p> : <p>Loading the locus plot...</p>}
            {plotWindow && (plotWindow.widened || plotWindow.outside.length > 0) ? (
                <p className="phenotype-note">
                    {plotWindow.widened ? "The window is widened beyond the association data to show the genes the evidence points to. " : ""}
                    {plotWindow.outside.length > 0
                        ? `Outside the ${MAX_WINDOW / 1e6}-Mb window: ${plotWindow.outside.join(", ")}.` : ""}
                </p>
            ) : null}

            <h2 className="phenotype-h2">Candidate target genes</h2>
            <div className="phenotype-toolbar">
                <label>Credible set{" "}
                    <select value={csFilter} onChange={(e) => setCsFilter(e.target.value)}>
                        <option value="all">All credible sets</option>
                        {csets.map((s) => (
                            <option key={s.cs_uid} value={s.cs_uid}>
                                {`#${s.n}: lead ${variantName(s.lead_rsid, s.lead_variant_hg38) || positionName(s.chrom ?? locus.chrom, s.lead_pos38)}, ${s.n_variants.toLocaleString()} variant${s.n_variants === 1 ? "" : "s"}, max PIP ${s.max_pip.toFixed(2)}${typeof s.purity === "number" ? `, purity ${s.purity.toFixed(2)}` : s.purity_status === "not_assessable" ? ", purity not assessable" : ""}${notRanked(s) ? " (genes not ranked)" : ""}`}
                            </option>
                        ))}
                    </select>
                </label>
                <label>Rank in{" "}
                    <select value={cellKey} onChange={(e) => setCellKey(e.target.value)}>
                        {CELLS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                    </select>
                </label>
                <label title="Each credible set lists its first four or five genes in each cell type; genes ranked lower are added when they have Hi-C evidence from the set">
                    <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
                    {" "}Show all candidate genes
                </label>
                <label title="CisLink-Extended in each cell, against its own thresholds: E at its 70%-recall threshold (0.269), E★ at its 50%-recall threshold (0.565); osteocyte-lineage cells show both versions' scores">
                    <input type="checkbox" checked={showExt} onChange={(e) => setShowExt(e.target.checked)} />
                    {" "}Show CisLink-Extended
                </label>
                <label>Sort by{" "}
                    <select value={sortKey} onChange={(e) => setSortKey(e.target.value)}>
                        <option value="rank">{`Rank (${rankName})`}</option>
                        <option value="cislink">{RANK_PIP}</option>
                        <option value="score">CisLink score (driving variant)</option>
                        {combined && <option value="pops">PoPS</option>}
                    </select>
                </label>
            </div>
            <p className="phenotype-note default-cell-note">{DEFAULT_CELL_TEXT}</p>
            {cappedNotes.map((n) => <p key={n} className="phenotype-note capped-set-note">{n}</p>)}
            {showRanking && (
                <div className="ranking-caption">
                    Genes are ranked by <strong>{rankName}</strong>: {combined
                        ? "the CisLink-Base evidence from the credible set's variants, weighted by the gene's PoPS"
                        : "the CisLink-Base score of the credible set's variants, weighted by their PIP (no PoPS scores for this phenotype)"}
                    {" "}in {cell.label}.
                    <details>
                        <summary>How it is computed</summary>
                        {combined
                            ? "CisLink-Base × PoPS = exp(PoPS z) × Σ PIP × s / (1 − s), where s is the CisLink-Base score of a variant for the gene, used as odds so that high scores weigh more, and the sum is over the set's variants with PIP above 0.1. exp(PoPS z) raises genes with a PoPS z above 0 and lowers those below 0 (z = 2.45 multiplies by 11.6, z = −0.44 by 0.65). PoPS z: the gene's Polygenic Priority Score as a z-score among the phenotype's candidate genes, the same in every cell type; a negative value means less like the genes associated with the phenotype, not an effect in the other direction."
                            : "CisLink-Base × PIP = Σ PIP × s over the set's variants with PIP above 0.1, where s is the CisLink-Base score of a variant for the gene."}
                        {" Genes are ranked only for credible sets whose purity, the smallest absolute correlation |r| between"
                            + " two of its variants, is at least 0.5 (the threshold of SuSiE and FinnGen), whatever the set's size;"
                            + " a low-purity set keeps its variants, PIPs and Hi-C contacts but gets no ranking. Purity uses UK"
                            + " Biobank LD when the study includes Europeans and otherwise the pan-UK Biobank LD of its main"
                            + " ancestry (1000 Genomes for PICS sets); for multi-ancestry studies it uses one ancestry's LD and is"
                            + " approximate. If LD is missing for"
                            + " variants carrying more than 20% of a set's PIP, purity is not assessable and the set is ranked."}
                    </details>
                </div>
            )}
            {showRanking && <div className="table-wrapper phenotype-table-wrapper">
                <table className="table phenotype-table">
                    <thead>
                        <tr>
                            <th title={combined ? `Rank of the gene among the credible set's candidates by ${RANK_COMBINED}` : `Rank by ${RANK_PIP}`}>RANK<br /><span className="th-sub">({rankName})</span></th>
                            <th>GENE</th>
                            {allSets && <th title="The credible set this row is from: with all credible sets shown, each gene takes the set in which it ranks best, and ranks are within that set">CREDIBLE SET</th>}
                            {combined && <th className={sc("combined")} title="The score the genes are ranked by: exp(PoPS z) × Σ PIP × s / (1 − s), with s the CisLink-Base score of a variant of the set for the gene in the chosen cell type">CISLINK-BASE × PoPS</th>}
                            <th className={sc("cislink")} title="Sum over the credible set's variants of PIP × CisLink-Base score, in the chosen cell type (CisLink-Base × PoPS uses each score as odds, s / (1 − s))">CISLINK-BASE × PIP</th>
                            {combined && <th className={sc("pops")} title="Polygenic Priority Score of the gene for this phenotype as a z-score among the phenotype's candidate genes (the same in every cell type). Above 0: more like the genes associated with the phenotype; below 0: less; not a direction of effect">PoPS z</th>}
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
                                <td title={combined && r.sel.rank_cislink !== undefined ? `Rank by ${RANK_PIP} alone: ${r.sel.rank_cislink}` : ""}>
                                    {r.sel.rank}{r.sel.used_all_variants ? " †" : ""}
                                </td>
                                <td>
                                    <Link className="phenotype-link" to={`/genes/${r.gene}?celltype=${cell.igv}`}>{r.gene}</Link>
                                    {r.sel.agree_top2 ? <span title="In the top two by CisLink and by PoPS"> ✓</span> : ""}
                                    {r.sel.unlisted && !showAll
                                        ? <span className="unlisted-gene" title="Ranked below the genes listed for this credible set; shown because a variant of the set has Hi-C evidence with this gene"> (Hi-C)</span>
                                        : ""}
                                </td>
                                {allSets && <td title={setNo[r.sel.cs_uid] ? `lead ${setNo[r.sel.cs_uid].lead}` : ""}>{setNo[r.sel.cs_uid] ? `#${setNo[r.sel.cs_uid].n}` : ""}</td>}
                                {combined && <td className={sc("combined")}>{r.sel.combined?.toPrecision(3)}</td>}
                                <td className={sc("cislink")}>{(r.sel.cislink_pip ?? r.sel.score)?.toFixed(3)}</td>
                                {combined && <td className={sc("pops")} title={r.sel.pops !== undefined ? `PoPS score ${r.sel.pops?.toFixed(3)}` : ""}>{r.sel.pops_z?.toFixed(2)}</td>}
                                {CELLS.map((c) => {
                                    const s = r.cells[c.key]?.score;
                                    return (
                                        <td key={c.key} className={`heat-cell${c.key === cellKey ? " heat-cell-selected" : ""}`}
                                            style={{ background: scoreColor(s), color: textColor(s) }}>
                                            <BaseScore score={s} />
                                            {showExt && <ExtIndicator e={data.extended?.[r.cells[c.key]?.cs_uid ?? r.sel.cs_uid]?.[r.gene]} cell={c.key} />}
                                        </td>
                                    );
                                })}
                                <td title={hicTitle(hicFor(r))}>{hicText(hicFor(r))}</td>
                                <td><VariantLink id={r.sel.driver_variant} celltype={cell.igv} /></td>
                                <td>{r.sel.driver_pip?.toFixed(3)}</td>
                                <td>{r.sel.distance?.toLocaleString()}</td>
                                <td>{r.is_nearest ? "yes" : ""}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>}
            <p className="phenotype-note">
                Genes are ranked within a credible set, in the chosen cell type, from the set's variants with PIP above
                0.1; with all credible sets shown, each gene is listed once, in the set where it ranks best (column Credible set),
                so two genes can both be first, in different sets.{" "}
                See “How it is computed” above for the ranking.{" "}{" "}† the credible set has no variant with PIP above 0.1, so all its variants are used.
                Each credible set lists its first four or five genes in each cell type; a gene ranked lower is added,
                marked (Hi-C), when a variant of the set has Hi-C evidence with it, and all candidates are listed
                with “Show all candidate genes”.
                The table can also be sorted by {RANK_PIP}, by the CisLink-Base score of the driving variant (the value
                in the cell-type columns, which ignores PIP){combined ? " or by PoPS" : ""}.
                Cell columns: CisLink-Base score of the driving variant; {BASE_MARKS_TEXT}. With “Show CisLink-Extended”,
                each cell also shows CisLink-Extended against its own thresholds: E at its 70%-recall threshold (0.269), E★
                at its 50%-recall threshold (0.565), from the highest score among the set&apos;s variants used for the ranking;
                osteocyte-lineage cells show the scores with imputed marks and with the osteoblast's observed marks, without markers. Hi-C: the strongest measured evidence in the chosen cell type
                between a variant of the credible set shown in the row and the gene, as on the variant page: the
                variant lies in a candidate element of the gene (promoter; distal with a significant interaction,
                × observed / expected; proximal), or, for a variant outside the elements with gene pairs, its 5-kb
                bin is in contact with a promoter of the gene (a promoter at the TSS of every transcript). Scores rank candidates (K562 CRISPR scale) and are not
                probabilities in these cells. Osteocyte-lineage: H9-derived, in vitro differentiated cells.
            </p>

            <h2 className="phenotype-h2">Credible sets</h2>
            {csets.map((s) => {
                const vs = variantsBySet[s.cs_uid] || [];
                const open = openSets[s.cs_uid];
                const hasFinemap = vs.some((v) => v.pip_finemap !== null && v.pip_finemap !== undefined);
                return (
                    <div key={s.cs_uid} className="credible-set">
                        <button className="credible-set-toggle"
                            onClick={() => setOpenSets({ ...openSets, [s.cs_uid]: !open })}>
                            {open ? "▾" : "▸"} #{s.n} · lead {variantName(s.lead_rsid, s.lead_variant_hg38) || positionName(s.chrom ?? locus.chrom, s.lead_pos38)} · {s.n_variants.toLocaleString()} variant{s.n_variants === 1 ? "" : "s"} · max PIP {s.max_pip.toFixed(3)}
                            {" "}· span {s.span_kb.toFixed(1)} kb{s.nearest_gene ? ` · nearest gene ${s.nearest_gene}` : ""}
                            <SetChips set={s} />
                        </button>
                        {open && (
                            <table className="table phenotype-table">
                                <thead>
                                    <tr><th>RSID</th><th>VARIANT (GRCh38)</th><th>{pipHeader(s).toUpperCase()}</th>{hasFinemap && <th>PIP (FINEMAP)</th>}<th>MAF</th></tr>
                                </thead>
                                <tbody>
                                    {vs.slice(0, VARIANTS_SHOWN).map((v) => (
                                        <tr key={v.variant_hg38 ?? `${v.chr38}:${v.pos38}`}>
                                            <td>{/* opened by the variantID: the fine-mapping's rsID can be one dbSNP 157 has merged or gives to another allele */}
                                                {v.variant_hg38 ? <Link className="phenotype-link" to={`/variants/${v.variant_hg38}?celltype=${cell.igv}`}>{v.rsid || v.variant_hg38}</Link> : (v.rsid || "")}</td>
                                            <td>{v.variant_hg38 || <span title="Position only (GRCh38): no rsID and no match in the variant annotation">{positionName(v.chr38, v.pos38)}</span>}</td>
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
            {locus.credible_sets.some((s) => setChips(s).length > 0) && <p className="phenotype-note set-chips-legend">{SET_CHIPS_LEGEND}</p>}

            <h2 className="phenotype-h2">3D view</h2>
            <div className="phenotype-toolbar">
                <label>Cell type{" "}
                    <select value={cellKey} onChange={(e) => setCellKey(e.target.value)}>
                        {CELLS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                    </select>
                </label>
            </div>
            <IgvLocus chrom={locus.chrom.replace("chr", "")} start={view.start} end={view.end} span={[locus.start, locus.end]}
                variants={variants} genes={genes} cell={cell} />
        </div>
    );
};

export default Locus;
