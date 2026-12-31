#!/usr/bin/env python
"""Assemble a versioned download set of the MSK 3D Epigenome Atlas (specification: A33 in the manuscript repository).

The set is written to <out>/atlas_v<version>/ and described by manifest.json, which the website's Downloads page
reads (a copy goes to frontend/public/downloads/manifest.json). Small and medium tables are written into the set;
large files (variant annotation, signal tracks, Hi-C maps) are only listed, with their source path, size, MD5 and the
path they will have in the set, and are copied with --copy-large when the set is released.

Every file has an entry with: path, category, description, format, source analysis and date, size, MD5, licence and
the third-party material it holds (file_terms),
status ("included", "listed": to be copied at release, "pending": waits for a decision or an analysis) and a data
dictionary (columns, types, units, coordinate convention).

usage: build_release.py --data <MSK_browser/data> --out <release dir> [--version 1.0] [--server-tracks tsv]
                        [--stages all|tables,cislink_cs,large,hic,docs] [--copy-large] [--workers 4]
Needs pandas. Re-running overwrites the files it writes; nothing outside the set is changed.
"""
import argparse
import datetime as dt
import gzip
import hashlib
import json
import re
import os
import shutil
import subprocess
import sys
import textwrap
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import pandas as pd

CELLS = ["hMSC", "Osteoblast", "Osteocyte", "Myoblast", "Myotube"]
# names used by the analyses: Hi-C exports, loop calls, CisLink runs, candidate-element sets
HIC = {"hMSC": "hMSC", "Osteoblast": "OB13", "Osteocyte": "cultOC", "Myoblast": "MB", "Myotube": "MT"}
CISLINK = {"hMSC": "hMSC", "Osteoblast": "osteoblast", "Osteocyte": "osteocyte", "Myoblast": "myoblast", "Myotube": "myotube"}
ELEMENT_SET = {"hMSC": "tier1c_hMSC", "Osteoblast": "tier1c_osteoblast", "Osteocyte": "tier1c_osteocyte",
               "Myoblast": "tier1c_myoblast_gw", "Myotube": "tier1c_myotube_gw"}
CHROMS = [str(c) for c in range(1, 23)] + ["X", "Y"]

# ---------------------------------------------------------------------------------------------------------------
# Licence (user decision 2026-12-15): CC BY 4.0 for the atlas's own outputs; third-party material stays under its
# original terms. Each third-party clause is written once, here, and used by LICENSE, sources.tsv, README and the
# manifest's per-file fields. The eBMD clause changes if the authors of the UK Biobank fine-mapping release grant
# permission: edit EBMD only.
# date of this release (draft), written to CHANGELOG.md, the manifest's `generated` field and the documentation files;
# file entries carry the date of their data (the newest input), so a rebuild changes only what changed
RELEASE_DATE = "2026-12-22"
LICENCE = "CC BY 4.0"
LICENCE_URL = "https://creativecommons.org/licenses/by/4.0/legalcode"
LICENCE_SUMMARY = "CC BY 4.0 with third-party exceptions (see LICENSE)"
# every column of the release that holds eBMD values taken from the UK Biobank fine-mapping release (eBMD rows only);
# LICENSE and the manifest are both written from this table, so they list the same columns
EBMD_FILE_COLUMNS = {
    "phenotypes/credible_sets.tsv.gz": ["pip", "pip_finemap", "beta_posterior", "beta_marginal", "se_marginal",
                                        "chisq_marginal", "LD_HWE", "LD_SV"],
    "phenotypes/candidate_genes.tsv.gz": ["driver_pip"],
    "phenotypes/candidate_genes_all.tsv.gz": ["driver_pip"],
    "phenotypes/credible_set_summary.tsv": ["max_pip", "pip_sum", "low_conf", "lead_chisq_marginal"],
    "phenotypes/loci.tsv": ["lead_chisq_marginal"],
}


def _and(xs):
    return xs[0] if len(xs) == 1 else ", ".join(xs[:-1]) + " and " + xs[-1]


EBMD = dict(source="UK Biobank fine-mapping release 1.1 (Ulirsch, Kanai, Finucane et al.; https://www.finucanelab.org/data)",
            terms="no licence stated; reuse is subject to its authors' terms",
            text=("eBMD fine-mapping values (the eBMD rows of: " + "; ".join(
                      f"{_and(cols)} in {path.split('/')[-1]}" for path, cols in EBMD_FILE_COLUMNS.items())
                  + ") are redistributed from the UK Biobank fine-mapping release 1.1 (Ulirsch, Kanai, Finucane et al.; "
                  "https://www.finucanelab.org/data), which states no licence; reuse is subject to its authors' terms."))
THIRD_PARTY = {
    "ebmd": EBMD,
    "gwas": dict(source="GWAS summary statistics: NHGRI-EBI GWAS Catalog; Million Veteran Program release on Dryad",
                 terms="GWAS Catalog: CC0 1.0 or the EMBL-EBI Terms of Use, per study; Million Veteran Program: CC0 1.0"),
    "encode": dict(source="ENCODE", terms="ENCODE's terms of use"),
    "roadmap": dict(source="Roadmap Epigenomics", terms="Roadmap Epigenomics' terms of use"),
    "dbsnp": dict(source="dbSNP (NCBI)", terms="dbSNP's terms of use"),
    "gnomad": dict(source="gnomAD", terms="CC0 1.0"),
    "1000g": dict(source="1000 Genomes Project (IGSR)", terms="IGSR's terms of use"),
    "ukb": dict(source="UK Biobank Resource; Pan-UK Biobank (CC BY 4.0)",
                terms="results derived from UK Biobank data may not be used in any attempt to re-identify participants"),
}
LICENSE_PARAGRAPHS = [
    "MSK 3D Epigenome Atlas data release v{version}",
    "Except where stated below, the data in the MSK 3D Epigenome Atlas release are released under CC BY 4.0 ("
    + LICENCE_URL + "). Please cite the atlas paper (in preparation; until it is published, the website https://3dgenome.hsl.harvard.edu) and the original sources listed in sources.tsv.",
    "The licence covers our own contributions only and grants no rights in third-party material, which remains under "
    "its original terms: " + EBMD["text"] + " GWAS summary statistics are from the NHGRI-EBI GWAS Catalog (CC0 1.0 or "
    "the EMBL-EBI Terms of Use, per study) and the Million Veteran Program release on Dryad (CC0 1.0). ENCODE, Roadmap "
    "Epigenomics, 1000 Genomes (IGSR), gnomAD (CC0) and dbSNP data remain under those resources' terms. Results derived "
    "from UK Biobank data (UK Biobank Resource; Pan-UK Biobank, CC BY 4.0) may not be used in any attempt to "
    "re-identify participants. The data are provided as is, without warranty.",
    "Per file, manifest.json gives the licence (\"licence\") and the third-party material the file holds "
    "(\"third_party\": source, terms, and the columns or rows concerned).",
]
LICENSE_TEXT = "\n\n".join(textwrap.fill(p, 116, break_long_words=False, break_on_hyphens=False) for p in LICENSE_PARAGRAPHS) + "\n"

# Histone-mark tracks of hMSC and osteoblasts shown by the website: the files CisLink-Extended uses
# (phenotype_search/cislink/{hMSC,osteoblast}_ext.yaml; the yaml's bedGraphs are these bigWigs, checked on chr21,
# 2026-12-15). hMSC: Roadmap Epigenomics imputed marks of bone-marrow-derived MSC (E026); osteoblasts: ENCODE
# replicate-pooled p-value signal. Release path under tracks/ -> (source under ifar/, accession, project, label).
DATA_TRACKS = {
    "hMSC/E026-H3K27ac.imputed.pval.signal.hg38.bigwig": ("chromHMM/E026_hMSC/signal/E026-H3K27ac.imputed.pval.signal.hg38.bigwig", "E026", "roadmap", "imputed (ChromImpute): Roadmap Epigenomics E026 imputed signal of bone-marrow-derived MSC; not observed in the atlas's hMSC; the track CisLink-Extended uses"),
    "hMSC/E026-H3K4me1.imputed.pval.signal.hg38.bigwig": ("chromHMM/E026_hMSC/signal/E026-H3K4me1.imputed.pval.signal.hg38.bigwig", "E026", "roadmap", "imputed (ChromImpute): Roadmap Epigenomics E026 imputed signal of bone-marrow-derived MSC; not observed in the atlas's hMSC; the track CisLink-Extended uses"),
    "hMSC/E026-H3K4me3.imputed.pval.signal.hg38.bigwig": ("chromHMM/E026_hMSC/signal/E026-H3K4me3.imputed.pval.signal.hg38.bigwig", "E026", "roadmap", "imputed (ChromImpute): Roadmap Epigenomics E026 imputed signal of bone-marrow-derived MSC; not observed in the atlas's hMSC; the track CisLink-Extended uses"),
    "Osteoblast/ENCFF251FJD_Osteoblast_H3K27ac_pvalue.bigWig": ("ENCODE/observed_hg38/ENCFF251FJD.bigWig", "ENCFF251FJD (ENCSR000APH)", "encode", "observed (ENCODE): replicates pooled; the track CisLink-Extended uses"),
    "Osteoblast/ENCFF718SXV_Osteoblast_H3K4me1_pvalue.bigWig": ("ENCODE/observed_hg38/ENCFF718SXV.bigWig", "ENCFF718SXV (ENCSR000APJ)", "encode", "observed (ENCODE): replicates pooled; the track CisLink-Extended uses"),
    "Osteoblast/ENCFF836TBC_Osteoblast_H3K4me3_pvalue.bigWig": ("ENCODE/observed_hg38/ENCFF836TBC.bigWig", "ENCFF836TBC (ENCSR000ATH)", "encode", "observed (ENCODE): replicates pooled; the track CisLink-Extended uses"),
}

# Signal tracks of hMSC and osteoblasts on the website server, identified by MD5 on the ENCODE portal (2026-12-15):
# file accession, experiment, project. Released only when the website shows them: the hMSC marks and DNase-seq
# (Roadmap data of H1-derived MSC, E006, not CisLink inputs) and the osteoblast replicate-1 marks were replaced by
# DATA_TRACKS on 2026-12-15 (user decision) and stay on the server unreleased.
SERVER_TRACK_SOURCES = {
    "Osteoblast/DNase_seq_Osteoblast.bigWig": ("ENCFF300IKA", "ENCSR000ELJ", "encode"),
}
REPLACED_TRACKS = {"hMSC/DNase_seq_hMSC.bigWig", "hMSC/H3K27ac_hMSC_pvalue.bigWig", "hMSC/H3K4me1_hMSC_pvalue.bigWig",
                   "hMSC/H3K4me3_hMSC_pvalue.bigWig", "hMSC/ENCFF757SDY_hMSC_H3K9ac_pvalue.bigWig",
                   "Osteoblast/H3K27ac_Osteoblast_pvalue.bigWig", "Osteoblast/H3K4me1_Osteoblast_pvalue.bigWig",
                   "Osteoblast/H3K4me3_Osteoblast_pvalue.bigWig"}


MODEL_CARD_SERVED = "osteocyte_lineage_model_card.md"  # served by the website before publication


# columns of the exports that the release leaves out: retired (the 1,000-variant cap, replaced by the purity rule) or
# duplicates of the fm_* fields
RETIRED_COLUMNS = {"capped", "capped_gt1000", "method", "ld_source"}


# The release README's "Attribution requested by each source" and "Third-party data used and their terms" are kept
# verbatim in readme_sources.md (moved from the manuscript). Open items there are written as [CHECK: ...]; the public
# README shows each as a plain note. Every marker must have an entry here, or the build stops. The one GRCh37 mention
# (Roadmap's conversion) uses the site's wording (user decision 2026-12-18), so the release text has GRCh38 only.
TO_COMPLETE = {
    "[CHECK: application number]": "(to be completed: the UK Biobank application number)",
    "[CHECK: confirm in a browser on https://www.encodeproject.org/help/citing-encode/, which shows a bot check to automated "
    "access and could not be read on 21 December 2026]":
        "(to be completed: confirmation of these terms on https://www.encodeproject.org/help/citing-encode/, which could not "
        "be read by automated access on 21 December 2026)",
    "[CHECK: update when they reply]": "(to be completed: the authors' reply)",
    "(converted from its original GRCh37 release)": "(converted by Roadmap from its original release)",
}
PLACEHOLDER = re.compile(r"\[(CHECK|TBD)\b|\[atlas paper\]")


def render_readme_sources():
    """README lines of readme_sources.md: the HTML comment dropped, line breaks inside a paragraph joined, open items
    rendered as plain notes (TO_COMPLETE)."""
    text = (Path(__file__).resolve().parent / "readme_sources.md").read_text()
    text = re.sub(r"<!--.*?-->\s*", "", text, flags=re.S)
    text = re.sub(r"\n(?=  \S)", " ", text)          # continuation lines of list items
    text = re.sub(r"  +", " ", text)
    text = re.sub(r"\[(CHECK|TBD):?\s*([^\]]*)\]", lambda m: "[%s: %s]" % (m.group(1), " ".join(m.group(2).split())) if m.group(2) else m.group(0), text)
    for k, v in TO_COMPLETE.items():
        text = text.replace(k, v)
    left = PLACEHOLDER.findall(text)
    if left:
        raise SystemExit(f"readme_sources.md: markers without a TO_COMPLETE entry: {left}")
    return ["", *text.strip().splitlines(), ""]


def display_cells(text):
    """Cell-type display names in descriptions (user decision 2026-12-21): "Osteocyte" -> "Osteocyte-lineage". File names
    (Osteocyte.*, *_Osteocyte_*) and the identifier note ("Osteocyte = osteocyte-lineage cells") are kept."""
    return re.sub(r"(?<![\w/.-])Osteocyte(?![\w/.-]| = )", "Osteocyte-lineage", text)


def stack(frames, dictionary):
    """Rows of several exports (read as text, so values are written as exported) in one table: the union of their
    columns, empty where an export lacks one; retired columns dropped; booleans written True/False. Every column must be
    in the data dictionary and every dictionary column in the table."""
    x = pd.concat(frames, ignore_index=True, sort=False).fillna("")
    x = x.drop(columns=[c for c in x.columns if c in RETIRED_COLUMNS])
    for c, (kind, _) in dictionary.items():
        if kind == "boolean" and c in x:
            x[c] = x[c].replace({"true": "True", "false": "False", "TRUE": "True", "FALSE": "False"})
    extra, absent = set(x.columns) - set(dictionary), set(dictionary) - set(x.columns)
    if extra or absent:
        raise SystemExit(f"columns and data dictionary differ: not documented {sorted(extra)}; documented but absent {sorted(absent)}")
    return x


def file_terms(rel):
    """Licence of one release file and the third-party material it holds: (licence, [dict(scope, source, terms)]).
    A file that is a third party's data (copied or only reformatted) takes that party's terms as its licence; a file of
    our own outputs is CC BY 4.0 and lists the third-party columns or rows it holds."""
    def tp(key, scope):
        return dict(scope=scope, source=THIRD_PARTY[key]["source"], terms=THIRD_PARTY[key]["terms"])
    name = rel.split("/")[-1]
    if name == "MODEL_CARD.md":
        return LICENCE, []  # documentation written for the atlas
    ukb = tp("ukb", "the whole file (results derived from UK Biobank data)")
    ebmd = (tp("ebmd", "%s %s of the eBMD rows" % ("column" if len(EBMD_FILE_COLUMNS[rel]) == 1 else "columns", _and(EBMD_FILE_COLUMNS[rel])))
            if rel in EBMD_FILE_COLUMNS else None)
    if rel == "phenotypes/credible_sets.tsv.gz":
        return LICENCE, [ebmd,
                         tp("gwas", "columns beta_marginal, se_marginal, chisq_marginal, p_marginal and z_marginal of the other phenotypes "
                                    "(from their GWAS summary statistics); pip of the Million Veteran Program sets (fm_source 'MVP SuSiE')"), ukb]
    if rel in ("phenotypes/candidate_genes.tsv.gz", "phenotypes/candidate_genes_all.tsv.gz"):
        return LICENCE, [ebmd, ukb]
    if rel == "phenotypes/credible_set_summary.tsv":
        return LICENCE, [ebmd, tp("gwas", "max_pip, pip_sum and lead_chisq_marginal of the Million Veteran Program sets and lead "
                                          "statistics of the other phenotypes (from their GWAS summary statistics)"), ukb]
    if rel == "phenotypes/loci.tsv":
        return LICENCE, [ebmd, tp("gwas", "lead_chisq_marginal of the other phenotypes (from their GWAS summary statistics)"), ukb]
    if rel.startswith("phenotypes/") or rel.startswith("cislink_credible_sets/"):
        return LICENCE, [ukb]
    if rel.startswith("variant_annotation/"):
        return LICENCE, [tp("dbsnp", "variant identifiers, positions and alleles"), tp("gnomad", "gnomAD allele frequencies"),
                         tp("1000g", "1000 Genomes allele frequencies")]
    if rel == "expression/gene_expression.tsv":
        return LICENCE, [tp("encode", "expression of the osteocyte-lineage cells (ENCODE RNA-seq)")]
    if rel.startswith("tracks/"):
        n = name.lower()
        cell = rel.split("/")[1]
        key = rel.split("/", 1)[1]
        if key in DATA_TRACKS:
            _, acc, src, _ = DATA_TRACKS[key]
            what = "Roadmap Epigenomics imputed signal" if src == "roadmap" else "ENCODE data"
            return THIRD_PARTY[src]["terms"], [tp(src, f"the whole file ({what}: {acc})")]
        if key in SERVER_TRACK_SOURCES:
            acc, exp, src = SERVER_TRACK_SOURCES[key]
            what = "Roadmap Epigenomics data via the ENCODE portal" if src == "roadmap" else "ENCODE data"
            return THIRD_PARTY[src]["terms"], [tp(src, f"the whole file ({what}: {acc}, experiment {exp})")]
        if ".observed.encode_" in n or (cell == "Osteocyte" and n.startswith(("dnase", "h3k"))) or (cell in ("Myoblast", "Myotube") and n.startswith("h3k")):
            return THIRD_PARTY["encode"]["terms"], [tp("encode", "the whole file (ENCODE data, copied or converted to bigWig)")]
        if "imputed12marks" in n:
            return THIRD_PARTY["roadmap"]["terms"], [tp("roadmap", "the whole file (Roadmap Epigenomics chromatin states)")]
        if cell in ("Osteocyte", "osteocyte_lineage_all_marks"):
            return LICENCE, [tp("encode", "derived from ENCODE data of H9-derived osteocyte-lineage cells")]
    return LICENCE, []

COORD_BED = "GRCh38; 0-based start, end exclusive (BED convention)"
COORD_1 = "GRCh38; 1-based positions"
OSTEOCYTE_NOTE = ("Osteocyte = osteocyte-lineage cells: immature, SOST-negative cells (cultured cells for Hi-C; "
                  "ENCODE H9-derived cells for chromatin tracks)")

# ---------------------------------------------------------------------------------------------------------------
# data dictionaries: column -> (type, description)
D = {}
D["phenotypes"] = {
    "phenotype_id": ("string", "identifier used by the website"), "name": ("string", "phenotype name"),
    "synonyms": ("string", "names and abbreviations, separated by |"), "category": ("string", "phenotype group"),
    "tier": ("integer", "1: an MSK-KP phenotype with a UK Biobank GWAS whose heritability is enriched in the regulatory "
                        "elements of at least one atlas cell type (four criteria); 2: all other musculoskeletal "
                        "phenotypes (fracture and grip strength, fine-mapped like Tier 1, and GWAS Catalog traits, one study per "
                        "trait, fine-mapped with the most reliable method the study allows; approximate, for exploration)"),
    "tier_note": ("string", "note shown with the phenotype on the website (Tier 2: approximate credible sets, for exploration)"),
    "mskkp_phenotype": ("string", "identifier in the Musculoskeletal Knowledge Portal (mskkp.org); Tier 1, fracture and grip strength"),
    "gwas_study": ("string", "GWAS Catalog accession (GCST) of the study fine-mapped for a Tier 2 GWAS Catalog trait"),
    "default_cell": ("string", "cell type the website shows first for the phenotype: myotube for muscle phenotypes (categories Muscle mass and strength, Muscle); empty: osteoblast, the site default"),
    "efo": ("string", "Experimental Factor Ontology term"),
    "finemapping": ("string", "source of the credible sets"), "finemapping_n": ("integer", "GWAS sample size of the fine-mapping"),
    "locus_plot_sumstats": ("string", "summary statistics drawn on the locus page"),
    "ranking": ("string", "default gene ranking on the website: combined (CisLink-Base x PoPS) for phenotypes with genome-wide "
                          "summary statistics; cislink (CisLink-Base x PIP) for PICS phenotypes, which have no PoPS"),
    "n_loci": ("integer", "loci"), "n_credible_sets": ("integer", "95% credible sets"),
}
D["loci"] = {
    "phenotype_id": ("string", "phenotype"),
    "locus_id": ("string", "locus identifier, <phenotype>_L<number> (e.g. eBMD_L0046); within a phenotype, loci are numbered "
                           "from 1 in order of chromosome, in text order (chr1, chr10, ..., chr19, chr2, ..., chr9, chrX), and "
                           "then of GRCh38 position"), "chrom": ("string", "chromosome"),
    "start": ("integer", "first position of the locus's credible-set variants, 1-based"),
    "end": ("integer", "last position of the locus's credible-set variants, 1-based"),
    "n_credible_sets": ("integer", "credible sets merged into the locus (leads within 1 Mb)"),
    "lead_variant_hg38": ("string", "locus lead chr-pos-ref-alt: the lowest-p variant within start-end in the summary "
                                    "statistics of the locus plot, else the credible-set lead with the largest chi-square (see lead_source)"),
    "lead_variant_hg38_norm": ("string", "the locus lead normalised as variant_hg38_norm (joins to the variant annotation)"),
    "lead_rsid": ("string", "rsID of the locus lead"),
    "lead_pos38": ("integer", "GRCh38 position of the locus lead"),
    "lead_log_pvalue": ("float", "-log10 p of the locus lead in those summary statistics"),
    "lead_chisq_marginal": ("float", "z² of the locus lead in the plotted summary statistics (PICS: the set lead's statistic)"),
    "lead_source": ("string", "how the locus lead was chosen: plotted_min_p (lowest p of the plotted summary statistics "
                              "within start-end); set_lead_no_plotted_variant_in_bounds (no plotted variant within start-end: "
                              "the credible-set lead with the largest chi-square); set_lead_no_plot (no locus plot, e.g. PICS)"),
}
FM_COLS = {
    "fm_method": ("string", "fine-mapping method that gave the PIPs: SuSiE, ABF (approximate Bayes factors; one causal variant "
                            "assumed) or PICS (from the lead variant and LD)"),
    "fm_ld": ("string", "LD used by the fine-mapping: in-sample (the study's own samples), out-of-sample (a reference panel) or none (ABF)"),
    "fm_ld_source": ("string", "LD panel of the fine-mapping (empty for ABF)"),
    "fm_confidence": ("string", "confidence level, as Open Targets: SuSiE, in-sample LD; SuSiE, out-of-sample LD; ABF, single causal "
                                "variant; PICS, lead variant and LD"),
    "fm_flags": ("string", "';'-separated codes: ld_mismatch_abf (summary statistics did not fit the LD panel, locus fine-mapped "
                           "with ABF); sumstats_not_genome_wide (fine-mapped with ABF); locus_from_mvp (locus added from the Million "
                           "Veteran Program fine-mapping); ld_same_cohort (UK Biobank LD reference, same cohort as the GWAS); ld_ukb_40k "
                           "(LD from a 40k UK Biobank subsample); ukb_release_hwe (eBMD: contains a variant flagged in the UK Biobank "
                           "release); multi_ancestry_eur_ld (multi-ancestry study, PICS with 1000 Genomes EUR LD)"),
    "fm_source": ("string", "source of the set in words (e.g. 'MVP SuSiE, in-sample LD, EUR')"),
    "population": ("string", "population of the study: EUR, AFR, AMR, EAS, SAS or multi-ancestry (no group of 90% or more)"),
    "purity": ("float", "smallest |r| between two variants of the set, over the variants with LD information"),
    "purity_status": ("string", "pass (purity at least 0.5); low (below 0.5: candidate genes are not ranked); not_assessable (the "
                                "variants with LD carry less than 80% of the set's PIP; the set is ranked)"),
    "low_purity": ("boolean", "purity_status is low"),
    "purity_ld_source": ("string", "LD panel used for purity (marked approximate for a multi-ancestry study)"),
}
CS_COLS = {
    "phenotype_id": ("string", "phenotype"), "cs_uid": ("string", "credible-set identifier <phenotype>|<locus_id>|<n>, n numbering the sets of the locus (by lead position, then largest PIP)"),
    "variant_hg38": ("string", "chr-pos-allele1-allele2 as written by the fine-mapping (allele1 is not always the reference)"),
    "variant_hg38_norm": ("string", "the same variant left-aligned and trimmed against GRCh38 (bcftools norm), with the reference allele first; joins to the variant annotation"),
    "pos38_norm": ("integer", "position of variant_hg38_norm"), "alleles_swapped": ("boolean", "allele1 was the alternative allele"),
    "orientation_source": ("string", "how the reference allele was determined"),
    "rsid": ("string", "rsID"), "chr38": ("string", "chromosome"), "pos38": ("integer", "GRCh38 position, 1-based"),
    "allele1": ("string", "first allele"), "allele2": ("string", "second allele"),
    "maf": ("float", "minor allele frequency"), "beta_marginal": ("float", "marginal effect"), "se_marginal": ("float", "standard error"),
    "chisq_marginal": ("float", "marginal chi-square (Tier 1, fracture, grip strength)"),
    "p_marginal": ("float", "GWAS p-value of the variant (Tier 2 GWAS Catalog studies)"),
    "z_marginal": ("float", "GWAS z-score of the variant (Tier 2 GWAS Catalog studies)"),
    "pip": ("float", "posterior inclusion probability from the method in fm_method"),
    "norm_status": ("string", "Tier 2: same (the variant as written was already normalised); normalised; lead_resolved_dbsnp (a PICS "
                              "lead absent from 1000 Genomes, completed from dbSNP by rsID); lead_allele_not_resolved (a PICS lead "
                              "whose allele the GWAS Catalog does not resolve: each dbSNP candidate allele at the position is listed, "
                              "PIP 1/k each)"),
    "pip_finemap": ("float", "PIP from FINEMAP (eBMD release only)"), "beta_posterior": ("float", "posterior effect"),
    "LD_HWE": ("boolean", "in LD with a variant failing HWE (eBMD release)"), "LD_SV": ("boolean", "in LD with a structural variant (eBMD release)"),
    "locus_id": ("string", "locus"), **FM_COLS,
    "variant_hg38_merged": ("string", "when the GWAS carried one allele in two spellings: both ids as written, ';'-separated (the row holds the summed PIP); empty otherwise"),
}
D["credible_sets"] = CS_COLS
D["credible_set_summary"] = {
    "phenotype_id": ("string", "phenotype"), "cs_uid": ("string", "credible set"), "chrom": ("string", "chromosome"),
    "n_variants": ("integer", "variants in the 95% set"), "max_pip": ("float", "largest PIP"), "pip_sum": ("float", "sum of PIPs"),
    "span_kb": ("float", "span of the set in kb"),
    "low_conf": ("boolean", "eBMD: the set contains a variant flagged in the UK Biobank fine-mapping release (fm_flags ukb_release_hwe)"),
    "lead_variant_hg38": ("string", "lead variant"), "lead_rsid": ("string", "rsID of the lead"),
    "lead_pos38": ("integer", "GRCh38 position of the lead"),
    "lead_chisq_marginal": ("float", "chi-square of the lead"),
    "lead_variant_hg38_norm": ("string", "the lead normalised as variant_hg38_norm"),
    "locus_id": ("string", "locus"), "nearest_gene": ("string", "protein-coding gene nearest to the lead"), **FM_COLS,
    "cislink_scored": ("string", "whether the set's variants have CisLink scores (cislink_credible_sets/): yes; no: set_over_1000_variants "
                                 "(Tier 2 sets of more than 1,000 variants, all of low purity and not ranked); no or partial: "
                                 "no_protein_coding_tss_1mb (no protein-coding TSS within 1 Mb of the set's or some of its variants)"),
}
D["candidate_genes"] = {
    "phenotype_id": ("string", "phenotype"), "driver_variant": ("string", "variant with the highest PIP-weighted CisLink-Base score for the gene in the set"),
    "driver_variant_norm": ("string", "driver variant, normalised as variant_hg38_norm"),
    "gene": ("string", "candidate gene (GENCODE v29 protein-coding, TSS within 1 Mb)"),
    "score": ("float", "CisLink-Base score of the driver variant for the gene (0-1)"), "tss": ("integer", "TSS used by CisLink"),
    "distance": ("integer", "distance from the driver variant to the TSS (bp)"), "cs_uid": ("string", "credible set"),
    "locus_id": ("string", "locus"), "driver_pip": ("float", "PIP of the driver variant"),
    "cislink_pip": ("float", "PIP-weighted CisLink-Base score of the gene over the set"),
    "cell": ("string", "cell type of the CisLink run (hMSC, osteoblast, osteocyte, myoblast, myotube)"),
    "used_all_variants": ("boolean", "the set has no variant with PIP > 0.1, so all variants were used"),
    "pops": ("float", "PoPS v0.2 score, leave-one-chromosome-out (empty for PICS phenotypes: no genome-wide summary statistics)"),
    "pops_z": ("float", "PoPS z-score among the candidate genes of the phenotype"),
    "combined": ("float", "combined score (PoPS x CisLink-Base) used for the default ranking"),
    "rank_cislink": ("integer", "rank by cislink_pip within the set"), "rank_combined": ("integer", "rank by combined"),
    "rank_pops": ("integer", "rank by PoPS"), "agree_top2": ("boolean", "CisLink and PoPS agree on the top two"),
    "rank": ("integer", "rank in the phenotype's default ranking (website)"), "is_nearest": ("boolean", "nearest gene to the lead"),
    "above_70pct_recall": ("boolean", "score above the CisLink 70%-recall threshold"),
    "above_50pct_recall": ("boolean", "score above the CisLink 50%-recall threshold"),
}
D["cislink_cs"] = {
    "variant_hg38": ("string", "credible-set variant of either tier, normalised (joins to variant_hg38_norm and to the variant annotation)"),
    "gene": ("string", "protein-coding gene (GENCODE v29) with a TSS within 1 Mb"), "gene_id": ("string", "Ensembl gene identifier"),
    "distance": ("integer", "distance from the variant to the nearest scored TSS of the gene (bp)"),
    **{f"base_{c}": ("float", f"CisLink-Base score in {c} (highest over the gene's transcripts)") for c in ("hMSC", "osteoblast", "osteocyte", "myoblast", "myotube")},
    **{f"ext_{c}": ("float", f"CisLink-Extended score in {c} (highest over the gene's transcripts); not comparable between cell types") for c in ("hMSC", "osteoblast", "osteocyte", "myoblast", "myotube")},
    "ext_osteocyte_obmarks": ("float", "CisLink-Extended score in osteocyte-lineage cells with the osteoblast's observed histone marks in place of the imputed ones"),
    "tiers": ("string", "tiers whose credible sets in this release contain the variant: 1, 2 or 1;2"),
    "allele_resolved": ("boolean", "False for the candidate alleles of PICS lead variants whose allele the GWAS Catalog does not resolve "
                                   "(the scores do not depend on the allele)"),
}
D["cislink_unscored"] = {
    "variant_hg38": ("string", "credible-set variant without CisLink scores, normalised as variant_hg38_norm"),
    "cs_uid": ("string", "credible set that contains it (one row per variant and set)"),
    "reason": ("string", "set_over_1000_variants (a Tier 2 set of more than 1,000 variants, of low purity and not ranked) or "
                         "no_protein_coding_tss_1mb (no protein-coding TSS within 1 Mb)"),
}
D["loops"] = {
    "chr1": ("string", "chromosome of anchor 1 (chr-prefixed)"), "x1": ("integer", "anchor 1 start, 0-based"), "x2": ("integer", "anchor 1 end, exclusive"),
    "chr2": ("string", "chromosome of anchor 2"), "y1": ("integer", "anchor 2 start, 0-based"), "y2": ("integer", "anchor 2 end, exclusive"),
    "name": ("string", "unused (.)"), "score": ("string", "unused (.)"), "strand1": ("string", "unused"), "strand2": ("string", "unused"),
    "color": ("string", "Juicer colour"), "observed": ("float", "observed contacts of the peak pixel"),
    "expectedBL": ("float", "expected, bottom-left donut"), "expectedDonut": ("float", "expected, donut"),
    "expectedH": ("float", "expected, horizontal"), "expectedV": ("float", "expected, vertical"),
    "fdrBL": ("float", "FDR, bottom-left"), "fdrDonut": ("float", "FDR, donut"), "fdrH": ("float", "FDR, horizontal"), "fdrV": ("float", "FDR, vertical"),
    "numCollapsed": ("integer", "pixels merged into the loop"), "centroid1": ("integer", "centroid of anchor 1"),
    "centroid2": ("integer", "centroid of anchor 2"), "radius": ("integer", "cluster radius (bp)"),
}
D["union_loops"] = {
    "union_id": ("string", "loop identifier in the union of the five cell types"), "chr": ("string", "chromosome"),
    "x1": ("integer", "anchor 1 start, 0-based"), "x2": ("integer", "anchor 1 end"), "chr2": ("string", "chromosome of anchor 2"),
    "y1": ("integer", "anchor 2 start"), "y2": ("integer", "anchor 2 end"), "res": ("integer", "resolution of the union loop (bp)"),
    "called_res_<cell>": ("integer", "resolution at which the cell type called the loop; empty if not called (OB13 = Osteoblast, cultOC = Osteocyte, MB = Myoblast, MT = Myotube)"),
    "n_cells": ("integer", "cell types calling the loop"),
    "enr_<cell>": ("float", "peak enrichment (observed/expected donut) at depth-matched coverage"),
    "class": ("string", "shared / bone lineage / muscle / other, by enrichment (A3)"),
}
D["elements"] = {
    "chr": ("string", "chromosome"), "start": ("integer", "element start, 0-based"), "end": ("integer", "element end, exclusive"),
    "signal": ("float", "accessibility signal of the element (CisLink candidate-element caller; scale differs between cell types)"),
}
EG = {
    "gene": ("string", "gene (GENCODE v29 protein-coding)"), "chr": ("string", "chromosome"),
    "tss": ("integer", "TSS of the gene nearest to the element (1-based); every transcript TSS is a promoter, as in CisLink"),
    "el_start": ("integer", "candidate element start, 0-based"), "el_end": ("integer", "candidate element end, exclusive"),
    "el_signal": ("float", "accessibility signal of the element"),
    "class": ("string", "promoter: element within 1 kb of a TSS of the gene; proximal: 1-10 kb from the nearest TSS (no test); distal: significant Hi-C interaction with a promoter bin of the gene, 10 kb - 1 Mb"),
    "distance": ("integer", "element centre to the nearest TSS (bp)"),
    "hic_count": ("integer", "Hi-C contacts (5-kb bins for distal, 2-kb bins for proximal)"),
    "hic_ratio": ("float", "observed / expected contacts for the distance"),
    "q": ("float", "FitHiC2 q value (Benjamini-Hochberg over all testable promoter pairs); distal pairs, all < 0.05"),
    "loop": ("boolean", "the pair lies on a HiCCUPS loop"), "tested": ("integer", "1 when the pair was tested by FitHiC2"),
    "tss_contact": ("integer", "distal pairs: the TSS whose promoter bin is in contact (smallest q)"),
    "distance_contact": ("integer", "distal pairs: element centre to tss_contact (bp)"),
    "n_tss": ("integer", "TSSs of the gene"), "n_promoter_bins": ("integer", "5-kb bins holding a TSS of the gene"),
}
D["element_gene"] = EG
D["promoter_contacts"] = {
    "chr": ("string", "chromosome"), "bin_start": ("integer", "5-kb bin start, 0-based (the end of the pair away from the promoter)"),
    "bin_end": ("integer", "bin end, exclusive"), "gene": ("string", "gene"),
    "tss": ("integer", "TSS in the promoter bin in contact (smallest q when several)"), "distance": ("integer", "bin centre to that TSS (bp)"),
    "hic_count": ("integer", "contacts"), "hic_ratio": ("float", "observed / expected"), "q": ("float", "FitHiC2 q value (< 0.05)"),
    "loop": ("boolean", "on a HiCCUPS loop"), "has_element": ("boolean", "a candidate element of the cell type touches the bin"),
    "other_promoter": ("boolean", "the bin itself holds a TSS"), "same_gene_promoter": ("boolean", "the bin holds a TSS of the same gene"),
}
D["interactions_bedpe"] = {
    "chrom1": ("string", "chromosome"), "start1": ("integer", "candidate element start, 0-based"), "end1": ("integer", "element end"),
    "chrom2": ("string", "chromosome"), "start2": ("integer", "TSS in contact minus 1 (0-based)"), "end2": ("integer", "TSS in contact"),
    "name": ("string", "gene"), "score": ("float", "observed / expected contacts"),
    "strand1": ("string", "."), "strand2": ("string", "."), "q": ("float", "FitHiC2 q value"),
    "confidence": ("string", "high (q < 0.01 and on a loop) or standard"),
}
D["element_gene_scores"] = {
    "chr": ("string", "chromosome"), "el_start": ("integer", "candidate element start, 0-based"), "el_end": ("integer", "end, exclusive"),
    "gene": ("string", "gene with a TSS within 1 Mb of the element centre"),
    "distance_nearest_tss": ("integer", "element centre to the gene's nearest TSS (bp)"),
    "cislink_extended": ("float", "CisLink-Extended (v1.5.0) scored at the element centre; highest over the gene's transcripts; not comparable between cell types"),
    "cislink_base": ("float", "CisLink-Base, same conventions (downloads only; not shown on the website)"),
    "extended_percentile": ("float", "percentile (0-100) of cislink_extended among all pairs of the cell type"),
    "extended_rank_in_gene": ("integer", "rank of the element among the gene's elements by cislink_extended (1 = highest)"),
    "n_elements_of_gene": ("integer", "elements scored for the gene"),
}
D["predicted_links"] = {
    "chr": ("string", "chromosome"), "el_start": ("integer", "element start, 0-based"), "el_end": ("integer", "end, exclusive"),
    "gene": ("string", "gene"), "distance_nearest_tss": ("integer", "element centre to the nearest TSS (bp)"),
    "cislink_extended": ("float", "CisLink-Extended score"), "extended_percentile": ("float", "percentile in the cell type"),
    "extended_rank_in_gene": ("integer", "rank in the gene"), "n_elements_of_gene": ("integer", "elements of the gene"),
    "hic_status": ("string", "Hi-C status of the pair: contact_not_significant, no_contact, other"),
    "top2": ("boolean", "in the top 2% of the cell type: shown on the website as a predicted link"),
}
D["expression"] = {
    "gene": ("string", "protein-coding gene (GENCODE v29)"),
    "tpm_<cell>": ("float", "transcripts per million in the RNA-seq used as CisLink input; TPM is not comparable between cell types (different RNA-seq sources)"),
    "percentile_<cell>": ("integer", "percentile (0-100) of the gene's TPM among the protein-coding genes of the cell type (share with TPM <= this value), as on the website"),
}
D["variant_annotation"] = {
    "Chr": ("string", "chromosome (no chr prefix)"), "Start": ("integer", "first base of the reference allele, 1-based"),
    "End": ("integer", "last base of the reference allele"), "Ref": ("string", "reference allele (left-aligned, trimmed; bcftools norm)"),
    "Alt": ("string", "alternative allele"), "RSID": ("string", "dbSNP 157 rsIDs of the allele, comma-separated"),
    "variantID": ("string", "chr-pos-ref-alt"), "Region_Ensembl": ("string", "position relative to GENCODE v29 protein-coding genes (ANNOVAR)"),
    "GeneName_Ensembl": ("string", "gene(s); for intergenic variants the flanking genes (NONE if none)"),
    "GeneInfo_DistNG_Ensembl": ("string", "distances to the flanking genes (intergenic) or transcript details"),
    "ExonicFunc_Ensembl": ("string", "effect of exonic variants"), "AAChange_Ensembl": ("string", "amino-acid change per transcript"),
    "1000g_<pop>": ("float", "1000 Genomes allele frequency (ALL, EAS, AMR, AFR, EUR, SAS)"),
    "gnomAD_<pop>": ("float", "gnomAD v3.1 allele frequency (All, EAS, AMR, AFR, NFE, SAS)"),
    "chromHMM_<cell>": ("string", "25-state chromatin state (hMSC E026, OB E129, MB E120, MT E121 Roadmap; OC from 12 marks imputed by this study)"),
    "Element_<cell>": ("string", "candidate element (chr:start-end, 0-based start) that contains the variant; NA if none"),
}
D["excluded"] = {"(columns)": ("string", "Chr Start End Ref Alt RSID variantID of dbSNP rows left out of the annotation: other_sequences = placements on alternate contigs and patches; ambiguous = alleles with characters other than A, C, G, T; ref_mismatch_ids = rows whose reference allele did not match GRCh38")}

# ---------------------------------------------------------------------------------------------------------------


# Whether a track is observed or imputed, and its source, for the release descriptions. Decided per file name, not
# by a word in it: ChromHMM18.observed6marks is a segmentation of observed marks, ChromHMM25.predicted12marks and the
# Roadmap "imputed12marks" files are segmentations of marks imputed by ChromImpute ("predicted" in this study's file names). The osteocyte-lineage signal
# tracks served by the website are the ENCODE files; the release names the identical file by md5.
ROADMAP = {"hMSC": "E026", "Osteoblast": "E129", "Myoblast": "E120", "Myotube": "E121"}
# website-server files left out of the release (user decision 2026-12-15): on GRCh37 (chromosome ends checked against
# the hg19 sizes on 2026-12-15), not used by the site, which shows the GRCh38 lift-over of the same states
EXCLUDED_TRACKS = {"hMSC/E026_25_imputed12marks_dense.bed"}


def track_kind(cell, name):
    n = name.lower()
    if "imputed12marks" in n:
        lift = ", GRCh38 (coordinates converted from Roadmap's original release)" if "hg38lift" in n else ""
        # the wording of the site's track description (frontend/src/components/igvTracks.js)
        return f"{cell} chromatin states (imputed): Roadmap {ROADMAP[cell]} 25-state segmentation from Roadmap's ChromImpute-imputed marks{lift}"
    if "chromhmm25" in n and "predicted12marks" in n:
        return f"{cell} chromatin states (imputed): 25-state segmentation (Roadmap's 25-state model) of 12 marks imputed by ChromImpute in this study, GRCh38"
    if ".predicted." in n:
        return "imputed (ChromImpute)"
    if "chromhmm18" in n and "observed6marks" in n:
        return "observed (ENCODE): 18-state chromatin states of 6 observed marks"
    if ".observed.encode_" in n:
        return "observed (ENCODE)"
    if cell == "Osteocyte" and n.startswith("atac_seq"):
        # site_tracks/make_tracks.sh from phenotype_search/osteocyte_snatac (scripts/snatac_pval.sh)
        return ("observed (ENCODE snATAC-seq ENCSR146VJA, fragments ENCFF723UHM): pseudo-bulk of 6,582 cells, "
                "MACS2 -log10 P, made by this study")
    if cell == "Osteocyte":
        return "observed (ENCODE)"
    return "observed"


def md5(path, block=1 << 24):
    h = hashlib.md5()
    with open(path, "rb") as f:
        for b in iter(lambda: f.read(block), b""):
            h.update(b)
    return h.hexdigest()


def write_tsv(df, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    if path.suffix == ".gz":
        # gzip with a fixed header (mtime 0, no file name), so the same content gives the same bytes and md5 on every
        # build (user decision 2026-12-18, byte-reproducible outputs; the convention of the A35 exports)
        with open(tmp, "wb") as raw, gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as gz:
            gz.write(df.to_csv(sep="\t", index=False, float_format="%.6g").encode())
    else:
        df.to_csv(tmp, sep="\t", index=False, float_format="%.6g")
    os.replace(tmp, path)


class Release:
    def __init__(self, a):
        self.data = Path(a.data)
        self.version = a.version
        self.root = Path(a.out) / f"atlas_v{a.version}"
        self.root.mkdir(parents=True, exist_ok=True)
        self.entries_file = self.root / ".entries.json"
        self.entries = json.loads(self.entries_file.read_text()) if self.entries_file.exists() else {}
        self.workers = a.workers
        self.model_card = getattr(a, "model_card", None)
        self.model_card_date = getattr(a, "model_card_date", None)
        if self.model_card and not self.model_card_date:
            raise SystemExit("--model-card needs --model-card-date (the date of the card's version, e.g. its last commit on main)")

    def add(self, rel, category, description, fmt, analysis, dictionary, status="included", source=None, date=None, note=None, size=None, md5sum=None, inputs=None):
        licence, third_party = file_terms(rel)
        description = display_cells(description)
        e = dict(path=rel, category=category, description=description, format=fmt, analysis=analysis, licence=licence,
                 third_party=third_party, status=status, dictionary=dictionary)
        p = self.root / rel
        if status == "included":
            e["size"] = p.stat().st_size
            e["md5"] = md5(p)
            # the date of the data: given, or the newest input (the source file of a copy); never the release copy's mtime
            ins = [Path(x) for x in (inputs or ([source] if source else []))]
            if not date and not ins:
                raise SystemExit(f"{rel}: no data date (pass date= or inputs=)")
            e["date"] = date or dt.date.fromtimestamp(max(x.stat().st_mtime for x in ins)).isoformat()
        else:
            e["size"] = size
            e["md5"] = md5sum
            e["date"] = date
        if source:
            e["source"] = str(source)
        if note:
            e["note"] = note
        self.entries[rel] = e
        self.entries_file.write_text(json.dumps(self.entries, indent=1))

    # -- phenotype search ------------------------------------------------------------------------------------
    def phenotype_tables(self):
        sys.path.insert(0, str(self.data / "phenotype_search/scripts"))
        from trait_config import TRAITS  # noqa: E402
        ps = self.data / "phenotype_search"
        missing = [t for t in TRAITS if not (ps / t / "export_norm").is_dir()]
        if missing:
            print("normalised exports missing for", missing, "-> phenotype tables pending", file=sys.stderr)
            for name in ["phenotypes.tsv", "loci.tsv", "credible_sets.tsv.gz", "credible_set_summary.tsv", "candidate_genes.tsv.gz", "candidate_genes_all.tsv.gz"]:
                self.add(f"phenotypes/{name}", "Phenotypes and loci", name, "TSV", "A22 section 11 (normalised exports)", {}, status="pending",
                         note="waits for the normalised fine-mapping exports (export_norm) of all 11 phenotypes")
            return False
        # Tier 1, fracture and grip strength (TRAITS), then the Tier 2 GWAS Catalog traits (tier2/<term>/export_norm, by
        # phenotype_id; tier2/ also holds copies of Fracture and GripR, which come from TRAITS)
        dirs = [(t, ps / t / "export_norm") for t in TRAITS]
        t2 = {}
        for ex in (ps / "tier2").glob("*/export_norm"):
            pid = pd.read_csv(ex / "phenotypes.tsv", sep="\t").phenotype_id.iloc[0]
            if pid not in TRAITS:
                t2[pid] = ex
        dirs += sorted(t2.items())
        frames = {k: [] for k in ["phenotypes", "loci", "credible_sets", "credible_set_summary", "locus_genes", "locus_genes_all"]}
        self.pheno_inputs = []
        for pid, ex in dirs:
            for k in frames:
                f = ex / (f"{k}.tsv.gz" if k == "locus_genes_all" else f"{k}.tsv")
                self.pheno_inputs.append(f)
                x = pd.read_csv(f, sep="\t", low_memory=False, dtype=str, keep_default_na=False)
                if k != "phenotypes":
                    x.insert(0, "phenotype_id", pid)
                frames[k].append(x)
        out = self.root / "phenotypes"
        ph = stack(frames["phenotypes"], D["phenotypes"])
        n1, n2 = int((ph.tier == "1").sum()), int((ph.tier == "2").sum())
        tiers = f"both tiers: {n1} Tier 1 and {n2} Tier 2 phenotypes"
        cite = ("Credible sets: eBMD from the UK Biobank fine-mapping release 1.1 (Kanai et al. 2021; Weissbrod et al. 2020); "
                "the other Tier 1 phenotypes, fracture and grip strength fine-mapped by the atlas with SuSiE-RSS and UK Biobank LD; "
                "Tier 2 GWAS Catalog traits fine-mapped by the atlas (SuSiE, ABF or PICS; fm_method) or from the Million Veteran "
                "Program's published SuSiE fine-mapping (Verma et al. 2024). Tier 2 sets are approximate, for exploration. Cite "
                "also the original GWAS of each phenotype (phenotypes.tsv; sources.tsv) and the Musculoskeletal Knowledge Portal "
                "(mskkp.org) for the Tier 1 phenotype list.")
        tables = [("phenotypes.tsv", ph, "phenotypes", f"The phenotypes of the atlas, {tiers}", "TSV", "phenotype search (A8, A11, A12, A35)", cite),
                  ("loci.tsv", stack(frames["loci"], D["loci"]), "loci", f"Loci of each phenotype ({tiers})", "TSV", "phenotype search", COORD_1),
                  ("credible_sets.tsv.gz", stack(frames["credible_sets"], D["credible_sets"]), "credible_sets",
                   f"95% credible-set variants with PIP and the fine-mapping method of each set ({tiers})", "TSV (gzip)", "phenotype search; normalisation A22 section 11", cite),
                  ("credible_set_summary.tsv", stack(frames["credible_set_summary"], D["credible_set_summary"]), "credible_set_summary",
                   f"One row per credible set, with method, confidence level, flags and purity ({tiers})", "TSV", "phenotype search; A35", None),
                  ("candidate_genes.tsv.gz", stack(frames["locus_genes"], D["candidate_genes"]), "candidate_genes",
                   f"Candidate genes of each credible set and cell type with CisLink-Base, PoPS and the website ranking ({tiers}; PICS phenotypes have no PoPS)", "TSV (gzip)", "A8, A11, A12, A35", None),
                  ("candidate_genes_all.tsv.gz", stack(frames["locus_genes_all"], D["candidate_genes"]), "candidate_genes",
                   f"All candidate genes within 1 Mb of each credible set (not only the top-ranked ones), same columns ({tiers})", "TSV (gzip)", "A8, A35", None)]
        for name, x, dic, desc, fmt, ana, note in tables:
            write_tsv(x, out / name)
            self.add(f"phenotypes/{name}", "Phenotypes and loci", desc, fmt, ana, D[dic], note=note, inputs=self.pheno_inputs)
        return True

    # -- CisLink scores of credible-set variants (A8 feature tables) -----------------------------------------
    def cislink_cs(self):
        sys.path.insert(0, str(self.data / "phenotype_search/scripts"))
        from trait_config import TRAITS  # noqa: E402
        ps = self.data / "phenotype_search"
        if any(not (ps / t / "export_norm").is_dir() for t in TRAITS):
            for c in CELLS:
                self.add(f"cislink_credible_sets/{c}.variant_gene_scores.tsv.gz", "CisLink", f"CisLink scores of credible-set variants, {c}", "TSV (gzip)", "A8", D["cislink_cs"], status="pending", note="waits for the normalised exports")
            return
        # one file for both tiers (user decision 2026-12-18) and its companion of unscored variants (addendum 15): together
        # they hold every credible-set variant of the release; the build stops if a variant is in neither or in both
        cols = ["phenotype_id", "cs_uid", "variant_hg38_norm"]
        rel_cs = pd.read_csv(self.root / "phenotypes/credible_sets.tsv.gz", sep="\t", usecols=cols, dtype=str, keep_default_na=False)
        tier = pd.read_csv(self.root / "phenotypes/phenotypes.tsv", sep="\t", usecols=["phenotype_id", "tier"], dtype=str).set_index("phenotype_id").tier
        rel_cs["tier"] = rel_cs.phenotype_id.map(tier)
        if (rel_cs.variant_hg38_norm == "").any():
            raise SystemExit(f"{int((rel_cs.variant_hg38_norm == '').sum())} credible-set rows without a normalised variant ID")
        vt = rel_cs.groupby("variant_hg38_norm").tier.agg(lambda t: ";".join(sorted(set(t))))
        x = pd.read_csv(ps / "variant_gene_scores.tsv.gz", sep="\t", dtype=str, keep_default_na=False)
        x = x[x.variant_hg38.isin(vt.index)].copy()
        un = pd.read_csv(ps / "variant_gene_scores_unscored.tsv.gz", sep="\t", dtype=str, keep_default_na=False)
        un = un[un.cs_uid.isin(set(rel_cs.cs_uid))]
        scored, unscored = set(x.variant_hg38), set(un.variant_hg38)
        neither, both = set(vt.index) - scored - unscored, scored & unscored
        if neither or both:
            raise SystemExit(f"credible-set variants in neither score file: {len(neither)} (e.g. {sorted(neither)[:3]}); in both: {len(both)} (e.g. {sorted(both)[:3]})")
        cov = "; ".join(f"Tier {t}: {len(set(g.variant_hg38_norm) & scored):,} of {g.variant_hg38_norm.nunique():,} credible-set variants scored"
                        for t, g in rel_cs.groupby("tier"))
        x["tiers"] = x.variant_hg38.map(vt)
        x = stack([x], D["cislink_cs"])
        un = stack([un.sort_values(["variant_hg38", "cs_uid"])], D["cislink_unscored"])
        write_tsv(un, self.root / "cislink_credible_sets/variant_gene_scores_unscored.tsv.gz")
        self.add("cislink_credible_sets/variant_gene_scores_unscored.tsv.gz", "CisLink",
                 "Credible-set variants without CisLink scores and the reason (" + ", ".join(f"{r}: {n:,}" for r, n in un.reason.value_counts().items())
                 + " variant-set rows); with variant_gene_scores.tsv.gz it covers every credible-set variant", "TSV (gzip)", "A35 (addendum 15)", D["cislink_unscored"],
                 inputs=[ps / "variant_gene_scores_unscored.tsv.gz"])
        note = ("Together with variant_gene_scores_unscored.tsv.gz, every credible-set variant of the release. " + cov
                + ". allele_resolved = False marks the candidate alleles of PICS leads whose allele the GWAS Catalog does not resolve.")
        rel = "cislink_credible_sets/variant_gene_scores.tsv.gz"
        write_tsv(x, self.root / rel)
        self.add(rel, "CisLink", "CisLink-Base and CisLink-Extended scores of every credible-set variant (both tiers) for every protein-coding "
                 f"gene within 1 Mb, in the five cell types. {OSTEOCYTE_NOTE}", "TSV (gzip)", "A8, A35 (CisLink v1.5.0)", D["cislink_cs"], note=note,
                 inputs=[ps / "variant_gene_scores.tsv.gz"])

    # -- Hi-C layers ------------------------------------------------------------------------------------------
    def hic_tables(self):
        d = self.data
        for c in CELLS:
            h = HIC[c]
            note = OSTEOCYTE_NOTE if c == "Osteocyte" else None
            for kind, src, desc, dic in [
                ("loops", d / f"hic_loops/full/{h}/merged_loops.bedpe", f"HiCCUPS loops (5 and 10 kb, SCALE), full sequencing depth, {c}", "loops"),
                ("loops_depth_matched", d / f"hic_loops/matched/{h}/merged_loops.bedpe", f"HiCCUPS loops at the depth of the osteoblast map (841 million contacts), {c}", "loops"),
            ]:
                x = pd.read_csv(src, sep="\t", comment="#", header=None)
                cols = ["chr1", "x1", "x2", "chr2", "y1", "y2", "name", "score", "strand1", "strand2", "color", "observed", "expectedBL", "expectedDonut", "expectedH", "expectedV", "fdrBL", "fdrDonut", "fdrH", "fdrV", "numCollapsed", "centroid1", "centroid2", "radius"]
                x.columns = cols[: x.shape[1]]
                for k in ("chr1", "chr2"):
                    x[k] = "chr" + x[k].astype(str)
                rel = f"loops/{c}.{kind}.bedpe"
                write_tsv(x, self.root / rel)
                self.add(rel, "Loops", desc, "BEDPE with header", "A2", D["loops"], source=src, note="; ".join(filter(None, [COORD_BED, note])))
            el_src = d / f"phenotype_search/cislink/{ELEMENT_SET[c]}.features.tsv.candidates.bed"
            el = pd.read_csv(el_src, sep="\t", header=None, names=["chr", "start", "end", "signal"]).drop_duplicates()
            rel = f"elements/{c}.candidate_elements.bed"
            (self.root / rel).parent.mkdir(parents=True, exist_ok=True)
            el.sort_values(["chr", "start"]).to_csv(self.root / rel, sep="\t", index=False, header=False)
            self.add(rel, "Candidate elements", f"Candidate regulatory elements (open chromatin) used by CisLink and the Hi-C layer, {c}", "BED (no header)", "CisLink input", D["elements"], note="; ".join(filter(None, [COORD_BED, note])), inputs=[el_src])
            for kind, desc, dic in [("element_gene", f"Element-gene pairs: promoter, proximal and distal (significant Hi-C interaction) classes, {c}", "element_gene"),
                                    ("promoter_contacts", f"Significant promoter contacts at 5-kb resolution, including bins without a candidate element, {c}", "promoter_contacts")]:
                src = d / f"hic_interactions/export_v2/{h}.{kind}.tsv.gz"
                rel = f"interactions/{c}.{kind}.tsv.gz"
                (self.root / rel).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(src, self.root / rel)
                self.add(rel, "Cis-regulatory interactions", desc, "TSV (gzip)", "A29 (second version: promoter at every transcript TSS)", D[dic], source=src, note="; ".join(filter(None, ["GRCh38; element and bin starts 0-based, end exclusive; TSS positions 1-based", note])))
            eg = pd.read_csv(d / f"hic_interactions/export_v2/{h}.element_gene.tsv.gz", sep="\t", low_memory=False)
            eg = eg[eg["class"] == "distal"].copy()
            conf = (eg.q < 0.01) & eg.loop.astype(str).isin(["True", "true", "1"])
            b = pd.DataFrame({"chrom1": eg.chr, "start1": eg.el_start, "end1": eg.el_end, "chrom2": eg.chr,
                              "start2": eg.tss_contact.fillna(eg.tss).astype(int) - 1, "end2": eg.tss_contact.fillna(eg.tss).astype(int),
                              "name": eg.gene, "score": eg.hic_ratio, "strand1": ".", "strand2": ".", "q": eg.q,
                              "confidence": conf.map({True: "high", False: "standard"})})
            rel = f"interactions/{c}.interactions.bedpe.gz"
            write_tsv(b.sort_values(["chrom1", "start1"]), self.root / rel)
            self.add(rel, "Cis-regulatory interactions", f"Distal element-promoter interactions as BEDPE for genome browsers (anchor 2 = TSS in contact), {c}", "BEDPE with header (gzip)", "A29", D["interactions_bedpe"], note=COORD_BED,
                     inputs=[d / f"hic_interactions/export_v2/{h}.element_gene.tsv.gz"])
        src = d / "hic_loops/a3/union_classified.tsv"
        shutil.copyfile(src, self.root / "loops/union_loops_classified.tsv")
        self.add("loops/union_loops_classified.tsv", "Loops", "Union of the loops of the five cell types with per-cell calls, enrichment and the sharing class", "TSV", "A3", D["union_loops"], source=src, note="chromosomes without chr prefix; " + COORD_BED)

    # -- CisLink on candidate elements (A31) and expression --------------------------------------------------
    def element_scores(self):
        d = self.data
        src = d / "element_cislink/element_gene_scores.columns.tsv"
        for c in CELLS:
            note = OSTEOCYTE_NOTE if c == "Osteocyte" else None
            for name, desc, dic, srcp in [
                ("element_gene_scores", f"CisLink-Extended and CisLink-Base scores of every candidate element for every gene within 1 Mb, {c}", "element_gene_scores", d / f"element_cislink/{c}.element_gene_scores.tsv.gz"),
                ("predicted_links", f"Element-gene pairs without a listed Hi-C pair and with CisLink-Extended in the top 5% of the cell type; top2 marks those the website shows, {c}", "predicted_links", d / f"element_cislink/site/{c}.predicted_links.tsv.gz"),
            ]:
                rel = f"cislink_elements/{c}.{name}.tsv.gz"
                (self.root / rel).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(srcp, self.root / rel)
                self.add(rel, "CisLink", desc, "TSV (gzip)", "A31 (CisLink v1.5.0, element centre)", D[dic], source=srcp, note="; ".join(filter(None, [COORD_BED, note])))
        j = json.loads((d / "site_tracks/gene_expression_tpm.json").read_text())
        cells = j["cells"]
        rows = []
        cols = list(zip(*j["genes"].values()))
        sorted_cols = [sorted(v for v in col if v is not None) for col in cols]
        import bisect
        for gene, vals in j["genes"].items():
            r = {"gene": gene}
            for i, cell in enumerate(cells):
                r[f"tpm_{cell}"] = vals[i]
            for i, cell in enumerate(cells):
                v = vals[i]
                r[f"percentile_{cell}"] = None if v is None else round(100 * bisect.bisect_right(sorted_cols[i], v) / len(sorted_cols[i]))
            rows.append(r)
        x = pd.DataFrame(rows)
        for cell in cells:
            x[f"percentile_{cell}"] = x[f"percentile_{cell}"].astype("Int64")
        write_tsv(x, self.root / "expression/gene_expression.tsv")
        self.add("expression/gene_expression.tsv", "Expression", "TPM and within-cell percentile of each protein-coding gene in the five cell types", "TSV", "website expression table (CisLink RNA-seq inputs)", D["expression"],
                 inputs=[d / "site_tracks/gene_expression_tpm.json"])

    # -- large files: listed, copied at release --------------------------------------------------------------
    def large(self, server_tracks=None, copy=False):
        d = self.data
        jobs = []
        va = d / "variant_annotation/norm/out"
        for c in CHROMS:
            for suffix, fmt in [(".tsv.gz", "TSV (bgzip)"), (".tsv.gz.tbi", "tabix index")]:
                jobs.append(("variant_annotation/chr%s%s" % (c, suffix), va / f"chr{c}{suffix}", "Variant annotation",
                             f"Annotation of dbSNP 157 variants on chromosome {c}" + (" (tabix index)" if suffix.endswith("tbi") else ""),
                             fmt, "A22 (fourth amendment: normalised before annotation)", "variant_annotation", COORD_1))
        ex = d / "variant_annotation/norm/excluded"
        for c in CHROMS:
            for kind in ["other_sequences.tsv.gz", "ambiguous.tsv.gz", "ref_mismatch_ids.txt.gz"]:
                p = ex / f"chr{c}.{kind}"
                if p.exists():
                    jobs.append((f"variant_annotation/excluded/chr{c}.{kind}", p, "Variant annotation", f"dbSNP rows left out of the annotation ({kind.split('.')[0]}), chromosome {c}", "TSV (gzip)", "A22", "excluded", COORD_1))
        st = d / "site_tracks"
        for cell in ["Myoblast", "Myotube", "Osteocyte"]:
            for p in sorted((st / cell).glob("*")):
                if p.suffix.lower() in (".bigwig", ".bed", ".bb") and p.is_file():
                    jobs.append((f"tracks/{cell}/{p.name}", p, "Signal tracks", f"{cell} track {p.name}, {track_kind(cell, p.name)}", "bigWig" if p.suffix.lower() == ".bigwig" else "BED", "website tracks", None, "GRCh38"))
        for key, (path, acc, src, label) in DATA_TRACKS.items():
            cell, name = key.split("/")
            jobs.append((f"tracks/{key}", d.parent.parent / path, "Signal tracks", f"{cell} track {name}, {label}", "bigWig",
                         "website tracks (CisLink-Extended input)", None, "GRCh38"))
        oc = d / "osteocyte_imputation/oc_predict/browser"
        for p in sorted(oc.glob("human_osteocyte_*")):
            if ".ens075." in p.name:
                continue  # A5: ens075 not released
            jobs.append((f"tracks/osteocyte_lineage_all_marks/{p.name}", p, "Osteocyte-lineage tracks", f"Osteocyte-lineage chromatin track {p.name}, {track_kind('Osteocyte', p.name)}", "bigWig / bigBed", "A5, A6 (ChromImpute; observed tracks from ENCODE H9-derived osteocyte-lineage cells)", None, "GRCh38"))
        for e in jobs:
            rel, src = e[0], e[1]
            dst = self.root / rel
            if copy:
                dst.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(src, dst)
        with ProcessPoolExecutor(self.workers) as exe:
            sums = list(exe.map(md5, [str(e[1]) for e in jobs]))
        # a website track that is byte-identical to an osteocyte-lineage file says so
        lineage = {s: rel for (rel, *_), s in zip(jobs, sums) if rel.startswith("tracks/osteocyte_lineage_all_marks/")}
        jobs = [(rel, src, cat, desc + (f"; identical to {lineage[s]}" if not rel.startswith("tracks/osteocyte_lineage") and s in lineage else ""), *rest)
                for (rel, src, cat, desc, *rest), s in zip(jobs, sums)]
        for (rel, src, cat, desc, fmt, ana, dic, coord), s in zip(jobs, sums):
            self.add(rel, cat, desc, fmt, ana, D.get(dic, {}) if dic else {}, status="included" if copy else "listed", source=src,
                     date=dt.date.fromtimestamp(src.stat().st_mtime).isoformat(), size=src.stat().st_size, md5sum=s,
                     note="; ".join(filter(None, [coord, OSTEOCYTE_NOTE if "Osteocyte" in rel or "osteocyte" in rel else None])))
        # tracks of hMSC and osteoblasts exist only on the website server
        if server_tracks:
            t = pd.read_csv(server_tracks, sep="\t", header=None, names=["size", "path", "md5"])
            for size, path, s in zip(t["size"], t["path"], t["md5"]):
                if not path.startswith("bigwig/hMSC/") and not path.startswith("bigwig/Osteoblast/"):
                    continue
                name = path.split("/", 1)[1]
                if name in EXCLUDED_TRACKS or name in REPLACED_TRACKS:
                    continue
                cell = name.split("/")[0]
                self.add(f"tracks/{name}", "Signal tracks", f"{cell} track {name.split('/', 1)[1]}, {track_kind(cell, name.split('/', 1)[1])} (copied from the website server at release)", "bigWig / BED", "website tracks", {}, status="listed",
                         source=f"msk-backend:frontend/public/igv/{path}", size=int(size), md5sum=s if isinstance(s, str) and len(s) == 32 else None,
                         note="GRCh38")
        self.hic_maps()

    def hic_maps(self):
        # Hi-C maps: release decided together with the GEO submission; <data> is ifar/MSK_browser/data
        hic_root = self.data.parent.parent / "Hi-C"
        for c in CELLS:
            h = HIC[c]
            p = hic_root / ("OC/cultOC_v2/cultOC.cis.q30.dedup.v2.hic" if h == "cultOC" else "hMSC/hMSC.cis.q30.dedup.v2.hic" if h == "hMSC" else f"v2/{h}.cis.q30.dedup.v2.hic")
            self.add(f"hic/{c}.hic", "Hi-C maps", f"Hi-C contact map (.hic, SCALE), {c}", ".hic", "Hi-C v2", {}, status="pending", source=p,
                     size=p.stat().st_size if p.exists() else None, note="release decided together with the GEO submission and donor consent")

    # -- documentation, MD5SUMS, manifest --------------------------------------------------------------------
    def docs(self, copy_manifest_to=None):
        r = self.root
        today = RELEASE_DATE
        # the model card of the imputed osteocyte-lineage tracks (MODEL_CARD.md of the manuscript repository, as merged
        # there), next to the tracks it describes
        if self.model_card:
            rel = "tracks/osteocyte_lineage_all_marks/MODEL_CARD.md"
            (r / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(self.model_card, r / rel)
            self.add(rel, "Osteocyte-lineage tracks", "Model card of the imputed osteocyte-lineage tracks: data, method, "
                     "validation, limitations and intended use", "Markdown", "A6 (model card)", {}, date=self.model_card_date)
            # documentation, so available before publication: the website serves a copy from /downloads/
            served = Path(__file__).resolve().parents[2] / "frontend/public/downloads" / MODEL_CARD_SERVED
            shutil.copyfile(self.model_card, served)
            self.entries[rel].update(available_now=True, url=f"/downloads/{MODEL_CARD_SERVED}")
            self.entries_file.write_text(json.dumps(self.entries, indent=1))
        (r / "LICENSE").write_text(LICENSE_TEXT.format(version=self.version))
        (r / "CHANGELOG.md").write_text("\n".join([
            "# Changelog", "", f"## v{self.version} ({today}, draft)", "",
            "First release, accompanying the atlas paper (in preparation). The release date will be set at publication.", "",
            "Changes to the draft listed on the website before this release:", "",
            "- Phenotype tables (phenotypes/) hold both tiers: the Tier 1 phenotypes, fracture and grip strength, and the Tier 2 "
            "GWAS Catalog traits; every credible set carries its fine-mapping method, confidence level, flags and purity.",
            "- cislink_credible_sets/: one file for both tiers (variant_gene_scores.tsv.gz, with the osteoblast-marks score for "
            "osteocyte-lineage cells) replaces the five per-cell files.",
            "- Values in the phenotype tables are written exactly as the exports hold them; earlier drafts rounded numbers to "
            "6 significant figures.",
            "- Columns retired with the purity rule (capped, capped_gt1000) and duplicates of the fm_* fields (method, ld_source) "
            "are not released.",
            "- Myoblast and myotube expression inputs are poly(A) RNA-seq, as in the CisLink paper: myoblast ENCODE ENCSR000COY "
            "(mean TPM of biological replicates 1 and 2), myotube GEO GSE230047 (mean TPM of nine control libraries); earlier "
            "drafts used ENCODE total RNA-seq (ENCSR444WHQ, ENCSR828TEI). The CisLink scores and gene rankings in these two "
            "cell types, the CisLink scores of credible-set variants and of candidate elements, and the expression table were "
            "recomputed.",
            "- Descriptions call ChromImpute tracks and the chromatin states made from them imputed (earlier drafts: "
            "predicted), and tracks of measured data observed, as on the website; file names and file contents are unchanged.",
            "- phenotypes/: default_cell is myotube for every muscle phenotype (categories Muscle mass and strength and Muscle; "
            "before, only Ap-LM and GripR), so the eight Tier 2 muscle phenotypes open in myotubes on the website like the other two.",
            "- phenotypes/: tier_note of the Tier 2 GWAS Catalog phenotypes follows the fine-mapping methods of their credible sets "
            "(all SuSiE; SuSiE for s of n sets with the others approximate; or approximate only); before, every phenotype with "
            "at least one SuSiE set read \"Fine-mapped credible sets (SuSiE) with approximate sets where noted\".", ""]))
        own = (LICENCE, "MSK 3D Epigenome Atlas (paper in preparation)")
        T = {k: v["terms"] for k, v in THIRD_PARTY.items()}
        src = pd.DataFrame([
            ("Hi-C", "hMSC, osteoblasts (day 13), cultured osteocyte-lineage cells, myoblasts, myotubes", "this study / CisLink paper", "GEO accession to be completed", *own),
            ("ATAC-seq", "hMSC (day 1), osteoblasts (day 15), myoblasts, myotubes", "this study / CisLink paper", "GEO accession to be completed", *own),
            ("snATAC-seq (pseudo-bulk)", "osteocyte-lineage cells", "ENCODE", "ENCSR146VJA (fragments ENCFF723UHM); pseudo-bulk made by this study", T["encode"], "ENCODE Project Consortium; ENCODE portal"),
            ("Histone marks and DNase-seq", "osteocyte-lineage cells (H9-derived)", "ENCODE", "observed_md5.txt in the tracks folder", T["encode"], "ENCODE Project Consortium; ENCODE portal"),
            ("Histone marks and DNase-seq", "osteoblasts; myoblasts, myotubes (histone marks)", "ENCODE", "osteoblasts: ENCFF300IKA, ENCFF048BRN, ENCFF103BYE, ENCFF327MED; myoblasts, myotubes: site_tracks/make_tracks.sh", T["encode"], "ENCODE Project Consortium; ENCODE portal"),
            ("Histone marks and DNase-seq", "hMSC (H1-derived mesenchymal stem cells)", "Roadmap Epigenomics, via the ENCODE portal", "ENCFF387STL, ENCFF223NOV, ENCFF648BRC, ENCFF611FKW, ENCFF757SDY", T["roadmap"], "Roadmap Epigenomics Consortium (2015)"),
            ("Imputed chromatin marks", "osteocyte-lineage cells", "this study (ChromImpute)", "A5, A6", *own),
            ("Chromatin states", "hMSC E026, osteoblasts E129, myoblasts E120, myotubes E121", "Roadmap Epigenomics", "Roadmap", T["roadmap"], "Roadmap Epigenomics Consortium (2015)"),
            ("RNA-seq", "five cell types", "this study; ENCODE; GSE230047", "CisLink inputs; myoblast poly(A) ENCSR000COY (mean of biological replicates 1 and 2); myotube GSE230047 (mean of nine poly(A) control libraries)", "own data: CC BY 4.0; ENCODE: " + T["encode"], "MSK 3D Epigenome Atlas; ENCODE Project Consortium; GEO GSE230047"),
            ("GWAS summary statistics", "phenotypes; see phenotypes/phenotypes.tsv (locus_plot_sumstats, finemapping)", "NHGRI-EBI GWAS Catalog; Million Veteran Program (Dryad doi:10.5061/dryad.zgmsbcck4)", "original publications", T["gwas"], "the original publication of each study"),
            ("Fine-mapping (eBMD)", "UK Biobank fine-mapping release 1.1", "Ulirsch, Kanai, Finucane et al.; Kanai et al. 2021; Weissbrod et al. 2020", "https://www.finucanelab.org/data", EBMD["terms"], "Ulirsch, Kanai, Finucane et al., UK Biobank fine-mapping release 1.1"),
            ("UK Biobank", "GWAS and LD reference of the fine-mapped phenotypes", "UK Biobank Resource; Pan-UK Biobank", "UK Biobank application (number to be completed)", T["ukb"], "This research has been conducted using the UK Biobank Resource under application number (to be completed); Pan-UK Biobank (CC BY 4.0)"),
            ("Phenotype list", "musculoskeletal phenotypes", "Musculoskeletal Knowledge Portal", "mskkp.org", "used for selection only; no data redistributed", "Musculoskeletal Knowledge Portal"),
            ("Variants", "dbSNP build 157", "NCBI", "dbSNP", T["dbsnp"], "NCBI dbSNP build 157"),
            ("Allele frequencies", "1000 Genomes; gnomAD v3.1", "IGSR; gnomAD", "", "1000 Genomes: " + T["1000g"] + "; gnomAD: " + T["gnomad"], "1000 Genomes Project Consortium; gnomAD (Karczewski et al. 2020)"),
            ("Gene annotation", "GENCODE v29 protein-coding", "GENCODE", "", "GENCODE's terms of use", "GENCODE (Frankish et al.)"),
        ], columns=["data", "samples", "source", "accession_or_reference", "licence_or_terms", "attribution"])
        # Tier 2: one row per GWAS Catalog study, and the fine-mapping and LD resources of Tier 2
        phen = r / "phenotypes/phenotypes.tsv"
        if phen.exists():
            p2 = pd.read_csv(phen, sep="\t", dtype=str, keep_default_na=False)
            p2 = p2[(p2.tier == "2") & (p2.gwas_study != "")]
            studies = p2.groupby("gwas_study").name.agg(lambda n: "; ".join(sorted(n)))
            src = pd.concat([src, pd.DataFrame(
                [("GWAS summary statistics or lead variants (Tier 2)", names, "NHGRI-EBI GWAS Catalog", gcst, T["gwas"],
                  f"the original publication of {gcst} (GWAS Catalog)") for gcst, names in studies.items()]
                + [("Fine-mapping (Tier 2, Million Veteran Program)", "cross-population PheCode analyses", "Verma et al. 2024, Data S1 on Dryad",
                    "doi:10.5061/dryad.zgmsbcck4 (version 4)", "CC0 1.0", "Verma et al. (2024) Science"),
                   ("LD reference (Tier 2 SuSiE, African and Central/South Asian studies; purity)", "Pan-UK Biobank LD matrices", "Pan-UK Biobank",
                    "Registry of Open Data on AWS (pan-ukb-us-east-1)", "CC BY 4.0; usage may be restricted by UK Biobank", "Pan-UK Biobank; Karczewski et al. 2025"),
                   ("LD reference (Tier 2 PICS)", "1000 Genomes Project, GRCh38 sites", "IGSR", "release 20170504", T["1000g"], "1000 Genomes Project Consortium (2015)"),
                   ("Fine-mapping design (Tier 2)", "method rules and credible-set quality control", "Open Targets (gentropy)", "Ghoussaini et al. 2021; Mountjoy et al. 2021",
                    "methods only; no Open Targets data redistributed", "Open Targets")],
                columns=src.columns)], ignore_index=True)
        src.to_csv(r / "sources.tsv", sep="\t", index=False)
        cats = {}
        for e in self.entries.values():
            cats.setdefault(e["category"], []).append(e)
        lines = [f"# MSK 3D Epigenome Atlas — data release v{self.version}", "",
                 "Website: https://3dgenome.hsl.harvard.edu. Licence: CC BY 4.0 for the atlas's own outputs; third-party data remain under their original terms (LICENSE; per file, `licence` and `third_party` in manifest.json; sources and attributions in sources.tsv). Genome build: GRCh38.",
                 "BED-like files use 0-based starts and exclusive ends; other positions are 1-based (each file's entry in manifest.json states its convention).",
                 "Cell types: hMSC, Osteoblast, Osteocyte (osteocyte-lineage cells: immature, SOST-negative), Myoblast, Myotube.",
                 "Imputed data (ChromImpute) are labelled imputed in descriptions; the file names of this study's imputed tracks say predicted (for example .predicted.ChromImpute.hg38.bigWig), Roadmap's say imputed.", "",
                 "Phenotypes come in two tiers that differ in how their credible sets were obtained. Tier 1: MSK-KP phenotypes with a "
                 "UK Biobank GWAS whose heritability is enriched in the regulatory elements of at least one atlas cell type, fine-mapped "
                 "with SuSiE and UK Biobank LD. Tier 2: all other musculoskeletal phenotypes (fracture and grip strength, fine-mapped like "
                 "Tier 1, and GWAS Catalog traits, one study per trait, fine-mapped with SuSiE, the Million Veteran Program's published "
                 "SuSiE, ABF or PICS). Every credible set states its method (fm_method, fm_confidence, fm_flags) and purity; Tier 2 "
                 "credible sets are approximate and meant for exploration. Everything after fine-mapping is the same for both tiers.", "",
                 "Files: MD5SUMS (check with `md5sum -c MD5SUMS`), files.txt (relative paths, for `wget -i`), manifest.json (all metadata, data dictionaries), sources.tsv (data sources), CHANGELOG.md.", "",
                 "Cite the atlas paper (in preparation; until it is published, the website https://3dgenome.hsl.harvard.edu) and the sources in sources.tsv; for credible sets, the fine-mapping sources in phenotypes/phenotypes.tsv.", ""]
        lines += render_readme_sources()
        for cat, es in cats.items():
            lines += [f"## {cat}", "", "| File | Status | Size | Description |", "|---|---|---|---|"]
            for e in sorted(es, key=lambda e: e["path"]):
                size = "" if e.get("size") is None else f"{e['size'] / 1e6:,.1f} MB"
                lines.append(f"| `{e['path']}` | {e['status']} | {size} | {e['description']} |")
            lines.append("")
        lines += ["## Data dictionaries", ""]
        done = set()
        for e in self.entries.values():
            key = json.dumps(e["dictionary"], sort_keys=True)
            if not e["dictionary"] or key in done:
                continue
            done.add(key)
            lines += [f"### {e['category']}: {e['path'].split('/')[-1].split('.')[1] if '.' in e['path'].split('/')[-1] else e['path']}", "", "| Column | Type | Description |", "|---|---|---|"]
            for col, (t, desc) in e["dictionary"].items():
                lines.append(f"| `{col}` | {t} | {desc} |")
            lines.append("")
        (r / "README.md").write_text("\n".join(lines))
        # no editorial marker in the public documentation
        for f in ["README.md", "LICENSE", "CHANGELOG.md", "sources.tsv"]:
            left = PLACEHOLDER.findall((r / f).read_text())
            if left:
                raise SystemExit(f"{f}: editorial markers left: {left}")
        grch38_gate(r, self.entries)
        for f in ["README.md", "LICENSE", "CHANGELOG.md", "sources.tsv"]:
            self.add(f, "Documentation", {"README.md": "Overview, file list and data dictionaries", "LICENSE": LICENCE_SUMMARY, "CHANGELOG.md": "Changes between releases", "sources.tsv": "Data sources, accessions, licences or terms, and attribution"}[f], "text", "release", {}, date=RELEASE_DATE)
        inc = [e for e in self.entries.values() if e["status"] in ("included", "listed") and e.get("md5")]
        (r / "MD5SUMS").write_text("".join(f"{e['md5']}  {e['path']}\n" for e in sorted(inc, key=lambda e: e["path"])))
        (r / "files.txt").write_text("".join(f"{e['path']}\n" for e in sorted(inc, key=lambda e: e["path"])) + "MD5SUMS\n")
        manifest = dict(release=f"atlas_v{self.version}", version=self.version, generated=today, licence=LICENCE_SUMMARY, genome="GRCh38",
                        base_path=f"public/downloads/atlas_v{self.version}",
                        totals={s: dict(files=sum(1 for e in self.entries.values() if e["status"] == s),
                                        bytes=sum(e.get("size") or 0 for e in self.entries.values() if e["status"] == s)) for s in ("included", "listed", "pending")},
                        files=sorted(self.entries.values(), key=lambda e: (e["category"], e["path"])))
        (r / "manifest.json").write_text(json.dumps(manifest, indent=1))
        if copy_manifest_to:
            Path(copy_manifest_to).parent.mkdir(parents=True, exist_ok=True)
            lite = dict(manifest, files=[{k: v for k, v in e.items() if k not in ("dictionary", "source")} | {"columns": list(e["dictionary"])} for e in manifest["files"]])
            Path(copy_manifest_to).write_text(json.dumps(lite, indent=1))


# GRCh38 only (user rule 2026-12-18): the release has one genome build. Before MD5SUMS and manifest.json are written,
# every text file of the release (TSV, TSV.gz, BED, JSON, Markdown) and every entry's description and dictionary are
# scanned: no GRCh37/hg19/b37 mention, no column of another build (pos19, lead_pos19, *_hg19, *_b37, cs_id), and every
# cs_uid is <phenotype>|<locus_id>|<n>. Any hit stops the build, so no manifest describes such a release.
_OTHER_BUILD = re.compile(r"GRCh37|\bhg19\b|\bb37\b|_hg19\b|\bpos19\b|lead_pos19|\bcs_id\b", re.I)
_CS_UID = re.compile(r"^[^|\t]+\|[^|\t]+_L\d{4}\|\d+$")


def grch38_gate(root, entries):
    hits = []
    for e in entries.values():
        text = json.dumps({k: e.get(k) for k in ("description", "dictionary", "source", "note")})
        if _OTHER_BUILD.search(text):
            hits.append(f"{e['path']}: description or dictionary: {_OTHER_BUILD.search(text).group(0)}")
    for f in sorted(Path(root).rglob("*")):
        if not f.is_file() or f.name in ("MD5SUMS", "files.txt", "manifest.json") or not re.search(r"\.(tsv|tsv\.gz|bed|bedpe|json|md|txt)$", f.name):
            continue
        opener = gzip.open if f.name.endswith(".gz") else open
        with opener(f, "rt") as fh:
            header = None
            for i, line in enumerate(fh):
                m = _OTHER_BUILD.search(line)
                if m:
                    hits.append(f"{f.relative_to(root)}:{i + 1}: {m.group(0)}")
                    break
                if f.name.endswith((".tsv", ".tsv.gz")):
                    cols = line.rstrip("\n").split("\t")
                    if header is None:
                        header = cols
                        ci = header.index("cs_uid") if "cs_uid" in header else None
                    elif ci is not None and ci < len(cols) and cols[ci] and not _CS_UID.match(cols[ci]):
                        hits.append(f"{f.relative_to(root)}:{i + 1}: cs_uid {cols[ci]}")
                        break
    if hits:
        raise SystemExit("release not written: content of another genome build or old credible-set IDs\n  " + "\n  ".join(hits[:40]))
    print("GRCh38 check of the release: no other build, every cs_uid build-independent")


def _score_part(job):
    cell, prefix, path, variants = job
    keep = set(variants)
    out = []
    for chunk in pd.read_csv(path, sep="\t", usecols=["SNPID", "gene", "distance", "CisLink-Base", "CisLink-Extended"], chunksize=2_000_000):
        chunk = chunk[chunk.SNPID.isin(keep)]
        if len(chunk):
            out.append(chunk.groupby(["SNPID", "gene"], as_index=False).agg(distance=("distance", lambda x: x.abs().min()),
                                                                          cislink_base=("CisLink-Base", "max"), cislink_extended=("CisLink-Extended", "max")))
    x = pd.concat(out).rename(columns={"SNPID": "variant_finemap"})
    return cell, x


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--version", default="1.0")
    ap.add_argument("--stages", default="all")
    ap.add_argument("--server-tracks")
    ap.add_argument("--copy-large", action="store_true")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--manifest-copy")
    ap.add_argument("--model-card", help="MODEL_CARD.md of the imputed osteocyte-lineage tracks (docs stage)")
    ap.add_argument("--model-card-date", help="date of that version of the card (YYYY-MM-DD; its last commit on the manuscript main)")
    a = ap.parse_args()
    r = Release(a)
    st = set(a.stages.split(",")) if a.stages != "all" else {"tables", "cislink_cs", "large", "docs"}
    if "tables" in st:
        r.phenotype_tables(); r.hic_tables(); r.element_scores()
    if "cislink_cs" in st:
        r.cislink_cs()
    if "large" in st:
        r.large(a.server_tracks, a.copy_large)
    if "hic" in st:
        r.hic_maps()
    if "docs" in st:
        r.docs(a.manifest_copy)
    print(json.dumps({s: sum(1 for e in r.entries.values() if e["status"] == s) for s in ("included", "listed", "pending")}))


if __name__ == "__main__":
    main()
