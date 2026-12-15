// Tracks of the IGV views. The signal tracks of each cell type are listed explicitly (files under
// public/igv/bigwig/<Cell>/), so that no request is made for a file the server does not have.

const API = import.meta.env.VITE_EXPRESS_URL;
const BASE = `${API}/public/igv/bigwig`;

const wig = (name, url, color) => ({ name, url, type: "wig", format: "bigwig", ...(color ? { color } : {}) });
const states = (name, url) => ({ name, url, type: "annotation", format: "bed", displayMode: "EXPANDED" });
// The histone marks shown are the files CisLink-Extended uses for the cell type (A36, 2026-12-15): hMSC, Roadmap
// Epigenomics imputed marks of bone-marrow MSC (E026); osteoblasts, ENCODE replicate-pooled signal; myoblasts,
// myotubes and osteocyte-lineage cells, the ENCODE files under the default names.
const MARK_FILES = {
    hMSC: { file: (m) => `E026-${m}.imputed.pval.signal.hg38.bigwig`, note: ", predicted (Roadmap imputed), bone-marrow MSC (E026)" },
    Osteoblast: { file: (m) => `${{ H3K27ac: "ENCFF251FJD", H3K4me1: "ENCFF718SXV", H3K4me3: "ENCFF836TBC" }[m]}_Osteoblast_${m}_pvalue.bigWig`, note: "" },
};
const markFile = (cell, m) => (MARK_FILES[cell] ? MARK_FILES[cell].file(m) : `${m}_${cell}_pvalue.bigWig`);
const marks = (cell, label) => {
    const note = MARK_FILES[cell]?.note ?? "";
    return [
        wig(`H3K27ac${note} (${label})`, `${BASE}/${cell}/${markFile(cell, "H3K27ac")}`, "rgb(252, 202, 3)"),
        wig(`H3K4me1${note} (${label})`, `${BASE}/${cell}/${markFile(cell, "H3K4me1")}`, "rgb(252, 202, 3)"),
        wig(`H3K4me3${note} (${label})`, `${BASE}/${cell}/${markFile(cell, "H3K4me3")}`, "rgb(252, 74, 3)"),
    ];
};
const atac = (cell, label, name = "ATAC-seq") => wig(`${name} (${label})`, `${BASE}/${cell}/ATAC_seq_${cell}_pvalue.bigwig`);
const dnase = (cell, label) => wig(`DNase-seq (${label})`, `${BASE}/${cell}/DNase_seq_${cell}.bigWig`);
// 25-state ChromHMM model of the Roadmap Epigenomics imputed marks
const roadmapStates = (cell, label) => states(`Chromatin states (${label})`, `${BASE}/${cell}/imputed12marks_hg38lift_dense.bed`);

const SIGNAL = {
    // hMSC: no DNase-seq track; CisLink's accessibility input is the atlas's own ATAC-seq (the earlier DNase-seq was of
    // H1-derived MSC, E006)
    hMSC: (c, l) => [atac(c, l), roadmapStates(c, l), ...marks(c, l)],
    Osteoblast: (c, l) => [atac(c, l), dnase(c, l), roadmapStates(c, l), ...marks(c, l)],
    // accessibility of osteocyte-lineage cells is a pseudo-bulk of ENCODE single-nucleus ATAC-seq; their chromatin
    // states are a 25-state segmentation of 12 predicted marks
    Osteocyte: (c, l) => [atac(c, l, "snATAC-seq pseudo-bulk"), dnase(c, l),
        states(`Chromatin states, predicted (${l})`, `${BASE}/${c}/ChromHMM25_predicted12marks_dense.bed`), ...marks(c, l)],
    Myoblast: (c, l) => [atac(c, l), roadmapStates(c, l), ...marks(c, l)],
    Myotube: (c, l) => [atac(c, l), roadmapStates(c, l), ...marks(c, l)],
};

export const signalTracks = (cell, label = cell) => (SIGNAL[cell] ? SIGNAL[cell](cell, label) : []);

// stranded RNA-seq coverage, for the cell types that have it
const RNA = ["hMSC", "Osteoblast", "Osteocyte"];
export const rnaTracks = (cell, label = cell) =>
    RNA.includes(cell) ? [wig(`RNA-seq (${label})`, `${BASE}/${cell}/${cell}_rep1PE_stranded_genome_plusAll.bw`)] : [];

// one row per protein-coding gene (GENCODE v29, the annotation used by CisLink)
export const geneTrack = {
    name: "Genes (GENCODE v29, protein-coding)", type: "annotation", format: "bed",
    url: `${API}/public/igv/annotation/gencode_v29_protein_coding_genes.bed.gz`,
    displayMode: "EXPANDED", color: "rgb(0, 0, 150)", height: 90,
};

export const ccreTrack = {
    name: "ENCODE cCREs", type: "annotation", format: "bb", url: `${API}/public/igv/encodeCcreCombined.bb`, displayMode: "EXPANDED",
};

// arcs of the interaction tracks: distal interactions with high and standard confidence, and promoter contacts of
// a 5-kb bin that holds no candidate element
export const ARC = {
    high: { title: "high confidence", color: "rgb(178, 34, 34)", alpha: 0.7 },
    standard: { title: "standard", color: "rgb(34, 78, 140)", alpha: 0.35 },
    bin: { title: "5-kb bin", color: "rgb(110, 110, 110)", alpha: 0.4 },
};

// chromatin loops (HiCCUPS) of a cell type as an interaction track; `loops`: { chr, x1, x2, y1, y2, observed }
export const loopTrack = (loops, label) => ({
    type: "interaction",
    name: `Chromatin loops (${label})`,
    arcType: "nested",
    color: "rgb(120, 60, 150)",
    alpha: 0.5,
    showBlocks: true,
    height: 70,
    features: loops.map((l) => ({
        chr: l.chr, start: l.x1, end: l.y2,
        chr1: l.chr, start1: l.x1, end1: l.x2, chr2: l.chr, start2: l.y1, end2: l.y2,
        value: l.observed, name: `loop, ${l.resolution / 1000}-kb anchors, ${l.observed} contacts`,
    })).sort((a, b) => a.start - b.start),
});
