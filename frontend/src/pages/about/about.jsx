import { Link } from "react-router-dom";
import "./about.css";

// Facts here follow the atlas manuscript (MANUSCRIPT.md, Construction and content); update both together.
const About = () => {
  return (
    <div className="about-page">
      <h1 className="about-header">
        About the Musculoskeletal (MSK) 3D Epigenome Atlas
      </h1>
      <p className="about-content">
        Most genetic associations with bone and muscle traits lie in noncoding DNA. The MSK 3D Epigenome Atlas
        integrates Hi-C, chromatin accessibility, histone modifications and gene expression for five human
        musculoskeletal cell types, processed with one pipeline, and links fine-mapped association signals for bone
        and muscle phenotypes to candidate target genes in each cell type. It can be explored from a phenotype to a
        locus, a variant and a gene, down to the 3D chromatin contacts behind each link.
      </p>

      <h2 className="about-subheader">Cell types and data</h2>
      <ul className="about-list">
        <li><strong>Mesenchymal stem cells (hMSC):</strong> Hi-C, ATAC-seq and RNA-seq of primary MSC from this study
          (ATAC-seq and RNA-seq over osteogenic differentiation, days 1, 4, 7 and 10); histone marks are Roadmap
          Epigenomics imputed tracks of bone-marrow-derived MSC (E026), shown as predicted; CTCF from ChIP-seq of primary
          bone-marrow MSC (GEO GSE144195).</li>
        <li><strong>Osteoblasts</strong> (differentiated from hMSC): Hi-C, ATAC-seq and RNA-seq from this study; histone
          marks, CTCF and DNase-seq from ENCODE osteoblasts (H3K9ac imputed by Roadmap Epigenomics, E129).</li>
        <li><strong>Osteocyte-lineage cells:</strong> Hi-C of cultured cells; ENCODE H9-derived cells for histone marks,
          CTCF, DNase-seq, single-nucleus ATAC-seq and RNA-seq; five further histone marks imputed and marked as
          predicted. These cells do not express the mature osteocyte markers SOST, DMP1 or FGF23, hence
          &ldquo;osteocyte-lineage&rdquo;.</li>
        <li><strong>Skeletal myoblasts and myotubes:</strong> Hi-C and ATAC-seq from this study; histone marks and CTCF
          from ENCODE; RNA-seq from public data.</li>
      </ul>
      <p className="about-content">
        Genome-view tracks of each cell type. Track names say whether a track is observed (measured) or predicted;
        click a track name for its source. The histone marks shown are the files CisLink-Extended uses.
      </p>
      <div className="about-table-wrapper">
        <table className="about-table">
          <thead>
            <tr><th>Cell type</th><th>ATAC-seq (observed; CisLink&apos;s accessibility)</th><th>H3K27ac, H3K4me1, H3K4me3</th>
              <th>Chromatin states (predicted)</th><th>DNase (observed; not a CisLink input)</th></tr>
          </thead>
          <tbody>
            <tr><td>hMSC</td><td>this study, day 1</td><td>predicted: Roadmap Epigenomics (ChromImpute), bone-marrow MSC (E026)</td>
              <td>Roadmap Epigenomics, E026</td><td>none</td></tr>
            <tr><td>Osteoblast</td><td>this study, day 15</td><td>observed: ENCODE osteoblasts (ENCFF251FJD, ENCFF718SXV, ENCFF836TBC)</td>
              <td>Roadmap Epigenomics, E129</td><td>ENCODE (ENCFF300IKA)</td></tr>
            <tr><td>Osteocyte-lineage</td><td>ENCODE snATAC-seq pseudo-bulk (ENCSR146VJA; made by this study)</td>
              <td>observed: ENCODE H9-derived cells (ENCFF008DGZ, ENCFF764AIS, ENCFF025HQN)</td><td>ChromImpute, this study</td><td>ENCODE (ENCFF226FAT)</td></tr>
            <tr><td>Myoblast</td><td>this study</td><td>observed: ENCODE (ENCFF446DQZ, ENCFF232NCT, ENCFF885ESG)</td>
              <td>Roadmap Epigenomics, E120</td><td>none</td></tr>
            <tr><td>Myotube</td><td>this study</td><td>observed: ENCODE (ENCFF505UBN, ENCFF784XXX, ENCFF611IFX)</td>
              <td>Roadmap Epigenomics, E121</td><td>none</td></tr>
          </tbody>
        </table>
      </div>
      <p className="about-content">
        Hi-C maps are analysed at 5-kb resolution: chromatin loops, and significant contacts between promoters (at the
        start of every transcript of protein-coding genes) and candidate regulatory elements. Genome build GRCh38;
        genes from GENCODE v29 (protein-coding).
      </p>

      <h2 className="about-subheader">What you can do</h2>
      <ul className="about-list">
        <li><strong>Phenotypes:</strong> bone and muscle phenotypes with fine-mapped 95% credible sets,
          and the candidate target genes of each locus in all five cell types.</li>
        <li><strong>Loci:</strong> regional association plot, credible sets, candidate genes ranked by CisLink × PoPS
          (CisLink-Base evidence from the credible set&apos;s variants, weighted by the gene&apos;s polygenic priority
          score), and the measured Hi-C evidence for each gene.</li>
        <li><strong>Variants:</strong> all dbSNP 157 variants on the primary chromosomes (about 1.39 billion), with
          chromatin states, candidate elements and the genes they are linked to in each cell type.</li>
        <li><strong>Genes:</strong> cis-regulatory elements, interactions, loops and CisLink-Extended predictions per cell
          type, with genome-browser tracks.</li>
        <li><strong>Programmatic access</strong> through a read-only API (<Link to="/api">API</Link>); data files will be
          available on publication (<Link to="/downloads">Downloads</Link>).</li>
      </ul>

      <h2 className="about-subheader">Interpreting the results</h2>
      <p className="about-content">
        CisLink scores rank candidate genes; they are not probabilities of regulation in these cells. A Hi-C contact is
        a measured association between two regions, not evidence that one regulates the other. Osteocyte-lineage cells
        are immature, and several of their tracks are predicted. Genes are not ranked for a low-purity credible set, one
        in which some pair of variants has |r| below 0.5 (the purity threshold of SuSiE and FinnGen), because such a
        set does not point to one signal.
      </p>

      <h2 className="about-subheader">Citation</h2>
      <p className="about-content">
        The atlas paper is in preparation; until then, please cite the website (https://3dgenome.hsl.harvard.edu).
        Locus plots are drawn with locusplot (doi:10.5281/zenodo.24987404).
      </p>
    </div>
  );
};

export default About;
