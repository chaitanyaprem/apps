#!/usr/bin/env python3
"""Regenerate basecamp/index.json from portable *.lgx packages in basecamp/.

Usage:
  python3 scripts/update-basecamp-index.py \
      --base-url https://YOUR_USERNAME.github.io/YOUR_REPO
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
    parser = argparse.ArgumentParser(description="Regenerate basecamp/index.json")
    parser.add_argument(
        "--base-url",
        help="Public HTTPS base URL of the GitHub Pages site (e.g. https://user.github.io/apps). "
        "If omitted, inferred from basecamp/logos-repo.json.",
    )
    parser.add_argument(
        "--dir",
        default="basecamp",
        help="Directory containing logos-repo.json and *.lgx files (default: basecamp)",
    )
    args = parser.parse_args()

    repo_dir = pathlib.Path(args.dir)
    catalog_path = repo_dir / "logos-repo.json"
    catalog = json.loads(catalog_path.read_text(encoding="utf-8"))

    if args.base_url:
        site_base = args.base_url.rstrip("/")
        if not site_base.startswith("https://"):
            raise SystemExit("ERROR: Basecamp requires an https:// URL")
        catalog["homepage"] = f"{site_base}/"
        catalog["indexUrl"] = f"{site_base}/{repo_dir.name}/index.json"
        catalog_path.write_text(json.dumps(catalog, indent=2) + "\n", encoding="utf-8")
        basecamp_url = f"{site_base}/{repo_dir.name}"
    else:
        index_url = catalog.get("indexUrl", "")
        if "YOUR_USERNAME" in index_url or not index_url.startswith("https://"):
            raise SystemExit(
                "ERROR: Pass --base-url https://<user>.github.io/<repo> on first run "
                "to configure basecamp/logos-repo.json."
            )
        parsed = urllib.parse.urlparse(index_url)
        parent_path = parsed.path.rsplit("/", 1)[0]
        basecamp_url = f"{parsed.scheme}://{parsed.netloc}{parent_path}"

    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    packages = []

    for lgx in sorted(repo_dir.glob("*.lgx")):
        manifest = read_manifest(lgx)
        data = lgx.read_bytes()
        name = manifest["name"]
        version = manifest.get("version", "0.0.0")
        root_hash = manifest.get("hashes", {}).get("root", "")

        packages.append(
            {
                "name": name,
                "versions": [
                    {
                        "releasedAt": now,
                        "publisherRef": f"{name}-v{version}",
                        "url": f"{basecamp_url}/{lgx.name}",
                        "size": len(data),
                        "sha256": hashlib.sha256(data).hexdigest(),
                        "rootHash": root_hash,
                        "manifest": manifest,
                    }
                ],
            }
        )

    index_payload = {
        "schemaVersion": 2,
        "repositoryName": catalog.get("name", "apps"),
        "generatedAt": now,
        "packages": packages,
    }
    index_path = repo_dir / "index.json"
    index_path.write_text(json.dumps(index_payload, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {index_path} ({len(packages)} package(s)) -> {catalog['indexUrl']}")


if __name__ == "__main__":
    main()
