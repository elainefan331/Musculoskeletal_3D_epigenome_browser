# Model card: imputed chromatin tracks of osteocyte-lineage cells (ChromImpute, hg38)

Version 2, 2026-12-15, updated 2026-12-18 to the deployed atlas (data release atlas_v1.0 of 2026-12-18, GRCh38 only;
genome-wide counts of displayed links; the credible-set comparison rerun on the final exports), and on 2026-12-28 to
the current numbering of the atlas paper's notes and tables and to the rerun of the release with poly(A) RNA-seq for
myoblasts and myotubes (draft release atlas_v1.0 of 2026-12-22; Section 6.4). Version 1 was written
on 2026-10-25; this version adds the results of 2026-10-26 to 10-29 (within-sample ensemble ens075, S-LDSC; the CisLink
and Hi-C checks of that period are superseded, Sections 6.2–6.3), the comparison with ens075 and eDICE and the reasons neither was adopted, and later evidence from the atlas
(Section 6.4). Numbers of version 1 are kept unchanged. Supplementary notes and tables cited below are those of the
atlas paper (Additional file 1: notes; Additional file 2: tables). Tracks made by ChromImpute are called imputed and ENCODE tracks observed, as in the atlas paper and on the website;
"predicted" appears only in file names and for CisLink's predicted element–gene links.

## 1. Model details

| | |
|---|---|
| What it imputes | Genome-wide 25-bp signal of 12 chromatin features in ENCODE's H9-derived "osteocyte" biosample, called **osteocyte-lineage cells** in the atlas |
| Method | ChromImpute v1.0.5 (Ernst and Kellis), 25-bp bins, hg38 chr1–22 and chrX (female donor, no chrY) |
| Released version | ChromImpute imputations of 2026-09-20, for all 12 marks. Chosen on 2026-11-25 over three alternatives (Section 5; Additional file 1: Note S3) |
| Target inputs | The cells' own 7 observed tracks: H3K4me1, H3K4me3, H3K27ac, H3K27me3, H3K36me3, H3K9me3 (ENCODE Mint-ChIP, `signal p-value`) and DNase-seq (`read-depth normalized signal`). A mark's own measurement is never used to impute it |
| Reference panel | 36 ENCODE biosamples × 12 marks, 383 observed GRCh38 tracks (390 with the seven observed tracks of the target cells) selected from ENCODE metadata of 2026-09-19, md5-verified (Additional file 2: Table S9). Mesenchymal and skeletal samples first (osteoblast, MSC, chondrocyte, myoblast, myotube, fibroblasts, smooth muscle, H9-derived mesoderm and neural crest), then other ENCODE samples that carry the extended marks |
| Outputs | (a) **5 imputed-only marks**, which these cells have no measurement of: H3K4me2, H3K9ac, H2A.Z (H2AFZ), H3K79me2, H4K20me1. (b) Imputed companions of the 7 observed tracks (leave-one-mark-out). (c) Chromatin states: Roadmap 25-state `imputed12marks` model on the 12 imputed tracks (primary), and Roadmap 18-state `core_K27ac` model on the 6 observed Mint-ChIP marks (observed-only companion). No ChromHMM model was learned |
| Units | Same scale as the panel inputs (−log10 P for histone marks, read-depth signal for DNase). Peak heights are compressed relative to observations (Section 4.1) |
| Compute | ComputeGlobalDist 8 min, GenerateTrainData 2 h 20 min (24 GB), Train 25 min, Apply 3 h 20 min, on 20 cores; proxy validation (Section 4.3) about 7.5 h |
| Code | The pipeline and its code will be released with the paper under the MIT licence (Section 10) |
| Contact | The atlas team, via the website's Team page (https://3dgenome.hsl.harvard.edu/team) |

### Released files

| Track | Provenance | File |
|---|---|---|
| H3K4me1, H3K4me3, H3K27ac, H3K27me3, H3K36me3, H3K9me3 | observed (ENCODE Mint-ChIP) **and** imputed companion | `human_osteocyte_<mark>.observed.ENCODE_<acc>.hg38.bigWig`, `.predicted.ChromImpute.hg38.bigWig` |
| DNase-seq | observed (fails ENCODE SPOT audit) **and** imputed | same pattern |
| CTCF | observed only | `human_osteocyte_CTCF.observed.ENCODE_ENCFF341NIN.hg38.bigWig` |
| snATAC-seq pseudo-bulk | observed, built in-house from ENCSR146VJA fragments | `human_osteocyte_snATAC_pseudobulk.hg38.cpm.bw` |
| **H3K4me2, H3K9ac, H2A.Z, H3K79me2, H4K20me1** | **imputed only** | `human_osteocyte_<mark>.predicted.ChromImpute.hg38.bigWig` |
| ChromHMM 25-state | segmentation of the 12 imputed tracks | `human_osteocyte_ChromHMM25.predicted12marks.hg38.bb` |
| ChromHMM 18-state | segmentation of the 6 observed Mint-ChIP marks | `human_osteocyte_ChromHMM18.observed6marks.hg38.bb` |

Not released: the ens075 ensemble and eDICE imputations; they are compared with the released tracks in
Section 5 (Additional file 1: Note S3; Additional file 2: Table S13).

## 2. Intended use

- Locating likely promoters, gene bodies and active elements for the five marks not observed in osteocyte-lineage
  cells, as context in the atlas browser and as inputs to CisLink-Extended for this cell type.
- A chromatin-state segmentation for these cells comparable to Roadmap's (same model, labels and colours as E129
  osteoblast).
- Comparison with the observed tracks of the same cells and with other atlas cell types, for **locations**, not
  for magnitudes.

## 3. Out-of-scope uses

- **Not mature osteocytes.** The biosample is an H9 embryonic-stem-cell-derived, collagen-producing
  osteoblast-lineage cell. ENCODE's matched RNA-seq has SOST, DMP1, FGF23, MEPE, PDPN and IBSP at 0 TPM, PHEX at 0.6
  and COL1A1 at about 10,000 TPM; the imputed chromatin is quiescent or Polycomb-repressed at SOST, DMP1, FGF23 and
  MEPE. Do not use these tracks to describe regulation in osteocytes embedded in bone, or in SOST-positive cells.
- **Not for osteocyte-specific elements.** The model borrows signal from the reference panel and recovers very few
  peaks that the panel does not share (about 1% in proxy tests, Section 4.3).
- **Not for absolute signal or quantitative comparisons** of peak heights between cell types, and not for
  thresholds calibrated on observed data. CisLink-Extended scores of osteocyte-lineage cells are higher than those
  of other cell types and should not be compared with them or held to the same threshold (Section 6).
- **No clinical or diagnostic use.** The tracks describe one in-vitro cell line from one donor.

## 4. Evaluation of the released model

### 4.1 Accuracy on the 7 observed tracks (leave-one-mark-out)

Genome-wide 25-bp bins (Additional file 2: Table S11). `top1 AP` is average precision for the top 1% of observed bins.

| mark | imputed *r* | ref_mean *r* | chondrocyte *r* | imputed top1 AP | ref_mean AP | chondrocyte AP |
|---|---|---|---|---|---|---|
| H3K4me3 | 0.875 | 0.847 | **0.951** | **0.948** | 0.860 | 0.933 |
| DNase | **0.846** | 0.716 | 0.781 | 0.559 | 0.453 | **0.560** |
| H3K4me1 | **0.779** | 0.618 | 0.766 | **0.641** | 0.381 | 0.579 |
| H3K27ac | 0.774 | 0.656 | **0.831** | **0.797** | 0.481 | 0.692 |
| H3K36me3 | **0.730** | 0.639 | 0.695 | **0.511** | 0.343 | 0.475 |
| H3K9me3 | **0.667** | 0.518 | 0.603 | **0.360** | 0.245 | 0.329 |
| H3K27me3 | 0.570 | 0.451 | **0.666** | 0.308 | 0.230 | **0.393** |

ChromImpute's own `Eval`: top-1%-bin agreement 87.2% (H3K4me3) to 31.9% (H3K27me3); AUC for recovering observed
top-1% bins 0.91–0.996.

- The model beats the reference mean on all 7 marks in correlation and on 5 of 7 in peak precision.
- **The strongest competitor is one reference track, H9-derived chondrocyte.** It is the most similar reference for
  every mark (0.76–0.80 mean correlation over the other marks) and beats the model on H3K4me3, H3K27ac and H3K27me3.
  Bone-lineage references are weaker (primary osteoblast 0.40–0.72, MSC 0.19–0.53). Read the tracks as "H9-derived
  osteogenic/chondrogenic mesenchymal chromatin".
- Sharp marks are imputed best (H3K4me3, H3K27ac, DNase), broad repressive marks worst (H3K27me3, H3K9me3).
- Peak heights are compressed (chr10 H3K27ac maximum 241 imputed against 2046 observed) while means match (1.86
  against 1.77).

### 4.2 Agreement with RNA-seq of the same cells

ENCODE RNA-seq ENCSR413QAL (same donor), 19,877 protein-coding genes; AUROC separates expressed (TPM ≥ 5) from silent
(TPM < 0.5) genes (Additional file 2: Table S12).

| imputed track | best region | Spearman vs log TPM | AUROC |
|---|---|---|---|
| H3K79me2 | gene body | 0.783 | 0.949 |
| H4K20me1 | gene body | 0.735 | 0.919 |
| H3K9ac | promoter | 0.704 | 0.927 |
| H3K4me2 | promoter | 0.640 | 0.906 |
| H2A.Z | promoter | 0.570 | 0.887 |
| DNase | promoter | 0.655 | 0.905 |

The five imputed-only marks fall in the expected regions with the expected signs. Imputed versions of observed
marks reproduce the observed tracks' own RNA concordance (H3K27ac promoter Spearman 0.696 imputed against 0.699
observed; H3K4me3 0.662 against 0.663). Two imputed tracks do better than their measurements, consistent with
denoising an unreplicated library: H3K36me3 at promoters (0.488 against 0.179) and DNase over gene bodies (0.272
against 0.090).

### 4.3 Proxy validation of the 5 imputed-only marks (2026-10-24)

Two samples that have the extended marks were put in the cells' position: osteoblast reduced to its 6 core marks
(OBproxy) and MSC reduced to its 7 core marks including DNase (MSCproxy); the real osteoblast and MSC were removed
from the panel (Additional file 1: Note S2; Additional file 2: Table S10).

| proxy | mark | imputed *r* | ref_mean *r* | oracle ref *r* | imputed top1 AP | ref_mean AP |
|---|---|---|---|---|---|---|
| OBproxy | H3K4me2 | **0.919** | 0.858 | 0.881 | **0.927** | 0.800 |
| OBproxy | H3K79me2 | **0.896** | 0.822 | 0.852 | **0.778** | 0.685 |
| OBproxy | H2A.Z | **0.851** | 0.833 | 0.821 | **0.755** | 0.680 |
| OBproxy | H4K20me1 | **0.722** | 0.633 | 0.695 | **0.521** | 0.402 |
| MSCproxy | H3K4me2 | **0.820** | 0.770 | 0.806 | **0.834** | 0.783 |
| MSCproxy | H3K9ac | **0.751** | 0.736 | 0.744 | **0.481** | 0.462 |
| MSCproxy | H2A.Z | **0.593** | 0.549 | 0.580 | **0.336** | 0.292 |

Mean Pearson, extended against core marks in the same proxy: OBproxy 0.847 against 0.775 (reference mean 0.787,
0.604); MSCproxy 0.721 against 0.666 (0.685, 0.545).

- Extended marks are imputed at least as well as core marks; the model beats the reference mean and the best
  single reference in all 7 tests.
- The margin over the reference mean is small for extended marks (+0.02 to +0.09 *r*) compared with core marks
  (+0.12 to +0.17): much of the agreement is signal shared between cell types, especially for H2A.Z and H3K9ac.
- Weakest cases: H2A.Z in MSC (*r* 0.59, AP 0.34), H3K9ac in MSC (AP 0.48), H4K20me1 in osteoblast (AP 0.52). H3K9ac
  has only one proxy.
- The proxies have no very close reference (nearest similarity 0.64–0.72), while the target has the H9 chondrocyte
  (about 0.78) for its core marks but not for these 5 marks. The estimate describes the method in this situation; it
  does not validate osteocyte-specific signal.

**Cell-specific peaks (2026-10-26; Additional file 1: Note S3).** A "specific" bin is in the top 1% of the
measurement while the panel mean is below its own 90th percentile; a "shared" bin is in the top 1% of the measurement
and the top 5% of the panel mean. Recovery is the share the imputation puts in its own top 1%. Means over the 7
extended-mark proxy tests: ChromImpute recovers 1.15% of specific and 73.9% of shared bins (panel mean: 0% and
67.5%). Over the 19 core-mark tests (both proxies and the target's 6 observed core marks): 1.58% and 65.9% (panel
mean 0% and 53.1%).

### 4.4 Chromatin states (2026-10-25)

Roadmap's published models were applied. Roadmap's binarization rule (−log10 P ≥ 2) over-calls on these tracks
(called fraction against the E129 expectation: H3K9me3 8.3% vs 0.6%, H3K27me3 11.8% vs 2.4%, H3K4me1 13.3% vs 6.4%)
and gives 15% ReprPC and 7% Het against 2.8% and 0.5% in E129. The released tracks therefore use threshold = max(2,
value giving E129's expected fraction) per mark (DNase always matched to E129). This fixes each mark's genome coverage
at the osteoblast level, but not where it falls.

| check | 25-state (calibrated) | 25-state (P ≥ 2) | reference |
|---|---|---|---|
| bins in same category as E129 | 0.82 | 0.60 | E129 vs E049: 0.95 |
| promoter Jaccard vs E129 | 0.60 | 0.52 | 0.77 |
| enhancer Jaccard vs E129 | 0.39 | 0.32 | 0.74 |
| expressed genes (TPM ≥ 5) with promoter-state TSS | 85.3% | 87.8% | E129 on the same genes: 85.2% |
| silent genes (TPM < 0.5) with promoter-state TSS | 16.4% | 20.9% | E129: 15.9% |

- Genome composition is close to E129 and E049, except weak transcription (8_TxWk 11.4% against 6.1%).
- Promoter states track the matched RNA as well as E129's own segmentation does.
- Agreement with E129 is well below the E129-vs-E049 level, especially for enhancers, Polycomb and heterochromatin
  (different pipeline and biosample).
- The observed-only 18-state track is noisier: 15% Polycomb, agreement 0.63 with E129, 21% of silent genes with a
  promoter state. Use it to check loci against observed data.
- Marker TSS states (25-state): SOST, DMP1, MEPE and PHEX quiescent (E129 has SOST as ReprPC); COL1A1, ALPL, SP7 and
  GAPDH in promoter or transcription-regulatory states; FGF23 is 19_DNase in the imputed segmentation and ReprPCWk
  in the observed one, so it is unresolved.

## 5. Alternatives considered and not adopted (2026-10-26 to 11-25)

### 5.1 Within-sample ("self") model and the ens075 ensemble (2026-10-26 to 10-29)

**Why it was tried.** ChromImpute uses the target mark in the most similar reference cells, which pulls imputations
towards the panel. A within-sample model imputes a mark only from the target cell's own other marks (gradient
boosting on quantile-normalized, multi-window features, trained on panel cells that have the mark, excluding the
target's real sample). `ens_w` = w × ChromImpute + (1 − w) × self model (self first quantile-mapped onto the
ChromImpute values). `ens075` is w = 0.75.

**Results** (means over the 7 extended-mark proxy tests / the 19 core-mark tests):

| method | Pearson (ext.) | top1 AP (ext.) | specific recovery (ext.) | shared recovery (ext.) | Pearson (core) | specific recovery (core) |
|---|---|---|---|---|---|---|
| ChromImpute (released) | 0.793 | 0.661 | 0.0115 | 0.739 | 0.722 | 0.0158 |
| ens 0.75 (ens075) | 0.791 | 0.654 | 0.0277 | 0.731 | 0.714 | 0.0358 |
| ens 0.5 | 0.772 | 0.623 | 0.0780 | 0.702 | 0.668 | 0.0665 |
| ens 0.25 | 0.735 | 0.577 | 0.1220 | 0.659 | 0.586 | 0.0933 |
| self model alone | 0.689 | 0.521 | 0.1555 | 0.613 | 0.496 | 0.1117 |
| panel mean | 0.743 | 0.586 | 0 | 0.675 | 0.590 | 0 |

(The ens075 AP here, 0.654, differs from the 0.656 of the re-evaluation in Section 5.2 because of random sampling in
the AP computation.)

The self model recovers more cell-specific peaks but is much less accurate overall; the weight trades one against the
other. Two follow-ups did not change this:

- **Self model with the cell's own RNA** (2026-10-28/29; with a control without RNA features): ens 0.75
  extended-mark means Pearson 0.795, specific recovery 0.0324 (control 0.792, 0.0322).
- **Location-adaptive ensemble** (2026-10-28; 12 strata of panel mean × self percentile, weights cross-validated by
  sample group): extended-mark means Pearson 0.782, specific recovery 0.0169, below the single weight 0.75 on both.

### 5.2 Decision: ChromImpute against ens075 and eDICE (2026-11-25)

The choice followed a decision rule, and the ensemble weight was checked by cross-validation between the two proxies.
Results: Additional file 1: Note S3; Additional file 2: Table S13.

eDICE (attention-based) was run on CPUs only (TensorFlow 2.11): 300,000 training bins (2 million would have taken more
than 30 hours of CPU training at about 175 bins/s) from 5 training chromosomes
(25% from the top 5% of the panel mean), 8 epochs, 100 tracks masked per position, checkpoint chosen on 16 other-cell
validation tracks; the 7 proxy test tracks took no part in training or model selection.

Means over the 7 proxy tests and RNA AUROC over the 5 imputed-only marks in the target cells:

| candidate | Pearson | top1 AP | specific recovery | shared recovery | RNA AUROC |
|---|---|---|---|---|---|
| C1 ChromImpute (**released**) | 0.7931 | 0.6614 | 0.0115 | 0.7385 | 0.918 |
| C2 ens075 | 0.7912 | 0.6563 | **0.0277** | 0.7311 | **0.922** |
| C3 eDICE | 0.8075 | 0.6779 | 0.0013 | 0.7528 | 0.912 |
| C4 mean of ChromImpute and eDICE | **0.8080** | **0.6815** | 0.0025 | **0.7560** | 0.917 |

Applying the rule: all three alternatives were "acceptable" (within 0.01 Pearson, 0.02 AP and 0.01 AUROC of C1); none
gained ≥ 0.02 Pearson (best C4, +0.015); only C2 recovered ≥ 1.5 × C1's specific peaks (2.4-fold). The primary rule
therefore selected C2. The weight cross-validation then failed: choosing w on OBproxy and scoring on
MSCproxy gave w = 0.75 (Pearson +0.004), but choosing on MSCproxy and scoring on OBproxy gave w = 0.50 and Pearson
−0.037 (limit −0.01). By the rule, the choice between C1 and C2 went to the study lead, who chose C1 on 2026-11-25.

**Why ens075 was not adopted**
1. The extra cell-specific peaks are few in absolute terms (about 1% → 3% of specific bins).
2. Its weight cannot be chosen robustly: the cross-validation failed, and leave-one-test-out choices moved between
   0.6 and 0.75.
3. ChromImpute keeps all 12 tracks from one method, so the ChromHMM segmentation, the S-LDSC results and the atlas's
   CisLink-Extended scores built on it stand.

**Why eDICE was not adopted**
1. Its accuracy gain is small (mean Pearson +0.014; C4 +0.015), below the required +0.02.
2. It recovers almost none of the cell-specific peaks (0.13%, about one tenth of ChromImpute), i.e. it moves further
   towards the shared panel signal, which is the main weakness of imputation for these cells.
3. Its RNA concordance is slightly lower (0.912 against 0.918), and it was trained under reduced CPU settings.

## 6. Downstream evaluation (2026-10-26 to 10-29, and later atlas analyses)

### 6.1 S-LDSC heritability enrichment

Results of 2026-11-22. ldsc v1.0.1, baseline v1.2,
1000G EUR GRCh38, HapMap3 without MHC. Statistic: tau z, one-sided P(tau > 0). The panel has 36 H3K27ac annotations
(34 reference cells plus observed and imputed target), Bonferroni α = 0.00139 (z 2.99).

| annotation | eBMD tau z | P | rank of 36 | fracture z | height z | ALM z | lymphocyte z | T2D z |
|---|---|---|---|---|---|---|---|---|
| observed H3K27ac | 2.52 | 0.0059 | 9 | 0.70 | 3.56 | 3.55 | −1.28 | −0.48 |
| imputed H3K27ac | 3.38 | 0.00036 | 6 | 2.09 | 4.24 | 4.56 | −2.23 | 0.23 |

- **Does the imputation recover the observed signal? Not established under the rule:** the ratio 3.38/2.52 = 1.34
  passes (≥ 0.75), but the observed track itself does not pass the Bonferroni threshold. The higher z of the
  imputed track is consistent with denoising (Section 4.2) but cannot be claimed as reproduction.
- Negative controls are clean for both tracks. The imputed track passes the eBMD threshold (6th), but the rule
  applies to the observed track; the imputed track is a secondary result.
- Only 7 of 36 annotations pass for eBMD, including hepatocyte (4th) and epicardial mesothelium (3rd): enrichment in
  this ENCODE panel is mesenchymal/mesodermal and general, not skeletal-specific.
- Conditional on osteoblast, chondrocyte and MSC H3K27ac, the **observed** track keeps a nominal eBMD signal (z 1.92,
  P = 0.028; fracture z −0.30); with osteoblast last instead, z 1.55 (P = 0.060). The imputed track's conditional z
  (3.67) is higher but may carry mesenchymal signal borrowed from the panel, so it is not evidence of specificity.
- **Imputed-only marks** (secondary): imputed H3K4me2 eBMD z 4.14, H2A.Z 3.13, H3K9ac 3.28, all past the
  threshold and of the same order as observed comparators (osteoblast H3K4me2 6.17, osteoblast H2A.Z 2.75, MSC H3K9ac
  4.17; the MSC H3K9ac comparator is itself enriched for T2D, z 2.48).

### 6.2 CisLink on the hFOB CRISPRi BMD screen (2026-10-26 to 10-29) — superseded

**Superseded; results withdrawn.** In October 2026 CisLink was run on the variants of the hFOB CRISPRi screen
(Conery 2025) with osteocyte-lineage inputs, comparing the ChromImpute marks, the ens075 marks and the osteoblast's
observed marks for the five marks not observed, with several Hi-C maps. Those runs used a merged osteocyte Hi-C map
(cultured cells plus bone powder) whose bone-powder part was built from only half of its read pairs, because of a
pairing error in the conversion script. Their numbers are therefore not reported here. The atlas does not use that
map: it uses the cultured osteocyte-lineage map (v2) everywhere (Section 6.3). The atlas's own evaluation on the hFOB
perturbation screens, with the inputs the atlas uses, is Additional file 2: Table S29.

### 6.3 Hi-C map of osteocyte-lineage cells

- **Superseded:** a first quality check (2026-10-28) was done on the merged map described in Section 6.2 (cultured
  cells plus bone powder), whose bone-powder part was built from only half of its read pairs; it is not used and its
  numbers are not reported.
- **The atlas map** (2026-11-28; Additional file 2: Table S4): the atlas uses the cultured osteocyte-lineage map alone,
  rebuilt as v2 with chrX (884,579,905 contacts after filtering, 30.6% within 150 kb, P(s) slope 300 kb–3 Mb −1.34;
  osteoblast v2 44.6%, −1.41). The bone-powder map is not used and not deposited. The Hi-C map is not an input of the
  imputation model; it matters only for CisLink.

### 6.4 Imputed against observed osteoblast marks in CisLink-Extended

The atlas computes CisLink-Extended for osteocyte-lineage cells with the 5 ChromImpute marks (primary) and, as a
control, with the osteoblast's observed marks in their place; open chromatin, Hi-C and expression are unchanged.

- **Credible-set level** (2026-12-03; rerun 2026-12-18 on the final exports with PoPS v0.2 and GRCh38 credible-set
  IDs, and on 2026-12-28 after the poly(A) rerun of the muscle cell types; Additional file 2: Table S26): 59,611 pairs;
  Pearson 0.882, **Spearman 0.915**; **same first-ranked gene in 96.4%** of credible sets; credible sets whose first
  gene differs between the five cell types 687 (ChromImpute) against 678 (osteoblast marks). Mean score 0.042 against
  0.031: imputed marks raise the scores. Of all credible-set variant–gene pairs of the data release (both tiers), 120,132
  reach the 70%-recall threshold of CisLink-Extended (0.269) with the imputed marks against 69,246 with the osteoblast's
  observed marks (1.7 times) and 44,146–70,433 in the other cell types (1.7–2.7 times); for the seven smaller Tier 1
  phenotypes, 4,747 against 2,578 and 1,791–2,701 (Additional file 2: Table S26).
- **Element level, genome-wide** (rerun of the chr1–5 comparison on all chromosomes, 2026-12-28): 3,031,904 pairs;
  overall Spearman 0.915; median within-gene Spearman 0.893 (19,822 genes with at least 5 elements); same top element
  in the gene 75.0%; top-5% overlap 72.8%; share above the 70%-recall threshold 8.7% (imputed) against 9.8%
  (osteoblast marks). The chr1–5 values were 831,651 pairs, Spearman 0.911, 0.889, 74.2%, 71.9%, and 9.8% against
  11.4%.
- **Displayed links, genome-wide** (main counts also in the atlas paper, Utility and discussion): of the 220,075 element–gene
  pairs the website shows for osteocyte-lineage cells, **28,354 (12.9%) change under the strict rule** (element–gene
  rows with a measured pair 18,325 of 202,841, 9.0%; predicted links 10,029 of 17,234, **58.2%**). 12,023 links in
  5,821 genes reach the top 2% only with osteoblast marks. These are the values the live site uses (checked on 40
  genes against the website's gene–element data for osteocyte-lineage cells, 2026-12-18). The chr1–5 design numbers
  follow.
- **Displayed links, chr1–5 (design stage):** of the 5,192 predicted links the site shows (top 2% of the cell type),
  **2,989 (57.6%) change under the strict rule** (leave the top 2% or change first rank in the gene with osteoblast
  marks; top-2% criterion alone 2,677, 51.6%), and **1,396 (26.9%) with a buffer** (top 2% in one version, not in the
  top 5% in the other). Of the 66,160 element–gene rows with a measured pair, 5,679 (8.6%) change under the strict
  rule. 3,621 links would enter the top 2% only with osteoblast marks. The chr1–5 osteoblast-mark top 2% uses the
  genome-wide share (2.19%) of the primary version. The genome-wide run (above) replaced it.
- **Variant level** (recounted from the data release, 2026-12-29; Additional file 2: Table S26): the 11 fully
  fine-mapped phenotypes have 1,488,006 variant–gene pairs, Spearman 0.891 between the two versions; pairs ≥ 0.269
  (70%-recall threshold) 88,407 with ChromImpute against 50,624 with osteoblast marks; of 98,443 passing in either,
  57,855 (59%) pass in only one version. All 2,040,831 pairs of both tiers: Spearman 0.893; 120,132 against 69,246.
  (An earlier export of 2026-12-18 gave 1,502,388 pairs and 89,177 against 51,110.)

**Reading.** Rankings at the credible-set level barely depend on which marks fill the 5 gaps, but individual
element–gene links near the display threshold often do, and the imputed marks inflate absolute Extended scores.

## 7. How the tracks are labelled

- **File names:** `predicted.ChromImpute` against `observed.ENCODE_<accession>`; the segmentations
  `ChromHMM25.predicted12marks` and `ChromHMM18.observed6marks`.
- **Labels on the website and the Downloads page** say "imputed" for ChromImpute tracks (changed from "predicted" in
  December 2026); file names are unchanged.
- **Downloads page:** the osteocyte-lineage tracks are 22 files (release atlas_v1.0 of 2026-12-18), 9 described as
  observed (ENCODE) and 13 as imputed; the 25-state file `human_osteocyte_ChromHMM25.predicted12marks.hg38.bb` is
  described as the imputed chromatin states of osteocyte-lineage cells (25-state segmentation of 12 marks imputed by
  ChromImpute in this study). The file descriptions take the "imputed" wording at the next rebuild of the release
  documentation. This card is listed on the Downloads page with the osteocyte-lineage tracks it describes.
- **Website genome-browser (IGV) views:** track names have the form "<cell type> <data> (observed|imputed)", for
  example "hMSC H3K27ac (imputed)" and "Osteoblast H3K27ac (observed)"; the chromatin-state track is "<cell> chromatin
  states (imputed)". Osteocyte-lineage cells show "ATAC-seq (observed)" (the snATAC-seq pseudo-bulk), "DNase
  (observed; not a CisLink input)", H3K27ac, H3K4me1 and H3K4me3 "(observed)", "RNA-seq (observed)" and the 25-state
  segmentation as chromatin states (imputed). Track descriptions read "Observed by ENCODE (<acc>)." or, for hMSC,
  "Imputed by Roadmap Epigenomics (ChromImpute) for bone-marrow-derived MSC (Roadmap E026). Not observed in the
  atlas's hMSC." The variant page labels the state "<cell> chromatin state (imputed):". The signal files match the
  observed ENCODE bigWigs by byte size (md5 not compared); the five imputed-only marks are not displayed as signal
  tracks.
- **About page:** "Track names say whether a track is observed or imputed", with the header "Chromatin states
  (imputed)"; the page also explains that these cells do not express the mature osteocyte markers SOST, DMP1 or FGF23,
  hence "osteocyte-lineage".
- "Predicted" names CisLink's predicted links only. **On the site since 2026-12-18:** the marker "◇ depends on imputed
  marks" on osteocyte-lineage element–gene pairs that change with the osteoblast's observed marks (strict rule;
  tooltip "With the osteoblast's observed marks: percentile …", with the rank); on variant pages two
  osteocyte-lineage CisLink-Extended columns, "Extended (imputed marks)" and "Extended (osteoblast's observed marks)";
  and on gene pages a collapsed list "Links in the top 2% only with the osteoblast's observed marks (n)", with the
  columns "Percentile, osteoblast's observed marks", "Rank in gene, osteoblast's observed marks" and "Percentile,
  imputed marks".

## 8. Limitations

1. **Immature cells.** SOST-, DMP1-, FGF23-negative H9-derived osteoblast-lineage cells (Section 3). Primary human
   bone osteocyte data (Uchida et al. 2026, preprint) will be added when available, pending data access.
2. **Chondrocyte-equivalence.** One H9 chondrocyte reference matches or beats the model on 3 of 7 observed marks.
3. **Little cell-specific signal.** About 1% of cell-specific peaks are recovered; elements no reference shares cannot
   be imputed. Neither tested alternative fixed this robustly (Section 5).
4. **Unreplicated inputs.** Every ChIP experiment of the biosample is flagged `unreplicated` by ENCODE, and the
   observed DNase has an ENCODE ERROR audit (extremely low SPOT). It was kept because it correlates with the
   independent snATAC pseudo-bulk at r = 0.77 (H3K4me3 0.69) and its agreement with H3K4me3 (0.445) is mid-range for
   the panel (0.34–0.63).
5. **Compressed magnitudes.** Use locations, not heights; osteocyte-lineage CisLink-Extended scores are inflated and
   not comparable across cell types (Section 6.4).
6. **Evaluation without ground truth.** The five imputed-only marks are validated only by proxies and by RNA
   concordance, and the proxies are farther from their references than the target.
7. **SP7 and PDPN:** strong imputed promoter marks (SP7 H3K4me3 64.6, H3K9ac 19.1) with essentially no
   expression; poised promoter or borrowed artefact, unverified.
8. **Observed H3K4me3 Spearman anomaly:** near-zero rank correlation with every imputation including the reference
   mean (−0.04 to −0.08) while chondrocyte reaches +0.59, suggesting a low-signal background artefact in that track.
9. **Different sources:** chromatin from ENCODE H9-derived cells, Hi-C from the laboratory's cultured cells, five
   marks imputed; the cell type is not closer to the osteoblast than cross-lineage pairs in CisLink (Additional
   file 2: Table S26).

## 9. Ethical considerations

- The tracks contain no individual-level genotypes or reads. Inputs are public ENCODE data from the H9 human
  embryonic stem cell line: ENCODE biosample ENCBS976QJD ("WA09 derived osteocytes", source Southeast Stem Cell
  Consortium), donor ENCDO222AAA (female, embryonic), with an NIH institutional certification recorded by ENCODE
  (NIC00002). Use follows ENCODE's data-use policy.
- The Hi-C map used with these tracks comes from donor material; the Hi-C data will be released after donor-consent
  confirmation.
- Main risk of harm is misinterpretation: presenting imputed, immature-cell chromatin as observed osteocyte
  regulation, or using it for clinical or variant-classification decisions. The labelling in Section 7 and the
  out-of-scope list in Section 3 are the mitigations.
- One donor, one cell line: no claim of population representativeness.

## 10. Reproducing

The pipeline and its code will be released with the paper under the MIT licence.

The panel tracks were converted to 25-bp bins with a custom converter in place of `bigWigToBedGraph` + ChromImpute's
`Convert`; it was validated against ChromImpute's converter on H3K4me3 (510 of 2.34 M chr19 bins differ, each by 0.01
from a rounding tie). The first 174 panel tracks were converted with ChromImpute's own Convert, the rest with this
converter.
