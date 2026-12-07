import { useEffect, useRef, useState } from 'react';
import igv from 'igv';
import { signalTracks, availableTracks, geneTrack } from './igvTracks';

// arcs of the two interaction tracks: high-confidence and standard distal interactions
const ARC = {
    high: { title: "high confidence", color: "rgb(178, 34, 34)", alpha: 0.7 },
    standard: { title: "standard", color: "rgb(34, 78, 140)", alpha: 0.35 },
};

// Genome view of a gene in one cell type: distal cis-regulatory interactions of its promoter, its candidate
// elements, genes, and the cell type's signal tracks.
const IgvGene = ({gene, celltype, cellLabel, Igvrange, elements}) => {
    const igvDiv = useRef(null);
    const [missing, setMissing] = useState(false);

    useEffect(() => {
        if (!igvDiv.current) return;
        let browser;
        let cancelled = false;
        const locus = `chr${gene.Chr}:${Igvrange.locusStart}-${Igvrange.locusEnd}`;
        const label = cellLabel || celltype;
        // one arc per distal element, from the TSS to the element
        const arcs = (confidence) => (elements || []).filter((e) => e.class === "distal" && e.confidence === confidence)
            .map((e) => ({
                // chr, start, end: the span of the pair, which igv uses to index features given in memory
                chr: e.chr, start: Math.min(e.tss - 1, e.el_start), end: Math.max(e.tss, e.el_end),
                chr1: e.chr, start1: e.tss - 1, end1: e.tss, chr2: e.chr, start2: e.el_start, end2: e.el_end,
                value: e.hic_ratio, name: `observed/expected ${e.hic_ratio}; q ${e.q}`,
            }));
        const elementColor = { promoter: "rgb(252, 74, 3)", proximal: "rgb(240, 160, 30)", distal: "rgb(34, 78, 140)" };
        const elementFeatures = (elements || []).map((e) => ({
            chr: e.chr, start: e.el_start, end: e.el_end, name: e.class, color: elementColor[e.class],
        })).sort((a, b) => a.start - b.start);
        const ccre = {
            type: "annotation",
            format: "bb",
            url: `${import.meta.env.VITE_EXPRESS_URL}/public/igv/encodeCcreCombined.bb`,
            name: "ENCODE cCREs",
            displayMode: "EXPANDED",
        };
        availableTracks([...signalTracks(celltype, cellLabel || celltype), ccre])
            .then((tracks) => {
                if (cancelled) return null;
                const signal = tracks;
                setMissing(tracks.filter((t) => t !== ccre).length === 0);
                const options = {
                    genome: "hg38",
                    locus: locus,
                    tracks: [
                        ...["high", "standard"].filter((c) => arcs(c).length > 0).map((c) => ({
                            type: "interaction",
                            name: `Distal interactions of the ${gene["Gene_Name"]} promoter, ${ARC[c].title} (${label})`,
                            arcType: "nested",
                            color: ARC[c].color,
                            alpha: ARC[c].alpha,
                            showBlocks: true,
                            height: 110,
                            features: arcs(c),
                        })),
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
                return igv.createBrowser(igvDiv.current, options);
            })
            .then((b) => {
                if (b) b.removeTrackByName("Refseq All");
                if (b && cancelled) igv.removeBrowser(b);
                else browser = b;
            });
        return () => {
            cancelled = true;
            if (browser) igv.removeBrowser(browser);
        };
    }, [gene, celltype, cellLabel, Igvrange, elements]);

    return (
        <div>
            {missing && <p className="phenotype-note">Signal tracks are not available for this cell type yet.</p>}
            <div ref={igvDiv} style={{ width: '100%', marginBottom: '40px' }}></div>
        </div>
    )
}

export default IgvGene;
