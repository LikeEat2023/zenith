import { escapeHtml, slugify, estimateReadingMinutes, renderStoryMarkdown } from "../markdown.js";
import {
  getGitHubConfig,
  saveGitHubConfig,
  clearGitHubConfig,
  hasGitHubReady,
  isAdminAuthorized,
  testGitHubConnection,
  saveZenithData,
  uploadAssetFile,
  generateDecoratedPdf,
  downloadZenithJson,
  clearLocalDraft,
} from "../storage.js";

const state = {
  tab: "stories",
  storyId: null,
  logId: null,
  loreTarget: "premise",
  previewMd: false,
};

function statusBannerHtml(ctx) {
  const gh = getGitHubConfig();
  if (ctx.localStudio) {
    return `
      <div class="admin-status-bar mode-local">
        <div class="admin-status-info">
          <strong>● Estudio Local activo (Python 3 · 127.0.0.1)</strong>
          <span>Los cambios, imágenes y PDFs generados se guardan directo en tu carpeta <code>site/</code> listos para subir a GitHub.</span>
        </div>
        <div class="admin-status-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="adm-export-json">Descargar zenith.json</button>
        </div>
      </div>
    `;
  }
  if (hasGitHubReady(gh)) {
    return `
      <div class="admin-status-bar mode-github">
        <div class="admin-status-info">
          <strong>● Publicación directa a GitHub conectada (${escapeHtml(gh.owner)}/${escapeHtml(gh.repo)})</strong>
          <span>Al guardar relatos, noticias o imágenes se crea un commit automático en la rama <code>${escapeHtml(gh.branch || "main")}</code>.</span>
        </div>
        <div class="admin-status-actions">
          <button type="button" class="btn btn-secondary btn-sm" id="adm-export-json">Respaldo JSON</button>
          <button type="button" class="btn btn-danger btn-sm" id="adm-lock-session">Cerrar sesión</button>
        </div>
      </div>
    `;
  }
  return `
    <div class="admin-status-bar">
      <div class="admin-status-info">
        <strong>● Modo Borrador (sin servidor local ni token de GitHub)</strong>
        <span>Podés editar y previsualizar aquí, pero para publicar online configurá tu token en la pestaña <strong>Publicación y GitHub</strong> o corré <code>./iniciar-studio.sh</code> en tu PC.</span>
      </div>
      <div class="admin-status-actions">
        ${ctx.hasDraft ? `<button type="button" class="btn btn-danger btn-sm" id="adm-clear-draft">Descartar borrador</button>` : ""}
        <button type="button" class="btn btn-secondary btn-sm" id="adm-export-json">Descargar zenith.json</button>
      </div>
    </div>
  `;
}

function renderStoriesTab(data, ctx) {
  const stories = data.stories || [];
  if (!state.storyId && stories.length) state.storyId = stories[0].id;
  const active = stories.find((s) => s.id === state.storyId) || null;
  const factions = [
    ...(data.lore?.factions || []).map((f) => ({ id: f.id, name: f.name })),
    { id: "xiscars", name: "Xiscars" },
    { id: "mixto", name: "Mixto / Zenith" },
  ];

  return `
    <div class="admin-split">
      <aside class="admin-sidebar">
        <button type="button" class="btn btn-primary btn-sm" id="adm-new-story" style="width:100%;margin-bottom:6px;">+ Nuevo relato</button>
        ${stories
          .map(
            (s) => `
          <button type="button" class="admin-list-item ${active?.id === s.id ? "active" : ""}" data-pick-story="${escapeHtml(s.id)}">
            <strong>#${escapeHtml(s.number)} · ${escapeHtml(s.title)}</strong>
            <small>${escapeHtml(s.faction)} · ~${s.readingMinutes} min · ${s.status === "draft" ? "Borrador" : "Publicado"}</small>
          </button>
        `
          )
          .join("")}
      </aside>

      <div class="admin-form-card">
        ${
          active
            ? `
          <form id="adm-story-form">
            <div class="form-grid">
              <div class="form-field">
                <label>Número de expediente</label>
                <input type="text" name="number" value="${escapeHtml(active.number || "")}" placeholder="03" required>
              </div>
              <div class="form-field">
                <label>Estado</label>
                <select name="status">
                  <option value="published" ${active.status !== "draft" ? "selected" : ""}>Publicado (visible en la web)</option>
                  <option value="draft" ${active.status === "draft" ? "selected" : ""}>Borrador (solo visible en Admin)</option>
                </select>
              </div>
              <div class="form-field full">
                <label>Título del relato</label>
                <input type="text" name="title" value="${escapeHtml(active.title || "")}" required>
              </div>
              <div class="form-field">
                <label>Slug (URL)</label>
                <input type="text" name="slug" value="${escapeHtml(active.slug || "")}" required>
              </div>
              <div class="form-field">
                <label>Facción protagonista</label>
                <select name="factionId">
                  ${factions
                    .map(
                      (f) => `<option value="${escapeHtml(f.id)}" ${active.factionId === f.id ? "selected" : ""}>${escapeHtml(f.name)}</option>`
                    )
                    .join("")}
                </select>
              </div>
              <div class="form-field">
                <label>Fecha de publicación</label>
                <input type="date" name="publishedAt" value="${escapeHtml(active.publishedAt || new Date().toISOString().slice(0, 10))}">
              </div>
              <div class="form-field">
                <label>Lectura estimada (minutos · auto)</label>
                <input type="number" name="readingMinutes" value="${active.readingMinutes || 10}" min="1">
              </div>
              <div class="form-field full">
                <label>Sinopsis corta (2 líneas para la tarjeta)</label>
                <textarea name="synopsis" rows="2">${escapeHtml(active.synopsis || "")}</textarea>
              </div>
              <div class="form-field full">
                <label>Epígrafe (cita de apertura/cierre)</label>
                <input type="text" name="epigraph" value="${escapeHtml(active.epigraph || "")}">
              </div>
              <div class="form-field full">
                <label>Imagen de portada</label>
                <div class="upload-row">
                  <input type="text" name="coverImage" id="story-cover-input" value="${escapeHtml(active.coverImage || "")}" placeholder="./media/covers/...">
                  <label class="file-btn">Subir imagen<input type="file" accept="image/*" id="story-cover-file"></label>
                </div>
                ${active.coverImage ? `<img src="${escapeHtml(active.coverImage)}" class="thumb-preview" alt="Portada">` : ""}
              </div>
              <div class="form-field full">
                <label>Imagen de cierre / epílogo (opcional)</label>
                <div class="upload-row">
                  <input type="text" name="endingImage" id="story-ending-input" value="${escapeHtml(active.endingImage || "")}" placeholder="./media/covers/...">
                  <label class="file-btn">Subir imagen<input type="file" accept="image/*" id="story-ending-file"></label>
                </div>
                ${active.endingImage ? `<img src="${escapeHtml(active.endingImage)}" class="thumb-preview" alt="Imagen de cierre">` : ""}
              </div>
              <div class="form-field full">
                <label>Pie de imagen de cierre (opcional)</label>
                <input type="text" name="endingCaption" value="${escapeHtml(active.endingCaption || "")}" placeholder="Texto breve bajo la ilustración final...">
              </div>
              <div class="form-field">
                <label>Playlist de YouTube (opcional)</label>
                <input type="url" name="playlistUrl" value="${escapeHtml(active.playlistUrl || "")}" placeholder="https://www.youtube.com/watch?v=...">
              </div>
              <div class="form-field">
                <label>Nota de ambientación musical</label>
                <input type="text" name="playlistNote" value="${escapeHtml(active.playlistNote || "")}" placeholder="Se recomienda escuchar esta playlist...">
              </div>
              <div class="form-field full">
                <label>Archivo PDF descargable</label>
                <div class="upload-row">
                  <input type="text" name="pdfPath" id="story-pdf-input" value="${escapeHtml(active.pdfPath || "")}" placeholder="./pdfs/historia_antologia_03.pdf">
                  <label class="file-btn">Subir PDF<input type="file" accept="application/pdf" id="story-pdf-file"></label>
                  ${
                    ctx.localStudio
                      ? `<button type="button" class="btn btn-secondary btn-sm" id="adm-gen-pdf" title="Genera el PDF maquetado con Chromium y QR">⚙ Generar PDF decorado</button>`
                      : ""
                  }
                </div>
              </div>
              <div class="form-field full">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                  <label style="margin:0;">Cuerpo del relato (Markdown: usá ### I. Título para capítulos, — para diálogos, *** para cortes de escena)</label>
                  <button type="button" class="btn btn-ghost btn-sm" id="adm-toggle-preview">${state.previewMd ? "Editar texto" : "Vista previa"}</button>
                </div>
                ${
                  state.previewMd
                    ? `<div class="editor-preview-box">${renderStoryMarkdown(active.markdown || "").html}</div>
                       <textarea name="markdown" hidden>${escapeHtml(active.markdown || "")}</textarea>`
                    : `<textarea name="markdown" id="story-md-editor" class="mono-editor">${escapeHtml(active.markdown || "")}</textarea>`
                }
              </div>
            </div>
            <div class="form-actions">
              <button type="submit" class="btn btn-primary">Guardar relato</button>
              <a class="btn btn-secondary btn-sm" href="#/relato/${encodeURIComponent(active.slug)}" target="_blank">Abrir lector</a>
              <button type="button" class="btn btn-danger btn-sm" id="adm-del-story" style="margin-left:auto;">Eliminar relato</button>
            </div>
          </form>
        `
            : `<p>Creá tu primer relato con el botón «+ Nuevo relato».</p>`
        }
      </div>
    </div>
  `;
}

function renderUnitEditorCard(u = {}) {
  const img = u.image || "";
  return `
    <div class="unit-editor-card" data-unit-card>
      <div class="unit-editor-head">
        <input type="text" data-unit-name value="${escapeHtml(u.name || "")}" placeholder="Nombre de la unidad o máquina (ej: Hunters)">
        <button type="button" class="btn btn-danger btn-sm" data-unit-remove>Eliminar</button>
      </div>
      <textarea rows="2" data-unit-desc placeholder="Descripción táctica y rol en combate...">${escapeHtml(u.description || "")}</textarea>
      <div class="unit-editor-img-row">
        <div class="unit-editor-thumb" data-unit-thumb>
          ${img ? `<img src="${escapeHtml(img)}" alt="${escapeHtml(u.name || "Unidad")}">` : `<span>Sin imagen</span>`}
        </div>
        <div class="upload-row">
          <input type="text" data-unit-img value="${escapeHtml(img)}" placeholder="./media/lore/... (opcional)">
          <label class="file-btn">Subir imagen<input type="file" accept="image/*" data-unit-file></label>
          <button type="button" class="btn btn-ghost btn-sm" data-unit-clear-img title="Quitar imagen">✕</button>
        </div>
      </div>
    </div>
  `;
}

function renderUnitsEditor(units, prefix) {
  const list = Array.isArray(units) ? units : [];
  return `
    <div class="form-field full" data-units-editor="${escapeHtml(prefix)}">
      <label>Unidades y Máquinas de Guerra (cada una puede tener su propia imagen)</label>
      <div class="unit-editor-list" data-units-list>
        ${list.map((u) => renderUnitEditorCard(u)).join("")}
      </div>
      <div style="margin-top:10px;">
        <button type="button" class="btn btn-secondary btn-sm" data-unit-add>+ Agregar unidad / máquina</button>
      </div>
    </div>
  `;
}

function renderGalleryEditorItem(item) {
  const src = typeof item === "string" ? item : item?.src || "";
  const caption = typeof item === "string" ? "" : item?.caption || "";
  return `
    <div class="gallery-editor-item" data-gal-item>
      <div class="gallery-editor-media">
        <img src="${escapeHtml(src)}" alt="${escapeHtml(caption || "Imagen")}">
        <button type="button" class="gallery-editor-del" data-gal-del title="Quitar imagen">✕</button>
      </div>
      <div class="gallery-editor-meta">
        <input type="hidden" data-gal-src value="${escapeHtml(src)}">
        <input type="text" data-gal-caption value="${escapeHtml(caption)}" placeholder="Epígrafe / descripción (opcional)">
      </div>
    </div>
  `;
}

function renderGalleryEditor(images, prefix, label, hint = "Podés seleccionar varias imágenes juntas desde tu computadora.") {
  const list = Array.isArray(images) ? images : [];
  return `
    <div class="form-field full" data-gallery-editor="${escapeHtml(prefix)}">
      <label>${escapeHtml(label)}</label>
      <div class="gallery-editor-bar">
        <label class="file-btn">+ Subir múltiples imágenes<input type="file" accept="image/*" multiple data-gal-files></label>
        <span class="gallery-editor-hint">${escapeHtml(hint)}</span>
      </div>
      <div class="gallery-editor-grid" data-gal-grid>
        ${list.map((item) => renderGalleryEditorItem(item)).join("")}
      </div>
    </div>
  `;
}

function renderDevlogTab(data) {
  const logs = data.devlog || [];
  if (!state.logId && logs.length) state.logId = logs[0].id;
  const active = logs.find((l) => l.id === state.logId) || null;
  const stories = data.stories || [];

  return `
    <div class="admin-split">
      <aside class="admin-sidebar">
        <button type="button" class="btn btn-primary btn-sm" id="adm-new-log" style="width:100%;margin-bottom:6px;">+ Nueva entrada</button>
        ${logs
          .map(
            (l) => `
          <button type="button" class="admin-list-item ${active?.id === l.id ? "active" : ""}" data-pick-log="${escapeHtml(l.id)}">
            <strong>${escapeHtml(l.title)}</strong>
            <small>${escapeHtml(l.date)} · ${escapeHtml(l.tag)}</small>
          </button>
        `
          )
          .join("")}
      </aside>
      <div class="admin-form-card">
        ${
          active
            ? `
          <form id="adm-log-form">
            <div class="form-grid">
              <div class="form-field">
                <label>Fecha</label>
                <input type="date" name="date" value="${escapeHtml(active.date || "")}" required>
              </div>
              <div class="form-field">
                <label>Etiqueta</label>
                <select name="tag">
                  ${["Relato nuevo", "Actualización de Lore", "Arte conceptual", "Mapa", "Noticia"]
                    .map((t) => `<option value="${t}" ${active.tag === t ? "selected" : ""}>${t}</option>`)
                    .join("")}
                </select>
              </div>
              <div class="form-field full">
                <label>Título de la novedad</label>
                <input type="text" name="title" value="${escapeHtml(active.title || "")}" required>
              </div>
              <div class="form-field full">
                <label>Resumen breve</label>
                <textarea name="summary" rows="2">${escapeHtml(active.summary || "")}</textarea>
              </div>
              <div class="form-field full">
                <label>Cuerpo (párrafos separados por línea en blanco)</label>
                <textarea name="body" rows="6">${escapeHtml(active.body || "")}</textarea>
              </div>
              <div class="form-field full">
                <label>Imagen principal / Portada de la noticia</label>
                <div class="upload-row">
                  <input type="text" name="image" id="log-img-input" value="${escapeHtml(active.image || "")}" placeholder="./media/uploads/...">
                  <label class="file-btn">Subir imagen<input type="file" accept="image/*" id="log-img-file"></label>
                </div>
                ${active.image ? `<img src="${escapeHtml(active.image)}" class="thumb-preview" alt="Imagen bitácora">` : ""}
              </div>
              ${renderGalleryEditor(active.images, "log-gallery", "Galería adicional (múltiples imágenes)")}
              <div class="form-field full">
                <label>Relato relacionado (opcional)</label>
                <select name="relatedStorySlug">
                  <option value="">Ninguno</option>
                  ${stories
                    .map(
                      (s) => `<option value="${escapeHtml(s.slug)}" ${active.relatedStorySlug === s.slug ? "selected" : ""}>#${escapeHtml(s.number)} · ${escapeHtml(s.title)}</option>`
                    )
                    .join("")}
                </select>
              </div>
            </div>
            <div class="form-actions">
              <button type="submit" class="btn btn-primary">Guardar noticia</button>
              <button type="button" class="btn btn-danger btn-sm" id="adm-del-log" style="margin-left:auto;">Eliminar</button>
            </div>
          </form>
        `
            : `<p>Creá una entrada nueva en la bitácora.</p>`
        }
      </div>
    </div>
  `;
}

function renderLoreTab(data) {
  const lore = data.lore || {};
  const factions = lore.factions || [];
  const targets = [
    { id: "premise", label: "01 · La Premisa y Clima" },
    ...factions.map((f) => ({ id: `fac:${f.id}`, label: `Facción · ${f.name}` })),
    { id: "xiscars", label: "El Arca · Xiscars" },
    { id: "geo", label: "Geografía Política" },
    { id: "conflicts", label: "Grandes Conflictos" },
  ];

  let editorHtml = "";
  if (state.loreTarget === "premise") {
    editorHtml = `
      <form id="adm-lore-premise">
        <div class="form-field"><label>Título</label><input type="text" name="title" value="${escapeHtml(lore.premise?.title || "")}"></div>
        <div class="form-field"><label>Párrafos de premisa (separados por línea en blanco)</label><textarea name="intro" rows="6">${escapeHtml((lore.premise?.intro || []).join("\n\n"))}</textarea></div>
        <div class="form-field"><label>Subtítulo de clima</label><input type="text" name="climateTitle" value="${escapeHtml(lore.premise?.climateTitle || "")}"></div>
        <div class="form-field"><label>Párrafos de cambio climático (separados por línea en blanco)</label><textarea name="climate" rows="6">${escapeHtml((lore.premise?.climate || []).join("\n\n"))}</textarea></div>
        <div class="form-actions"><button type="submit" class="btn btn-primary">Guardar Premisa</button></div>
      </form>
    `;
  } else if (state.loreTarget.startsWith("fac:")) {
    const fid = state.loreTarget.slice(4);
    const f = factions.find((x) => x.id === fid) || factions[0];
    editorHtml = `
      <form id="adm-lore-faction" data-fid="${escapeHtml(f.id)}">
        <div class="form-grid">
          <div class="form-field"><label>Nombre</label><input type="text" name="name" value="${escapeHtml(f.name)}"></div>
          <div class="form-field"><label>Epíteto</label><input type="text" name="epithet" value="${escapeHtml(f.epithet)}"></div>
          <div class="form-field full"><label>Resumen corto</label><input type="text" name="shortSummary" value="${escapeHtml(f.shortSummary || "")}"></div>
          <div class="form-field full">
            <label>Retrato / Ilustración principal</label>
            <div class="upload-row">
              <input type="text" name="portrait" id="fac-portrait-input" value="${escapeHtml(f.portrait || "")}">
              <label class="file-btn">Subir imagen<input type="file" accept="image/*" id="fac-portrait-file"></label>
            </div>
            ${f.portrait ? `<img src="${escapeHtml(f.portrait)}" class="thumb-preview" alt="Retrato ${escapeHtml(f.name)}">` : ""}
          </div>
          <div class="form-field full">
            <label>Ilustración principal de Máquinas de Guerra</label>
            <div class="upload-row">
              <input type="text" name="warMachineImage" id="fac-machine-input" value="${escapeHtml(f.warMachineImage || "")}">
              <label class="file-btn">Subir imagen<input type="file" accept="image/*" id="fac-machine-file"></label>
            </div>
            ${f.warMachineImage ? `<img src="${escapeHtml(f.warMachineImage)}" class="thumb-preview" alt="Máquinas ${escapeHtml(f.name)}">` : ""}
          </div>
          ${renderGalleryEditor(f.extraImages, "fac-extra", "Galería adicional de máquinas y arte (múltiples imágenes)")}
          <div class="form-field full"><label>Descripción general (párrafos separados por línea en blanco)</label><textarea name="overview" rows="6">${escapeHtml((f.overview || []).join("\n\n"))}</textarea></div>
          <div class="form-field full"><label>Rasgos / Doctrina / Cultura (formato "Etiqueta: texto", uno por línea)</label><textarea name="traits" rows="5">${escapeHtml((f.traits || []).map((t) => (t.label ? `${t.label}: ${t.text}` : t.text)).join("\n"))}</textarea></div>
          <div class="form-field full"><label>Introducción de Máquinas de Guerra</label><textarea name="warMachineIntro" rows="2">${escapeHtml(f.warMachineIntro || "")}</textarea></div>
          ${renderUnitsEditor(f.units, "fac-units")}
          <div class="form-field full"><label>Vulnerabilidad operativa</label><textarea name="weakness" rows="2">${escapeHtml(f.weakness || "")}</textarea></div>
        </div>
        <div class="form-actions"><button type="submit" class="btn btn-primary">Guardar Facción</button></div>
      </form>
    `;
  } else if (state.loreTarget === "xiscars") {
    const x = lore.xiscars || {};
    editorHtml = `
      <form id="adm-lore-xiscars">
        <div class="form-grid">
          <div class="form-field full"><label>Epíteto</label><input type="text" name="epithet" value="${escapeHtml(x.epithet || "")}"></div>
          <div class="form-field full"><label>Cita testimonial</label><input type="text" name="quote" value="${escapeHtml(x.quote || "")}"></div>
          <div class="form-field full">
            <label>Retrato principal (Guardia Humana / Directorio)</label>
            <div class="upload-row">
              <input type="text" name="portrait" id="xis-portrait-input" value="${escapeHtml(x.portrait || "")}">
              <label class="file-btn">Subir imagen<input type="file" accept="image/*" id="xis-portrait-file"></label>
            </div>
            ${x.portrait ? `<img src="${escapeHtml(x.portrait)}" class="thumb-preview" alt="Xiscars">` : ""}
          </div>
          <div class="form-field full">
            <label>Ilustración de Activos Lobotomizados</label>
            <div class="upload-row">
              <input type="text" name="activosImage" id="xis-activos-input" value="${escapeHtml(x.activosImage || "")}">
              <label class="file-btn">Subir imagen<input type="file" accept="image/*" id="xis-activos-file"></label>
            </div>
            ${x.activosImage ? `<img src="${escapeHtml(x.activosImage)}" class="thumb-preview" alt="Activos">` : ""}
          </div>
          ${renderGalleryEditor(x.extraImages, "xis-extra", "Galería adicional del Arca (múltiples imágenes)")}
          <div class="form-field full"><label>Archivo clasificado («¿Quiénes son realmente?», párrafos separados por línea en blanco)</label><textarea name="classified" rows="10">${escapeHtml((x.classified || []).join("\n\n"))}</textarea></div>
          <div class="form-field full"><label>Introducción de Fuerzas del Arca</label><textarea name="warMachineIntro" rows="2">${escapeHtml(x.warMachineIntro || "")}</textarea></div>
          ${renderUnitsEditor(x.units, "xis-units")}
          <div class="form-field full"><label>Debilidad estructural</label><textarea name="weakness" rows="2">${escapeHtml(x.weakness || "")}</textarea></div>
        </div>
        <div class="form-actions"><button type="submit" class="btn btn-primary">Guardar Xiscars</button></div>
      </form>
    `;
  } else if (state.loreTarget === "geo") {
    editorHtml = `
      <form id="adm-lore-geo">
        <div class="form-field"><label>Introducción geopolítica</label><textarea name="geographyIntro" rows="3">${escapeHtml(lore.geographyIntro || "")}</textarea></div>
        <div class="form-field"><label>Regiones (formato "Nombre: descripción", una por línea)</label><textarea name="regions" rows="8">${escapeHtml((lore.geography || []).map((g) => `${g.name}: ${g.description}`).join("\n"))}</textarea></div>
        <div class="form-actions"><button type="submit" class="btn btn-primary">Guardar Geografía</button></div>
      </form>
    `;
  } else {
    editorHtml = `
      <form id="adm-lore-conflicts">
        <div class="form-field"><label>Grandes conflictos (formato "Título: descripción", uno por línea)</label><textarea name="conflicts" rows="10">${escapeHtml((lore.conflicts || []).map((c) => `${c.title}: ${c.description}`).join("\n"))}</textarea></div>
        <div class="form-actions"><button type="submit" class="btn btn-primary">Guardar Conflictos</button></div>
      </form>
    `;
  }

  return `
    <div class="admin-split">
      <aside class="admin-sidebar">
        ${targets
          .map(
            (t) => `
          <button type="button" class="admin-list-item ${state.loreTarget === t.id ? "active" : ""}" data-pick-lore="${escapeHtml(t.id)}">
            <strong>${escapeHtml(t.label)}</strong>
          </button>
        `
          )
          .join("")}
      </aside>
      <div class="admin-form-card">${editorHtml}</div>
    </div>
  `;
}

function renderHomeTab(data) {
  const h = data.home || {};
  const stories = (data.stories || []).filter((s) => s.status !== "draft");
  return `
    <div class="admin-form-card">
      <form id="adm-home-form">
        <div class="form-grid">
          <div class="form-field"><label>Título principal</label><input type="text" name="title" value="${escapeHtml(h.title || "ZENITH")}" required></div>
          <div class="form-field"><label>Lema</label><input type="text" name="tagline" value="${escapeHtml(h.tagline || "")}"></div>
          <div class="form-field full"><label>Premisa de portada (elevator pitch)</label><textarea name="pitch" rows="3">${escapeHtml(h.pitch || "")}</textarea></div>
          <div class="form-field full">
            <label>Imagen principal (Hero)</label>
            <div class="upload-row">
              <input type="text" name="heroImage" id="home-hero-input" value="${escapeHtml(h.heroImage || "")}">
              <label class="file-btn">Subir imagen<input type="file" accept="image/*" id="home-hero-file"></label>
            </div>
            ${h.heroImage ? `<img src="${escapeHtml(h.heroImage)}" class="thumb-preview" alt="Hero">` : ""}
          </div>
          <div class="form-field">
            <label>Relato de entrada («Empezar a leer»)</label>
            <select name="featuredStorySlug">
              ${stories
                .map(
                  (s) => `<option value="${escapeHtml(s.slug)}" ${h.featuredStorySlug === s.slug ? "selected" : ""}>#${escapeHtml(s.number)} · ${escapeHtml(s.title)}</option>`
                )
                .join("")}
            </select>
          </div>
          <div class="form-field">
            <label>PDF del Compendio General</label>
            <div class="upload-row">
              <input type="text" name="compendiumPdf" id="home-pdf-input" value="${escapeHtml(h.compendiumPdf || "")}">
              <label class="file-btn">Subir PDF<input type="file" accept="application/pdf" id="home-pdf-file"></label>
            </div>
          </div>
        </div>
        <div class="form-actions"><button type="submit" class="btn btn-primary">Guardar Portada</button></div>
      </form>
    </div>
  `;
}

function renderPublishTab(ctx) {
  const gh = getGitHubConfig();
  return `
    <div class="admin-form-card">
      <h3 style="font-family:var(--font-display);margin:0 0 10px 0;">Publicación directa en GitHub Pages (Gratis)</h3>
      <p class="help-note">
        Para poder subir relatos, imágenes y noticias <strong>directamente desde la web publicada en GitHub Pages</strong> (incluso desde el celular), creá en GitHub un <em>Fine-Grained Personal Access Token</em> con permiso <strong>Contents: Read & Write</strong> únicamente para tu repositorio de Zenith. El token se guarda solo en el navegador que uses y jamás se sube al código.
      </p>
      <form id="adm-gh-form">
        <div class="form-grid">
          <div class="form-field"><label>Usuario de GitHub</label><input type="text" name="owner" value="${escapeHtml(gh.owner)}" placeholder="tu-usuario"></div>
          <div class="form-field"><label>Nombre del repositorio</label><input type="text" name="repo" value="${escapeHtml(gh.repo)}" placeholder="zenith"></div>
          <div class="form-field"><label>Rama (branch)</label><input type="text" name="branch" value="${escapeHtml(gh.branch || "main")}"></div>
          <div class="form-field"><label>Subcarpeta en el repo (vacío si subiste site/ como raíz)</label><input type="text" name="basePath" value="${escapeHtml(gh.basePath || "")}" placeholder=""></div>
          <div class="form-field full"><label>GitHub Personal Access Token (Fine-Grained)</label><input type="password" name="token" value="${escapeHtml(gh.token)}" placeholder="github_pat_..."></div>
        </div>
        <div class="form-actions">
          <button type="submit" class="btn btn-primary">Guardar y probar conexión</button>
          <button type="button" class="btn btn-danger btn-sm" id="adm-gh-clear">Desconectar token</button>
        </div>
      </form>

      <hr style="border:none;border-top:1px solid var(--border);margin:26px 0;">
      <h3 style="font-family:var(--font-display);margin:0 0 8px 0;">Estudio Local (Python 3)</h3>
      <p style="color:var(--text-muted);font-size:14px;margin:0;">
        Estado actual: <strong>${ctx.localStudio ? "CONECTADO (guardado directo en disco + generación de PDFs decorados con 1 clic)" : "No detectado (ejecutá ./iniciar-studio.sh en tu PC para activar guardado local y generación de PDFs)"}</strong>.
      </p>
    </div>
  `;
}

function renderLockedGate() {
  const gh = getGitHubConfig();
  return `
    <div class="container" style="max-width:600px;padding-top:56px;">
      <div class="admin-form-card" style="border-top:3px solid var(--accent);">
        <p class="eyebrow">ÁREA RESTRINGIDA · ZENITH</p>
        <h1 class="page-title" style="font-size:26px;margin-bottom:10px;">ACCESO DE ADMINISTRADOR</h1>
        <p style="color:var(--text-muted);font-size:14.5px;margin:0 0 18px 0;">
          Ingresá un <strong>GitHub Fine-Grained Token</strong> con permiso de escritura sobre tu repositorio para desbloquear el panel editorial, o ejecutá <code>./iniciar-studio.sh</code> en tu computadora.
        </p>
        <form id="adm-gate-form">
          <div class="form-grid">
            <div class="form-field">
              <label>Usuario de GitHub</label>
              <input type="text" name="owner" value="${escapeHtml(gh.owner || "LikeEat2023")}" required>
            </div>
            <div class="form-field">
              <label>Repositorio</label>
              <input type="text" name="repo" value="${escapeHtml(gh.repo || "zenith")}" required>
            </div>
            <div class="form-field">
              <label>Rama</label>
              <input type="text" name="branch" value="${escapeHtml(gh.branch || "main")}" required>
            </div>
            <div class="form-field">
              <label>Subcarpeta (opcional)</label>
              <input type="text" name="basePath" value="${escapeHtml(gh.basePath || "")}" placeholder="">
            </div>
            <div class="form-field full">
              <label>Token de acceso (GitHub PAT)</label>
              <input type="password" name="token" value="" placeholder="github_pat_..." required autocomplete="current-password">
            </div>
          </div>
          <div class="form-actions">
            <button type="submit" class="btn btn-primary">Verificar y entrar</button>
            <a href="#/" class="btn btn-ghost">Volver a la portada</a>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function renderAdmin(data, ctx) {
  if (!isAdminAuthorized(ctx.localStudio)) {
    return renderLockedGate();
  }
  return `
    <div class="container">
      <header class="section-header">
        <div>
          <p class="eyebrow">PANEL EDITORIAL · GESTIÓN DEL ARCHIVO</p>
          <h1 class="page-title">MODO ADMINISTRADOR</h1>
          <p class="page-lead">Subí nuevos relatos, actualizá el lore, adjuntá ilustraciones o PDFs y publicá novedades en la bitácora.</p>
        </div>
      </header>

      ${statusBannerHtml(ctx)}

      <div class="admin-tabs">
        <button type="button" class="admin-tab ${state.tab === "stories" ? "active" : ""}" data-adm-tab="stories">Relatos (${(data.stories || []).length})</button>
        <button type="button" class="admin-tab ${state.tab === "devlog" ? "active" : ""}" data-adm-tab="devlog">Bitácora (${(data.devlog || []).length})</button>
        <button type="button" class="admin-tab ${state.tab === "lore" ? "active" : ""}" data-adm-tab="lore">El Mundo (Lore)</button>
        <button type="button" class="admin-tab ${state.tab === "home" ? "active" : ""}" data-adm-tab="home">Portada</button>
        <button type="button" class="admin-tab ${state.tab === "publish" ? "active" : ""}" data-adm-tab="publish">Publicación y GitHub</button>
      </div>

      <div id="admin-tab-body">
        ${state.tab === "stories" ? renderStoriesTab(data, ctx) : ""}
        ${state.tab === "devlog" ? renderDevlogTab(data) : ""}
        ${state.tab === "lore" ? renderLoreTab(data) : ""}
        ${state.tab === "home" ? renderHomeTab(data) : ""}
        ${state.tab === "publish" ? renderPublishTab(ctx) : ""}
      </div>
    </div>
  `;
}

function wireFileUpload(root, fileInputId, targetInputId, folder, ctx) {
  const input = root.querySelector(`#${fileInputId}`);
  const target = root.querySelector(`#${targetInputId}`);
  if (!input || !target) return;
  input.addEventListener("change", async () => {
    const file = input.files?.[0];
    if (!file) return;
    try {
      ctx.toast(`Subiendo ${file.name}...`);
      const path = await uploadAssetFile(file, folder, { localStudio: ctx.localStudio });
      target.value = path;
      ctx.toast(`Archivo subido: ${path}`, "ok");
    } catch (err) {
      ctx.toast(err.message, "err");
    } finally {
      input.value = "";
    }
  });
}

function bindUnitCardEvents(card, folder, ctx) {
  const imgInput = card.querySelector("[data-unit-img]");
  const thumb = card.querySelector("[data-unit-thumb]");
  const fileInput = card.querySelector("[data-unit-file]");

  const syncThumb = () => {
    const val = (imgInput?.value || "").trim();
    if (thumb) {
      thumb.innerHTML = val ? `<img src="${escapeHtml(val)}" alt="Unidad">` : `<span>Sin imagen</span>`;
    }
  };

  imgInput?.addEventListener("input", syncThumb);

  card.querySelector("[data-unit-clear-img]")?.addEventListener("click", () => {
    if (imgInput) imgInput.value = "";
    syncThumb();
  });

  card.querySelector("[data-unit-remove]")?.addEventListener("click", () => {
    card.remove();
  });

  fileInput?.addEventListener("change", async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      ctx.toast(`Subiendo ${file.name}...`);
      const out = await uploadAssetFile(file, folder, { localStudio: ctx.localStudio });
      if (imgInput) imgInput.value = out.path;
      syncThumb();
      ctx.toast(`Imagen subida: ${out.path}`, "ok");
    } catch (err) {
      ctx.toast(err.message, "err");
    } finally {
      fileInput.value = "";
    }
  });
}

function bindUnitsEditor(root, prefix, folder, ctx) {
  const host = root.querySelector(`[data-units-editor="${prefix}"]`);
  if (!host) return;
  const list = host.querySelector("[data-units-list]");
  list.querySelectorAll("[data-unit-card]").forEach((card) => bindUnitCardEvents(card, folder, ctx));

  host.querySelector("[data-unit-add]")?.addEventListener("click", () => {
    const wrap = document.createElement("div");
    wrap.innerHTML = renderUnitEditorCard({});
    const card = wrap.firstElementChild;
    list.appendChild(card);
    bindUnitCardEvents(card, folder, ctx);
    card.querySelector("[data-unit-name]")?.focus();
  });
}

function readUnitsFromEditor(root, prefix) {
  const host = root.querySelector(`[data-units-editor="${prefix}"]`);
  if (!host) return [];
  return Array.from(host.querySelectorAll("[data-unit-card]"))
    .map((card) => {
      const name = (card.querySelector("[data-unit-name]")?.value || "").trim();
      const description = (card.querySelector("[data-unit-desc]")?.value || "").trim();
      const image = (card.querySelector("[data-unit-img]")?.value || "").trim();
      const unit = { name, description };
      if (image) unit.image = image;
      return unit;
    })
    .filter((u) => u.name || u.description || u.image);
}

function bindGalleryEditor(root, prefix, folder, ctx) {
  const host = root.querySelector(`[data-gallery-editor="${prefix}"]`);
  if (!host) return;
  const grid = host.querySelector("[data-gal-grid]");
  const fileInput = host.querySelector("[data-gal-files]");

  const bindItem = (item) => {
    item.querySelector("[data-gal-del]")?.addEventListener("click", () => item.remove());
  };

  grid.querySelectorAll("[data-gal-item]").forEach(bindItem);

  fileInput?.addEventListener("change", async () => {
    const files = Array.from(fileInput.files || []);
    if (!files.length) return;
    let uploaded = 0;
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        ctx.toast(`Subiendo imagen ${i + 1} de ${files.length}: ${file.name}...`);
        const out = await uploadAssetFile(file, folder, { localStudio: ctx.localStudio });
        const wrap = document.createElement("div");
        wrap.innerHTML = renderGalleryEditorItem({ src: out.path, caption: "" });
        const item = wrap.firstElementChild;
        grid.appendChild(item);
        bindItem(item);
        uploaded++;
      }
      ctx.toast(
        uploaded === 1 ? "1 imagen agregada a la galería" : `${uploaded} imágenes agregadas a la galería`,
        "ok"
      );
    } catch (err) {
      ctx.toast(err.message, "err");
    } finally {
      fileInput.value = "";
    }
  });
}

function readGalleryFromEditor(root, prefix) {
  const host = root.querySelector(`[data-gallery-editor="${prefix}"]`);
  if (!host) return [];
  return Array.from(host.querySelectorAll("[data-gal-item]"))
    .map((item) => ({
      src: (item.querySelector("[data-gal-src]")?.value || "").trim(),
      caption: (item.querySelector("[data-gal-caption]")?.value || "").trim(),
    }))
    .filter((x) => x.src);
}

function parseLabeledLines(text, keyA, keyB) {
  return String(text)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const idx = line.indexOf(":");
      if (idx > 0) {
        return { [keyA]: line.slice(0, idx).trim(), [keyB]: line.slice(idx + 1).trim() };
      }
      return { [keyA]: "", [keyB]: line };
    });
}

export function bindAdminEvents(root, data, ctx) {
  const rerender = () => ctx.rerenderAdmin();

  root.querySelectorAll("[data-adm-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.tab = btn.dataset.admTab;
      state.previewMd = false;
      rerender();
    });
  });

  root.querySelector("#adm-export-json")?.addEventListener("click", () => {
    downloadZenithJson(data);
    ctx.toast("Archivo zenith.json descargado", "ok");
  });

  root.querySelector("#adm-clear-draft")?.addEventListener("click", async () => {
    clearLocalDraft();
    await ctx.reloadData();
    ctx.toast("Borrador local descartado", "ok");
  });

  // ---- STORIES ----
  root.querySelectorAll("[data-pick-story]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.storyId = btn.dataset.pickStory;
      state.previewMd = false;
      rerender();
    });
  });

  root.querySelector("#adm-new-story")?.addEventListener("click", () => {
    const nextNum = String((data.stories?.length || 0) + 1).padStart(2, "0");
    const newStory = {
      id: `antologia-${Date.now().toString(36)}`,
      slug: `nuevo-relato-${nextNum}`,
      number: nextNum,
      title: `Nuevo Expediente #${nextNum}`,
      faction: "Felswand",
      factionId: "felswand",
      synopsis: "Sinopsis breve del relato...",
      epigraph: "",
      readingMinutes: 5,
      coverImage: "./media/covers/antologia-01-felswand.jpg",
      pdfPath: "",
      playlistUrl: "",
      playlistNote: "Se recomienda encarecidamente leer este relato escuchando esta playlist.",
      publishedAt: new Date().toISOString().slice(0, 10),
      featured: false,
      status: "draft",
      markdown: "### I. Primer capítulo\n\nEscribí aquí tu relato...",
    };
    data.stories = data.stories || [];
    data.stories.push(newStory);
    state.storyId = newStory.id;
    state.previewMd = false;
    rerender();
  });

  const storyForm = root.querySelector("#adm-story-form");
  if (storyForm) {
    const active = data.stories.find((s) => s.id === state.storyId);
    const mdEl = storyForm.querySelector("#story-md-editor");
    const minsEl = storyForm.querySelector('input[name="readingMinutes"]');
    const titleEl = storyForm.querySelector('input[name="title"]');
    const slugEl = storyForm.querySelector('input[name="slug"]');

    mdEl?.addEventListener("input", () => {
      if (minsEl) minsEl.value = estimateReadingMinutes(mdEl.value);
    });
    titleEl?.addEventListener("blur", () => {
      if (slugEl && slugEl.value.startsWith("nuevo-relato")) {
        slugEl.value = slugify(titleEl.value);
      }
    });

    wireFileUpload(root, "story-cover-file", "story-cover-input", "media/covers", ctx);
    wireFileUpload(root, "story-ending-file", "story-ending-input", "media/covers", ctx);
    wireFileUpload(root, "story-pdf-file", "story-pdf-input", "pdfs", ctx);

    root.querySelector("#adm-toggle-preview")?.addEventListener("click", () => {
      if (mdEl && active) active.markdown = mdEl.value;
      state.previewMd = !state.previewMd;
      rerender();
    });

    const syncStoryFromForm = () => {
      const fd = new FormData(storyForm);
      const facId = String(fd.get("factionId") || "felswand");
      const facObj = (data.lore?.factions || []).find((f) => f.id === facId);
      const facName = facObj ? facObj.name : facId === "xiscars" ? "Xiscars" : "Zenith";
      const mdVal = String(fd.get("markdown") || "");
      Object.assign(active, {
        number: String(fd.get("number") || "").trim(),
        status: String(fd.get("status") || "published"),
        title: String(fd.get("title") || "").trim(),
        slug: slugify(String(fd.get("slug") || fd.get("title") || "")),
        factionId: facId,
        faction: facName,
        publishedAt: String(fd.get("publishedAt") || ""),
        readingMinutes: Number(fd.get("readingMinutes")) || estimateReadingMinutes(mdVal),
        synopsis: String(fd.get("synopsis") || "").trim(),
        epigraph: String(fd.get("epigraph") || "").trim(),
        coverImage: String(fd.get("coverImage") || "").trim(),
        endingImage: String(fd.get("endingImage") || "").trim(),
        endingCaption: String(fd.get("endingCaption") || "").trim(),
        playlistUrl: String(fd.get("playlistUrl") || "").trim(),
        playlistNote: String(fd.get("playlistNote") || "").trim(),
        pdfPath: String(fd.get("pdfPath") || "").trim(),
        markdown: mdVal,
      });
    };

    root.querySelector("#adm-gen-pdf")?.addEventListener("click", async () => {
      syncStoryFromForm();
      try {
        ctx.toast("Generando PDF decorado con Chromium...");
        const res = await generateDecoratedPdf(active);
        active.pdfPath = res.pdfPath;
        await saveZenithData(data, { localStudio: ctx.localStudio, commitMessage: `Generar PDF de ${active.title}` });
        ctx.toast(`PDF generado: ${res.pdfPath}`, "ok");
        rerender();
      } catch (err) {
        ctx.toast(err.message, "err");
      }
    });

    storyForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      syncStoryFromForm();
      try {
        const out = await saveZenithData(data, {
          localStudio: ctx.localStudio,
          commitMessage: `Actualizar relato #${active.number}: ${active.title}`,
        });
        ctx.toast(out.message, "ok");
        rerender();
      } catch (err) {
        ctx.toast(err.message, "err");
      }
    });

    root.querySelector("#adm-del-story")?.addEventListener("click", async () => {
      if (!confirm(`¿Eliminar el relato «${active.title}»?`)) return;
      data.stories = data.stories.filter((s) => s.id !== active.id);
      state.storyId = data.stories[0]?.id || null;
      try {
        const out = await saveZenithData(data, {
          localStudio: ctx.localStudio,
          commitMessage: `Eliminar relato ${active.title}`,
        });
        ctx.toast(out.message, "ok");
        rerender();
      } catch (err) {
        ctx.toast(err.message, "err");
      }
    });
  }

  // ---- DEVLOG ----
  root.querySelectorAll("[data-pick-log]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.logId = btn.dataset.pickLog;
      rerender();
    });
  });

  root.querySelector("#adm-new-log")?.addEventListener("click", () => {
    const entry = {
      id: `log-${Date.now().toString(36)}`,
      date: new Date().toISOString().slice(0, 10),
      tag: "Noticia",
      title: "Nueva actualización del archivo",
      summary: "",
      body: "",
      image: "",
      relatedStorySlug: "",
    };
    data.devlog = data.devlog || [];
    data.devlog.unshift(entry);
    state.logId = entry.id;
    rerender();
  });

  const logForm = root.querySelector("#adm-log-form");
  if (logForm) {
    const active = data.devlog.find((l) => l.id === state.logId);
    wireFileUpload(root, "log-img-file", "log-img-input", "media/uploads", ctx);
    bindGalleryEditor(root, "log-gallery", "media/uploads", ctx);

    logForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(logForm);
      Object.assign(active, {
        date: String(fd.get("date") || ""),
        tag: String(fd.get("tag") || "Noticia"),
        title: String(fd.get("title") || "").trim(),
        summary: String(fd.get("summary") || "").trim(),
        body: String(fd.get("body") || "").trim(),
        image: String(fd.get("image") || "").trim(),
        images: readGalleryFromEditor(root, "log-gallery"),
        relatedStorySlug: String(fd.get("relatedStorySlug") || ""),
      });
      try {
        const out = await saveZenithData(data, {
          localStudio: ctx.localStudio,
          commitMessage: `Bitácora: ${active.title}`,
        });
        ctx.toast(out.message, "ok");
        rerender();
      } catch (err) {
        ctx.toast(err.message, "err");
      }
    });

    root.querySelector("#adm-del-log")?.addEventListener("click", async () => {
      if (!confirm(`¿Eliminar la entrada «${active.title}»?`)) return;
      data.devlog = data.devlog.filter((l) => l.id !== active.id);
      state.logId = data.devlog[0]?.id || null;
      try {
        const out = await saveZenithData(data, { localStudio: ctx.localStudio, commitMessage: "Eliminar entrada de bitácora" });
        ctx.toast(out.message, "ok");
        rerender();
      } catch (err) {
        ctx.toast(err.message, "err");
      }
    });
  }

  // ---- LORE ----
  root.querySelectorAll("[data-pick-lore]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.loreTarget = btn.dataset.pickLore;
      rerender();
    });
  });

  const splitParas = (s) => String(s).split(/\r?\n\r?\n/).map((x) => x.trim()).filter(Boolean);

  root.querySelector("#adm-lore-premise")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    data.lore.premise = {
      title: String(fd.get("title") || "").trim(),
      intro: splitParas(fd.get("intro")),
      climateTitle: String(fd.get("climateTitle") || "").trim(),
      climate: splitParas(fd.get("climate")),
    };
    try {
      const out = await saveZenithData(data, { localStudio: ctx.localStudio, commitMessage: "Actualizar Premisa de Zenith" });
      ctx.toast(out.message, "ok");
    } catch (err) {
      ctx.toast(err.message, "err");
    }
  });

  const facForm = root.querySelector("#adm-lore-faction");
  if (facForm) {
    wireFileUpload(root, "fac-portrait-file", "fac-portrait-input", "media/lore", ctx);
    wireFileUpload(root, "fac-machine-file", "fac-machine-input", "media/lore", ctx);
    bindGalleryEditor(root, "fac-extra", "media/lore", ctx);
    bindUnitsEditor(root, "fac-units", "media/lore", ctx);
    facForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = data.lore.factions.find((x) => x.id === facForm.dataset.fid);
      const fd = new FormData(facForm);
      Object.assign(f, {
        name: String(fd.get("name") || "").trim(),
        epithet: String(fd.get("epithet") || "").trim(),
        shortSummary: String(fd.get("shortSummary") || "").trim(),
        portrait: String(fd.get("portrait") || "").trim(),
        warMachineImage: String(fd.get("warMachineImage") || "").trim(),
        extraImages: readGalleryFromEditor(root, "fac-extra"),
        overview: splitParas(fd.get("overview")),
        traits: parseLabeledLines(fd.get("traits"), "label", "text"),
        warMachineIntro: String(fd.get("warMachineIntro") || "").trim(),
        units: readUnitsFromEditor(root, "fac-units"),
        weakness: String(fd.get("weakness") || "").trim(),
      });
      try {
        const out = await saveZenithData(data, { localStudio: ctx.localStudio, commitMessage: `Actualizar lore: ${f.name}` });
        ctx.toast(out.message, "ok");
        rerender();
      } catch (err) {
        ctx.toast(err.message, "err");
      }
    });
  }

  const xisForm = root.querySelector("#adm-lore-xiscars");
  if (xisForm) {
    wireFileUpload(root, "xis-portrait-file", "xis-portrait-input", "media/lore", ctx);
    wireFileUpload(root, "xis-activos-file", "xis-activos-input", "media/lore", ctx);
    bindGalleryEditor(root, "xis-extra", "media/lore", ctx);
    bindUnitsEditor(root, "xis-units", "media/lore", ctx);
    xisForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(xisForm);
      Object.assign(data.lore.xiscars, {
        epithet: String(fd.get("epithet") || "").trim(),
        quote: String(fd.get("quote") || "").trim(),
        portrait: String(fd.get("portrait") || "").trim(),
        activosImage: String(fd.get("activosImage") || "").trim(),
        extraImages: readGalleryFromEditor(root, "xis-extra"),
        classified: splitParas(fd.get("classified")),
        warMachineIntro: String(fd.get("warMachineIntro") || "").trim(),
        units: readUnitsFromEditor(root, "xis-units"),
        weakness: String(fd.get("weakness") || "").trim(),
      });
      try {
        const out = await saveZenithData(data, { localStudio: ctx.localStudio, commitMessage: "Actualizar lore de Xiscars" });
        ctx.toast(out.message, "ok");
        rerender();
      } catch (err) {
        ctx.toast(err.message, "err");
      }
    });
  }

  root.querySelector("#adm-lore-geo")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    data.lore.geographyIntro = String(fd.get("geographyIntro") || "").trim();
    data.lore.geography = parseLabeledLines(fd.get("regions"), "name", "description");
    try {
      const out = await saveZenithData(data, { localStudio: ctx.localStudio, commitMessage: "Actualizar Geografía" });
      ctx.toast(out.message, "ok");
    } catch (err) {
      ctx.toast(err.message, "err");
    }
  });

  root.querySelector("#adm-lore-conflicts")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    data.lore.conflicts = parseLabeledLines(fd.get("conflicts"), "title", "description");
    try {
      const out = await saveZenithData(data, { localStudio: ctx.localStudio, commitMessage: "Actualizar Conflictos" });
      ctx.toast(out.message, "ok");
    } catch (err) {
      ctx.toast(err.message, "err");
    }
  });

  // ---- HOME ----
  const homeForm = root.querySelector("#adm-home-form");
  if (homeForm) {
    wireFileUpload(root, "home-hero-file", "home-hero-input", "media/covers", ctx);
    wireFileUpload(root, "home-pdf-file", "home-pdf-input", "pdfs", ctx);
    homeForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(homeForm);
      data.home = {
        title: String(fd.get("title") || "ZENITH").trim(),
        tagline: String(fd.get("tagline") || "").trim(),
        pitch: String(fd.get("pitch") || "").trim(),
        heroImage: String(fd.get("heroImage") || "").trim(),
        featuredStorySlug: String(fd.get("featuredStorySlug") || ""),
        compendiumPdf: String(fd.get("compendiumPdf") || "").trim(),
      };
      try {
        const out = await saveZenithData(data, { localStudio: ctx.localStudio, commitMessage: "Actualizar portada de Zenith" });
        ctx.toast(out.message, "ok");
        rerender();
      } catch (err) {
        ctx.toast(err.message, "err");
      }
    });
  }

  // ---- GITHUB PUBLISH CONFIG ----
  root.querySelector("#adm-gh-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const cfg = {
      owner: String(fd.get("owner") || "").trim(),
      repo: String(fd.get("repo") || "").trim(),
      branch: String(fd.get("branch") || "main").trim(),
      basePath: String(fd.get("basePath") || "").trim(),
      token: String(fd.get("token") || "").trim(),
    };
    saveGitHubConfig({ ...cfg, verified: false });
    try {
      const info = await testGitHubConnection(cfg);
      saveGitHubConfig({ ...cfg, verified: true });
      ctx.toast(`Conectado a ${info.fullName} (escritura verificada)`, "ok");
      rerender();
    } catch (err) {
      ctx.toast(err.message, "err");
    }
  });

  root.querySelector("#adm-gh-clear")?.addEventListener("click", () => {
    clearGitHubConfig();
    ctx.toast("Credenciales de GitHub eliminadas de este navegador", "ok");
    rerender();
  });

  root.querySelector("#adm-lock-session")?.addEventListener("click", () => {
    clearGitHubConfig();
    ctx.toast("Sesión de administrador cerrada", "ok");
    rerender();
  });

  root.querySelector("#adm-gate-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const cfg = {
      owner: String(fd.get("owner") || "").trim(),
      repo: String(fd.get("repo") || "").trim(),
      branch: String(fd.get("branch") || "main").trim(),
      basePath: String(fd.get("basePath") || "").trim(),
      token: String(fd.get("token") || "").trim(),
      verified: false,
    };
    try {
      ctx.toast("Verificando permisos en GitHub...");
      const info = await testGitHubConnection(cfg);
      saveGitHubConfig({ ...cfg, verified: true });
      ctx.toast(`Acceso concedido (${info.fullName})`, "ok");
      rerender();
    } catch (err) {
      clearGitHubConfig();
      ctx.toast(err.message, "err");
    }
  });
}

