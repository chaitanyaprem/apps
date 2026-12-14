# apps.cprem.xyz

Static, zero-build, privacy-first storefront with three tabs:

1. **Logos Basecamp apps** (`#basecamp`) — Basecamp package repo banner (`https://apps.cprem.xyz/basecamp/logos-repo.json`) + module cards
2. **Mobile apps** (`#mobile`) — F-Droid repo banner + APK/F-Droid cards
3. **Self-hosted apps** (`#self-hosted`) — Docker / Nix / headless hub cards with copyable commands

## 1. Deploy to GitHub Pages

1. Create the public repo `chaitanyaprem/apps` and push this folder to `main`:
   ```sh
   git init -b main
   git add .
   git commit -m "Initial 3-tab apps storefront for apps.cprem.xyz"
   gh repo create chaitanyaprem/apps --public --source=. --remote=origin --push
   ```
2. In Namecheap (**Domain List → Manage `cprem.xyz` → Advanced DNS**), add:
   - **Type:** `CNAME Record`
   - **Host:** `apps`
   - **Value:** `chaitanyaprem.github.io.`
   - **TTL:** `Automatic`
3. In GitHub repo **Settings → Pages**:
   - **Source:** `GitHub Actions`
   - **Custom domain:** `apps.cprem.xyz` → Save
   - Once DNS verifies (~1–2 min), enable **Enforce HTTPS**.

## 2. Publish a Logos Basecamp module

1. Build the **portable** module (`nix build .#lgx-portable`, never `-dev`).
2. Copy it into `basecamp/` under a stable filename (`basecamp/logos-<name>-module.lgx`).
3. Regenerate `basecamp/index.json`:
   ```sh
   python3 scripts/update-basecamp-index.py --base-url https://apps.cprem.xyz
   ```
4. Commit and push. Cards from `basecamp/index.json` appear automatically on the **Logos Basecamp apps** tab (you can enrich them with `repoUrl` / `icon` / `tags` in `data/apps.json` matching by `id`).
