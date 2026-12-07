/**
 * Zero-dependency Zenith Markdown renderer & reading-time estimator.
 */

export function escapeHtml(str = "") {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function slugify(str = "") {
  return String(str)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "relato";
}

export function estimateReadingMinutes(md = "") {
  const words = String(md).trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 225));
}

function inlineMd(text) {
  let out = escapeHtml(text);
  out = out.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  out = out.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  out = out.replace(/\*(.+?)\*/g, "<em>$1</em>");
  out = out.replace(/`(.+?)`/g, '<code class="inline-code">$1</code>');
  return out;
}

function barcodeSvg() {
  const bars = [2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1, 2, 2, 1, 3, 1, 1, 2, 1, 3, 1, 2];
  let x = 0;
  const rects = [];
  bars.forEach((w, idx) => {
    if (idx % 2 === 0) {
      rects.push(`<rect x="${x}" y="0" width="${w}" height="28" fill="currentColor"/>`);
    }
    x += w + 1;
  });
  return `<svg viewBox="0 0 ${x} 28" width="160" height="28" style="display:block;margin:6px auto 4px;" aria-hidden="true">${rects.join("")}</svg>`;
}

/**
 * Renders Zenith story Markdown into editorial HTML + chapter list for TOC.
 */
export function renderStoryMarkdown(md = "") {
  const lines = String(md).split(/\r?\n/);
  const blocks = [];
  const chapters = [];
  let firstPara = false;

  for (const raw of lines) {
    const s = raw.trim();
    if (!s) continue;
    if (s === "---") continue;

    if (s.startsWith("### ")) {
      firstPara = true;
      const heading = s.slice(4).trim();
      const match = heading.match(/^([IVXLC0-9]+)\.\s+(.+)$/);
      const num = match ? match[1] : String(chapters.length + 1);
      const title = match ? match[2] : heading;
      const id = `cap-${slugify(num + "-" + title)}`;
      chapters.push({ id, num, title });
      blocks.push(`
        <header id="${id}" class="reader-chapter">
          <div class="reader-chapter-kicker">CAPÍTULO ${escapeHtml(num)}</div>
          <h2>${escapeHtml(title)}</h2>
          <div class="reader-chapter-rule"></div>
        </header>
      `);
      continue;
    }

    if (s === "***") {
      blocks.push('<div class="reader-scene-break" aria-hidden="true">◆ ✦ ◆</div>');
      continue;
    }

    if (s.startsWith("`") && s.endsWith("`") && s.length > 2) {
      const code = s.slice(1, -1);
      if (/^XS-\d+/i.test(code)) {
        blocks.push(`
          <div class="reader-plate">
            <div class="reader-plate-label">REGISTRO BIOMÉTRICO DE ACTIVO</div>
            <div class="reader-plate-code">${barcodeSvg()}${escapeHtml(code)}</div>
          </div>
        `);
      } else {
        blocks.push(`
          <div class="reader-plate">
            <div class="reader-plate-label">REGISTRO DE CAMPO</div>
            <div class="reader-plate-code">${escapeHtml(code)}</div>
          </div>
        `);
      }
      continue;
    }

    if (s.startsWith("> ")) {
      blocks.push(`<blockquote style="border-left:3px solid var(--r-accent);padding-left:14px;font-style:italic;color:var(--r-muted);">${inlineMd(s.slice(2))}</blockquote>`);
      continue;
    }

    let cls = "";
    if (firstPara) {
      cls = "dropcap";
      firstPara = false;
    } else if (s.startsWith("—")) {
      cls = "dialogue";
    }
    blocks.push(`<p${cls ? ` class="${cls}"` : ""}>${inlineMd(s)}</p>`);
  }

  return { html: blocks.join("\n"), chapters };
}

export function renderSimpleMarkdown(md = "") {
  const paras = String(md).split(/\r?\n\r?\n/).map((p) => p.trim()).filter(Boolean);
  return paras.map((p) => `<p>${inlineMd(p.replace(/\r?\n/g, " "))}</p>`).join("\n");
}

