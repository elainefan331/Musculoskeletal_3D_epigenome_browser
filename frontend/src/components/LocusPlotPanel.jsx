import React, { useEffect, useMemo, useRef, useState } from "react";
import { LocusPlot } from "locusplot";
import { obmarksTitle } from "../pages/phenotypes/phenotypeShared.js";

// Regional association plot of one locus (locusplot): -log10 p coloured by r2 to the locus lead, credible-set PIPs,
// tracks of the chosen cell type (candidate elements and their Hi-C interactions with promoters) and genes.
// `assoc` is the columnar locus data from /phenotypes/loci/:id/assoc; `genes` comes from /phenotypes/loci/:id/genes
// (GENCODE v29 protein-coding genes, as in the 3D view); `csVariants` are the credible-set variants of the locus;
// `tracks` comes from /phenotypes/loci/:id/elements. `selectedSet` is the credible set chosen on the page ("all" or a
// cs_uid): only its variants tie elements and interactions to the fine-mapping.
// CisLink-predicted links (top 2% of CisLink-Extended without a significant Hi-C interaction) are drawn in their
// own grey track so they are not read as measured contacts.
const BIN = 5000;   // resolution of the Hi-C interaction calls
const PRINT = { widthMm: 170 };   // downloads: 170 mm wide (journal full width), white background; PNG at 300 dpi

// the locus lead is not in the LD panel, so r² is not available (no stand-in reference)
export const r2Unavailable = (assoc) => !!assoc && (assoc.r2_status === "lead_not_in_panel"
    || (assoc.ld_ref_pos !== undefined && assoc.ld_ref_pos !== null && assoc.ld_ref_pos !== assoc.lead_pos)
    || (assoc.r2 || []).every((r) => r === null || r === undefined));

const LocusPlotPanel = ({ assoc, leadName, window: win, genes, csVariants, credibleSets, selectedSet = "all", tracks, cellLabel, topGenes, fileName, exportTitle, caption, onVariantClick, onGeneClick }) => {
    const [allArcs, setAllArcs] = useState(false);
    // a download is drawn with a title and arc labels (both left out on screen, where tooltips give the values):
    // `exporting` re-renders with them, the file is written after the next paint, then the screen view comes back
    const [exporting, setExporting] = useState(null);
    const plot = useRef(null);
    // narrow screens (phones): the r² legend names the lead by its rsID only, so the legend keeps the width it had with
    // "reference" and stays inside the plot frame next to the credible-set legend; downloads always use the full label
    const box = useRef(null);
    const [narrow, setNarrow] = useState(false);
    useEffect(() => {
        if (!box.current || typeof ResizeObserver === "undefined") return undefined;
        const ro = new ResizeObserver(([e]) => setNarrow(e.contentRect.width < 600));
        ro.observe(box.current);
        return () => ro.disconnect();
    }, []);
    useEffect(() => {
        if (!exporting) return undefined;
        let live = true;
        const id = requestAnimationFrame(() => requestAnimationFrame(async () => {
            try {
                await plot.current?.download(exporting, fileName, exporting === "png" ? { ...PRINT, dpi: 300 } : PRINT);
            } finally {
                if (live) setExporting(null);
            }
        }));
        return () => { live = false; cancelAnimationFrame(id); };
    }, [exporting, fileName]);

    // credible sets carry the number of their ID <phenotype>|<locus_id>|<n>, as on every page
    const setNumber = useMemo(() => new Map((credibleSets || []).map((c) => [c.cs_uid, Number(String(c.cs_uid).split("|").pop())])), [credibleSets]);
    const setOf = useMemo(() => {
        const m = new Map();
        for (const v of csVariants || []) m.set(v.variant_hg38, setNumber.get(v.cs_uid));
        return m;
    }, [csVariants, setNumber]);

    // r² is shown only to the locus lead itself: when the lead is not in the LD panel (r2_status, or in older exports an
    // r² reference that is another variant) the points are not coloured and the caption says so
    const noR2 = r2Unavailable(assoc);
    const variants = useMemo(() => assoc.pos.map((p, i) => ({
        pos: p,
        // the normalised variantID, the same as in the credible sets and the variant annotation
        id: assoc.variant ? assoc.variant[i] : `${assoc.chrom}:${p}_${assoc.nea[i]}/${assoc.ea[i]}`,
        label: String(assoc.rsid[i]).startsWith("rs") ? assoc.rsid[i] : undefined,
        logP: assoc.log_pvalue[i],
        r2: noR2 ? null : assoc.r2[i],
        pip: assoc.pip[i],
        ref: p === assoc.lead_pos,
        // set membership is drawn for variants that have a PIP in the plotted data
        cs: assoc.pip[i] !== null && assoc.variant && setOf.has(assoc.variant[i]) ? setOf.get(assoc.variant[i]) : undefined,
    })), [assoc, setOf, noR2]);

    const sets = useMemo(() => (credibleSets || []).map((c) => (
        { id: setNumber.get(c.cs_uid), label: `#${setNumber.get(c.cs_uid)} (${c.n_variants} variant${c.n_variants === 1 ? "" : "s"})` }
    )), [credibleSets, setNumber]);

    // positions of the fine-mapped variants that tie elements to the fine-mapping: the selected set's, or all
    const finePos = useMemo(() => (csVariants || []).filter((v) => selectedSet === "all" || v.cs_uid === selectedSet).map((v) => v.pos38),
        [csVariants, selectedSet]);

    const plotTracks = useMemo(() => {
        if (!tracks) return [];
        const pos = finePos;
        const bins = new Set(pos.map((p) => Math.floor(p / BIN)));
        // an element is tied to the fine-mapping when a credible-set variant lies in it or in its 5-kb bin
        const holds = (e) => pos.some((p) => p >= e.start && p <= e.end);
        const near = (e) => holds(e) || bins.has(Math.floor(((e.start + e.end) / 2) / BIN));
        const arcs = tracks.interactions.filter((a) => allArcs || near(a)).map((a) => ({
            from: a.tss, to: [a.start, a.end], weight: a.hic_ratio, gene: a.gene, q: a.q, fine: near(a),
            group: a.confidence === "high" ? "high confidence" : "standard",
            // label written in downloads only: observed/expected of the high-confidence interactions
            text: a.confidence === "high" && a.hic_ratio ? `${a.hic_ratio.toFixed(1)}×` : undefined,
        }));
        return [
            {
                type: "intervals", id: "elements", title: `Candidate elements linked to a gene (${cellLabel})`,
                colors: { "with a fine-mapped variant": "#d43f3a", other: "#2a9d8f" },
                intervals: tracks.elements.map((e) => ({ ...e, group: holds(e) ? "with a fine-mapped variant" : "other" })),
                renderTooltip: (e) => <>Candidate element<br />chr{assoc.chrom}:{e.start.toLocaleString()}–{e.end.toLocaleString()}<br />{e.group === "other" ? "no fine-mapped variant inside" : "holds a fine-mapped variant"}</>,
            },
            {
                type: "arcs", id: "interactions", height: 70, showLabels: Boolean(exporting),
                // downloads: long arcs are flattened to 60% of the track so their labels fit above them (locusplot 0.3.2)
                maxArcHeight: exporting ? 0.6 : undefined,
                title: allArcs ? `Hi-C interactions of elements with promoters (${cellLabel})` : `Hi-C interactions of fine-mapped elements with promoters (${cellLabel})`,
                colors: { "high confidence": "#b2182b", standard: "#2166ac" }, arcs,
                renderTooltip: (a) => <><strong>{a.gene}</strong> promoter – element<br />observed / expected {a.weight?.toFixed(2)}<br />q {a.q}<br />{a.group}</>,
                onClick: onGeneClick ? (a) => onGeneClick(a.gene) : undefined,
            },
            ...((tracks.predicted || []).length === 0 ? [] : [{
                type: "arcs", id: "predicted", height: 50,
                title: allArcs ? `CisLink-predicted links, top 2%, no significant Hi-C interaction (${cellLabel})`
                    : `CisLink-predicted links of fine-mapped elements, top 2%, no significant Hi-C interaction (${cellLabel})`,
                colors: { "CisLink-predicted link": "#9a9a9a" },
                arcs: tracks.predicted.filter((a) => allArcs || near(a)).map((a) => ({
                    from: a.tss, to: [a.start, a.end], gene: a.gene, group: "CisLink-predicted link",
                    percentile: a.extended_percentile, rank: a.extended_rank_in_gene, n: a.n_elements_of_gene, obmarks: a.obmarks,
                })),
                renderTooltip: (a) => <><strong>{a.gene}</strong> – element (CisLink-predicted link)<br />CisLink-Extended percentile {a.percentile?.toFixed(1)}<br />rank {a.rank} of {a.n} elements of the gene<br />no significant Hi-C interaction{a.obmarks ? <><br />{obmarksTitle(a.obmarks)}</> : null}</>,
                onClick: onGeneClick ? (a) => onGeneClick(a.gene) : undefined,
            }]),
        ];
    }, [tracks, finePos, allArcs, cellLabel, assoc.chrom, onGeneClick, exporting]);

    // the TSS of each gene that an interaction of the fine-mapped elements reaches is emphasised ("TSS in contact")
    const plotGenes = useMemo(() => {
        const contact = new Map();
        for (const a of plotTracks[1]?.arcs || []) {
            if (!a.fine || a.from === null || a.from === undefined) continue;
            if (!contact.has(a.gene)) contact.set(a.gene, new Set());
            contact.get(a.gene).add(a.from);
        }
        return (genes || []).map((g) => (contact.has(g.name)
            ? { ...g, tss: [...contact.get(g.name)].sort((x, y) => x - y).map((pos) => ({ pos, emphasis: true, label: "TSS in contact" })) }
            : g));
    }, [genes, plotTracks]);

    const nNear = plotTracks.length && !allArcs ? plotTracks[1].arcs.length : null;

    return (
        <div ref={box} className="locus-plot-container" data-window-start={win?.start ?? assoc.start} data-window-end={win?.end ?? assoc.end}>
            <p className="locus-plot-download">
                Download:{" "}
                <button type="button" disabled={Boolean(exporting)} onClick={() => setExporting("svg")}>SVG</button>{" "}
                <button type="button" disabled={Boolean(exporting)} onClick={() => setExporting("png")}>PNG (300 dpi)</button>
                <span className="locus-plot-download-note"> 170 mm wide, with a title and the observed/expected of high-confidence interactions</span>
            </p>
            <LocusPlot
                ref={plot}
                chrom={assoc.chrom} start={win?.start ?? assoc.start} end={win?.end ?? assoc.end} build="GRCh38"
                variants={variants} genes={plotGenes}
                credibleSets={sets} labelLeadVariants
                // the r² reference is the locus lead (same wording as the locus page caption); locusplot 0.3.5
                ldLegendTitle="r² to locus lead"
                // the diamond in the r² legend names the locus lead, by rsID or else its variant ID (locusplot 0.4.0)
                ldReferenceLabel={leadName ? (narrow && !exporting ? leadName : `locus lead (${leadName})`) : undefined}
                tracks={plotTracks} highlightGenes={topGenes}
                title={exporting ? exportTitle : undefined}
                fileName={fileName}
                // variants without an rsID cannot be looked up from the plot (their ref/alt order is not known here)
                onVariantClick={onVariantClick ? (v) => onVariantClick(assoc.variant ? v.id : v.label) : undefined}
                onGeneClick={onGeneClick ? (g) => onGeneClick(g.name) : undefined}
            />
            {/* a note on what the plot shows (on the page only: locusplot's downloads have a title but no caption) */}
            {caption ? <p className="locus-plot-caption">{caption}</p> : null}
            {tracks ? (
                <p className="locus-plot-options">
                    <label>
                        <input type="checkbox" checked={allArcs} onChange={(e) => setAllArcs(e.target.checked)} />
                        {" "}Show all {tracks.interactions.length.toLocaleString()} interactions{(tracks.predicted || []).length > 0 ? ` and ${tracks.predicted.length.toLocaleString()} predicted links` : ""} in this window
                    </label>
                    {nNear === 0 ? <span> · no interaction involves an element or 5-kb bin with a fine-mapped variant in {cellLabel}</span> : null}
                </p>
            ) : null}
        </div>
    );
};

export default LocusPlotPanel;
