# Musculoskeletal (MSK) 3D Epigenome Atlas

**Website:** https://3dgenome.hsl.harvard.edu · **API:** https://3dgenome-api.hsl.harvard.edu/v1/ ([documentation](https://3dgenome.hsl.harvard.edu/api))

Most genetic associations with bone and muscle traits lie in noncoding DNA. The MSK 3D Epigenome Atlas links
fine-mapped association signals of 116 musculoskeletal phenotypes to candidate target genes in five human
musculoskeletal cell types. It integrates Hi-C maps processed with one pipeline with chromatin accessibility, histone
modifications (measured, or imputed where unavailable) and gene expression. It can be explored from a phenotype to a
locus, a variant and a gene, down to the 3D chromatin contacts behind each link.

## What the atlas contains

**Cell types and data** (measured unless marked predicted; in-house = generated in the lab)

| Cell type | Hi-C | Accessibility | RNA-seq | Histone marks (11) | CTCF | Chromatin states (25-state) |
|---|---|---|---|---|---|---|
| Mesenchymal stem cells (hMSC) | In-house | ATAC-seq, in-house (osteogenic differentiation, days 1, 4, 7 and 10; day 1 is the CisLink input) | In-house (same time course) | Predicted, all 11: Roadmap Epigenomics imputed tracks of bone-marrow-derived MSC (E026); no mark measured | ChIP-seq of primary bone-marrow MSC (GEO GSE144195) | Predicted: Roadmap segmentation E026 |
| Osteoblasts (from hMSC) | In-house, day 13 | ATAC-seq, in-house, day 15 | In-house, day 15 | 10 from ENCODE; H3K9ac predicted (Roadmap imputed, E129) | ENCODE | Predicted: Roadmap segmentation E129 |
| Osteocyte-lineage cells | In-house, cultured osteocyte-lineage cells | ENCODE H9-derived cells: snATAC-seq pseudo-bulk and DNase-seq | ENCODE H9-derived cells | 6 from ENCODE H9-derived cells; 5 predicted with ChromImpute in this study | ENCODE H9-derived cells | Predicted in this study (25-state model on the 12 predicted tracks) |
| Myoblasts | In-house | ATAC-seq, in-house | ENCODE | 11 from ENCODE | ENCODE | Predicted: Roadmap segmentation E120 |
| Myotubes | In-house | ATAC-seq, in-house | GEO GSE230047 | 11 from ENCODE | ENCODE | Predicted: Roadmap segmentation E121 |

DNase-seq of osteoblasts (ENCODE) and osteocyte-lineage cells is also shown in the genome views; it is not a CisLink
input. "Osteocyte-lineage" because neither the cultured cells nor the ENCODE H9-derived cells express the mature
osteocyte markers SOST, DMP1 or FGF23. Every genome-browser track is labelled observed (measured) or predicted, with its source.

**Hi-C.** All five maps were processed alike: bowtie2 alignment to GRCh38 in two steps (end-to-end, then the 5′ part
of reads trimmed at the ligation junction), mapping quality of at least 30 on both ends and duplicates removed;
Juicer Tools maps analysed at 5-kb resolution with SCALE normalization. The atlas provides chromatin loops (HiCCUPS)
and significant promoter contacts (FitHiC2) between the transcription start site of every transcript of protein-coding
genes (GENCODE v29) and candidate regulatory elements.

**Phenotypes.** 116 musculoskeletal phenotypes in two tiers that differ in how their credible sets were obtained:
- *Tier 1* (9): Musculoskeletal Knowledge Portal phenotypes with a UK Biobank GWAS whose heritability is enriched in the
  regulatory elements of at least one atlas cell type; SuSiE fine-mapping with UK Biobank LD.
- *Tier 2* (107): all other musculoskeletal phenotypes (fracture and grip strength, fine-mapped like Tier 1, and GWAS
  Catalog traits, one study per trait), each fine-mapped with the most reliable method its data allow: SuSiE, the
  Million Veteran Program's published SuSiE, approximate Bayes factors or PICS. Tier 2 credible sets are approximate
  and meant for exploration; every set states its method, confidence level and purity.

**Candidate genes.** Every credible-set variant is scored against the protein-coding genes within 1 Mb with
CisLink-Base (accessibility and expression with a multi-tissue Hi-C reference) and CisLink-Extended (adds the cell
type's own Hi-C map, histone marks and CTCF). Genes are ranked within each credible set by CisLink-Base × PoPS
(PoPS v0.2), or by CisLink-Base × PIP for phenotypes without genome-wide summary statistics. CisLink-Extended also
links every candidate element to its genes. Scores rank candidates; they are not probabilities of regulation.

**Variants.** dbSNP build 157 on the primary chromosomes (1,391,346,639 alleles, normalized against GRCh38) with
consequence, allele frequencies, chromatin state, candidate element and linked genes in each cell type.

**Genome build.** GRCh38 only, on every page, in the API and in the data release; GRCh37 is not used.

## Access

- **Website:** https://3dgenome.hsl.harvard.edu, no registration.
- **API:** read-only, versioned JSON at https://3dgenome-api.hsl.harvard.edu/v1/, described by an OpenAPI 3.0 document
  and the [API page](https://3dgenome.hsl.harvard.edu/api), with a changelog. Cell types: `hMSC`, `Osteoblast`,
  `Osteocyte` (osteocyte-lineage cells; `Osteocyte-lineage` and `OCL` are accepted), `Myoblast`, `Myotube`.
- **Data release (atlas_v1.0):** the [Downloads page](https://3dgenome.hsl.harvard.edu/downloads) lists every file with
  its size, MD5 checksum and data dictionary. The data files will be available on publication; the model card of the
  predicted osteocyte-lineage tracks is available now.
- **Regional association plots** are drawn with [locusplot](https://github.com/mingjutsai/locusplot), a React
  component written for the atlas (npm `locusplot`; version 0.3.9: doi:10.5281/zenodo.25363377; all versions:
  doi:10.5281/zenodo.24987404).

## How to cite

The atlas paper is in preparation. Until it is published, please cite the website (https://3dgenome.hsl.harvard.edu)
and the original data sources (listed on the About page and in the data release's `sources.tsv`).

## License

- Code: MIT (`LICENSE`).
- Data: the atlas's own outputs under CC BY 4.0; third-party material (GWAS summary statistics, ENCODE and Roadmap
  Epigenomics tracks, dbSNP, 1000 Genomes, gnomAD, the UK Biobank fine-mapping release) remains under its original
  terms, stated per file in the data release. Results derived from UK Biobank data may not be used to attempt to
  re-identify participants.

## Contact

See the [Team page](https://3dgenome.hsl.harvard.edu/team).

---

## For developers

### Repository layout

| Path | Contents |
|---|---|
| `frontend/` | React (Vite) website. `src/pages/` one folder per page; `src/components/` genome views (igv.js) and the locus plot; `public/` static files (API document, downloads manifest, model card, icons). Genome-browser tracks under `public/igv/` live on the servers, not in git |
| `backend/` | Node.js (Express) server on MongoDB. `routes/` site routes (`/phenotypes`, `/genes`, `/variants`) and the public API (`v1.js`); `models/` collections; `scripts/` importers; `test/` API tests |
| `scripts/api/` | `build_openapi.py` (OpenAPI document from a running backend), `check_examples.py` (every documented example against a backend), `check_grch38.py` (no other genome build in API answers), `CHANGELOG.md` |
| `scripts/release/` | `build_release.py` (data release and downloads manifest), `check_model_card.py`, `check_served_files.py`, `README.md` |
| `scripts/site_checks/` | Playwright checks of the website (below) |
| `scripts/genes/` | `build_gencode_v29_genes.py` (gene fallback table `backend/data/gencode_v29_genes.json`) |

### Local setup

- Node.js 20 or later (`frontend/package.json`: `>=20`; `backend/package.json`: `>=20.19.0`), MongoDB 4.4.
- Backend: `cd backend && npm ci && npm start`. Settings in `backend/.env` (names only; never commit values):
  `PORT`, `HOST`, `NODE_ENV`, `FRONTEND_URL`, `MONGO_IP`, `MONGO_PORT`, `MONGO_DB`, `MONGO_USER`, `MONGO_PWD`, and the
  collection names `VARIANT_COLLECTION`, `CISLINK_VARIANT_COLLECTION`, `OSTEOCYTE_OBMARKS_PAIRS`,
  `OSTEOCYTE_OBMARKS_ONLY` (defaults in `backend/config.js`).
- Frontend: `cd frontend && npm ci`, then `VITE_EXPRESS_URL=<backend URL> npm run dev` (or `npm run build`).
  `VITE_DOWNLOADS_AVAILABLE=true` turns on the links of the data files on the Downloads page (at publication).
- A local database needs the collections loaded by the importers below; the API examples and checks expect the
  production data.

### Loading data

All importers read the outputs of the atlas analysis pipeline and are rerunnable unless stated otherwise.

- **Phenotypes** (`phenotypes`, `loci`, `credible_sets`, `locus_genes`, `locus_genes_all`, `locus_assoc`, and the search
  names in `api_category`):

  ```bash
  cd backend && node scripts/import_phenotype.js <phenotype>/export_norm          # one phenotype; replaces its documents
  cd backend && node scripts/import_phenotypes_batch.mjs <dir>/*/export_norm      # many, with a check of every collection
  ```

  The export directories hold the normalised exports (`*_norm` columns: variant IDs left-aligned on GRCh38). Back up
  the phenotype collections before loading into production.
- **Per-variant CisLink scores** (variant page "CisLink scores of this variant", `cislinkScores` in the API): load a new
  version into a NEW collection, check, then switch:

  ```bash
  cd backend && node scripts/import_variant_gene_cislink.js variant_gene_scores.tsv.gz variant_gene_cislink_vN
  # "checks passed" = document count and non-empty values per column match the file;
  # then set CISLINK_VARIANT_COLLECTION=variant_gene_cislink_vN in backend/.env and restart the backend
  ```

  The script refuses an existing collection, so the one in use is never changed in place; the previous collection is
  the rollback. The current file has 2,040,831 rows (about 0.3 GB stored plus indexes).
- **Hi-C and elements:** `import_hic_tables.js` (promoter contacts and loops), `import_element_gene.js` (element–gene
  pairs), `import_predicted_links.js` (CisLink-predicted links, top 2%), `import_osteocyte_obmarks.js`
  (osteocyte-lineage scores with osteoblast marks; new collections), `import_locus_genes_all.js` (all candidate genes
  without re-importing a phenotype), `import_variants.js` (variant annotation, one chromosome at a time). Each script's
  header gives its input and usage.

*Maintainer note:* the analysis outputs live in the project's data directory (`phenotype_search/`,
`hic_interactions/`, `element_cislink/`, `variant_annotation/`); `phenotype_search/scripts/export_pipeline.sh verify`
checks the exports against their frozen manifest and must pass before any import.

### Testing

Running a copy needs Node.js 20 or later and MongoDB 4.4 (4.4.31 in production). The website's automated page tests run
in Chromium 130 (Playwright 1.48) at desktop and phone widths; Firefox and Safari were not tested for the website as a
whole. Every documented example of the /v1 interface is checked against the live interface after each deployment.

- API: `API=<backend URL> node --test backend/test/v1.test.mjs`; `python scripts/api/check_examples.py <backend URL>`;
  `python scripts/api/check_grch38.py <backend URL>`.
- Website (Playwright; `node scripts/site_checks/<test>.mjs <site URL> [<backend URL>]`): `tiers_about_test`
  (Phenotypes and About), `downloads_now_test`, `variant_notes_test`, `variant_finemapping_test` (the variant
  page's fine-mapping table), `setnum_test` (credible-set numbers),
  `osteocyte_label_test` (display name and aliases), `phenotype_links_test`, `icons_test`.
- Served files: `python scripts/release/check_served_files.py <folder> ...` (no other genome build in served data).

### Data release

`scripts/release/build_release.py` assembles `atlas_v<version>/` and writes `frontend/public/downloads/manifest.json`;
see `scripts/release/README.md`. Every build is checked for other genome builds and for complete data dictionaries,
and gzip output is byte-reproducible: build twice and compare `MD5SUMS` before shipping. Files are dated by their data,
documentation by the release date. `check_model_card.py` checks that the shipped model card equals the version on the
manuscript repository's main.

### Deployment outline

1. Merge the pull request; back up the served frontend, the backend commit and `.env`, and any database collection a
   data step changes.
2. Backend: fast-forward the server checkout, `npm ci --omit=dev`, restart the process manager.
3. Frontend: build from a clean checkout of the merged commit (`VITE_EXPRESS_URL=<API URL> npm run build`; the
   build must not contain `public/igv`), copy `dist/` to the web root without deleting other files.
4. Run the checks above against production (site checks, API examples, GRCh38 checks of the API and served files).
