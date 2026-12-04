import { useEffect, useRef, useState } from 'react';
import igv from 'igv';
import { signalTracks, availableTracks, geneTrack } from './igvTracks';

// Genome view of a gene in one cell type: promoter Hi-C contacts, genes, and the cell type's signal tracks.
const IgvGene = ({gene, celltype, cellLabel, Igvrange}) => {
    const igvDiv = useRef(null);
    const [missing, setMissing] = useState(false);

    useEffect(() => {
        if (!igvDiv.current) return;
        let browser;
        let cancelled = false;
        const hasContacts = Number.isFinite(Igvrange.locusStart) && Number.isFinite(Igvrange.locusEnd);
        // without promoter contacts in this cell type, show the gene with 100 kb on each side
        const locus = hasContacts
            ? `chr${gene.Chr}:${Igvrange.locusStart}-${Igvrange.locusEnd}`
            : `chr${gene.Chr}:${Math.max(1, gene.Start - 100000)}-${gene.End + 100000}`;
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
                        ...(hasContacts ? [{
                            type: "interaction",
                            format: "bedpe",
                            name: `Promoter Hi-C contacts (${cellLabel || celltype})`,
                            arcType: "nested",
                            color: "rgb(34, 78, 140)",
                            alpha: 0.35,
                            showBlocks: true,
                            height: 150,
                            url: `${import.meta.env.VITE_EXPRESS_URL}/public/igv/temp/${gene["Gene_Name"]}_${celltype}.bedpe.txt`,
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
    }, [gene, celltype, cellLabel, Igvrange]);

    return (
        <div>
            {missing && <p className="phenotype-note">Signal tracks are not available for this cell type yet.</p>}
            <div ref={igvDiv} style={{ width: '100%', marginBottom: '40px' }}></div>
        </div>
    )
}

export default IgvGene;
