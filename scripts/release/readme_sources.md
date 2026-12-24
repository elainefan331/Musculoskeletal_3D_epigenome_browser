<!-- Text of the data release README moved verbatim from MANUSCRIPT.md (Availability of data and materials) on 2026-12-24.
     build_release.py inserts it into README.md, rendering each [CHECK: ...] marker as a plain "to be completed" note
     (TO_COMPLETE in build_release.py); edit this file, not the release README. -->

## Attribution requested by each source

Users of the release are asked to credit the sources as follows:

- UK Biobank: "This research has been conducted using the UK Biobank Resource under application number [CHECK:
  application number]" (doi:10.1038/s41586-018-0579-z).
- UK Biobank LD matrices (Broad Institute): https://registry.opendata.aws/ukbb-ld, CC BY 4.0 (https://registry.opendata.aws/ukbb-ld; doi:10.1038/s41588-020-00735-5).
- Pan-UK Biobank: CC BY 4.0 (https://registry.opendata.aws/broad-pan-ukb; doi:10.1038/s41588-025-02335-7).
- GWAS Catalog: (doi:10.1093/nar/gkac1010) and the study accessions (GCST) listed in the manuscript (Additional file 2: Tables S11 and S13).
- Million Veteran Program: (doi:10.1126/science.adj1182); Data S1 on Dryad, CC0 (doi:10.5061/dryad.zgmsbcck4).
- Open Targets: CC0 1.0 (https://platform-docs.opentargets.org/licence; doi:10.1093/nar/gkaa840; doi:10.1038/s41588-021-00945-5).
- 1000 Genomes Project: (doi:10.1038/nature15393; https://www.internationalgenome.org).

## Third-party data used and their terms

Access terms read on 15 December 2026 unless stated.

- ENCODE (doi:10.1038/s41586-020-2493-4; doi:10.1093/nar/gkz1062; https://www.encodeproject.org): experiment and file accessions in Additional file 2: Table S1
  (osteocyte-lineage cells: donor ENCDO222AAA, for example ENCSR146VJA, ENCSR818HHN, ENCSR479IAH; ENCODE-rE2G
  predictions ENCSR430GDU). ENCODE data may be used without restrictions; ENCODE asks users to cite the Consortium's
  publications and the accession numbers (ENCODE data use policy for external users, 2014) [CHECK: confirm in a
  browser on https://www.encodeproject.org/help/citing-encode/, which shows a bot check to automated access and could
  not be read on 21 December 2026].
- Roadmap Epigenomics imputed tracks of E026 (all hMSC histone marks; displayed and used by CisLink-Extended) and of E129
  (osteoblast H3K9ac), and the 25-state chromatin-state segmentations of E026, E120, E121 and E129 (doi:10.1038/nature14248), in
  the GRCh38 coordinates provided by Roadmap (converted from its original GRCh37 release), redistributed as released;
  obtained from the Roadmap web portal (https://egg2.wustl.edu/roadmap/web_portal/, imputed signal tracks and the
  12-mark 25-state model), which states no data-use terms.
- Gene Expression Omnibus: GSE144195 (CTCF ChIP-seq of bone-marrow mesenchymal stem cells (doi:10.1038/s42003-021-02116-y)) and
  GSE230047 (myotube RNA-seq). NCBI "places no restrictions on the use or distribution of the data" in its databases.
- GWAS summary statistics from the NHGRI-EBI GWAS Catalog (doi:10.1093/nar/gkac1010): GCST006979 (heel bone mineral density) and
  GCST006980 (fracture) (doi:10.1038/s41588-018-0302-x); GCST90000025 (appendicular lean mass) (doi:10.1038/s42003-020-01334-0); GCST90568455 and GCST90568448
  (total-body and lumbar-spine bone mineral density) (doi:10.1093/gpbjnl/qzaf097); GCST90270258, GCST90270256, GCST90270260, GCST90270261
  and GCST90270263 (skeletal proportions) (doi:10.1126/science.adf8009); GCST90468169 (right-hand grip strength) (doi:10.1038/s41588-024-02044-7). The other
  candidate datasets are listed in Additional file 2: Table S11 and the Tier 2 studies in Table S13. Summary statistics
  in the GWAS Catalog "are made available under CC0 unless otherwise stated", and the Catalog falls under the EMBL-EBI
  Terms of Use.
- UK Biobank fine-mapping, release 1.1 (SuSiE and FINEMAP with in-sample LD; used for eBMD) (doi:10.1101/2021.09.03.21262975; doi:10.1038/s41588-020-00735-5; https://www.finucanelab.org/data), downloaded from the link on the Finucane laboratory's data page; no license is
  stated there, and permission to redistribute its values has been requested from the authors [CHECK: update when they
  reply].
- UK Biobank LD matrices of 337,000 British-ancestry participants (doi:10.1038/s41588-020-00735-5; https://registry.opendata.aws/ukbb-ld), Registry of Open Data
  on AWS (`broad-alkesgroup-ukbb-ld`), CC BY 4.0.
- UK Biobank individual-level genotypes (imputed, release v3 (doi:10.1038/s41586-018-0579-z)) of 39,817 participants, used to compute LD
  for four segments of chromosome 11; available to approved researchers through UK Biobank's access procedure
  (https://www.ukbiobank.ac.uk) and not redistributed.
- Pan-UK Biobank summary statistics and LD matrices (doi:10.1038/s41588-025-02335-7; https://registry.opendata.aws/broad-pan-ukb), Registry of Open Data on AWS
  (`pan-ukb-us-east-1`): CC BY 4.0, "usage may be restricted by UK Biobank"; attribution to both Pan-UK Biobank and
  UK Biobank is requested.
- Million Veteran Program fine-mapping and summary results of Verma et al. (doi:10.1126/science.adj1182): Data S1 on Dryad
  (doi:10.5061/dryad.zgmsbcck4, version 4) (doi:10.5061/dryad.zgmsbcck4), released under CC0 1.0.
- Open Targets: Tier 2 fine-mapping follows the rules documented for the Open Targets Platform (gentropy) and Open
  Targets Genetics (doi:10.1093/nar/gkaa840; doi:10.1038/s41588-021-00945-5). Open Targets Platform data are marked CC0 1.0, and data from its
  third-party sources keep their own licenses (https://platform-docs.opentargets.org/licence). No Open Targets data files were used: the atlas
  follows its documented fine-mapping rules and the credible-set quality-control code of gentropy (https://github.com/opentargets/gentropy).
- 1000 Genomes Project, GRCh38 sites (release 20170504) (doi:10.1038/nature15393; https://www.internationalgenome.org): available without embargo; IGSR asks users to
  cite the project and to check the reuse statements of each data set, under the EMBL-EBI Terms of Use.
- gnomAD v3.1 genomes (doi:10.1038/s41586-023-06045-0): "available free of restrictions under the Creative Commons Zero Public Domain
  Dedication", with attribution requested.
- dbSNP build 157 (doi:10.1093/nar/29.1.308): NCBI, no restrictions on use (as above).
- GENCODE v29 (doi:10.1093/nar/gky955): https://www.gencodegenes.org/human/release_29.html; no license is stated, and the site
  falls under the EMBL-EBI Terms of Use.
- GTEx v8 skeletal-muscle expression QTLs (doi:10.1126/science.aaz1776; https://gtexportal.org), as fine-mapped (SuSiE credible sets) by the eQTL
  Catalog (doi:10.1038/s41588-021-00924-w; doi:10.1371/journal.pgen.1010932) (datasets QTD000281, GTEx skeletal muscle, and QTD000085, FUSION skeletal
  muscle; downloaded 28 September 2026). The eQTL Catalogue distributes all its data under the Creative Commons
  Attribution 4.0 International license.
- Musculoskeletal Knowledge Portal (doi:10.1002/jbmr.4147; doi:10.1038/s41584-021-00711-1; https://mskkp.org): list of phenotypes, their identifiers and
  datasets, and clumped association signals used as a check, cited in the form the portal requests:
  "Musculoskeletal Knowledge Portal (mskkp.org). 2026 November 28;
  https://bioindex.hugeamp.org/api/portal/phenotypes?q=msk" for the phenotype list and dataset lists (accessed
  25–28 November 2026), and https://bioindex.hugeamp.org/api/bio/query/global-associations for the clumped signals.
- CRISPR interference and STING-seq data of hFOB osteoblasts as published (doi:10.1186/s13059-025-03802-4; doi:10.64898/2026.02.11.705362).
