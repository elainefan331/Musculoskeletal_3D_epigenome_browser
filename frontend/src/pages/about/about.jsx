import { Link } from "react-router-dom";
import "./about.css";
import { T70, T50, EXT_T70, EXT_T50 } from "../phenotypes/phenotypeShared";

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
        <li><strong>Mesenchymal stem cells (hMSC):</strong> Hi-C; ATAC-seq and RNA-seq over osteogenic differentiation
          (days 1, 4, 7 and 10); histone marks and CTCF from ENCODE.</li>
        <li><strong>Osteoblasts</strong> (differentiated from hMSC): Hi-C, ATAC-seq and RNA-seq; histone marks and CTCF
          from ENCODE.</li>
        <li><strong>Osteocyte-lineage cells:</strong> Hi-C of cultured cells; ENCODE H9-derived cells for histone marks,
          CTCF, DNase-seq, single-nucleus ATAC-seq and RNA-seq; five further histone marks predicted (ChromImpute)
          and labelled as such. These cells do not express the mature osteocyte markers SOST, DMP1 or FGF23, hence
          &ldquo;osteocyte-lineage&rdquo;.</li>
        <li><strong>Skeletal myoblasts and myotubes:</strong> Hi-C and ATAC-seq; histone marks, CTCF and RNA-seq from
          public data.</li>
      </ul>
      <p className="about-content">
        Hi-C maps are analysed at 5-kb resolution: chromatin loops, and significant contacts between promoters (at the
        start of every transcript of protein-coding genes) and candidate regulatory elements. Chromatin states are
        25-state models of marks predicted (ChromImpute): from Roadmap Epigenomics for hMSC, osteoblasts, myoblasts
        and myotubes, and from this study&apos;s predictions for osteocyte-lineage cells. Genome build GRCh38; genes
        from GENCODE v29 (protein-coding).
      </p>

      <h2 className="about-subheader">What you can do</h2>
      <ul className="about-list">
        <li><strong>Phenotypes:</strong> bone and muscle phenotypes with fine-mapped 95% credible sets,
          and the candidate target genes of each locus in all five cell types.</li>
        <li><strong>Loci:</strong> regional association plot, credible sets, candidate genes ranked by CisLink-Base × PoPS
          (CisLink-Base evidence from the credible set&apos;s variants, weighted by the gene&apos;s polygenic priority
          score), and the measured Hi-C evidence for each gene.</li>
        <li><strong>Variants:</strong> all dbSNP 157 variants on the primary chromosomes (about 1.39 billion), with
          chromatin states, candidate elements and the genes they are linked to in each cell type.</li>
        <li><strong>Genes:</strong> cis-regulatory elements, interactions, loops and CisLink-predicted links (CisLink-Extended)
          per cell type, with genome-browser tracks.</li>
        <li><strong>Programmatic access</strong> through a read-only API (<Link to="/api">API</Link>); data files will be
          available on publication (<Link to="/downloads">Downloads</Link>).</li>
      </ul>

      <h2 className="about-subheader">Interpreting the results</h2>
      <p className="about-content">
        Two CisLink models score variant–gene and element–gene pairs. <strong>CisLink-Base</strong> uses
        open chromatin, Hi-C contacts and distance; it needs no histone marks, so it is available alike in every cell
        type, and the atlas ranks candidate genes with it (CisLink-Base × PoPS, or × PIP for phenotypes without PoPS
        scores). <strong>CisLink-Extended</strong> adds histone marks and expression; the atlas uses it for
        element–gene links genome-wide (its percentile in the cell type, and the CisLink-predicted links in the top
        2%). Each model has its own thresholds, the scores at which cross-validated predictions reach 70% recall (shown
        in bold: Base {T70.toFixed(3)}, Extended {EXT_T70.toFixed(3)}) and 50% recall (★: {T50.toFixed(3)} and{" "}
        {EXT_T50.toFixed(3)}); a score is read only against its own model&apos;s thresholds, and the two models&apos;
        values are not compared.
      </p>
      <p className="about-content">
        CisLink scores rank candidate genes; they are not probabilities of regulation in these cells. A Hi-C contact is
        a measured association between two regions, not evidence that one regulates the other. Osteocyte-lineage cells
        are immature, and several of their tracks are predicted. Credible sets of more than 1,000 variants are shown
        without a gene ranking.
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
