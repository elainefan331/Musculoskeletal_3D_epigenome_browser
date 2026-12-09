import React, { useMemo, useState } from "react";
import { LocusPlot } from "../vendor/locusplot.js";

// Regional association plot of one locus (locusplot): -log10 p coloured by r2 to the locus lead, credible-set PIPs,
// tracks of the chosen cell type (candidate elements and their Hi-C interactions with promoters) and genes.
// `assoc` is the columnar locus data from /phenotypes/loci/:id/assoc; `genes` comes from /phenotypes/loci/:id/genes
// (GENCODE v29 protein-coding genes, as in the 3D view); `csVariants` are the credible-set variants of the locus;
// `tracks` comes from /phenotypes/loci/:id/elements.
const BIN = 5000;   // resolution of the Hi-C interaction calls

const LocusPlotPanel = ({ assoc, window: win, genes, csVariants, credibleSets, tracks, cellLabel, topGenes, fileName, onVariantClick, onGeneClick }) => {
    const [allArcs, setAllArcs] = useState(false);

    // credible sets are numbered as in the page's list and selector: #1, #2, ... in the order of the locus
    const setNumber = useMemo(() => new Map((credibleSets || []).map((c, i) => [c.cs_uid, i + 1])), [credibleSets]);
    const setOf = useMemo(() => {
        const m = new Map();
        for (const v of csVariants || []) m.set(v.pos38, setNumber.get(v.cs_uid));
        return m;
    }, [csVariants, setNumber]);

    const variants = useMemo(() => assoc.pos.map((p, i) => ({
        pos: p,
        id: `${assoc.chrom}:${p}_${assoc.nea[i]}/${assoc.ea[i]}`,
        label: String(assoc.rsid[i]).startsWith("rs") ? assoc.rsid[i] : undefined,
        logP: assoc.log_pvalue[i],
        r2: assoc.r2[i],
        pip: assoc.pip[i],
        ref: p === assoc.ld_ref_pos,
        // set membership is drawn for variants that have a PIP in the plotted data
        cs: assoc.pip[i] !== null && setOf.has(p) ? setOf.get(p) : undefined,
    })), [assoc, setOf]);

    const sets = useMemo(() => (credibleSets || []).map((c, i) => (
        { id: i + 1, label: `#${i + 1} (${c.n_variants} variant${c.n_variants === 1 ? "" : "s"})` }
    )), [credibleSets]);

    const plotTracks = useMemo(() => {
        if (!tracks) return [];
        const pos = [...setOf.keys()];
        const bins = new Set(pos.map((p) => Math.floor(p / BIN)));
        // an element is tied to the fine-mapping when a credible-set variant lies in it or in its 5-kb bin
        const holds = (e) => pos.some((p) => p >= e.start && p <= e.end);
        const near = (e) => holds(e) || bins.has(Math.floor(((e.start + e.end) / 2) / BIN));
        const arcs = tracks.interactions.filter((a) => allArcs || near(a)).map((a) => ({
            from: a.tss, to: [a.start, a.end], weight: a.hic_ratio, gene: a.gene, q: a.q,
            group: a.confidence === "high" ? "high confidence" : "standard",
        }));
        return [
            {
                type: "intervals", id: "elements", title: `Candidate elements linked to a gene (${cellLabel})`,
                colors: { "with a fine-mapped variant": "#d43f3a", other: "#2a9d8f" },
                intervals: tracks.elements.map((e) => ({ ...e, group: holds(e) ? "with a fine-mapped variant" : "other" })),
                renderTooltip: (e) => <>Candidate element<br />chr{assoc.chrom}:{e.start.toLocaleString()}–{e.end.toLocaleString()}<br />{e.group === "other" ? "no fine-mapped variant inside" : "holds a fine-mapped variant"}</>,
            },
            {
                type: "arcs", id: "interactions", height: 70,
                title: allArcs ? `Hi-C interactions of elements with promoters (${cellLabel})` : `Hi-C interactions of fine-mapped elements with promoters (${cellLabel})`,
                colors: { "high confidence": "#b2182b", standard: "#2166ac" }, arcs,
                renderTooltip: (a) => <><strong>{a.gene}</strong> promoter – element<br />observed / expected {a.weight?.toFixed(2)}<br />q {a.q}<br />{a.group}</>,
                onClick: onGeneClick ? (a) => onGeneClick(a.gene) : undefined,
            },
        ];
    }, [tracks, setOf, allArcs, cellLabel, assoc.chrom, onGeneClick]);

    const nNear = plotTracks.length && !allArcs ? plotTracks[1].arcs.length : null;

    return (
        <div className="locus-plot-container" data-window-start={win?.start ?? assoc.start} data-window-end={win?.end ?? assoc.end}>
            <LocusPlot
                chrom={assoc.chrom} start={win?.start ?? assoc.start} end={win?.end ?? assoc.end} build="GRCh38"
                variants={variants} genes={genes || []}
                credibleSets={sets} labelLeadVariants
                tracks={plotTracks} highlightGenes={topGenes}
                exportButtons fileName={fileName}
                // variants without an rsID cannot be looked up from the plot (their ref/alt order is not known here)
                onVariantClick={onVariantClick ? (v) => { if (v.label) onVariantClick(v.label); } : undefined}
                onGeneClick={onGeneClick ? (g) => onGeneClick(g.name) : undefined}
            />
            {tracks ? (
                <p className="locus-plot-options">
                    <label>
                        <input type="checkbox" checked={allArcs} onChange={(e) => setAllArcs(e.target.checked)} />
                        {" "}Show all {tracks.interactions.length.toLocaleString()} interactions in this window
                    </label>
                    {nNear === 0 ? <span> · no interaction involves an element or 5-kb bin with a fine-mapped variant in {cellLabel}</span> : null}
                </p>
            ) : null}
        </div>
    );
};

export default LocusPlotPanel;
