(() => {
  const TABS = ["basecamp", "mobile", "self-hosted"];
  const state = {
    activeTab: "basecamp",
    query: "",
    showCore: false,
    catalog: {
      site: {},
      basecamp: [],
      mobile: [],
      selfHosted: [],
    },
  };

  const PLATFORM_LABELS = {
    "darwin-arm64": "macOS",
    "darwin-amd64": "macOS Intel",
    "linux-amd64": "Linux x64",
    "linux-arm64": "Linux ARM64",
    "windows-amd64": "Windows",
  };

  function getSiteBaseUrl() {
    const { origin, pathname } = window.location;
    if (origin === "null" || window.location.protocol === "file:") {
      return "";
    }
    const dir = pathname.endsWith("/")
      ? pathname
      : pathname.replace(/\/[^/]*$/, "/");
    return `${origin}${dir}`;
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function monogram(name) {
    const clean = String(name || "?").trim();
    const capitals = clean.match(/[A-Z]/g);
    if (capitals && capitals.length >= 2) {
      return (capitals[0] + capitals[1]).toUpperCase();
    }
    const words = clean.split(/\s+/).filter(Boolean);
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }

  function formatVersion(version) {
    const raw = String(version || "").trim();
    if (!raw) return "";
    if (/^\d/.test(raw)) return `v${raw}`;
    return raw;
  }

  let toastTimer = null;
  function showToast(message) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = message;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.hidden = true;
    }, 2000);
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      showToast("Copied to clipboard");
    } catch {
      const tmp = document.createElement("textarea");
      tmp.value = text;
      tmp.style.position = "fixed";
      tmp.style.opacity = "0";
      document.body.appendChild(tmp);
      tmp.select();
      document.execCommand("copy");
      document.body.removeChild(tmp);
      showToast("Copied to clipboard");
    }
  }

  function initTheme() {
    const saved = localStorage.getItem("theme");
    if (saved === "light" || saved === "dark") {
      document.documentElement.dataset.theme = saved;
    }

    const btn = document.getElementById("theme-toggle");
    btn?.addEventListener("click", () => {
      const prefersLight = window.matchMedia("(prefers-color-scheme: light)").matches;
      const current =
        document.documentElement.dataset.theme || (prefersLight ? "light" : "dark");
      const next = current === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      localStorage.setItem("theme", next);
    });
  }

  function setActiveTab(tabId, { updateHash = true } = {}) {
    const valid = TABS.includes(tabId) ? tabId : "basecamp";
    state.activeTab = valid;

    for (const id of TABS) {
      const btn = document.getElementById(`tab-${id}`);
      const panel = document.getElementById(`panel-${id}`);
      const isSelected = id === valid;

      if (btn) {
        btn.setAttribute("aria-selected", String(isSelected));
        btn.tabIndex = isSelected ? 0 : -1;
      }
      if (panel) {
        panel.hidden = !isSelected;
      }
    }

    if (updateHash && window.location.hash !== `#${valid}`) {
      history.replaceState(null, "", `#${valid}`);
    }
  }

  function initTabs() {
    const tabButtons = TABS.map((id) => document.getElementById(`tab-${id}`)).filter(Boolean);

    tabButtons.forEach((btn, idx) => {
      btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
      btn.addEventListener("keydown", (e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        e.preventDefault();
        const delta = e.key === "ArrowRight" ? 1 : -1;
        const nextBtn = tabButtons[(idx + delta + tabButtons.length) % tabButtons.length];
        nextBtn.focus();
        setActiveTab(nextBtn.dataset.tab);
      });
    });

    const hashTab = window.location.hash.replace(/^#/, "");
    setActiveTab(TABS.includes(hashTab) ? hashTab : "basecamp", { updateHash: false });

    window.addEventListener("hashchange", () => {
      const next = window.location.hash.replace(/^#/, "");
      if (TABS.includes(next)) setActiveTab(next, { updateHash: false });
    });
  }

  function matchesQuery(item, q) {
    if (!q) return true;
    const haystack = [
      item.name,
      item.id,
      item.description,
      item.version,
      ...(item.tags || []),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  }

  const ICONS = {
    github:
      '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>',
    docs:
      '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 2.5h6l3 3v8a1 1 0 0 1-1 1h-8a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1z"/><path d="M9.5 2.5v3h3"/><path d="M5.5 8.5h5M5.5 11h3.5"/></svg>',
    copy:
      '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5"/><path d="M10.5 5.5V4a1.5 1.5 0 0 0-1.5-1.5H4A1.5 1.5 0 0 0 2.5 4v5A1.5 1.5 0 0 0 4 10.5h1.5"/></svg>',
    download:
      '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2.5v8"/><path d="M4.75 7.5 8 10.75 11.25 7.5"/><path d="M2.5 13h11"/></svg>',
    release:
      '<svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 7.75V3.5a1 1 0 0 1 1-1h4.25l5.75 5.75-4.75 4.75L2.5 7.75z"/><circle cx="5.75" cy="5.75" r="1"/></svg>',
  };

  function renderCard(item) {
    const hasIcon = Boolean(item.icon);
    const iconHtml = hasIcon
      ? `<img src="${escapeHtml(item.icon)}" alt="" loading="lazy">`
      : escapeHtml(monogram(item.name));

    const titleInner = item.repoUrl
      ? `<a href="${escapeHtml(item.repoUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.name)}</a>`
      : escapeHtml(item.name);

    const versionText = formatVersion(item.version);
    const versionHtml = versionText
      ? `<span class="version-pill">${escapeHtml(versionText)}</span>`
      : "";

    const showId =
      item.id &&
      item.id.toLowerCase() !== String(item.name || "").trim().toLowerCase();
    const idHtml = showId ? `<div class="card-id">${escapeHtml(item.id)}</div>` : "";

    const depsHtml =
      item.dependencies && item.dependencies.length
        ? `<div class="meta-row"><span class="meta-label">needs</span>${item.dependencies
            .map((d) => `<span class="meta-chip">${escapeHtml(d)}</span>`)
            .join("")}</div>`
        : "";

    const platsHtml =
      item.platforms && item.platforms.length
        ? `<div class="meta-row"><span class="meta-label">runs on</span>${item.platforms
            .map((p) => `<span class="meta-chip">${escapeHtml(p)}</span>`)
            .join("")}</div>`
        : "";

    const tagsHtml =
      item.tags && item.tags.length
        ? `<div class="tag-row">${item.tags
            .map((t) => `<span class="tag">${escapeHtml(t)}</span>`)
            .join("")}</div>`
        : "";

    const cmdHtml = item.command
      ? `<div class="cmd-box">
           <code title="${escapeHtml(item.command)}">${escapeHtml(item.command)}</code>
           <button class="copy-btn" type="button" data-copy-text="${escapeHtml(item.command)}">Copy</button>
         </div>`
      : "";

    const actions = [];
    if (item.downloadUrl) {
      actions.push(
        `<a class="lnk lnk-primary" href="${escapeHtml(item.downloadUrl)}" target="_blank" rel="noopener noreferrer">${ICONS.download}<span>${escapeHtml(item.downloadLabel || "Download")}</span></a>`
      );
    }
    if (item.repoUrl) {
      const label = item.repoLabel || "Source";
      actions.push(
        `<a class="lnk" href="${escapeHtml(item.repoUrl)}" target="_blank" rel="noopener noreferrer">${ICONS.github}<span>${escapeHtml(label)}</span></a>`
      );
    }
    if (item.releaseUrl) {
      actions.push(
        `<a class="lnk" href="${escapeHtml(item.releaseUrl)}" target="_blank" rel="noopener noreferrer">${ICONS.release}<span>${escapeHtml(item.releaseLabel || "Release")}</span></a>`
      );
    }
    if (item.docsUrl) {
      actions.push(
        `<a class="lnk" href="${escapeHtml(item.docsUrl)}" target="_blank" rel="noopener noreferrer">${ICONS.docs}<span>${escapeHtml(item.docsLabel || "Docs")}</span></a>`
      );
    }
    if (item.copyValue) {
      actions.push(
        `<button class="lnk" type="button" data-copy-text="${escapeHtml(item.copyValue)}" title="${escapeHtml(item.copyValue)}">${ICONS.copy}<span>${escapeHtml(item.copyLabel || "Copy")}</span></button>`
      );
    }

    const actionsHtml = actions.length
      ? `<div class="card-actions">${actions.join("")}</div>`
      : "";

    return `
      <article class="card">
        <div class="card-head">
          <div class="app-icon${hasIcon ? " has-image" : ""}" aria-hidden="true">${iconHtml}</div>
          <div class="card-title-group">
            <div class="card-title-row">
              <h2 class="card-title">${titleInner}</h2>
              ${versionHtml}
            </div>
            ${idHtml}
          </div>
        </div>
        <p class="card-desc">${escapeHtml(item.description || "")}</p>
        ${depsHtml}
        ${platsHtml}
        ${tagsHtml}
        ${cmdHtml}
        ${actionsHtml}
      </article>
    `;
  }

  function renderEmptyState(kind, filtered) {
    if (filtered) {
      return `
        <div class="empty-state">
          <h2>No matching apps</h2>
          <p>Try clearing your search filter.</p>
        </div>
      `;
    }

    const messages = {
      basecamp: {
        title: "Basecamp modules coming soon",
        body: "Logos Basecamp modules — including the upcoming Basecamp edition of KinDesk — will appear here once packaged as portable <code>.lgx</code> builds.",
      },
      mobile: {
        title: "Mobile apps coming soon",
        body: "Signed Android APKs and F-Droid releases will appear here as companion mobile apps ship.",
      },
      "self-hosted": {
        title: "No self-hosted apps listed yet",
        body: "Standalone Linux and home-server apps will appear here as they are published.",
      },
    };

    const msg = messages[kind];
    return `
      <div class="empty-state">
        <h2>${msg.title}</h2>
        <p>${msg.body}</p>
      </div>
    `;
  }

  function renderAll() {
    const q = state.query.trim().toLowerCase();

    const basecampAll = state.catalog.basecamp;
    const coreItems = basecampAll.filter((item) => item.isCore);
    const appItems = basecampAll.filter((item) => !item.isCore);
    const basecampVisible = state.showCore ? basecampAll : appItems;

    const toolbarEl = document.getElementById("basecamp-toolbar");
    const coreCountEl = document.getElementById("core-count");
    if (toolbarEl) toolbarEl.hidden = coreItems.length === 0;
    if (coreCountEl) coreCountEl.textContent = String(coreItems.length);

    const groups = [
      { key: "basecamp", items: basecampVisible, badgeCount: appItems.length || basecampAll.length },
      { key: "mobile", items: state.catalog.mobile, badgeCount: state.catalog.mobile.length },
      { key: "self-hosted", items: state.catalog.selfHosted, badgeCount: state.catalog.selfHosted.length },
    ];

    for (const { key, items, badgeCount } of groups) {
      const countEl = document.getElementById(`count-${key}`);
      const gridEl = document.getElementById(`grid-${key}`);
      const filtered = items.filter((item) => matchesQuery(item, q));

      if (countEl) countEl.textContent = String(badgeCount);
      if (gridEl) {
        gridEl.innerHTML = filtered.length
          ? filtered.map(renderCard).join("")
          : renderEmptyState(key, Boolean(q));
      }
    }
  }

  function applySiteConfig(site = {}) {
    const title = site.title || "Apps";
    document.title = title;

    const titleEl = document.getElementById("site-title");
    if (titleEl) titleEl.textContent = title;

    const subEl = document.getElementById("site-subtitle");
    if (subEl && site.subtitle) subEl.textContent = site.subtitle;

    const ghLink = document.getElementById("github-link");
    if (ghLink && site.githubUrl) {
      ghLink.href = site.githubUrl;
      ghLink.hidden = false;
    }

    const baseUrl = getSiteBaseUrl();
    const basecampUrl =
      site.basecampRepoUrl ||
      (baseUrl ? `${baseUrl}basecamp/logos-repo.json` : "basecamp/logos-repo.json");
    const basecampEl = document.getElementById("basecamp-repo-url");
    if (basecampEl) basecampEl.textContent = basecampUrl;

    const fdroidUrl =
      site.fdroidRepoUrl || (baseUrl ? `${baseUrl}fdroid/repo` : "fdroid/repo");
    const fdroidEl = document.getElementById("fdroid-repo-url");
    if (fdroidEl) fdroidEl.textContent = fdroidUrl;

    if (site.fdroidFingerprint && fdroidEl && !fdroidUrl.includes("fingerprint=")) {
      fdroidEl.textContent = `${fdroidUrl}?fingerprint=${site.fdroidFingerprint}`;
    }
  }

  function mergeBasecampIndex(manualItems, indexJson) {
    if (!indexJson || !Array.isArray(indexJson.packages) || !indexJson.packages.length) {
      return manualItems;
    }

    const overrides = new Map(
      manualItems.map((item) => [item.id || item.name, item])
    );
    const merged = [];
    const seen = new Set();

    for (const pkg of indexJson.packages) {
      const latest = Array.isArray(pkg.versions) ? pkg.versions[0] : null;
      const manifest = latest?.manifest || {};
      const id = pkg.name || manifest.name;
      const override = overrides.get(id) || {};
      seen.add(id);

      const variantKeys = Object.keys(manifest.hashes || {})
        .filter((k) => k.startsWith("variants/"))
        .map((k) => k.slice("variants/".length));
      const platforms =
        override.platforms ||
        variantKeys.map((k) => PLATFORM_LABELS[k] || k);

      const isCore =
        override.isCore !== undefined
          ? Boolean(override.isCore)
          : manifest.type === "core";

      merged.push({
        id,
        name: override.name || manifest.display_name || manifest.name || id,
        version: override.version || manifest.version || "",
        description: override.description || manifest.description || "",
        icon: override.icon || "",
        isCore,
        dependencies: override.dependencies || manifest.dependencies || [],
        platforms,
        tags: override.tags || (manifest.type ? [manifest.type] : []),
        downloadUrl: override.downloadUrl || latest?.url || "",
        downloadLabel: override.downloadLabel || "Download .lgx",
        repoUrl: override.repoUrl || "",
        repoLabel: override.repoLabel || "Source",
        releaseUrl: override.releaseUrl || "",
        releaseLabel: override.releaseLabel || "Release",
        docsUrl: override.docsUrl || "",
        docsLabel: override.docsLabel || "Docs",
        copyValue: override.copyValue || "",
        copyLabel: override.copyLabel || "Copy",
      });
    }

    for (const item of manualItems) {
      const key = item.id || item.name;
      if (!seen.has(key)) merged.push(item);
    }

    // Show user-facing apps first, core modules after
    merged.sort((a, b) => Number(Boolean(a.isCore)) - Number(Boolean(b.isCore)));
    return merged;
  }

  async function fetchJsonSafe(path) {
    try {
      const res = await fetch(path, { cache: "no-cache" });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async function loadData() {
    const [appsData, basecampIndex] = await Promise.all([
      fetchJsonSafe("data/apps.json"),
      fetchJsonSafe("basecamp/index.json"),
    ]);

    const site = appsData?.site || {};
    applySiteConfig(site);

    state.catalog.site = site;
    state.catalog.basecamp = mergeBasecampIndex(appsData?.basecamp || [], basecampIndex);
    state.catalog.mobile = appsData?.mobile || [];
    state.catalog.selfHosted = appsData?.selfHosted || [];

    renderAll();
  }

  function initEvents() {
    const search = document.getElementById("search-input");
    search?.addEventListener("input", (e) => {
      state.query = e.target.value;
      renderAll();
    });

    const coreToggle = document.getElementById("show-core-toggle");
    coreToggle?.addEventListener("change", (e) => {
      state.showCore = Boolean(e.target.checked);
      renderAll();
    });

    document.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-copy-text], [data-copy-target]");
      if (!btn) return;
      if (btn.dataset.copyText) {
        copyText(btn.dataset.copyText);
        return;
      }
      if (btn.dataset.copyTarget) {
        const target = document.getElementById(btn.dataset.copyTarget);
        if (target) copyText(target.textContent.trim());
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    initTabs();
    initEvents();
    loadData();
  });
})();
