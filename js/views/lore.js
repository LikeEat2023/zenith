import { escapeHtml } from "../markdown.js";

function renderUnitItem(u, factionName) {
  const caption = u.name ? `${u.name} — ${factionName}` : factionName;
  if (u.image) {
    return `
      <li class="has-img">
        <figure class="unit-thumb" data-lightbox="${escapeHtml(u.image)}" data-caption="${escapeHtml(caption)}">
          <img src="${escapeHtml(u.image)}" alt="${escapeHtml(u.name || factionName)}" loading="lazy">
        </figure>
        <div class="unit-copy">
          ${u.name ? `<strong>${escapeHtml(u.name)}</strong>` : ""}
          <span>${escapeHtml(u.description)}</span>
        </div>
      </li>
    `;
  }
  return `
    <li>
      ${u.name ? `<strong>${escapeHtml(u.name)}</strong>` : ""}
      <span>${escapeHtml(u.description)}</span>
    </li>
  `;
}

function renderFactionCard(f) {
  return `
    <div class="faction-detail" style="--faction-color:${escapeHtml(f.accentColor || "#9e4429")}">
      <div class="faction-detail-top">
        <figure class="art-frame" data-lightbox="${escapeHtml(f.portrait)}" data-caption="${escapeHtml(f.name)} — ${escapeHtml(f.epithet)}">
          <img src="${escapeHtml(f.portrait)}" alt="${escapeHtml(f.name)}">
          <figcaption>Clic para ampliar · ${escapeHtml(f.name)}</figcaption>
        </figure>
        <div>
          <h3 class="faction-heading">${escapeHtml(f.name)}</h3>
          <p class="faction-epithet">«${escapeHtml(f.epithet)}»</p>
          ${(f.overview || []).map((p) => `<p style="font-family:var(--font-serif);color:#d7d0c3;margin:0 0 12px 0;">${escapeHtml(p)}</p>`).join("")}
          <div class="trait-list">
            ${(f.traits || [])
              .map(
                (t) => `
              <div class="trait-item">
                ${t.label ? `<strong>${escapeHtml(t.label)}:</strong> ` : ""}${escapeHtml(t.text)}
              </div>
            `
              )
              .join("")}
          </div>
        </div>
      </div>

      ${
        f.units && f.units.length
          ? `
        <div class="machines-section">
          <div>
            <p class="eyebrow">DOCTRINA Y ARSENAL</p>
            <h4 style="font-family:var(--font-display);font-size:19px;margin:0 0 10px 0;">Unidades y Máquinas de Guerra</h4>
            ${f.warMachineIntro ? `<p style="font-family:var(--font-serif);color:var(--text-muted);margin:0 0 12px 0;">${escapeHtml(f.warMachineIntro)}</p>` : ""}
            <ul class="units-list">
              ${f.units.map((u) => renderUnitItem(u, f.name)).join("")}
            </ul>
            ${f.weakness ? `<div class="weakness-box"><strong>Vulnerabilidad operativa:</strong> ${escapeHtml(f.weakness)}</div>` : ""}
          </div>
          <div style="display:grid;gap:14px;">
            ${
              f.warMachineImage
                ? `
              <figure class="art-frame" data-lightbox="${escapeHtml(f.warMachineImage)}" data-caption="Máquinas de guerra — ${escapeHtml(f.name)}">
                <img src="${escapeHtml(f.warMachineImage)}" alt="Máquinas de guerra ${escapeHtml(f.name)}" loading="lazy">
                <figcaption>Archivo técnico · ${escapeHtml(f.name)} (ampliar)</figcaption>
              </figure>
            `
                : ""
            }
            ${(f.extraImages || [])
              .map(
                (ex) => `
              <figure class="art-frame" data-lightbox="${escapeHtml(ex.src)}" data-caption="${escapeHtml(ex.caption || f.name)}">
                <img src="${escapeHtml(ex.src)}" alt="${escapeHtml(ex.caption || f.name)}" loading="lazy">
                <figcaption>${escapeHtml(ex.caption || "")}</figcaption>
              </figure>
            `
              )
              .join("")}
          </div>
        </div>
      `
          : ""
      }
    </div>
  `;
}

function renderXiscarsCard(x) {
  return `
    <div class="faction-detail" style="--faction-color:#9aa6b2">
      <div class="faction-detail-top">
        <div style="display:grid;gap:14px;">
          <figure class="art-frame" data-lightbox="${escapeHtml(x.portrait)}" data-caption="Los Xiscars — Guardia Humana y Directorio del Arca">
            <img src="${escapeHtml(x.portrait)}" alt="Xiscars">
            <figcaption>Emisarios y Guardia Humana del Arca</figcaption>
          </figure>
          ${
            x.activosImage
              ? `
            <figure class="art-frame" data-lightbox="${escapeHtml(x.activosImage)}" data-caption="Activos Lobotomizados del Directorio">
              <img src="${escapeHtml(x.activosImage)}" alt="Activos Lobotomizados" loading="lazy">
              <figcaption>Activos Lobotomizados (ampliar)</figcaption>
            </figure>
          `
              : ""
          }
        </div>
        <div>
          <h3 class="faction-heading">${escapeHtml(x.name)}</h3>
          <p class="faction-epithet">${escapeHtml(x.epithet)}</p>
          ${x.quote ? `<blockquote style="margin:0 0 16px 0;padding:10px 14px;border-left:3px solid #9aa6b2;background:rgba(255,255,255,0.03);font-style:italic;color:var(--text-muted);">${escapeHtml(x.quote)}</blockquote>` : ""}
          ${(x.sections || [])
            .map(
              (sec) => `
            <h4 style="font-family:var(--font-display);font-size:16px;color:var(--text);margin:16px 0 8px 0;">${escapeHtml(sec.title)}</h4>
            ${(sec.paragraphs || []).map((p) => `<p style="font-family:var(--font-serif);color:#d4dce3;margin:0 0 10px 0;">${escapeHtml(p)}</p>`).join("")}
          `
            )
            .join("")}

          <details class="classified-box">
            <summary>ARCHIVO CLASIFICADO · ${escapeHtml(x.classifiedTitle || "¿Quiénes son realmente?")}</summary>
            <div class="classified-body">
              ${(x.classified || []).map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
            </div>
          </details>
        </div>
      </div>

      ${
        x.units && x.units.length
          ? `
        <div class="machines-section" ${(x.extraImages || []).length ? "" : 'style="grid-template-columns:1fr;"'}>
          <div>
            <p class="eyebrow">DOCTRINA DE ESCASEZ EXTREMA</p>
            <h4 style="font-family:var(--font-display);font-size:19px;margin:0 0 10px 0;">Fuerzas del Arca</h4>
            ${x.warMachineIntro ? `<p style="font-family:var(--font-serif);color:var(--text-muted);margin:0 0 12px 0;">${escapeHtml(x.warMachineIntro)}</p>` : ""}
            <ul class="units-list">
              ${x.units.map((u) => renderUnitItem(u, x.name || "Xiscars")).join("")}
            </ul>
            ${x.weakness ? `<div class="weakness-box"><strong>Debilidad estructural:</strong> ${escapeHtml(x.weakness)}</div>` : ""}
          </div>
          ${
            (x.extraImages || []).length
              ? `
            <div style="display:grid;gap:14px;">
              ${x.extraImages
                .map(
                  (ex) => `
                <figure class="art-frame" data-lightbox="${escapeHtml(ex.src)}" data-caption="${escapeHtml(ex.caption || x.name || "Xiscars")}">
                  <img src="${escapeHtml(ex.src)}" alt="${escapeHtml(ex.caption || x.name || "Xiscars")}" loading="lazy">
                  ${ex.caption ? `<figcaption>${escapeHtml(ex.caption)}</figcaption>` : ""}
                </figure>
              `
                )
                .join("")}
            </div>
          `
              : ""
          }
        </div>
      `
          : ""
      }
    </div>
  `;
}

export function renderLore(data, params = {}) {
  const lore = data.lore || {};
  const factions = lore.factions || [];
  const xiscars = lore.xiscars;
  const activeId = params.faccion || (factions[0]?.id ?? "felswand");

  const selectedHtml =
    activeId === "xiscars" && xiscars
      ? renderXiscarsCard(xiscars)
      : renderFactionCard(factions.find((f) => f.id === activeId) || factions[0]);

  return `
    <div class="container">
      <header class="section-header">
        <div>
          <p class="eyebrow">EXPEDIENTE GENERAL · CONTEXTO DEL UNIVERSO</p>
          <h1 class="page-title">EL MUNDO DE ZENITH</h1>
          <p class="page-lead">Guía ordenada de la premisa, los cinco pueblos nativos, la llegada del Arca, la geografía y los frentes activos.</p>
        </div>
        ${
          data.home?.compendiumPdf
            ? `<a href="${escapeHtml(data.home.compendiumPdf)}" target="_blank" rel="noopener" class="btn btn-secondary btn-sm">Descargar Compendio Completo (PDF)</a>`
            : ""
        }
      </header>

      <section class="lore-premise-grid">
        <article class="panel-card accent-left">
          <p class="eyebrow">01 · PREMISA</p>
          <h3>${escapeHtml(lore.premise?.title || "La Premisa")}</h3>
          ${(lore.premise?.intro || []).map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
        </article>
        <article class="panel-card">
          <p class="eyebrow">02 · COLAPSO AMBIENTAL</p>
          <h3>${escapeHtml(lore.premise?.climateTitle || "El cambio climático regional")}</h3>
          ${(lore.premise?.climate || []).map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
        </article>
      </section>

      <section id="facciones-archivo">
        <div class="section-bar">
          <h2>PUEBLOS NATIVOS Y EL ARCA</h2>
          <span style="font-family:var(--font-mono);font-size:11px;color:var(--text-muted);">SELECCIONÁ UNA FACCIÓN</span>
        </div>
        <div class="faction-tabs" role="tablist">
          ${factions
            .map(
              (f) => `
            <button type="button" class="faction-tab ${activeId === f.id ? "active" : ""}" data-select-faction="${escapeHtml(f.id)}">
              ${escapeHtml(f.name)}
            </button>
          `
            )
            .join("")}
          ${
            xiscars
              ? `<button type="button" class="faction-tab ${activeId === "xiscars" ? "active" : ""}" data-select-faction="xiscars">Xiscars (El Arca)</button>`
              : ""
          }
        </div>
        <div id="faction-detail-host">
          ${selectedHtml}
        </div>
      </section>

      <section style="margin-bottom:42px;">
        <div class="section-bar">
          <h2>GEOGRAFÍA Y MOSAICO POLÍTICO</h2>
        </div>
        ${lore.geographyIntro ? `<p style="font-family:var(--font-serif);color:var(--text-muted);max-width:74ch;margin:0 0 18px 0;">${escapeHtml(lore.geographyIntro)}</p>` : ""}
        <div class="two-col-cards">
          ${(lore.geography || [])
            .map(
              (g) => `
            <article class="panel-card">
              <h3>${escapeHtml(g.name)}</h3>
              <p>${escapeHtml(g.description)}</p>
            </article>
          `
            )
            .join("")}
        </div>
      </section>

      <section>
        <div class="section-bar">
          <h2>GRANDES CONFLICTOS EN CURSO</h2>
        </div>
        <div class="two-col-cards">
          ${(lore.conflicts || [])
            .map(
              (c) => `
            <article class="panel-card accent-left">
              <h3>${escapeHtml(c.title)}</h3>
              <p>${escapeHtml(c.description)}</p>
            </article>
          `
            )
            .join("")}
        </div>
      </section>
    </div>
  `;
}

export function bindLoreEvents(root, data) {
  root.querySelectorAll("[data-select-faction]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const fid = btn.dataset.selectFaction;
      const host = root.querySelector("#faction-detail-host");
      root.querySelectorAll("[data-select-faction]").forEach((b) => b.classList.toggle("active", b === btn));
      if (fid === "xiscars" && data.lore?.xiscars) {
        host.innerHTML = renderXiscarsCard(data.lore.xiscars);
      } else {
        const fac = (data.lore?.factions || []).find((f) => f.id === fid);
        if (fac) host.innerHTML = renderFactionCard(fac);
      }
      history.replaceState(null, "", `#/mundo?faccion=${encodeURIComponent(fid)}`);
    });
  });
}

