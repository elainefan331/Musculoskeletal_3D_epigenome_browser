import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import "./about.css";
import { T70, T50, EXT_T70, EXT_T50, tierHeading } from "../phenotypes/phenotypeShared";
import { TierIntro, Tier1Text, Tier2Text } from "../phenotypes/tierText";

// Facts here follow the atlas manuscript (MANUSCRIPT.md, Construction and content; Availability of data and
// materials); update both together. Counts of phenotypes come from the phenotype list.
const Details = ({ id, summary, children }) => (
  <details className="about-details" id={id}>
    <summary>{summary}</summary>
    <div className="about-details-body">{children}</div>
  </details>
);

const About = () => {
  const { hash } = useLocation();
  const [phenotypes, setPhenotypes] = useState(null);

  useEffect(() => {
    fetch(`${import.meta.env.VITE_EXPRESS_URL}/phenotypes`)
      .then((res) => (res.ok ? res.json() : Promise.reject(res.statusText)))
      .then(setPhenotypes)
      .catch(() => setPhenotypes([]));
  }, []);

  // an anchor that targets a collapsed block opens it
  useEffect(() => {
    const el = hash && document.getElementById(decodeURIComponent(hash.slice(1)));
    if (!el) return;
    if (el.tagName === "DETAILS") el.open = true;
    el.scrollIntoView();
  }, [hash, phenotypes]);

  const have = phenotypes && phenotypes.length > 0;
  const nTier = (t) => (have ? phenotypes.filter((p) => p.tier === t).length : undefined);
  const nPics = have ? phenotypes.filter((p) => p.ranking === "cislink").length : undefined;

  return (
    <div className="about-page">
      <h1 className="about-header">
        About the Musculoskeletal (MSK) 3D Epigenome Atlas
      </h1>
      <p className="about-content">
        Most genetic associations with bone and muscle traits lie in noncoding DNA. The MSK 3D Epigenome Atlas
        integrates Hi-C, chromatin accessibility, histone modifications and gene expression for five human
        musculoskeletal cell types, processed with one pipeline, and links fine-mapped association signals of
        {have ? ` ${phenotypes.length}` : ""} musculoskeletal phenotypes to candidate target genes in each cell type. It
        can be explored from a phenotype to a locus, a variant and a gene, down to the 3D chromatin contacts behind each
        link.
      </p>

      <h2 className="about-subheader" id="data-sources">Cell types and data</h2>
      <ul className="about-list">
        <li><strong>Mesenchymal stem cells (hMSC):</strong> Hi-C, ATAC-seq and poly(A) RNA-seq of primary MSC, in-house
          and first released with this atlas (ATAC-seq and RNA-seq over osteogenic differentiation, days 1, 4, 7 and 10;
          day 1 is the atlas&apos;s hMSC input); histone marks are Roadmap
          Epigenomics imputed tracks of bone-marrow-derived MSC (E026), shown as imputed; CTCF from ChIP-seq of primary
          bone-marrow MSC (GEO GSE144195).</li>
        <li><strong>Osteoblasts</strong> (differentiated from hMSC): Hi-C (day 13), ATAC-seq and poly(A) RNA-seq (day 15),
          in-house and first released with CisLink; histone marks, CTCF and DNase-seq from ENCODE osteoblasts (H3K9ac
          imputed by Roadmap Epigenomics, E129).</li>
        <li><strong>Osteocyte-lineage cells:</strong> Hi-C of cultured cells, in-house and first released with this atlas;
          ENCODE H9-derived cells for histone marks,
          CTCF, DNase-seq, single-nucleus ATAC-seq and RNA-seq; five further histone marks imputed (ChromImpute)
          and labelled as such. These cells do not express the mature osteocyte markers SOST, DMP1 or FGF23, hence
          &ldquo;osteocyte-lineage&rdquo;.</li>
        <li><strong>Skeletal myoblasts and myotubes:</strong> Hi-C and ATAC-seq, in-house and first released with CisLink;
          histone marks and CTCF from ENCODE; poly(A) RNA-seq from ENCODE for myoblasts (ENCSR000COY, mean of biological
          replicates 1 and 2) and from GEO GSE230047 for myotubes (mean of nine control libraries).</li>
      </ul>
      <p className="about-content">
        Locus pages open in myotubes for muscle phenotypes (categories &ldquo;Muscle mass and strength&rdquo; and
        &ldquo;Muscle&rdquo;) and in osteoblasts for all other phenotypes; another cell type can be chosen on the page, and
        a link with <code>celltype=</code> opens the page in that cell type.
      </p>
      <p className="about-content">
        Genome-view tracks of each cell type. Track names say whether a track is observed or imputed;
        click a track name for its source. The histone marks shown are the files CisLink-Extended uses.
      </p>
      {/* one pattern per cell: source, detail (accessions or where the data were first released); observed or imputed
          is stated in the column header */}
      <div className="about-content about-table-card">
        <div className="about-table-wrapper">
          <table className="about-table">
            <thead>
              <tr><th>Cell type</th><th>ATAC-seq (observed; CisLink&apos;s accessibility)</th>
                <th>H3K27ac, H3K4me1, H3K4me3 (observed; imputed for hMSC)</th><th>Chromatin states (imputed)</th>
                <th>DNase-seq (observed; not a CisLink input)</th></tr>
            </thead>
            <tbody>
              <tr><td data-label="Cell type">hMSC</td><td data-label="ATAC-seq (observed; CisLink's accessibility)">In-house, day 1 (first released with this atlas)</td>
                <td data-label="H3K27ac, H3K4me1, H3K4me3 (observed; imputed for hMSC)">Roadmap Epigenomics, imputed (ChromImpute), bone-marrow MSC (E026)</td><td data-label="Chromatin states (imputed)">Roadmap Epigenomics (E026)</td><td data-label="DNase-seq (observed; not a CisLink input)">None</td></tr>
              <tr><td data-label="Cell type">Osteoblast</td><td data-label="ATAC-seq (observed; CisLink's accessibility)">In-house, day 15 (first released with CisLink)</td>
                <td data-label="H3K27ac, H3K4me1, H3K4me3 (observed; imputed for hMSC)">ENCODE, osteoblasts (ENCFF251FJD, ENCFF718SXV, ENCFF836TBC)</td><td data-label="Chromatin states (imputed)">Roadmap Epigenomics (E129)</td><td data-label="DNase-seq (observed; not a CisLink input)">ENCODE, osteoblasts (ENCFF300IKA)</td></tr>
              <tr><td data-label="Cell type">Osteocyte-lineage</td><td data-label="ATAC-seq (observed; CisLink's accessibility)">ENCODE, H9-derived cells, snATAC-seq pseudo-bulk made for this atlas (ENCSR146VJA)</td>
                <td data-label="H3K27ac, H3K4me1, H3K4me3 (observed; imputed for hMSC)">ENCODE, H9-derived cells (ENCFF008DGZ, ENCFF764AIS, ENCFF025HQN)</td><td data-label="Chromatin states (imputed)">ChromImpute, made for this atlas</td><td data-label="DNase-seq (observed; not a CisLink input)">ENCODE, H9-derived cells (ENCFF226FAT)</td></tr>
              <tr><td data-label="Cell type">Myoblast</td><td data-label="ATAC-seq (observed; CisLink's accessibility)">In-house (first released with CisLink)</td>
                <td data-label="H3K27ac, H3K4me1, H3K4me3 (observed; imputed for hMSC)">ENCODE, myoblasts (ENCFF446DQZ, ENCFF232NCT, ENCFF885ESG)</td><td data-label="Chromatin states (imputed)">Roadmap Epigenomics (E120)</td><td data-label="DNase-seq (observed; not a CisLink input)">None</td></tr>
              <tr><td data-label="Cell type">Myotube</td><td data-label="ATAC-seq (observed; CisLink's accessibility)">In-house (first released with CisLink)</td>
                <td data-label="H3K27ac, H3K4me1, H3K4me3 (observed; imputed for hMSC)">ENCODE, myotubes (ENCFF505UBN, ENCFF784XXX, ENCFF611IFX)</td><td data-label="Chromatin states (imputed)">Roadmap Epigenomics (E121)</td><td data-label="DNase-seq (observed; not a CisLink input)">None</td></tr>
            </tbody>
          </table>
        </div>
      </div>
      <p className="about-content">
        Hi-C maps are analysed at 5-kb resolution: chromatin loops, and significant contacts between promoters (at the
        start of every transcript of protein-coding genes) and candidate regulatory elements. Chromatin states are
        25-state models of marks imputed (ChromImpute): from Roadmap Epigenomics for hMSC, osteoblasts, myoblasts
        and myotubes, and from this atlas&apos;s imputed marks for osteocyte-lineage cells. Genome build GRCh38; genes
        from GENCODE v29 (protein-coding).
      </p>
      <Details id="tracks" summary="Track names">
        <p>
          Tracks are named &ldquo;&lt;cell type&gt; &lt;data&gt; (observed|imputed)&rdquo;, for example &ldquo;hMSC
          H3K27ac (imputed)&rdquo; or &ldquo;Osteoblast H3K27ac (observed)&rdquo;; clicking a name shows the source,
          such as the ENCODE file or the Roadmap epigenome. hMSC has no observed histone mark: its marks and chromatin
          states are the Roadmap Epigenomics imputed tracks of bone-marrow-derived mesenchymal stem cells (E026), which
          come from other cells than the atlas&apos;s hMSC. DNase-seq is not a CisLink input; it is shown only where it
          was observed in the same cell type (osteoblasts and osteocyte-lineage cells), labelled &ldquo;not a CisLink
          input&rdquo;. Links predicted by CisLink are labelled &ldquo;CisLink-predicted link&rdquo;.
        </p>
      </Details>
      <Details id="grch38" summary="Genome build: GRCh38 only">
        <p>
          The website, the programmatic interface and the data release use one genome build, GRCh38. Inputs released on
          another build were converted to GRCh38, or matched on GRCh38 positions, during processing. The Roadmap
          Epigenomics tracks are in the GRCh38 coordinates that Roadmap converted from its original release.
          Identifiers of loci and credible sets contain no coordinates.
        </p>
      </Details>

      <h2 className="about-subheader" id="tiers">Phenotype tiers</h2>
      <div className="about-content">
        <p><TierIntro total={have ? phenotypes.length : undefined} /></p>
        <h3 className="about-h3">{tierHeading(1, nTier(1))}</h3>
        <p><Tier1Text /></p>
        <p>A phenotype enters Tier 1 if it meets four criteria:</p>
        <ol>
          <li>it is one of the musculoskeletal phenotypes curated by the Musculoskeletal Knowledge Portal (MSK-KP);</li>
          <li>a GWAS of European-ancestry UK Biobank participants with public summary statistics exists and its
            SNP-heritability z-score is at least 6, so that the linkage disequilibrium (LD) reference (UK Biobank) comes from
            the same cohort as the GWAS;</li>
          <li>its heritability is enriched in the regulatory elements of at least one atlas cell type (stratified LD score
            regression with the baseline model, false discovery rate below 5% for a positive coefficient);</li>
          <li>it is not genetically correlated at 0.9 or more with a phenotype already included.</li>
        </ol>
        <p>
          For heel bone mineral density (eBMD) the credible sets are the published fine-mapping of UK Biobank (SuSiE with
          in-sample LD). The others were fine-mapped with SuSiE-RSS and LD matrices of 337,000 British-ancestry UK
          Biobank participants, with at most ten signals per 3-Mb window and 95% credible sets.
        </p>
        <h3 className="about-h3">{tierHeading(2, nTier(2))}</h3>
        <p><Tier2Text /></p>
        <ul>
          <li><em>SuSiE (out-of-sample LD)</em> for studies with genome-wide summary statistics in which one ancestry with
            a matching reference panel (European, African or Central/South Asian) makes up at least 90% of the sample;
            LD from UK Biobank or Pan-UK Biobank. A locus whose summary statistics do not agree with the LD panel is
            fine-mapped with ABF instead and labelled &ldquo;LD mismatch&rdquo;.</li>
          <li><em>Published SuSiE (in-sample LD)</em> for the cross-population analyses of the Million Veteran Program
            (MVP): where an MVP set overlaps one of our loci for the same trait, the MVP sets of all populations replace
            our approximate set; MVP sets outside our loci are added as loci labelled &ldquo;locus from MVP
            fine-mapping&rdquo;.</li>
          <li><em>Approximate Bayes factors (ABF)</em> for the other studies with genome-wide summary statistics, mainly
            multi-ancestry meta-analyses; one causal variant per locus is assumed.</li>
          <li><em>PICS</em> for studies with reported lead variants only, with LD from the 1000 Genomes population of the
            study.</li>
        </ul>
        <p>
          The full rules are given in the atlas paper. The current list is on the{" "}
          <Link to="/phenotypes">Phenotypes</Link> page.
        </p>
      </div>

      <h2 className="about-subheader" id="finemapping">Fine-mapping and loci</h2>
      <p className="about-content">
        Each credible set states how it was fine-mapped, in four levels as in Open Targets: SuSiE with in-sample LD
        (eBMD from the UK Biobank fine-mapping release; Million Veteran Program sets), SuSiE with out-of-sample LD (the
        atlas&apos;s own SuSiE, with UK Biobank or Pan-UK Biobank LD; Tier 1 sets from our own SuSiE-RSS are labelled
        out-of-sample LD, the UK Biobank reference coming from the same cohort as the GWAS), ABF (a single causal variant
        assumed; approximate) and PICS (lead variant and LD; approximate). Flags (&ldquo;LD mismatch; fine-mapped with
        ABF&rdquo;, &ldquo;summary statistics not genome-wide&rdquo;, &ldquo;locus from MVP fine-mapping&rdquo;) and
        the population are shown with the set.
      </p>
      <p className="about-content">
        Genes are not ranked for a low-purity credible set, one in which some pair of variants has |r| below 0.5 (the
        purity threshold of SuSiE and FinnGen), because such a set does not point to one signal; its variants and PIPs
        are shown with the label &ldquo;low purity — genes not ranked&rdquo;. Purity is computed over the variants that
        have LD information; if these carry less than 80% of the set&apos;s PIP, purity is not assessable, and the set is
        ranked with that label. Purity of a multi-ancestry study computed from single-ancestry LD is marked as
        approximate.
      </p>
      <Details id="loci" summary="Loci and their lead variants">
        <p>
          Credible sets whose lead variants lie within 1 Mb of each other on a chromosome are grouped into loci of at most
          3 Mb; a locus spans all variants of its credible sets. Its lead is the variant with the lowest P in the plotted
          summary statistics within that span (for PICS loci, which have no plot, and for the few loci without a plotted
          variant in the span, the set lead with the largest χ²). The regional plot shows the span ± 250 kb, coloured
          by r² to the locus lead in the European 1000 Genomes panel; no other variant stands in when the lead is not in
          the panel, and the plot then says so.
        </p>
        <p>
          Locus identifiers have the form &lt;phenotype&gt;_L&lt;number&gt; (for example, eBMD_L0046). Within a phenotype,
          loci are numbered from 1 in order of chromosome, in text order (chr1, chr10, …, chr19, chr2, …, chr9, chrX), and
          then of GRCh38 position.
        </p>
      </Details>
      <Details id="set-ids" summary="Credible-set identifiers">
        <p>
          Credible sets are identified as &lt;phenotype&gt;|&lt;locus&gt;|&lt;number&gt;, for example
          eBMD|eBMD_L0046|2. The number of a set within its locus is the same on every page, in the programmatic
          interface and in the data release, and the identifiers contain no coordinates.
        </p>
      </Details>

      <h2 className="about-subheader" id="genes">Candidate genes</h2>
      <p className="about-content">
        Two CisLink models (CisLink v1.5.0) score variant–gene and element–gene pairs. <strong>CisLink-Base</strong>{" "}
        uses the cell type&apos;s chromatin accessibility and gene expression with a Hi-C reference pooled from many
        tissues; it needs no histone marks, so it is available alike in every cell type, and the atlas ranks candidate
        genes with it (CisLink-Base × PoPS, or × PIP for phenotypes without PoPS scores).{" "}
        <strong>CisLink-Extended</strong> adds the cell type&apos;s own Hi-C map (5 kb), eleven histone marks and CTCF;
        the atlas uses it to link candidate elements to genes genome-wide (its percentile in the cell type, and the
        CisLink-predicted links in the top 2%). Each model has its own thresholds, the scores at which cross-validated
        predictions reach 70% recall (shown in bold: Base {T70.toFixed(3)}, Extended {EXT_T70.toFixed(3)}) and 50%
        recall (★: {T50.toFixed(3)} and {EXT_T50.toFixed(3)}); a score is read only against its own model&apos;s
        thresholds, and the two models&apos; values are not compared.
      </p>
      <p className="about-content">
        CisLink scores rank candidate genes; they are not probabilities of regulation in these cells. A Hi-C contact is
        a measured association between two regions, not evidence that one regulates the other. Osteocyte-lineage cells
        are immature, and several of their tracks are imputed.
      </p>
      <Details id="ranking" summary="How genes are ranked (CisLink-Base × PoPS)">
        <p>
          Genes are ranked within each credible set by CisLink-Base × PoPS, exp(z) × Σ PIP × s / (1 − s), where s is
          the CisLink-Base score of a variant for the gene and z the PoPS score standardized among the candidate genes of
          the phenotype; the sum runs over the variants with PIP above 0.1 (all variants when a set has none). PoPS is
          the upstream release v0.2 (FinucaneLab/pops), with scores predicted leave-one-chromosome-out from gene-level
          statistics of MAGMA v1.09a (1000 Genomes European panel), for every phenotype with genome-wide summary
          statistics. The {nPics !== undefined ? `${nPics} ` : ""}Tier 2 phenotypes fine-mapped with PICS have no summary
          statistics and so no PoPS; their genes are ranked by the PIP-weighted CisLink-Base score (CisLink-Base × PIP),
          and the locus page names the ranking used. The CisLink-Base and PoPS components are shown next to the ranking.
        </p>
      </Details>
      <Details id="osteocyte" summary="Osteocyte-lineage cells: two CisLink-Extended scores and ◇">
        <p>
          The imputed marks inflate the CisLink-Extended scores of credible-set variants in osteocyte-lineage cells.
          Variant tables and the locus switch therefore show two osteocyte-lineage CisLink-Extended scores side by side,
          one with the imputed marks and one with the osteoblast&apos;s observed marks, without threshold markers. An
          element–gene pair is marked ◇ (&ldquo;depends on imputed marks&rdquo;) when it is in the top 2% of the cell
          type with one set of marks and not with the other, or when it is the gene&apos;s first-ranked element with one
          and not the other. Links that reach the top 2% only with the osteoblast&apos;s marks are listed separately and
          not drawn.
        </p>
      </Details>

      <h2 className="about-subheader" id="use">What you can do</h2>
      <ul className="about-list">
        <li><strong>Phenotypes:</strong> {have ? `${phenotypes.length} ` : ""}musculoskeletal phenotypes in two tiers
          {have ? ` (${nTier(1)} Tier 1, ${nTier(2)} Tier 2)` : ""}; see <a href="#tiers">Phenotype tiers</a>. Each has its
          credible sets and the candidate genes of each locus in all five cell types.</li>
        <li><strong>Loci:</strong> regional association plot, credible sets, candidate genes ranked by CisLink-Base × PoPS
          (CisLink-Base evidence from the credible set&apos;s variants, weighted by the gene&apos;s polygenic priority
          score), and the measured Hi-C evidence for each gene.</li>
        <li><strong>Variants:</strong> dbSNP build 157 on the primary chromosomes, 1,391,346,639 alleles normalized
          against GRCh38 (one record per allele), with consequence (GENCODE v29), 1000 Genomes and gnomAD v3.1
          frequencies, chromatin state, candidate element and linked genes in each cell type.</li>
        <li><strong>Genes:</strong> cis-regulatory elements, interactions, loops and CisLink-predicted links (CisLink-Extended)
          per cell type, with genome-browser tracks.</li>
        <li><strong>Programmatic access</strong> through a read-only API (<Link to="/api">API</Link>).</li>
      </ul>

      <h2 className="about-subheader" id="data">Data, licence and citation</h2>
      <div className="about-content">
        <p>
          <strong>Availability.</strong> The data files of the release, for both tiers, will be available on the{" "}
          <Link to="/downloads">Downloads</Link> page on publication; the page already lists each file with its size and
          MD5 checksum.
        </p>
        <p>
          <strong>Licence.</strong> The atlas&apos;s own outputs are licensed under{" "}
          <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>.
          Third-party material keeps its original terms: the eBMD fine-mapping values (UK Biobank fine-mapping release;
          permission to redistribute requested), GWAS summary statistics (GWAS Catalog: CC0 or the EMBL-EBI Terms of Use;
          Million Veteran Program: CC0), ENCODE and Roadmap Epigenomics tracks as released, and identifiers and allele
          frequencies from dbSNP, the 1000 Genomes Project and gnomAD. Results derived from UK Biobank data may not be
          used to attempt to re-identify participants. The website&apos;s source code is under the MIT licence.
        </p>
        <p>
          <strong>How to cite.</strong> The atlas paper is in preparation; until then, please cite the website
          (https://3dgenome.hsl.harvard.edu) and the original data sources. Regional plots are drawn with locusplot 0.4.0
          (MIT licence; doi:10.5281/zenodo.25736020; all versions doi:10.5281/zenodo.24987404).
        </p>
        <p>
          <strong>Contact.</strong> See the <Link to="/team">Team</Link> page.
        </p>
      </div>
    </div>
  );
};

export default About;
