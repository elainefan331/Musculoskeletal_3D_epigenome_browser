# Data release

`build_release.py` assembles the download set of the atlas (`atlas_v<version>/`) from the analysis outputs and writes
`manifest.json`, which the Downloads page reads (copy in `frontend/public/downloads/manifest.json`).
`../api/build_openapi.py` writes `frontend/public/api/openapi.json` from a running backend. `../api/check_examples.py <backend URL>` then runs
every documented example request against a backend and fails if one does not return data; run it after each rebuild
of the file and after a deployment.

```
python scripts/release/build_release.py --data <MSK_browser/data> --out <release dir> \
    --server-tracks server_tracks.tsv --manifest-copy frontend/public/downloads/manifest.json
```

Stages (`--stages`): `tables` (phenotype, Hi-C, CisLink element and expression tables, written into the set),
`cislink_cs` (CisLink scores of credible-set variants, extracted from the CisLink feature tables), `large` (variant
annotation, signal tracks and Hi-C maps: listed with size and MD5, copied with `--copy-large`), `docs` (README with
data dictionaries, LICENSE, CHANGELOG, sources.tsv, MD5SUMS, files.txt, manifest.json). `server_tracks.tsv` lists the
hMSC and osteoblast tracks that exist only on the website server (size, path under `frontend/public/igv/`, MD5).

Status of a file in the manifest: `included` (in the set now), `listed` (copied into the set at release; size and MD5
already known), `pending` (waits for a decision or an analysis; the note says which).

## Publishing (at submission; not done yet)

1. Rebuild with `--copy-large` into the release directory; check `md5sum -c MD5SUMS`.
2. Copy `atlas_v<version>/` to the backend host under `frontend/public/downloads/` (served at
   `/public/downloads/atlas_v<version>/`) and deploy the website with the matching manifest.
3. Deposit on Zenodo (below) and add the DOI to README, CHANGELOG and the manuscript.

## Zenodo deposition plan

Zenodo allows 50 GB per record by default (more on request) and 100 files per record unless zipped, so the release is
deposited as three records that reference each other, version `v<version>`, all under CC BY 4.0 for the atlas's own
outputs with the third-party exceptions stated in the release LICENSE (written by `build_release.py` from one place,
`LICENSE_PARAGRAPHS` and `THIRD_PARTY`; per file in manifest.json):

| Record | Content | Size (v1.0) |
|---|---|---|
| Tables | everything in the set except `variant_annotation/` and `tracks/` (phenotypes, credible sets, candidate genes, CisLink scores, loops, candidate elements, interactions, expression) plus README, LICENSE, CHANGELOG, sources.tsv, MD5SUMS, manifest.json; one zip per folder | about 0.7 GB |
| Variant annotation | `variant_annotation/` (48 bgzip/tabix files, excluded-row lists), zipped per chromosome group | about 31 GB |
| Signal tracks | `tracks/` (bigWig, chromatin states), including the predicted osteocyte-lineage tracks, labelled predicted | see manifest |

Hi-C maps (`.hic`) are not deposited until their release is decided with the GEO submission and donor consent.

Metadata: title "MSK 3D Epigenome Atlas, data release v<version>: <part>"; creators [TBD: authors and ORCIDs as in the
manuscript]; description from README; keywords musculoskeletal, Hi-C, 3D genome, epigenome, fine-mapping,
variant-to-gene, osteoblast, osteocyte, myoblast; licence CC-BY-4.0, with the release LICENSE text (third-party
exceptions) in the description; related identifiers: `isSupplementTo` the
manuscript [TBD: DOI], `isDocumentedBy` https://3dgenome.hsl.harvard.edu, `isSupplementedBy` the other two records,
`references` locusplot 10.5281/zenodo.24987404; funding [TBD].

Order: create the three records as drafts at submission (Zenodo reserves the DOIs), put the DOIs in the manuscript and
the README, then publish them together with the website release. If reviewers need access before publication, use a
Zenodo share link of the drafts.
