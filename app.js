(() => {
  const TABS = ["basecamp", "mobile", "self-hosted"];
  const state = {
    activeTab: "basecamp",
    query: "",
    catalog: {
      site: {},
      basecamp: [],
      mobile: [],
      selfHosted: [],
    },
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

  function renderCard(item) {
    const iconHtml = item.icon
      ? `<img src="${escapeHtml(item.icon)}" alt="" loading="lazy">`
      : escapeHtml(monogram(item.name));

    const versionText = formatVersion(item.version);
    const versionHtml = versionText
      ? `<span class="version-pill">${escapeHtml(versionText)}</span>`
      : "";

    const showId =
      item.id &&
      item.id.toLowerCase() !== String(item.name || "").trim().toLowerCase();
    const idHtml = showId ? `<div class="card-id">${escapeHtml(item.id)}</div>` : "";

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
        `<a class="btn btn-primary" href="${escapeHtml(item.downloadUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.downloadLabel || "Download")}</a>`
      );
    }
    if (item.repoUrl) {
      const primaryClass = !item.downloadUrl ? " btn-primary" : "";
      const label = item.repoLabel || (!item.downloadUrl ? "GitHub ↗" : "Source");
      actions.push(
        `<a class="btn${primaryClass}" href="${escapeHtml(item.repoUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>`
      );
    }
    if (item.docsUrl) {
      actions.push(
        `<a class="btn" href="${escapeHtml(item.docsUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.docsLabel || "Docs")}</a>`
      );
    }
    if (item.copyValue) {
      actions.push(
        `<button class="btn" type="button" data-copy-text="${escapeHtml(item.copyValue)}" title="${escapeHtml(item.copyValue)}">${escapeHtml(item.copyLabel || "Copy")}</button>`
      );
    }

    const actionsHtml = actions.length
      ? `<div class="card-actions">${actions.join("")}</div>`
      : "";

    return `
      <article class="card">
        <div class="card-head">
          <div class="app-icon" aria-hidden="true">${iconHtml}</div>
          <div class="card-title-group">
            <div class="card-title-row">
              <h2 class="card-title">${escapeHtml(item.name)}</h2>
              ${versionHtml}
            </div>
            ${idHtml}
          </div>
        </div>
        <p class="card-desc">${escapeHtml(item.description || "")}</p>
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

    const groups = [
      { key: "basecamp", items: state.catalog.basecamp },
      { key: "mobile", items: state.catalog.mobile },
      { key: "self-hosted", items: state.catalog.selfHosted },
    ];

    for (const { key, items } of groups) {
      const countEl = document.getElementById(`count-${key}`);
      const gridEl = document.getElementById(`grid-${key}`);
      const filtered = items.filter((item) => matchesQuery(item, q));

      if (countEl) countEl.textContent = String(items.length);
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

      merged.push({
        id,
        name: override.name || manifest.display_name || manifest.name || id,
        version: override.version || manifest.version || "",
        description: override.description || manifest.description || "",
        icon: override.icon || "",
        tags: override.tags || (manifest.type ? [manifest.type] : []),
        downloadUrl: override.downloadUrl || latest?.url || "",
        downloadLabel: override.downloadLabel || "Download .lgx",
        repoUrl: override.repoUrl || "",
        docsUrl: override.docsUrl || "",
      });
    }

    for (const item of manualItems) {
      const key = item.id || item.name;
      if (!seen.has(key)) merged.push(item);
    }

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
