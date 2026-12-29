#!/usr/bin/env python3
"""Write frontend/public/api/openapi.json, the description of the public /v1 API, with example responses taken from a
running backend (lists shortened to two items, long arrays to five values).

usage: build_openapi.py <backend base URL, e.g. http://localhost:5555> [output]
"""
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

BASE = sys.argv[1].rstrip("/")
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else Path(__file__).resolve().parents[2] / "frontend/public/api/openapi.json")
CELLS = ["hMSC", "Osteoblast", "Osteocyte", "Myoblast", "Myotube"]

CELL_TEXT = ("cell type: hMSC, Osteoblast, Osteocyte (osteocyte-lineage cells: immature, SOST-negative), Myoblast, Myotube; "
             "Osteocyte-lineage and OCL are accepted for Osteocyte")
P_CELL = {"name": "cell", "in": "query", "required": True, "schema": {"type": "string", "enum": CELLS}, "description": CELL_TEXT}
P_CELL_OPT = dict(P_CELL, required=False, description=CELL_TEXT + " (optional filter)")
P_LIMIT = {"name": "limit", "in": "query", "schema": {"type": "integer", "minimum": 1, "maximum": 1000, "default": 100}, "description": "items per page"}
P_OFFSET = {"name": "offset", "in": "query", "schema": {"type": "integer", "minimum": 0, "default": 0}, "description": "items to skip"}
def P_PATH(name, desc, example):
    return {"name": name, "in": "path", "required": True, "schema": {"type": "string"}, "description": desc, "example": example}

REGION = P_PATH("region", "chr:start-end, 1-based inclusive (e.g. chr11:68300000-68500000); at most 2 Mb", "chr11:68300000-68500000")
# the variants endpoint takes at most 100 kb, so it has its own example (the 2 Mb examples above would be refused)
REGION_VARIANTS = P_PATH("region", "chr:start-end, 1-based inclusive (e.g. chr21:37070000-37080000); at most 100 kb", "chr21:37070000-37080000")

# changes of /v1 responses, newest first (also in scripts/api/CHANGELOG.md); shown on the API page
CHANGELOG = [
    {"date": "2026-12-29", "changes": [
        "tier_note of Tier 2 GWAS Catalog phenotypes (/v1/phenotypes, /v1/phenotypes/{id}): derived from the fine-mapping "
        "methods of the phenotype's credible sets. All SuSiE: \"Fine-mapped credible sets (SuSiE)\"; SuSiE and approximate "
        "sets: \"SuSiE for s of n credible sets; the other k are approximate (ABF k), for exploration only\"; no SuSiE: "
        "\"Approximate credible sets, for exploration only\" (as before). Before, every phenotype with at least one SuSiE "
        "set read \"Fine-mapped credible sets (SuSiE) with approximate sets where noted\". No field is added or removed."]},
    {"date": "2026-12-28", "changes": [
        "/v1/cells: the `note` text of Osteocyte says \"imputed (ChromImpute)\" instead of \"predicted (ChromImpute)\", the "
        "atlas's term for ChromImpute tracks; no field, identifier or enum value (such as the element class `predicted`) changes."]},
    {"date": "2026-12-27", "changes": [
        "/v1/variants/{id}: each credibleSets entry adds phenotype_name and tier (the phenotype's display name and tier, as in /v1/phenotypes); no field is changed or removed."]},
    {"date": "2026-12-21", "changes": [
        "`cell` also accepts `Osteocyte-lineage` and `OCL` (any case) for `Osteocyte`; answers use `Osteocyte` as before.",
        "The display name of `Osteocyte` is \"Osteocyte-lineage cells\" (see /v1/cells); no value or field changes."]},
    {"date": "2026-12-18", "changes": [
        "GRCh38 only: every coordinate and identifier is GRCh38 or build-independent.",
        "region (loci and credible sets): now the GRCh38 locus span chrN:start-end, the same as start-end; before, the "
        "fine-mapping's own window (a chromosome, or another build's window for one release). region_build is always GRCh38.",
        "cs_uid: new build-independent values <phenotype>|<locus_id>|<n>, n = 1..k numbering the credible sets of the locus "
        "by lead position, then by largest PIP. Earlier identifiers are not resolvable.",
        "Removed from credible-set variants and sets: pos19 and lead_pos19 (positions in another build), variant (the "
        "fine-mapping's own variant name; use variant_hg38) and cs_id (the set number within the old window; use the n of cs_uid).",
    ]},
    {"date": "2026-12-17", "changes": ["region_build added to loci and credible sets.",
                                       "/v1/loci/{id}/assoc: 404 for a locus whose fine-mapping has no locus plot."]},
]

# path, summary, description, parameters, example request (path with query)
ENDPOINTS = [
    ("/version", "API and data versions", "Version of the API, the data release, genome build and gene annotation.", [], "/v1/version"),
    ("/cells", "Cell types", "The five cell types and the names used by the `cell` parameter.", [], "/v1/cells"),
    ("/phenotypes", "Phenotypes", "The fine-mapped phenotypes (paginated).", [P_LIMIT, P_OFFSET], "/v1/phenotypes?limit=2"),
    ("/phenotypes/{id}", "One phenotype and its loci", "The phenotype and its loci, each with its top-ranked gene per cell type and its candidate genes.",
     [P_PATH("id", "phenotype identifier, e.g. eBMD", "eBMD")], "/v1/phenotypes/eBMD"),
    ("/loci/{id}", "One locus", "The locus, its phenotype, the credible-set variants with PIP, and the Hi-C evidence of each credible set. Candidate genes: /loci/{id}/genes.",
     [P_PATH("id", "locus identifier, e.g. eBMD_L0356", "eBMD_L0356")], "/v1/loci/eBMD_L0356"),
    ("/loci/{id}/assoc", "Association statistics of a locus", "Positions, P values, LD r² to the reference variant and PIP of the variants drawn in the regional plot.",
     [P_PATH("id", "locus identifier", "eBMD_L0356")], "/v1/loci/eBMD_L0356/assoc"),
    ("/loci/{id}/genes", "Candidate genes of a locus", "Candidate genes of each credible set with CisLink-Base, PoPS and the website ranking (paginated).",
     [P_PATH("id", "locus identifier", "eBMD_L0356"), P_CELL_OPT, P_LIMIT, P_OFFSET], "/v1/loci/eBMD_L0356/genes?cell=Osteoblast&limit=2"),
    ("/genes/{id}", "One gene", "Gene record, coding variants (final variant annotation), GWAS Catalog associations naming the gene, and the loci where it is a candidate.",
     [P_PATH("id", "gene symbol or Ensembl gene ID", "LRP5")], "/v1/genes/LRP5"),
    ("/genes/{id}/elements", "Cis-regulatory elements of a gene", "Promoter, proximal and distal (significant Hi-C interaction) elements of the gene in a cell type, with fine-mapped variants inside them; loops in the gene's window (paginated elements).",
     [P_PATH("id", "gene symbol or Ensembl gene ID", "LRP5"), P_CELL, P_LIMIT, P_OFFSET], "/v1/genes/LRP5/elements?cell=Osteoblast&limit=2"),
    ("/genes/{id}/expression", "Expression of a gene", "TPM and within-cell percentile in the five cell types (TPM is not comparable between cell types).",
     [P_PATH("id", "gene symbol or Ensembl gene ID", "LRP5")], "/v1/genes/LRP5/expression"),
    ("/variants/{id}", "One variant", "Annotation of the variant (all alleles), the credible sets that contain it, its candidate element, the genes linked to it in the cell type (element pairs, bin-level contacts, CisLink) and loops with an anchor at it.",
     [P_PATH("id", "rsID or chr-pos-ref-alt", "rs2298684"), P_CELL], "/v1/variants/rs2298684?cell=Myoblast"),
    ("/regions/{region}/elements", "Element-gene pairs in a region", "Pairs whose candidate element overlaps the region (0-based element starts) in a cell type (paginated).",
     [REGION, P_CELL, P_LIMIT, P_OFFSET], "/v1/regions/chr11:68300000-68500000/elements?cell=Osteoblast&limit=2"),
    ("/regions/{region}/interactions", "Promoter contacts in a region", "Significant promoter contacts at 5-kb resolution whose bin overlaps the region, including bins without a candidate element (paginated).",
     [REGION, P_CELL, P_LIMIT, P_OFFSET], "/v1/regions/chr11:68300000-68500000/interactions?cell=Osteoblast&limit=2"),
    ("/regions/{region}/loops", "Loops in a region", "HiCCUPS loops with an anchor overlapping the region (paginated).",
     [REGION, P_CELL, P_LIMIT, P_OFFSET], "/v1/regions/chr11:68300000-68500000/loops?cell=Osteoblast&limit=2"),
    ("/regions/{region}/variants", "Variants in a region", "Annotated dbSNP 157 variants in a region of at most 100 kb (paginated). Available once the final variant annotation is loaded (503 before).",
     [REGION_VARIANTS, P_LIMIT, P_OFFSET], "/v1/regions/chr21:37070000-37080000/variants?limit=2"),
]


def shorten(x, depth=0):
    if isinstance(x, list):
        if x and all(isinstance(v, (int, float)) for v in x):
            return x[:5]
        return [shorten(v, depth + 1) for v in x[:2]]
    if isinstance(x, dict):
        return {k: shorten(v, depth + 1) for k, v in x.items()}
    return x


def main():
    paths = {}
    for p, summary, desc, params, example in ENDPOINTS:
        with urllib.request.urlopen(BASE + urllib.parse.quote(example, safe="/?=&:")) as r:
            body = json.load(r)
        paths["/v1" + p] = {"get": {
            "summary": summary, "description": desc, "parameters": params,
            "x-example-request": example,
            "responses": {
                "200": {"description": "OK", "content": {"application/json": {"example": shorten(body)}}},
                "400": {"description": "Invalid parameter (the message lists allowed values where relevant)", "content": {"application/json": {"example": {"error": {"status": 400, "message": "Unknown cell 'Bone'", "allowed": CELLS}}}}},
                "404": {"description": "Not found"}, "429": {"description": "Rate limit exceeded (120 requests per minute per address)"},
            }}}
    spec = {
        "openapi": "3.0.3",
        "info": {"title": "MSK 3D Epigenome Atlas API", "version": "1.0.0",
                 "description": "Read-only JSON API of the MSK 3D Epigenome Atlas. GRCh38; GENCODE v29 protein-coding genes. "
                                "Element and bin starts are 0-based (end exclusive), variant and TSS positions 1-based. "
                                "Every coordinate is GRCh38. The `region` of a locus and of its credible sets is the locus span chrN:start-end "
                                "(`region_build` GRCh38); a credible set's `cs_uid` is <phenotype>|<locus_id>|<n>, n numbering the sets of the "
                                "locus. Changes are listed in x-changelog. "
                                "List endpoints are paginated with limit (max 1000) and offset. Limit: 120 requests per minute per address; "
                                "for bulk access use the download files. Data licence: CC BY 4.0 for the atlas's own outputs; "
                                "third-party data remain under their original terms (see the data release LICENSE).",
                 "license": {"name": "CC BY 4.0 (data; third-party exceptions in the data release LICENSE)",
                             "url": "https://creativecommons.org/licenses/by/4.0/"}},
        "servers": [{"url": "https://3dgenome-api.hsl.harvard.edu"}],
        "x-changelog": CHANGELOG,
        "paths": paths,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(spec, indent=1))
    print(f"wrote {OUT} ({len(paths)} endpoints)")


if __name__ == "__main__":
    main()
