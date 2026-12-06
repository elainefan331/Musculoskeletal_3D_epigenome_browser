import React, { useMemo } from "react";
import { LocusPlot } from "../vendor/locusplot.js";

// Regional association plot of one locus (locusplot): -log10 p coloured by r2 to the locus lead, credible-set PIPs,
// and genes. `assoc` is the columnar locus data from /phenotypes/loci/:id/assoc; `genes` comes from
// /phenotypes/loci/:id/genes (GENCODE v29 protein-coding genes, as in the 3D view).
const LocusPlotPanel = ({ assoc, genes, onVariantClick }) => {
    const variants = useMemo(() => assoc.pos.map((p, i) => ({
        pos: p,
        id: `${assoc.chrom}:${p}_${assoc.nea[i]}/${assoc.ea[i]}`,
        label: String(assoc.rsid[i]).startsWith("rs") ? assoc.rsid[i] : undefined,
        logP: assoc.log_pvalue[i],
        r2: assoc.r2[i],
        pip: assoc.pip[i],
        ref: p === assoc.ld_ref_pos,
    })), [assoc]);

    return (
        <div className="locus-plot-container">
            <LocusPlot
                chrom={assoc.chrom} start={assoc.start} end={assoc.end} build="GRCh38"
                variants={variants} genes={genes || []}
                // variants without an rsID cannot be looked up from the plot (their ref/alt order is not known here)
                onVariantClick={onVariantClick ? (v) => { if (v.label) onVariantClick(v.label); } : undefined}
            />
        </div>
    );
};

export default LocusPlotPanel;
