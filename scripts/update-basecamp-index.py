#!/usr/bin/env python3
"""Regenerate or update basecamp/index.json from portable *.lgx packages.

Examples:
  # Local .lgx files committed inside basecamp/:
  python3 scripts/update-basecamp-index.py --base-url https://apps.cprem.xyz

  # .lgx files hosted on a GitHub Release (recommended for larger binaries):
  python3 scripts/update-basecamp-index.py \
      --lgx-dir /tmp/kindesk-merged \
      --url-base https://github.com/chaitanyaprem/apps/releases/download/kindesk-v0.5.0 \
      --merge-existing
"""

from __future__ import annotations

import argparse
import datetime
import hashlib
import json
import pathlib
import tarfile
import urllib.parse


def read_manifest(lgx_path: pathlib.Path) -> dict:
    with tarfile.open(lgx_path, "r:*") as tf:
        member = tf.getmember("manifest.json")
        f = tf.extractfile(member)
        if f is None:
            raise ValueError(f"{lgx_path}: manifest.json is not a regular file")
        return json.loads(f.read().decode("utf-8"))


def main() -> None:
    parser = argparse.ArgumentParser(description="Update basecamp/index.json from *.lgx packages")
    parser.add_argument(
        "--base-url",
        help="Public HTTPS base URL of the GitHub Pages site (updates logos-repo.json).",
    )
    parser.add_argument(
        "--dir",
        default="basecamp",
        help="Directory containing logos-repo.json and index.json (default: basecamp)",
    )
    parser.add_argument(
        "--lgx-dir",
        help="Directory containing *.lgx files to scan (defaults to --dir).",
    )
    parser.add_argument(
        "--url-base",
        help="HTTPS base URL where the scanned *.lgx files are hosted (e.g. GitHub Release URL).",
    )
    parser.add_argument(
        "--merge-existing",
        action="store_true",
        help="Keep unrelated existing packages in index.json and replace matching package names.",
    )
    args = parser.parse_args()

    repo_dir = pathlib.Path(args.dir)
    lgx_dir = pathlib.Path(args.lgx_dir) if args.lgx_dir else repo_dir
    catalog_path = repo_dir / "logos-repo.json"
    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))

    if args.base_url:
        site_base = args.base_url.rstrip("/")
        if not site_base.startswith("https://"):
            raise SystemExit("ERROR: Basecamp requires an https:// URL")
        catalog["homepage"] = f"{site_base}/"
        catalog["indexUrl"] = f"{site_base}/{repo_dir.name}/index.json"
        catalog_path.write_text(json.dumps(catalog, indent=2) + "\n", encoding="utf-8")

    if args.url_base:
        download_base = args.url_base.rstrip("/")
        if not download_base.startswith("https://"):
            raise SystemExit("ERROR: --url-base must be an https:// URL")
    else:
        index_url = catalog.get("indexUrl", "")
        if "YOUR_USERNAME" in index_url or not index_url.startswith("https://"):
            raise SystemExit(
                "ERROR: Pass --base-url https://<host> on first run to configure logos-repo.json."
            )
        parsed = urllib.parse.urlparse(index_url)
        parent_path = parsed.path.rsplit("/", 1)[0]
        download_base = f"{parsed.scheme}://{parsed.netloc}{parent_path}"

    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    index_path = repo_dir / "index.json"

    by_name: dict[str, dict] = {}
    if args.merge_existing and index_path.exists():
        existing = json.loads(index_path.read_text(encoding="utf-8"))
        for pkg in existing.get("packages", []):
            if pkg.get("name"):
                by_name[pkg["name"]] = pkg

    scanned = 0
    for lgx in sorted(lgx_dir.glob("*.lgx")):
        manifest = read_manifest(lgx)
        data = lgx.read_bytes()
        name = manifest["name"]
        version = manifest.get("version", "0.0.0")
        root_hash = manifest.get("hashes", {}).get("root", "")

        by_name[name] = {
            "name": name,
            "versions": [
                {
                    "releasedAt": now,
                    "publisherRef": f"{name}-v{version}",
                    "url": f"{download_base}/{lgx.name}",
                    "size": len(data),
                    "sha256": hashlib.sha256(data).hexdigest(),
                    "rootHash": root_hash,
                    "manifest": manifest,
                }
            ],
        }
        scanned += 1

    # Basecamp ticks every optional package it finds in any repository the user
    # has added, so offer only the ones hosted here. Others can fail the install:
    # keycard, for example, is Linux-only in one repository. The .lgx files keep
    # their full list, so modules still use these packages when installed.
    for pkg in by_name.values():
        for entry in pkg.get("versions", []):
            manifest = entry["manifest"]
            offered = [
                dep
                for dep in manifest.pop("optional_dependencies", [])
                if (dep if isinstance(dep, str) else dep.get("name")) in by_name
            ]
            if offered:
                manifest["optional_dependencies"] = offered

    packages = [by_name[k] for k in sorted(by_name)]
    index_payload = {
        "schemaVersion": 2,
        "repositoryName": catalog.get("name", "apps"),
        "generatedAt": now,
        "packages": packages,
    }
    index_path.write_text(json.dumps(index_payload, indent=2) + "\n", encoding="utf-8")
    print(
        f"Wrote {index_path} ({len(packages)} total package(s), {scanned} scanned) -> {catalog['indexUrl']}"
    )


if __name__ == "__main__":
    main()
