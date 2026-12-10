import React, { useEffect, useRef } from "react";
import igv from "igv";

// 3D view of a locus in one cell type: the cell's accessibility and H3K27ac, credible-set variants (shaded by PIP) and
// CisLink-Base links from each credible set's driving variant to the TSS of its candidate genes (arc height = score).
// Genes: one row per protein-coding gene (GENCODE v29, as CisLink), instead of IGV's default "Refseq All", which puts
// every transcript on its own row so most genes and their names fall outside the track.
const IgvLocus = ({ chrom, start, end, variants, genes, cell }) => {
    const igvDiv = useRef(null);

    useEffect(() => {
        const div = igvDiv.current;
        if (!div) return;
        const base = `${import.meta.env.VITE_EXPRESS_URL}/public/igv/bigwig/${cell.igv}`;
        const csFeatures = variants.map((v) => ({
            chr: `chr${chrom}`,
            start: v.pos38 - 1,
            end: v.pos38,
            name: `${v.rsid} PIP ${v.pip.toFixed(3)}`,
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
        const signal = [
            { name: `ATAC-seq (${cell.label})`, url: `${base}/ATAC_seq_${cell.igv}_pvalue.bigwig` },
            { name: `H3K27ac (${cell.label})`, url: `${base}/H3K27ac_${cell.igv}_pvalue.bigWig` },
        ];
        let browser;
        let cancelled = false;
        const options = {
            genome: "hg38",
            locus: `chr${chrom}:${start}-${end}`,
            tracks: [
                ...signal.map((t) => ({ ...t, type: "wig", format: "bigwig", height: 50 })),
                { name: "Credible-set variants (PIP)", type: "annotation", displayMode: "EXPANDED", features: csFeatures, height: 60 },
                { name: `CisLink-Base links (${cell.label})`, type: "interact", features: arcs, arcType: "proportional",
                  useScore: true, min: 0, max: 1, color: "rgb(34, 78, 140)", height: 120 },
                { name: "Genes (GENCODE v29, protein-coding)", type: "annotation", format: "bed",
                  url: `${import.meta.env.VITE_EXPRESS_URL}/public/igv/annotation/gencode_v29_protein_coding_genes.bed.gz`,
                  displayMode: "EXPANDED", color: "rgb(0, 0, 150)", height: 90 },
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
    }, [chrom, start, end, variants, genes, cell]);

    // overflowX: on a narrow screen igv.js (its own shadow DOM) scrolls inside this box instead of widening the page
    return <div ref={igvDiv} style={{ width: "100%", overflowX: "auto" }} />;
};

export default IgvLocus;
