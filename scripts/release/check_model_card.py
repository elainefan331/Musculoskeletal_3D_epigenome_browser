#!/usr/bin/env python3
"""The shipped model card must be the version merged in the manuscript repository.

usage: check_model_card.py <manuscript repository checkout> [manifest.json] [release root]

Compares the md5 of MODEL_CARD.md on the manuscript repository's origin/main (fetched first) with the entry of the
downloads manifest (default frontend/public/downloads/manifest.json), with the copy the website serves before
publication (frontend/public/downloads/osteocyte_lineage_model_card.md) and, if a release root is given, with the copy
in the release. Exits 1 on any difference or if the card is missing from main or from the manifest.
"""
import hashlib
import json
import subprocess
import sys
from pathlib import Path

REL = "tracks/osteocyte_lineage_all_marks/MODEL_CARD.md"
SERVED = "osteocyte_lineage_model_card.md"


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    repo = sys.argv[1]
    manifest = Path(sys.argv[2] if len(sys.argv) > 2 else Path(__file__).resolve().parents[2] / "frontend/public/downloads/manifest.json")
    subprocess.run(["git", "-C", repo, "fetch", "-q", "origin", "main"], check=True)
    shown = subprocess.run(["git", "-C", repo, "show", "origin/main:MODEL_CARD.md"], capture_output=True)
    if shown.returncode:
        sys.exit("MODEL_CARD.md is not on the manuscript repository's main (is PR 104 merged?)")
    main_md5 = hashlib.md5(shown.stdout).hexdigest()
    entry = next((f for f in json.loads(manifest.read_text())["files"] if f["path"] == REL), None)
    bad = []
    if entry is None:
        bad.append(f"{REL} is not in {manifest}")
    elif entry.get("md5") != main_md5:
        bad.append(f"manifest md5 {entry.get('md5')} != main {main_md5}")
    elif not entry.get("available_now") or entry.get("url") != f"/downloads/{SERVED}":
        bad.append(f"manifest entry not marked available now at /downloads/{SERVED}")
    served = manifest.parent / SERVED
    if not served.exists():
        bad.append(f"{served} missing")
    elif hashlib.md5(served.read_bytes()).hexdigest() != main_md5:
        bad.append(f"served copy {served} differs from main")
    if len(sys.argv) > 3:
        shipped = hashlib.md5((Path(sys.argv[3]) / REL).read_bytes()).hexdigest()
        if shipped != main_md5:
            bad.append(f"release copy md5 {shipped} != main {main_md5}")
    if bad:
        sys.exit("model card not the merged version:\n  " + "\n  ".join(bad))
    print(f"model card matches the manuscript repository's main (md5 {main_md5})")


if __name__ == "__main__":
    main()
