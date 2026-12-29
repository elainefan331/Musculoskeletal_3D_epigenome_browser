// Tracks of the IGV views. The signal tracks of each cell type are listed explicitly (files under
// public/igv/bigwig/<Cell>/), so that no request is made for a file the server does not have.

const API = import.meta.env.VITE_EXPRESS_URL;
const BASE = `${API}/public/igv/bigwig`;

const wig = (name, url, color, description) => ({ name, url, type: "wig", format: "bigwig", ...(color ? { color } : {}), ...(description ? { description } : {}) });
const states = (name, url, description) => ({ name, url, type: "annotation", format: "bed", displayMode: "EXPANDED", description });

// Track names are plain words, "<cell> <data> (observed|imputed)"; where each track comes from is in its
// description, shown when the track name is clicked (A36, 2026-12-15). The histone marks are the files
// CisLink-Extended uses for the cell type; DNase-seq is shown where it was observed, but is not a CisLink input.
const ENCODE = (acc) => `Observed by ENCODE (${acc}).`;
const ROADMAP_STATES = (e, cells) => `Roadmap ${e} (${cells}) 25-state segmentation (ChromHMM) from Roadmap's ChromImpute-imputed marks, GRCh38 (coordinates converted from Roadmap's original release). Not observed in the atlas's cells.`;
const SOURCES = {
    hMSC: {
        atac: "ATAC-seq of the atlas's primary MSC, day 1 (in-house; first released with this atlas); the accessibility CisLink uses.",
        states: ROADMAP_STATES("E026", "bone-marrow-derived MSC"),
        marks: Object.fromEntries(["H3K27ac", "H3K4me1", "H3K4me3"].map((m) => [m, {
            file: `E026-${m}.imputed.pval.signal.hg38.bigwig`, kind: "imputed",
            info: "Imputed by Roadmap Epigenomics (ChromImpute) for bone-marrow-derived MSC (Roadmap E026). Not observed in the atlas's hMSC. The track CisLink-Extended uses." }])),
    },
    Osteoblast: {
        atac: "ATAC-seq of the atlas's osteoblasts, day 15 of osteogenic differentiation of hMSC (in-house; first released with CisLink); the accessibility CisLink uses.",
        dnase: ENCODE("ENCFF300IKA") + " Not a CisLink input.",
        states: ROADMAP_STATES("E129", "osteoblasts"),
        marks: {
            H3K27ac: { file: "ENCFF251FJD_Osteoblast_H3K27ac_pvalue.bigWig", kind: "observed", info: ENCODE("ENCFF251FJD, replicates pooled") + " The track CisLink-Extended uses." },
            H3K4me1: { file: "ENCFF718SXV_Osteoblast_H3K4me1_pvalue.bigWig", kind: "observed", info: ENCODE("ENCFF718SXV, replicates pooled") + " The track CisLink-Extended uses." },
            H3K4me3: { file: "ENCFF836TBC_Osteoblast_H3K4me3_pvalue.bigWig", kind: "observed", info: ENCODE("ENCFF836TBC, replicates pooled") + " The track CisLink-Extended uses." },
        },
    },
    Osteocyte: {
        atac: "Pseudo-bulk of ENCODE single-nucleus ATAC-seq of H9-derived osteocyte-lineage cells (ENCSR146VJA; made for this atlas); the accessibility CisLink uses.",
        dnase: ENCODE("ENCFF226FAT") + " Not a CisLink input.",
        states: "25-state segmentation (ChromHMM, Roadmap's 25-state model) of 12 marks imputed by ChromImpute for this atlas, GRCh38.",
        marks: {
            H3K27ac: { kind: "observed", info: ENCODE("ENCFF008DGZ") + " The track CisLink-Extended uses." },
            H3K4me1: { kind: "observed", info: ENCODE("ENCFF764AIS") + " The track CisLink-Extended uses." },
            H3K4me3: { kind: "observed", info: ENCODE("ENCFF025HQN") + " The track CisLink-Extended uses." },
        },
    },
    Myoblast: {
        atac: "ATAC-seq of the atlas's myoblasts (in-house; first released with CisLink); the accessibility CisLink uses.",
        states: ROADMAP_STATES("E120", "skeletal muscle myoblasts"),
        marks: {
            H3K27ac: { kind: "observed", info: ENCODE("ENCFF446DQZ") + " The track CisLink-Extended uses." },
            H3K4me1: { kind: "observed", info: ENCODE("ENCFF232NCT") + " The track CisLink-Extended uses." },
            H3K4me3: { kind: "observed", info: ENCODE("ENCFF885ESG") + " The track CisLink-Extended uses." },
        },
    },
    Myotube: {
        atac: "ATAC-seq of the atlas's myotubes (in-house; first released with CisLink); the accessibility CisLink uses.",
        states: ROADMAP_STATES("E121", "skeletal muscle myotubes"),
        marks: {
            H3K27ac: { kind: "observed", info: ENCODE("ENCFF505UBN") + " The track CisLink-Extended uses." },
            H3K4me1: { kind: "observed", info: ENCODE("ENCFF784XXX") + " The track CisLink-Extended uses." },
            H3K4me3: { kind: "observed", info: ENCODE("ENCFF611IFX") + " The track CisLink-Extended uses." },
        },
    },
};
const MARK_COLOR = { H3K27ac: "rgb(252, 202, 3)", H3K4me1: "rgb(252, 202, 3)", H3K4me3: "rgb(252, 74, 3)" };
const STATES_FILE = { Osteocyte: "ChromHMM25_predicted12marks_dense.bed" };

const SIGNAL = (cell, label) => {
    const s = SOURCES[cell];
    if (!s) return [];
    return [
        wig(`${label} ATAC-seq (observed)`, `${BASE}/${cell}/ATAC_seq_${cell}_pvalue.bigwig`, undefined, s.atac),
        ...(s.dnase ? [wig(`${label} DNase (observed; not a CisLink input)`, `${BASE}/${cell}/DNase_seq_${cell}.bigWig`, undefined, s.dnase)] : []),
        states(statesName(label), `${BASE}/${cell}/${STATES_FILE[cell] || "imputed12marks_hg38lift_dense.bed"}`, s.states),
        ...Object.entries(s.marks).map(([m, x]) => wig(`${label} ${m} (${x.kind})`,
            `${BASE}/${cell}/${x.file || `${m}_${cell}_pvalue.bigWig`}`, MARK_COLOR[m], x.info)),
    ];
};

export const signalTracks = (cell, label = cell) => SIGNAL(cell, label);

// stranded RNA-seq coverage, for the cell types that have it
const RNA = ["hMSC", "Osteoblast", "Osteocyte"];
export const rnaTracks = (cell, label = cell) =>
    RNA.includes(cell) ? [wig(`${label} RNA-seq (observed)`, `${BASE}/${cell}/${cell}_rep1PE_stranded_genome_plusAll.bw`, undefined,
        "Observed RNA-seq coverage, plus strand, replicate 1.")] : [];

// one row per protein-coding gene (GENCODE v29, the annotation used by CisLink)
export const geneTrack = {
    name: "Genes (GENCODE v29, protein-coding)", type: "annotation", format: "bed",
    url: `${API}/public/igv/annotation/gencode_v29_protein_coding_genes.bed.gz`,
    displayMode: "EXPANDED", color: "rgb(0, 0, 150)", height: 90,
};

// The data tracks of one cell type, the same in every genome view of the site (gene, variant and locus pages): signal
// tracks, RNA-seq where the cell type has it, and ENCODE cCREs. One list, so that names, observed/imputed labels,
// sources and files cannot differ between pages.
export const cellTracks = (cell, label = cell) => [...signalTracks(cell, label), ...rnaTracks(cell, label), ccreTrack];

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

// the chromatin-state track of a cell type: its name and its source, the same wherever chromatin states are labelled
// (genome views, variant page)
export const statesName = (label) => `${label} chromatin states (imputed)`;
export const statesInfo = (cell) => SOURCES[cell]?.states;
