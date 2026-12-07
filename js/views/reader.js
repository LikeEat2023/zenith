import { escapeHtml, renderStoryMarkdown } from "../markdown.js";

const FONT_SIZES = ["fs-sm", "fs-md", "fs-lg", "fs-xl"];

export function renderReader(data, slug) {
  const stories = (data.stories || []).filter((s) => s.status !== "draft");
  const idx = stories.findIndex((s) => s.slug === slug);
  const story = stories[idx];

  if (!story) {
    return `
      <div class="container" style="text-align:center;padding-top:80px;">
        <p class="eyebrow">ARCHIVO NO ENCONTRADO</p>
        <h1 class="page-title">Este expediente no existe</h1>
        <p class="page-lead" style="margin:12px auto 24px;">Es posible que haya sido movido o siga en borrador.</p>
        <a href="#/antologia" class="btn btn-primary">Volver a la Antología</a>
      </div>
    `;
  }

  const savedTheme = localStorage.getItem("zenith_reader_theme") || "dark";
  const savedFs = localStorage.getItem("zenith_reader_fs") || "fs-md";
  const { html, chapters } = renderStoryMarkdown(story.markdown || "");

  const prevStory = idx > 0 ? stories[idx - 1] : null;
  const nextStory = idx < stories.length - 1 ? stories[idx + 1] : null;

  return `
    <div class="reader-shell theme-${savedTheme === "parchment" ? "parchment" : "dark"}" id="reader-shell">
      <div class="reader-toolbar">
        <div class="reader-toolbar-inner">
          <a href="#/antologia" class="r-btn" style="text-decoration:none;">← Antología</a>
          <div class="reader-controls">
            ${
              chapters.length
                ? `
              <select class="r-select" id="reader-toc-select" aria-label="Ir al capítulo">
                <option value="">Saltar a capítulo...</option>
                ${chapters.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.num)}. ${escapeHtml(c.title)}</option>`).join("")}
              </select>
            `
                : ""
            }
            <button type="button" class="r-btn" id="reader-theme-btn" title="Alternar tema oscuro / pergamino">
              ${savedTheme === "parchment" ? "☾ Oscuro" : "☀ Pergamino"}
            </button>
            <button type="button" class="r-btn" id="reader-fs-dec" aria-label="Reducir texto">A−</button>
            <button type="button" class="r-btn" id="reader-fs-inc" aria-label="Aumentar texto">A+</button>
            ${
              story.pdfPath
                ? `<a class="r-btn" href="${escapeHtml(story.pdfPath)}" download style="text-decoration:none;">⬇ PDF</a>`
                : ""
            }
          </div>
        </div>
      </div>

      <header class="reader-header">
        ${
          story.coverImage
            ? `
          <div class="reader-cover-banner" data-lightbox="${escapeHtml(story.coverImage)}" data-caption="${escapeHtml(story.title)}">
            <img src="${escapeHtml(story.coverImage)}" alt="Portada — ${escapeHtml(story.title)}">
          </div>
        `
            : ""
        }
        <p class="reader-kicker">ZENITH · ANTOLOGÍA #${escapeHtml(story.number)} · ${escapeHtml(story.faction)}</p>
        <h1 class="reader-title">${escapeHtml(story.title)}</h1>
        ${story.epigraph ? `<p class="reader-epigraph">«${escapeHtml(story.epigraph)}»</p>` : ""}
        <div class="reader-meta-row">
          <span>Lectura estimada: ~${story.readingMinutes} min</span>
          <span>◆</span>
          <span>Publicado: ${escapeHtml(story.publishedAt || "")}</span>
        </div>

        ${
          story.playlistUrl
            ? `
          <aside class="reader-playlist">
            <div class="reader-playlist-text">
              <div class="reader-playlist-kicker">♫ Ambientación sonora recomendada</div>
              <p>${escapeHtml(story.playlistNote || "Se recomienda encarecidamente escuchar esta playlist mientras leés el relato.")}</p>
            </div>
            <a href="${escapeHtml(story.playlistUrl)}" target="_blank" rel="noopener" class="btn btn-primary btn-sm">▶ Escuchar en YouTube</a>
          </aside>
        `
            : ""
        }
      </header>

      <article class="reader-article ${escapeHtml(savedFs)}" id="reader-article">
        ${html}
        ${
          story.endingImage
            ? `
          <figure class="reader-ending-art" data-lightbox="${escapeHtml(story.endingImage)}" data-caption="${escapeHtml(story.endingCaption || story.title)}">
            <img src="${escapeHtml(story.endingImage)}" alt="Escena final — ${escapeHtml(story.title)}" loading="lazy">
            ${story.endingCaption ? `<figcaption>${escapeHtml(story.endingCaption)}</figcaption>` : ""}
          </figure>
        `
            : ""
        }
      </article>

      <footer class="reader-footer-nav">
        <div class="reader-end-stamp">
          <strong>FIN DEL EXPEDIENTE #${escapeHtml(story.number)}</strong>
          ${story.epigraph ? `<em>«${escapeHtml(story.epigraph)}»</em>` : ""}
          ${
            story.pdfPath
              ? `<div style="margin-top:14px;"><a class="btn btn-secondary btn-sm" href="${escapeHtml(story.pdfPath)}" download>Descargar edición decorada en PDF</a></div>`
              : ""
          }
        </div>
        <div class="reader-next-row">
          ${prevStory ? `<a class="btn btn-ghost" href="#/relato/${encodeURIComponent(prevStory.slug)}">← #${escapeHtml(prevStory.number)} ${escapeHtml(prevStory.title)}</a>` : `<span></span>`}
          ${nextStory ? `<a class="btn btn-primary btn-sm" href="#/relato/${encodeURIComponent(nextStory.slug)}">Siguiente: #${escapeHtml(nextStory.number)} ${escapeHtml(nextStory.title)} →</a>` : `<a class="btn btn-ghost" href="#/antologia">Volver a la Antología</a>`}
        </div>
      </footer>
    </div>
  `;
}

export function bindReaderEvents(root) {
  const shell = root.querySelector("#reader-shell");
  const article = root.querySelector("#reader-article");
  if (!shell || !article) return null;

  const themeBtn = root.querySelector("#reader-theme-btn");
  themeBtn?.addEventListener("click", () => {
    const isParchment = shell.classList.toggle("theme-parchment");
    shell.classList.toggle("theme-dark", !isParchment);
    localStorage.setItem("zenith_reader_theme", isParchment ? "parchment" : "dark");
    themeBtn.textContent = isParchment ? "☾ Oscuro" : "☀ Pergamino";
  });

  const setFs = (delta) => {
    const curr = FONT_SIZES.findIndex((c) => article.classList.contains(c));
    const nextIdx = Math.min(FONT_SIZES.length - 1, Math.max(0, (curr === -1 ? 1 : curr) + delta));
    FONT_SIZES.forEach((c) => article.classList.remove(c));
    article.classList.add(FONT_SIZES[nextIdx]);
    localStorage.setItem("zenith_reader_fs", FONT_SIZES[nextIdx]);
  };

  root.querySelector("#reader-fs-dec")?.addEventListener("click", () => setFs(-1));
  root.querySelector("#reader-fs-inc")?.addEventListener("click", () => setFs(1));

  root.querySelector("#reader-toc-select")?.addEventListener("change", (e) => {
    const targetId = e.target.value;
    if (!targetId) return;
    const el = document.getElementById(targetId);
    if (el) {
      const y = el.getBoundingClientRect().top + window.scrollY - 125;
      window.scrollTo({ top: y, behavior: "smooth" });
    }
    e.target.value = "";
  });

  const bar = document.getElementById("reading-progress");
  const onScroll = () => {
    const total = document.documentElement.scrollHeight - window.innerHeight;
    const pct = total > 0 ? Math.min(100, Math.max(0, (window.scrollY / total) * 100)) : 0;
    if (bar) bar.style.width = `${pct}%`;
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  return () => {
    window.removeEventListener("scroll", onScroll);
    if (bar) bar.style.width = "0%";
  };
}

