#!/usr/bin/env python3
"""GRCh38-only check of served files (user rule 2026-12-18). Walks the given served folders (the IGV and downloads
folders of the website) and fails on: a file name mentioning hg19/GRCh37/b37; a bigWig/bigBed whose chromosome sizes
(from its own header) are not GRCh38's; a BED/bedpe/GTF line ending beyond a GRCh38 chromosome; a text file mentioning
GRCh37/hg19. Read only; pure Python, so it runs on the servers as is.

usage: check_served_files.py <folder> [<folder> ...]
"""
import gzip
import re
import struct
import sys
from pathlib import Path

HG38 = {"chr1": 248956422, "chr2": 242193529, "chr3": 198295559, "chr4": 190214555, "chr5": 181538259, "chr6": 170805979,
        "chr7": 159345973, "chr8": 145138636, "chr9": 138394717, "chr10": 133797422, "chr11": 135086622, "chr12": 133275309,
        "chr13": 114364328, "chr14": 107043718, "chr15": 101991189, "chr16": 90338345, "chr17": 83257441, "chr18": 80373285,
        "chr19": 58617616, "chr20": 64444167, "chr21": 46709983, "chr22": 50818468, "chrX": 156040895, "chrY": 57227415, "chrM": 16569}
NAME = re.compile(r"hg19|grch37|\bb37\b", re.I)
TEXT = re.compile(r"GRCh37|\bhg19\b")
BBI_MAGIC = {0x888FFC26: "bigWig", 0x8789F2EB: "bigBed"}


def chrom_sizes(path):
    """chromosome name -> size from a bigWig/bigBed header (the chromosome B+ tree)"""
    with open(path, "rb") as f:
        head = f.read(64)
        magic = struct.unpack("<I", head[:4])[0]
        if magic not in BBI_MAGIC:
            return None
        tree = struct.unpack("<Q", head[8:16])[0]
        f.seek(tree)
        _, block, key, val, items, _ = struct.unpack("<IIIIQQ", f.read(32))
        sizes = {}

        def node(off):
            f.seek(off)
            leaf, _, count = struct.unpack("<BBH", f.read(4))
            for _ in range(count):
                k = f.read(key).rstrip(b"\0").decode()
                if leaf:
                    _, size = struct.unpack("<II", f.read(8))
                    sizes[k] = size
                else:
                    child = struct.unpack("<Q", f.read(8))[0]
                    here = f.tell()
                    node(child)
                    f.seek(here)
        node(tree + 32)
        return sizes


def norm(c):
    c = c if c.startswith("chr") else "chr" + c
    return "chrM" if c == "chrMT" else c


def main():
    hits, n = [], 0
    for root in sys.argv[1:]:
        for p in sorted(Path(root).rglob("*")):
            if not p.is_file():
                continue
            n += 1
            rel = f"{root}/{p.relative_to(root)}"
            if NAME.search(p.name):
                hits.append(f"{rel}: file name")
            low = p.name.lower()
            try:
                if low.endswith((".bw", ".bigwig", ".bb", ".bigbed")):
                    sizes = chrom_sizes(p)
                    if sizes is None:
                        hits.append(f"{rel}: not a bigWig/bigBed")
                        continue
                    main_chr = {norm(c): s for c, s in sizes.items() if norm(c) in HG38}
                    bad = {c: s for c, s in main_chr.items() if s != HG38[c]}
                    if bad or not main_chr:
                        hits.append(f"{rel}: chromosome sizes not GRCh38 {dict(list(bad.items())[:3])}")
                elif re.search(r"\.(bed|bedpe|gtf|bed\.gz|gtf\.gz|bedpe\.gz)$", low):
                    opener = gzip.open if low.endswith(".gz") else open
                    with opener(p, "rt", errors="replace") as fh:
                        for line in fh:
                            if line.startswith(("#", "track", "browser")):
                                continue
                            f = line.split("\t")
                            if len(f) < 3:
                                continue
                            c = norm(f[0])
                            ends = [f[2]] if not low.startswith("gencode") and not ".gtf" in low else [f[4]] if len(f) > 4 else []
                            if ".bedpe" in low and len(f) > 5:
                                ends.append(f[5])
                            for e in ends:
                                if c in HG38 and e.isdigit() and int(e) > HG38[c]:
                                    hits.append(f"{rel}: {c} end {e} beyond GRCh38")
                                    break
                            else:
                                continue
                            break
                # data and documentation text; JavaScript bundles are code (igv.js carries "hg19" only as its default
                # genome id when none is set; the site always sets hg38), not data or a coordinate system served
                elif re.search(r"\.(json|tsv|txt|md|csv|html)$", low) and p.stat().st_size < 50_000_000:
                    m = TEXT.search(p.read_text(errors="replace"))
                    if m:
                        hits.append(f"{rel}: text {m.group(0)}")
            except Exception as e:      # an unreadable file is reported, not skipped
                hits.append(f"{rel}: unreadable ({type(e).__name__})")
    for h in hits:
        print("FAIL", h)
    print(f"{n} files checked, {len(hits)} hits")
    sys.exit(1 if hits else 0)


if __name__ == "__main__":
    main()
