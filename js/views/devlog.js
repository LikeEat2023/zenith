import { escapeHtml, renderSimpleMarkdown } from "../markdown.js";

export function renderDevlog(data, activeTag = "all") {
  const logs = [...(data.devlog || [])].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  const tags = [...new Set(logs.map((l) => l.tag).filter(Boolean))];
  const visible = activeTag === "all" ? logs : logs.filter((l) => l.tag === activeTag);

  return `
    <div class="container">
      <header class="section-header">
        <div>
          <p class="eyebrow">REGISTRO DE DESARROLLO Y NOVEDADES</p>
          <h1 class="page-title">BITÁCORA DE ZENITH</h1>
          <p class="page-lead">Nuevos expedientes publicados, actualizaciones de lore, avances de mapas y arte conceptual en proceso.</p>
        </div>
        <span class="badge">${logs.length} entradas</span>
      </header>

      <div class="filter-bar">
        <button type="button" class="filter-chip ${activeTag === "all" ? "active" : ""}" data-log-filter="all">Todas</button>
        ${tags
          .map(
            (t) => `
          <button type="button" class="filter-chip ${activeTag === t ? "active" : ""}" data-log-filter="${escapeHtml(t)}">${escapeHtml(t)}</button>
        `
          )
          .join("")}
      </div>

      <div class="devlog-list">
        ${visible
          .map(
            (item) => `
          <article class="devlog-card ${item.image ? "" : "no-img"}">
            ${
              item.image
                ? `
              <div class="devlog-img" data-lightbox="${escapeHtml(item.image)}" data-caption="${escapeHtml(item.title)}">
                <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" loading="lazy">
              </div>
            `
                : ""
            }
            <div class="devlog-body">
              <div class="devlog-meta">
                <span class="badge badge-gold">${escapeHtml(item.tag || "Noticia")}</span>
                <span class="devlog-date">${escapeHtml(item.date || "")}</span>
              </div>
              <h3>${escapeHtml(item.title)}</h3>
              ${item.summary ? `<p style="color:var(--text);font-weight:600;">${escapeHtml(item.summary)}</p>` : ""}
              ${item.body ? renderSimpleMarkdown(item.body) : ""}
              ${
                Array.isArray(item.images) && item.images.length
                  ? `
                <div class="devlog-gallery">
                  ${item.images
                    .map((img) => {
                      const src = typeof img === "string" ? img : img.src;
                      const cap = typeof img === "string" ? item.title : img.caption || item.title;
                      if (!src) return "";
                      return `
                        <figure data-lightbox="${escapeHtml(src)}" data-caption="${escapeHtml(cap)}">
                          <img src="${escapeHtml(src)}" alt="${escapeHtml(cap)}" loading="lazy">
                          ${typeof img !== "string" && img.caption ? `<figcaption>${escapeHtml(img.caption)}</figcaption>` : ""}
                        </figure>
                      `;
                    })
                    .join("")}
                </div>
              `
                  : ""
              }
              ${
                item.relatedStorySlug
                  ? `<div style="margin-top:6px;"><a class="btn btn-secondary btn-sm" href="#/relato/${encodeURIComponent(item.relatedStorySlug)}">Leer relato relacionado →</a></div>`
                  : ""
              }
            </div>
          </article>
        `
          )
          .join("")}
      </div>
    </div>
  `;
}

export function bindDevlogEvents(root, rerender) {
  root.querySelectorAll("[data-log-filter]").forEach((btn) => {
    btn.addEventListener("click", () => rerender(btn.dataset.logFilter));
  });
}

