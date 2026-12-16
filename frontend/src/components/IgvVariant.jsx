import { useEffect, useRef } from "react";
import igv from "igv";
import { signalTracks, rnaTracks, geneTrack, ccreTrack, loopTrack, ARC } from "./igvTracks";
import { obmarksTitle } from "../pages/phenotypes/phenotypeShared.js";

// Genome view of a variant in one cell type: the Hi-C interactions between its candidate element (or its 5-kb bin)
// and gene promoters, CisLink-predicted links of its element (grey, separate track), chromatin loops, the variant, its
// candidate element, genes, and the cell type's signal tracks.
const IgvVariant = ({ variant, celltype, cellLabel, data }) => {
    const igvDiv = useRef(null);

    useEffect(() => {
        const div = igvDiv.current;
        if (!div) return;
        let browser;
        let cancelled = false;
        const label = cellLabel || celltype;
        const { chr, genes, element, igv: range, igvLoops } = data;
        const name = variant.rsid || variant.variantID;
        // one arc per gene with a Hi-C interaction, from the element (or the 5-kb bin) to the TSS in contact
        const kind = (g) => (g.tier === "bin" ? "bin" : g.class === "distal" ? g.confidence : g.class === "predicted" ? "predicted" : null);
        const arcs = (k) => genes.filter((g) => kind(g) === k).map((g) => {
            const [s, e] = g.tier === "bin" ? [g.bin_start, g.bin_end] : [g.el_start, g.el_end];
            const tss = g.tss_contact ?? g.tss;
            return {
                chr, start: Math.min(tss - 1, s), end: Math.max(tss, e),
                chr1: chr, start1: s, end1: e, chr2: chr, start2: tss - 1, end2: tss,
                value: g.class === "predicted" ? g.extended_percentile : g.hic_ratio,
                name: g.class === "predicted" ? `${g.gene}: CisLink-Extended percentile ${g.extended_percentile}; no significant Hi-C interaction${g.obmarks ? `. ${obmarksTitle(g.obmarks)}` : ""}`
                    : `${g.gene}: observed/expected ${g.hic_ratio}; q ${g.q}`,
            };
        }).sort((a, b) => a.start - b.start);
        const arcName = {
            high: `Distal interactions of the element with promoters, high confidence (${label})`,
            standard: `Distal interactions of the element with promoters, standard (${label})`,
            bin: `Promoter contacts of the variant's 5-kb bin (${label})`,
            predicted: `CisLink-predicted links of the element, top 2%, no significant Hi-C interaction (${label})`,
        };
        const arcStyle = { ...ARC, predicted: { color: "rgb(150, 150, 150)", alpha: 0.5 } };
        const options = {
            genome: "hg38",
            locus: `${chr}:${range.start}-${range.end}`,
            roi: [{ name, color: "rgba(68, 134, 247, 0.25)", features: [{ chr, start: variant.pos - 1, end: variant.end ?? variant.pos }] }],
            tracks: [
                ...["high", "standard", "bin", "predicted"].filter((k) => arcs(k).length > 0).map((k) => ({
                    type: "interaction",
                    name: arcName[k],
                    arcType: "nested",
                    color: arcStyle[k].color,
                    alpha: arcStyle[k].alpha,
                    showBlocks: true,
                    height: 100,
                    features: arcs(k),
                })),
                ...(igvLoops.length > 0 ? [loopTrack(igvLoops, label)] : []),
                { type: "annotation", name, height: 35, features: [{ chr, start: variant.pos - 1, end: variant.end ?? variant.pos, name }] },
                ...(element ? [{
                    type: "annotation",
                    name: `Candidate element of the variant (${label})`,
                    height: 35,
                    color: "rgb(34, 78, 140)",
                    features: [{ chr, start: element.el_start, end: element.el_end, name: "candidate element" }],
                }] : []),
                geneTrack,
                ...[...signalTracks(celltype, label), ...rnaTracks(celltype, label), ccreTrack].map((t) => ({ ...t, height: 50 })),
            ],
        };
        igv.createBrowser(div, options)
            .then((b) => {
                b.removeTrackByName("Refseq All");
                if (cancelled) igv.removeBrowser(b);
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
    }, [variant, celltype, cellLabel, data]);

    // overflowX: on a narrow screen igv.js (its own shadow DOM) scrolls inside this box instead of widening the page
    return <div ref={igvDiv} style={{ width: "100%", marginBottom: "40px", overflowX: "auto" }}></div>;
};

export default IgvVariant;
