import { useEffect, useRef } from 'react';
import igv from 'igv';
import { signalTracks, geneTrack, ccreTrack, loopTrack, ARC } from './igvTracks';
import { obmarksTitle } from "../pages/phenotypes/phenotypeShared.js";

// Genome view of a gene in one cell type: distal cis-regulatory interactions of its promoters, CisLink-predicted links
// (top 2% of CisLink-Extended without a significant interaction; a separate grey track, so they are not read as
// measured contacts), chromatin loops, its candidate elements, genes, and the cell type's signal tracks.
const IgvGene = ({gene, celltype, cellLabel, Igvrange, elements, loops}) => {
    const igvDiv = useRef(null);

    useEffect(() => {
        const div = igvDiv.current;
        if (!div) return;
        let browser;
        let cancelled = false;
        const locus = `chr${gene.Chr}:${Igvrange.locusStart}-${Igvrange.locusEnd}`;
        const label = cellLabel || celltype;
        // one arc per distal element, from the TSS in contact (a gene has a promoter at every transcript's TSS) to
        // the element
        const arcs = (confidence) => (elements || []).filter((e) => e.class === "distal" && e.confidence === confidence)
            .map((e) => {
                const tss = e.tss_contact ?? e.tss;
                return {
                    // chr, start, end: the span of the pair, which igv uses to index features given in memory
                    chr: e.chr, start: Math.min(tss - 1, e.el_start), end: Math.max(tss, e.el_end),
                    chr1: e.chr, start1: tss - 1, end1: tss, chr2: e.chr, start2: e.el_start, end2: e.el_end,
                    value: e.hic_ratio, name: `observed/expected ${e.hic_ratio}; q ${e.q}`,
                };
            }).sort((a, b) => a.start - b.start);
        const predictedArcs = (elements || []).filter((e) => e.class === "predicted").map((e) => ({
            chr: e.chr, start: Math.min(e.tss - 1, e.el_start), end: Math.max(e.tss, e.el_end),
            chr1: e.chr, start1: e.tss - 1, end1: e.tss, chr2: e.chr, start2: e.el_start, end2: e.el_end,
            value: e.extended_percentile, name: `CisLink-Extended percentile ${e.extended_percentile}; no significant Hi-C interaction${e.obmarks ? `. ${obmarksTitle(e.obmarks)}` : ""}`,
        })).sort((a, b) => a.start - b.start);
        const elementColor = { promoter: "rgb(252, 74, 3)", proximal: "rgb(240, 160, 30)", distal: "rgb(34, 78, 140)", predicted: "rgb(150, 150, 150)" };
        const elementFeatures = (elements || []).map((e) => ({
            chr: e.chr, start: e.el_start, end: e.el_end, name: e.class, color: elementColor[e.class],
        })).sort((a, b) => a.start - b.start);
        const signal = [...signalTracks(celltype, label), ccreTrack];
        const options = {
            genome: "hg38",
            locus: locus,
            tracks: [
                ...["high", "standard"].filter((c) => arcs(c).length > 0).map((c) => ({
                    type: "interaction",
                    name: `Distal interactions of the ${gene["Gene_Name"]} promoters, ${ARC[c].title} (${label})`,
                    arcType: "nested",
                    color: ARC[c].color,
                    alpha: ARC[c].alpha,
                    showBlocks: true,
                    height: 110,
                    features: arcs(c),
                })),
                ...(predictedArcs.length > 0 ? [{
                    type: "interaction",
                    name: `CisLink-predicted links of ${gene["Gene_Name"]}, top 2%, no significant Hi-C interaction (${label})`,
                    arcType: "nested",
                    color: "rgb(150, 150, 150)",
                    alpha: 0.5,
                    showBlocks: true,
                    height: 80,
                    features: predictedArcs,
                }] : []),
                ...(loops && loops.length > 0 ? [loopTrack(loops, label)] : []),
                ...(elementFeatures.length > 0 ? [{
                    type: "annotation",
                    name: `Cis-regulatory elements of ${gene["Gene_Name"]} (${label})`,
                    displayMode: "SQUISHED",
                    height: 35,
                    features: elementFeatures,
                }] : []),
                geneTrack,
                ...signal.map((t) => ({ ...t, height: 50 })),
            ],
        };
        igv.createBrowser(div, options)
            .then((b) => {
                if (b) b.removeTrackByName("Refseq All");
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
    }, [gene, celltype, cellLabel, Igvrange, elements, loops]);

    return (
        <div ref={igvDiv} style={{ width: '100%', marginBottom: '40px', overflowX: 'auto' }}></div>
    )
}

export default IgvGene;
