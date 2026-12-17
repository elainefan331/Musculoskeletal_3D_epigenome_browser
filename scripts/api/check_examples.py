#!/usr/bin/env python3
"""Check that every example in frontend/public/api/openapi.json works against a running backend: each endpoint's
example request (x-example-request) and the request built from its parameters' examples must return 200 with a
non-empty JSON body. Run it after build_openapi.py and after a deployment.

usage: check_examples.py <backend base URL, e.g. https://3dgenome-api.hsl.harvard.edu> [openapi.json]
"""
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE = sys.argv[1].rstrip("/")
SPEC = Path(sys.argv[2] if len(sys.argv) > 2 else Path(__file__).resolve().parents[2] / "frontend/public/api/openapi.json")


def fetch(path):
    try:
        with urllib.request.urlopen(BASE + urllib.parse.quote(path, safe="/?=&:"), timeout=120) as r:
            return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf8", "replace")[:200]


def main():
    spec = json.loads(SPEC.read_text())
    failed = 0
    for path, item in spec["paths"].items():
        get = item["get"]
        # the documented request, and the one built from the parameter examples (required query parameters included)
        built = path
        query = []
        for p in get["parameters"]:
            ex = p.get("example", (p.get("schema", {}).get("enum") or [None])[0])
            if p["in"] == "path":
                built = built.replace("{" + p["name"] + "}", str(ex))
            elif p.get("required") and ex is not None:
                query.append(f"{p['name']}={ex}")
        built += ("?" + "&".join(query)) if query else ""
        for kind, req in (("example request", get["x-example-request"]), ("parameter examples", built)):
            status, body = fetch(req)
            ok = status == 200 and bool(body)
            failed += not ok
            print(f"{'PASS' if ok else 'FAIL'} {path} ({kind}): {req} -> {status}" + ("" if ok else f" {body}"))
    print(f"{failed} failed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
