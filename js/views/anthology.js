import { escapeHtml } from "../markdown.js";

export function renderAnthology(data, filterFaction = "all") {
  const allStories = (data.stories || []).filter((s) => s.status !== "draft");
  const factions = [...new Set(allStories.map((s) => s.faction).filter(Boolean))];
  const visible =
    filterFaction === "all"
      ? allStories
      : allStories.filter((s) => s.faction === filterFaction);

  return `
    <div class="container">
      <header class="section-header">
        <div>
          <p class="eyebrow">ANTOLOGÍA DE CAMPO · RELATOS OFICIALES</p>
          <h1 class="page-title">ANTOLOGÍA DE ZENITH</h1>
          <p class="page-lead">Leé cada expediente directo desde la web (adaptado a celular con modo oscuro o pergamino) o descargá su edición maquetada en PDF.</p>
        </div>
        <span class="badge badge-gold">${allStories.length} expedientes publicados</span>
      </header>

      <div class="filter-bar">
        <button type="button" class="filter-chip ${filterFaction === "all" ? "active" : ""}" data-story-filter="all">Todos (${allStories.length})</button>
        ${factions
          .map(
            (fac) => `
          <button type="button" class="filter-chip ${filterFaction === fac ? "active" : ""}" data-story-filter="${escapeHtml(fac)}">${escapeHtml(fac)}</button>
        `
          )
          .join("")}
      </div>

      <div class="stories-grid" id="anthology-grid">
        ${visible
          .map(
            (s) => `
          <article class="story-card">
            <a class="story-card-cover" href="#/relato/${encodeURIComponent(s.slug)}">
              <img src="${escapeHtml(s.coverImage)}" alt="Portada — ${escapeHtml(s.title)}" loading="lazy">
              <span class="story-card-num">ANTOLOGÍA #${escapeHtml(s.number)}</span>
            </a>
            <div class="story-card-body">
              <div class="story-card-meta">
                <span class="badge ${s.factionId === "urks" ? "badge-ice" : "badge-accent"}">${escapeHtml(s.faction)}</span>
                <span class="badge">~${s.readingMinutes} min de lectura</span>
                ${s.playlistUrl ? `<span class="badge badge-gold">♫ Playlist</span>` : ""}
              </div>
              <h2 class="story-card-title">${escapeHtml(s.title)}</h2>
              <p class="story-card-synopsis">${escapeHtml(s.synopsis)}</p>
              <div class="story-card-actions">
                <a class="btn btn-primary btn-sm" href="#/relato/${encodeURIComponent(s.slug)}">Leer en la web</a>
                ${
                  s.pdfPath
                    ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(s.pdfPath)}" download>Descargar PDF</a>`
                    : ""
                }
              </div>
            </div>
          </article>
        `
          )
          .join("")}
      </div>
    </div>
  `;
}

export function bindAnthologyEvents(root, data, rerender) {
  root.querySelectorAll("[data-story-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      rerender(btn.dataset.storyFilter);
    });
  });
}

