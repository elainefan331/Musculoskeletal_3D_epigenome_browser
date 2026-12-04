// Signal tracks of one cell type for the IGV views (files under public/igv/bigwig/<Cell>/).
// Not every cell type has every track; availableTracks() keeps the ones the server has, because IGV shows an
// error dialog for a missing file.

const BASE = `${import.meta.env.VITE_EXPRESS_URL}/public/igv/bigwig`;

// accessibility of osteocyte-lineage cells is a pseudo-bulk of ENCODE single-nucleus ATAC-seq
const ATAC_NAME = { Osteocyte: "snATAC-seq pseudo-bulk" };

export const signalTracks = (cell, label = cell) => [
    { name: `${ATAC_NAME[cell] || "ATAC-seq"} (${label})`, url: `${BASE}/${cell}/ATAC_seq_${cell}_pvalue.bigwig`, type: "wig", format: "bigwig" },
    { name: `DNase-seq (${label})`, url: `${BASE}/${cell}/DNase_seq_${cell}.bigWig`, type: "wig", format: "bigwig" },
    { name: `Chromatin states (${label})`, url: `${BASE}/${cell}/imputed12marks_hg38lift_dense.bed`, type: "annotation", format: "bed", displayMode: "EXPANDED" },
    { name: `H3K27ac (${label})`, url: `${BASE}/${cell}/H3K27ac_${cell}_pvalue.bigWig`, type: "wig", format: "bigwig", color: "rgb(252, 202, 3)" },
    { name: `H3K4me1 (${label})`, url: `${BASE}/${cell}/H3K4me1_${cell}_pvalue.bigWig`, type: "wig", format: "bigwig", color: "rgb(252, 202, 3)" },
    { name: `H3K4me3 (${label})`, url: `${BASE}/${cell}/H3K4me3_${cell}_pvalue.bigWig`, type: "wig", format: "bigwig", color: "rgb(252, 74, 3)" },
];

export const availableTracks = async (tracks) => {
    const ok = await Promise.all(tracks.map((t) => fetch(t.url, { method: "HEAD" }).then((r) => r.ok).catch(() => false)));
    return tracks.filter((t, i) => ok[i]);
};

// one row per protein-coding gene (GENCODE v29, the annotation used by CisLink)
export const geneTrack = {
    name: "Genes (GENCODE v29, protein-coding)", type: "annotation", format: "bed",
    url: `${import.meta.env.VITE_EXPRESS_URL}/public/igv/annotation/gencode_v29_protein_coding_genes.bed.gz`,
    displayMode: "EXPANDED", color: "rgb(0, 0, 150)", height: 90,
};
