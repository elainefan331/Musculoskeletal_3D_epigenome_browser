#!/usr/bin/env python3
"""Write backend/data/gencode_v29_genes.json: every protein-coding (and polymorphic pseudo-) gene of GENCODE v29 (the gene set of CisLink and of
the atlas tables) as {name: {ID, Chr, Start, End, Strand}} (1-based, Ensembl ID without version). The gene route uses
it for atlas genes whose v29 name is not in the site's gene table (renamed since, or not in that table).

usage: build_gencode_v29_genes.py <gencode.v29.annotation.gtf> [output]
"""
import json
import re
import sys
from pathlib import Path

OUT = Path(sys.argv[2] if len(sys.argv) > 2 else Path(__file__).resolve().parents[2] / "backend/data/gencode_v29_genes.json")
genes = {}
for line in open(sys.argv[1]):
    f = line.split("\t")
    if len(f) < 9 or f[2] != "gene" or not re.search('gene_type "(protein_coding|polymorphic_pseudogene)"', f[8]):
        continue
    name = re.search('gene_name "([^"]+)"', f[8]).group(1)
    chrom = f[0].removeprefix("chr")
    genes.setdefault(name, {"ID": re.search('gene_id "([^".]+)', f[8]).group(1), "Chr": int(chrom) if chrom.isdigit() else chrom,
                            "Start": int(f[3]), "End": int(f[4]), "Strand": f[6]})
OUT.write_text(json.dumps(dict(sorted(genes.items())), separators=(",", ":")))
print(f"wrote {OUT} ({len(genes)} genes)")
