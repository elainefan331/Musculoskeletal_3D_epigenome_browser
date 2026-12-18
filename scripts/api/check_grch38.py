#!/usr/bin/env python3
"""GRCh38-only check of the public API (user rule 2026-12-18): every documented example of
frontend/public/api/openapi.json and a sample of loci, variants and genes through /v1 and the site API. Fails on any
answer with a key of another build (pos19, lead_pos19, *_hg19, *_b37, cs_id, a credible-set `variant`), a GRCh37/hg19
mention, a `region_build` other than GRCh38, a locus or credible-set `region` that is not the locus span chrN:start-end,
or a cs_uid that is not <phenotype>|<locus_id>|<n>. Read only, through the API.

usage: check_grch38.py <backend base URL> [--loci 200] [--variants 100] [--genes 50]
"""
import argparse
import json
import random
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

OTHER_KEY = re.compile(r"(^pos19$|^lead_pos19$|_hg19$|_b37$|^cs_id$)")
OTHER_TEXT = re.compile(r"GRCh37|\bhg19\b|\bb37\b")
CS_UID = re.compile(r"^[^|]+\|[^|]+_L\d{4}\|\d+$")


def fetch(base, path):
    try:
        with urllib.request.urlopen(base + urllib.parse.quote(path, safe="/?=&:"), timeout=120) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        return e.code, None


def walk(x, where, hits, locus=None):
    if isinstance(x, dict):
        if "locus_id" in x and "start" in x and "end" in x and "chrom" in x:
            locus = x
        for k, v in x.items():
            if OTHER_KEY.search(k):
                hits.append(f"{where}: key {k}")
            if k == "cs_uid" and isinstance(v, str) and not CS_UID.match(v):
                hits.append(f"{where}: cs_uid {v}")
            if k == "region_build" and v != "GRCh38":
                hits.append(f"{where}: region_build {v}")
            if k == "region" and locus is not None and isinstance(v, str) and v.startswith("chr") and v != (
                    f"{locus['chrom'] if str(locus['chrom']).startswith('chr') else 'chr' + str(locus['chrom'])}:{locus['start']}-{locus['end']}"):
                hits.append(f"{where}: region {v} is not the locus span")
            if k in ("credible_sets", "variants") and isinstance(v, list):
                for s in v:
                    if isinstance(s, dict) and "variant" in s and "cs_uid" in s:
                        hits.append(f"{where}: credible-set key variant")
                        break
            walk(v, where, hits, locus)
    elif isinstance(x, list):
        for v in x:
            walk(v, where, hits, locus)
    elif isinstance(x, str) and OTHER_TEXT.search(x):
        hits.append(f"{where}: text {OTHER_TEXT.search(x).group(0)}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("base")
    ap.add_argument("--loci", type=int, default=200)
    ap.add_argument("--variants", type=int, default=100)
    ap.add_argument("--genes", type=int, default=50)
    ap.add_argument("--skip", action="append", default=[], help="phenotype to leave out (e.g. a local test fixture)")
    ap.add_argument("--spec", default=str(Path(__file__).resolve().parents[2] / "frontend/public/api/openapi.json"))
    a = ap.parse_args()
    base = a.base.rstrip("/")
    hits, n = [], 0
    spec = json.loads(Path(a.spec).read_text())
    walk({"info": spec["info"], "changelog_is_text": None}, "openapi info", hits)
    for path, item in spec["paths"].items():
        get = item["get"]
        walk(get["responses"]["200"]["content"]["application/json"]["example"], f"openapi example {path}", hits)
        for p in get["parameters"]:
            if OTHER_TEXT.search(p.get("description", "")):
                hits.append(f"openapi {path} parameter {p['name']}: text")
        status, body = fetch(base, get["x-example-request"]); n += 1
        if status == 200:
            walk(body, get["x-example-request"], hits)
    random.seed(18)
    phen = fetch(base, "/phenotypes")[1]
    loci = []
    for p in [p for p in phen if p["phenotype_id"] not in a.skip]:
        loci += [l["locus_id"] for l in fetch(base, f"/phenotypes/{p['phenotype_id']}")[1]["loci"]]
    variants, genes = set(), set()
    for L in random.sample(loci, min(a.loci, len(loci))):
        for path in (f"/v1/loci/{L}", f"/phenotypes/loci/{L}"):
            status, body = fetch(base, path); n += 1
            if status == 200:
                walk(body, path, hits)
                if path.startswith("/phenotypes"):
                    variants.update(v["variant_hg38"] for v in body.get("variants", [])[:3] if v.get("variant_hg38"))
                    genes.update(g["gene"] for g in body.get("genes", [])[:3] if g.get("gene"))
        time.sleep(0.05)
    for v in random.sample(sorted(variants), min(a.variants, len(variants))):
        status, body = fetch(base, f"/v1/variants/{v}?cell=Osteoblast"); n += 1
        if status == 200:
            walk(body, f"/v1/variants/{v}", hits)
    for g in random.sample(sorted(genes), min(a.genes, len(genes))):
        status, body = fetch(base, f"/v1/genes/{g}"); n += 1
        if status == 200:
            walk(body, f"/v1/genes/{g}", hits)
    for h in hits[:40]:
        print("FAIL", h)
    print(f"{n} answers checked, {len(hits)} hits")
    sys.exit(1 if hits else 0)


if __name__ == "__main__":
    main()
