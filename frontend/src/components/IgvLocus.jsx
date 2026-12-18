import React, { useEffect, useRef } from "react";
import igv from "igv";
import { cellTracks, geneTrack } from "./igvTracks";

// 3D view of a locus in one cell type: the cell's data tracks (the same list as the gene and variant pages, igvTracks.js),
// credible-set variants (shaded by PIP) and
// CisLink-Base links from each credible set's driving variant to the TSS of its candidate genes (arc height = score).
// Genes: one row per protein-coding gene (GENCODE v29, as CisLink), instead of IGV's default "Refseq All", which puts
// every transcript on its own row so most genes and their names fall outside the track.
const IgvLocus = ({ chrom, start, end, span, variants, genes, cell }) => {
    const igvDiv = useRef(null);

    useEffect(() => {
        const div = igvDiv.current;
        if (!div) return;
        const csFeatures = variants.map((v) => ({
            chr: `chr${chrom}`,
            start: v.pos38 - 1,
            end: v.pos38,
            name: `${v.rsid} · credible set ${String(v.cs_uid).split("|").pop()} · PIP ${v.pip.toFixed(3)}`,
            color: `rgba(150, 50, 184, ${Math.max(0.15, v.pip)})`,
        }));
        const arcs = genes
            .filter((g) => g.cell === cell.key && g.tss)
            .map((g) => {
                const p = Number(g.driver_variant.split("-")[1]);
                const [a, b] = p < g.tss ? [p, g.tss] : [g.tss, p];
                return {
                    chr: `chr${chrom}`, start: a - 1, end: b,
                    chr1: `chr${chrom}`, start1: p - 1, end1: p,
                    chr2: `chr${chrom}`, start2: g.tss - 1, end2: g.tss,
                    name: `${g.gene} ${g.score.toFixed(2)}`,
                    score: g.score,
                };
            });
        let browser;
        let cancelled = false;
        const options = {
            genome: "hg38",
            locus: `chr${chrom}:${start}-${end}`,
            // the credible-set span of the locus, shaded (0-based start)
            ...(span ? { roi: [{ name: "Credible-set span", features: [{ chr: `chr${chrom}`, start: span[0] - 1, end: span[1] }], color: "rgba(150, 50, 184, 0.10)" }] } : {}),
            tracks: [
                // no drawn names (they overlapped and were faint): ticks shaded by PIP; a click shows the name and PIP
                { name: "Credible-set variants (PIP; click for names)", type: "annotation", displayMode: "SQUISHED", features: csFeatures, height: 30 },
                { name: `CisLink-Base links (${cell.label})`, type: "interact", features: arcs, arcType: "proportional",
                  useScore: true, min: 0, max: 1, color: "rgb(34, 78, 140)", height: 120 },
                geneTrack,
                ...cellTracks(cell.igv, cell.label).map((t) => ({ ...t, height: 50 })),
            ],
        };
        igv.createBrowser(div, options)
            .then((b) => {
                if (b) b.removeTrackByName("Refseq All");
                return b;
            })
            .then((b) => {
                if (b && cancelled) igv.removeBrowser(b);
                else browser = b;
            })
            // the view was closed while igv was still building it
            .catch((e) => {
                if (!cancelled) throw e;
            });
        return () => {
            cancelled = true;
            if (browser) igv.removeBrowser(browser);
        };
    }, [chrom, start, end, span?.[0], span?.[1], variants, genes, cell]); // eslint-disable-line react-hooks/exhaustive-deps

    // overflowX: on a narrow screen igv.js (its own shadow DOM) scrolls inside this box instead of widening the page
    return <div ref={igvDiv} style={{ width: "100%", overflowX: "auto" }} />;
};

export default IgvLocus;
