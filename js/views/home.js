import { escapeHtml } from "../markdown.js";

export function renderHome(data) {
  const home = data.home || {};
  const publishedStories = (data.stories || []).filter((s) => s.status !== "draft");
  const featured =
    publishedStories.find((s) => s.slug === home.featuredStorySlug) ||
    publishedStories.find((s) => s.featured) ||
    publishedStories[0];

  const allPowers = [
    ...(data.lore?.factions || []).map((f) => ({
      id: f.id,
      name: f.name,
      epithet: f.epithet,
      img: f.portrait,
      color: f.accentColor,
    })),
    ...(data.lore?.xiscars
      ? [
          {
            id: "xiscars",
            name: data.lore.xiscars.name,
            epithet: data.lore.xiscars.epithet,
            img: data.lore.xiscars.portrait,
            color: data.lore.xiscars.accentColor,
          },
        ]
      : []),
  ];

  const latestLogs = (data.devlog || []).slice(0, 3);

  return `
    <section class="hero">
      <div class="hero-bg" style="background-image:url('${escapeHtml(home.heroImage || "./media/covers/antologia-02-urks.jpg")}')"></div>
      <div class="hero-vignette"></div>
      <div class="hero-content">
        <div class="hero-frame">
          <p class="hero-kicker">ARCHIVO CENTRAL DEL UNIVERSO</p>
          <h1 class="hero-title">${escapeHtml(home.title || "ZENITH")}</h1>
          <p class="hero-tagline">«${escapeHtml(home.tagline || "Un mundo en guerra. Un planeta en agonía.")}»</p>
          <p class="hero-pitch">${escapeHtml(home.pitch || "")}</p>
          <div class="hero-actions">
            ${
              featured
                ? `<a href="#/relato/${encodeURIComponent(featured.slug)}" class="btn btn-primary">▶ Empezar a leer</a>`
                : `<a href="#/antologia" class="btn btn-primary">▶ Ir a la Antología</a>`
            }
            <a href="#/mundo" class="btn btn-secondary">Explorar El Mundo</a>
            ${
              home.compendiumPdf
                ? `<a href="${escapeHtml(home.compendiumPdf)}" target="_blank" rel="noopener" class="btn btn-ghost">Descargar Compendio PDF</a>`
                : ""
            }
          </div>
          ${
            featured
              ? `<p class="hero-entry-hint">Relato de entrada recomendado: <strong>#${escapeHtml(featured.number)} — ${escapeHtml(featured.title)}</strong> (${featured.readingMinutes} min · ${escapeHtml(featured.faction)})</p>`
              : ""
          }
        </div>
      </div>
    </section>

    <div class="container">
      <div class="section-bar">
        <h2>LAS FUERZAS DE ZENITH</h2>
        <a href="#/mundo">Ver archivo completo →</a>
      </div>
      <div class="faction-strip">
        ${allPowers
          .map(
            (p) => `
          <a class="faction-mini" href="#/mundo?faccion=${encodeURIComponent(p.id)}" style="--faction-color:${escapeHtml(p.color || "#9e4429")}">
            <img src="${escapeHtml(p.img)}" alt="${escapeHtml(p.name)}" loading="lazy">
            <div class="faction-mini-body">
              <strong>${escapeHtml(p.name)}</strong>
              <span>${escapeHtml(p.epithet)}</span>
            </div>
          </a>
        `
          )
          .join("")}
      </div>

      <div class="home-grid">
        <section>
          <div class="section-bar">
            <h2>ANTOLOGÍA · EXPEDIENTES RECIENTES</h2>
            <a href="#/antologia">Todos los relatos →</a>
          </div>
          <div class="stories-grid" style="grid-template-columns:repeat(auto-fill, minmax(270px, 1fr));">
            ${publishedStories
              .slice(0, 4)
              .map(
                (s) => `
              <article class="story-card">
                <a class="story-card-cover" href="#/relato/${encodeURIComponent(s.slug)}">
                  <img src="${escapeHtml(s.coverImage)}" alt="Portada — ${escapeHtml(s.title)}" loading="lazy">
                  <span class="story-card-num">EXPEDIENTE #${escapeHtml(s.number)}</span>
                </a>
                <div class="story-card-body">
                  <div class="story-card-meta">
                    <span class="badge ${s.factionId === "urks" ? "badge-ice" : "badge-accent"}">${escapeHtml(s.faction)}</span>
                    <span class="badge">${s.readingMinutes} min</span>
                    ${s.playlistUrl ? `<span class="badge badge-gold">♫ Playlist</span>` : ""}
                  </div>
                  <h3 class="story-card-title">${escapeHtml(s.title)}</h3>
                  <p class="story-card-synopsis">${escapeHtml(s.synopsis)}</p>
                  <div class="story-card-actions">
                    <a class="btn btn-primary btn-sm" href="#/relato/${encodeURIComponent(s.slug)}">Leer en la web</a>
                    ${
                      s.pdfPath
                        ? `<a class="btn btn-secondary btn-sm" href="${escapeHtml(s.pdfPath)}" download>PDF</a>`
                        : ""
                    }
                  </div>
                </div>
              </article>
            `
              )
              .join("")}
          </div>
        </section>

        <section>
          <div class="section-bar">
            <h2>BITÁCORA DEL ARCHIVO</h2>
            <a href="#/bitacora">Ver todo →</a>
          </div>
          <div style="display:grid;gap:14px;">
            ${latestLogs
              .map(
                (log) => `
              <article class="panel-card" style="padding:16px 18px;">
                <div class="devlog-meta" style="margin-bottom:8px;">
                  <span class="badge badge-gold">${escapeHtml(log.tag)}</span>
                  <span class="devlog-date">${escapeHtml(log.date)}</span>
                </div>
                <h3 style="font-size:15.5px;margin-bottom:6px;">${escapeHtml(log.title)}</h3>
                <p style="font-size:13.8px;color:var(--text-muted);margin-bottom:${log.relatedStorySlug ? "10px" : "0"};">${escapeHtml(log.summary)}</p>
                ${
                  log.relatedStorySlug
                    ? `<a href="#/relato/${encodeURIComponent(log.relatedStorySlug)}" style="font-family:var(--font-mono);font-size:11.5px;text-transform:uppercase;">Abrir relato →</a>`
                    : ""
                }
              </article>
            `
              )
              .join("")}
          </div>
        </section>
      </div>
    </div>
  `;
}

