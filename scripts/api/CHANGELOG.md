# /v1 API changes

The same list is published in the OpenAPI document (`x-changelog`, written by `build_openapi.py`) and shown on the
API page.

## 2026-12-29: Tier 2 notes from the fine-mapping methods

- `tier_note` of Tier 2 GWAS Catalog phenotypes (`/v1/phenotypes`, `/v1/phenotypes/{id}`) is derived from the
  fine-mapping methods of the phenotype's credible sets. All SuSiE: "Fine-mapped credible sets (SuSiE)". SuSiE and
  approximate sets: "SuSiE for s of n credible sets; the other k are approximate (ABF k), for exploration only". No
  SuSiE: "Approximate credible sets, for exploration only", as before. Before, every phenotype with at least one SuSiE
  set read "Fine-mapped credible sets (SuSiE) with approximate sets where noted". No field is added or removed.

## 2026-12-28: "Imputed" for ChromImpute tracks

- `/v1/cells`: the `note` text of `Osteocyte` says "imputed (ChromImpute)" instead of "predicted (ChromImpute)", the
  atlas's term for ChromImpute tracks; no field, identifier or enum value (such as the element class `predicted`)
  changes.

## 2026-12-27: Phenotype name and tier on a variant's credible sets

- `/v1/variants/{id}`: each `credibleSets` entry adds `phenotype_name` and `tier` (the phenotype's display name and
  tier, as in `/v1/phenotypes`); no field is changed or removed.

## 2026-12-21: Cell-type aliases

- `cell` also accepts `Osteocyte-lineage` and `OCL` (any case) for `Osteocyte`; answers use `Osteocyte` as before.
- The display name of `Osteocyte` is "Osteocyte-lineage cells" (see `/v1/cells`); no value or field changes.

## 2026-12-18: GRCh38 only

- Every coordinate and identifier is GRCh38 or build-independent.
- `region` (loci and credible sets): now the GRCh38 locus span `chrN:start-end`, the same as `start`-`end`. Before,
  the fine-mapping's own window (a chromosome, or another build's window for one release). `region_build` is always
  `GRCh38`.
- `cs_uid`: new build-independent values `<phenotype>|<locus_id>|<n>`, n = 1..k numbering the credible sets of the
  locus by lead position, then by largest PIP. Earlier identifiers are not resolvable.
- Removed from credible-set variants and sets: `pos19` and `lead_pos19` (positions in another build), `variant` (the
  fine-mapping's own variant name; use `variant_hg38`) and `cs_id` (the set number within the old window; use the n of
  `cs_uid`).

## 2026-12-17

- `region_build` added to loci and credible sets.
- `/v1/loci/{id}/assoc`: 404 for a locus whose fine-mapping has no locus plot.
