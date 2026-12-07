#!/usr/bin/env python3
"""Reusable decorated PDF generator for any story in Zenith's zenith.json."""

from __future__ import annotations

import base64
import html
import io
import mimetypes
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

FACTION_THEMES = {
    "felswand": {
        "cover_bg": "#14171c",
        "cover_bg_top": "#101318",
        "cover_bg_mid": "#171b22",
        "cover_glow": "rgba(213, 190, 138, 0.09)",
        "accent": "#8a3b24",
        "accent_soft": "#c2785d",
        "accent_light": "#e09278",
        "paper": "#f6f2e8",
        "paper_card": "#efeae0",
        "border": "#d4cbb8",
        "frame_outer": "#6c5f4c",
        "eyebrow": "ARCHIVOS DEL SUBSUELO · CONFEDERACIÓN FELSWAND",
        "lore_title": "Nota de universo · Los Felswand",
        "lore_note": (
            "Bípedos topoides de complexión ancha, baja estatura y pelaje denso adaptado al "
            "subsuelo profundo. Sus ojos pequeños sufren bajo la claridad diurna o los focos "
            "intensos —por lo que combaten con visores ópticos ahumados—, mientras sus hocicos "
            "táctiles leen la vibración de la roca y el flujo de aire en las minas."
        ),
    },
    "urks": {
        "cover_bg": "#0f141a",
        "cover_bg_top": "#0b1016",
        "cover_bg_mid": "#16202a",
        "cover_glow": "rgba(180, 122, 68, 0.11)",
        "accent": "#345d78",
        "accent_soft": "#7aa5c2",
        "accent_light": "#e3a063",
        "paper": "#f4f5f6",
        "paper_card": "#eaeef1",
        "border": "#cbd3da",
        "frame_outer": "#5a6d7d",
        "eyebrow": "ARCHIVOS DEL CONTINENTE POLAR · CLANES DEL FRÍO",
        "lore_title": "Nota de universo · Los Urks",
        "lore_note": (
            "Humanoides macizos de pelaje denso escarchado, nariz chata y pupilas rectangulares "
            "horizontales que les otorgan visión panorámica. El avance polar convirtió a los "
            "generadores térmicos en el corazón vital de sus ciudades: en sus guerras civiles "
            "rige la regla tácita de nunca bombardear la caldera central."
        ),
    },
    "default": {
        "cover_bg": "#14171c",
        "cover_bg_top": "#101318",
        "cover_bg_mid": "#171b22",
        "cover_glow": "rgba(213, 190, 138, 0.09)",
        "accent": "#8a3b24",
        "accent_soft": "#c2785d",
        "accent_light": "#e09278",
        "paper": "#f6f2e8",
        "paper_card": "#efeae0",
        "border": "#d4cbb8",
        "frame_outer": "#6c5f4c",
        "eyebrow": "ARCHIVOS DE CAMPO · UNIVERSO ZENITH",
        "lore_title": "Nota de universo · Zenith",
        "lore_note": (
            "Zenith es un planeta industrializado y ecológicamente exhausto donde cinco pueblos "
            "nativos libran guerras interminables por los recursos materiales de su supervivencia "
            "bajo la sombra del Arca caída."
        ),
    },
}


def inline_md(text: str) -> str:
    escaped = html.escape(text, quote=False)
    escaped = re.sub(r"\*\*\*(.+?)\*\*\*", r"<strong><em>\1</em></strong>", escaped)
    escaped = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", escaped)
    escaped = re.sub(r"\*(.+?)\*", r"<em>\1</em>", escaped)
    escaped = re.sub(r"`(.+?)`", r'<code class="inline-code">\1</code>', escaped)
    return escaped


def barcode_svg() -> str:
    bars = [2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1, 2, 2, 1, 3, 1, 1, 2, 1, 3, 1, 2]
    x = 0
    rects = []
    for idx, w in enumerate(bars):
        if idx % 2 == 0:
            rects.append(f'<rect x="{x}" y="0" width="{w}" height="28" fill="#161a1d"/>')
        x += w + 1
    return (
        f'<svg class="specimen-barcode" viewBox="0 0 {x} 28" '
        f'width="160" height="28" xmlns="http://www.w3.org/2000/svg">'
        + "".join(rects)
        + "</svg>"
    )


def chapter_crest_svg(accent: str) -> str:
    return (
        f'<svg class="chapter-crest" viewBox="0 0 120 20" width="96" height="16" aria-hidden="true">'
        f'<line x1="0" y1="10" x2="44" y2="10" stroke="{accent}" stroke-width="1"/>'
        f'<polygon points="48,10 53,5 58,10 53,15" fill="none" stroke="#23282e" stroke-width="1.2"/>'
        f'<polygon points="56,10 60,3 64,10 60,17" fill="{accent}"/>'
        f'<polygon points="62,10 67,5 72,10 67,15" fill="none" stroke="#23282e" stroke-width="1.2"/>'
        f'<line x1="76" y1="10" x2="120" y2="10" stroke="{accent}" stroke-width="1"/>'
        f"</svg>"
    )


def generate_qr_svg(url: str, bg_hex: str) -> str:
    if not url or not shutil.which("qrencode"):
        return ""
    out = subprocess.check_output(
        [
            "qrencode",
            "-t",
            "SVG",
            "-m",
            "1",
            "--foreground=1a1d21",
            f"--background={bg_hex.lstrip('#')}",
            url,
        ]
    ).decode("utf-8")
    return re.sub(r"<\?xml[^>]+\?>\s*", "", out)


def parse_markdown_body(md_text: str, accent: str) -> tuple[str, list[dict]]:
    lines = md_text.splitlines()
    blocks: list[str] = []
    chapters: list[dict] = []
    first_para = False
    first_chapter = True

    for raw in lines:
        s = raw.strip()
        if not s:
            continue
        if s.startswith("# ") or s.startswith("## ") or s.startswith(">"):
            continue
        if s == "---":
            continue
        if s.startswith("*FIN DEL EXPEDIENTE"):
            break

        if s.startswith("### "):
            first_para = True
            heading = s[4:].strip()
            m = re.match(r"^([IVXLC0-9]+)\.\s+(.+)$", heading)
            if m:
                num, title = m.group(1), m.group(2)
            else:
                num, title = str(len(chapters) + 1), heading
            chapters.append({"num": num, "title": title})
            if not first_chapter:
                blocks.append('<div class="chapter-spacer"></div>')
            first_chapter = False
            blocks.append(
                f"""
                <header id="cap-{html.escape(num)}" class="chapter-head">
                  {chapter_crest_svg(accent)}
                  <div class="chapter-kicker">CAPÍTULO {html.escape(num)}</div>
                  <h2 class="chapter-title">{html.escape(title)}</h2>
                  <div class="chapter-rule"></div>
                </header>
                """
            )
            continue

        if s == "***":
            blocks.append(
                f"""
                <div class="scene-break" aria-hidden="true">
                  <span class="sb-line"></span>
                  <svg viewBox="0 0 48 16" width="38" height="13">
                    <polygon points="8,8 13,3 18,8 13,13" fill="none" stroke="{accent}" stroke-width="1.2"/>
                    <polygon points="20,8 24,2 28,8 24,14" fill="{accent}"/>
                    <polygon points="30,8 35,3 40,8 35,13" fill="none" stroke="{accent}" stroke-width="1.2"/>
                  </svg>
                  <span class="sb-line"></span>
                </div>
                """
            )
            continue

        if s.startswith("`") and s.endswith("`") and len(s) > 2:
            plate_txt = s[1:-1]
            if re.match(r"^XS-\d+", plate_txt):
                blocks.append(
                    f"""
                    <div class="artifact-plate specimen-plate">
                      <div class="plate-label">REGISTRO BIOMÉTRICO DE ACTIVO</div>
                      {barcode_svg()}
                      <div class="specimen-code">{html.escape(plate_txt)}</div>
                    </div>
                    """
                )
            else:
                blocks.append(
                    f"""
                    <div class="artifact-plate stencil-plate">
                      <div class="plate-label">REGISTRO DE CAMPO</div>
                      <div class="plate-value">{html.escape(plate_txt)}</div>
                    </div>
                    """
                )
            continue

        cls = "prose"
        if first_para:
            cls = "dropcap"
            first_para = False
        elif s.startswith("—"):
            cls = "dialogue"
        blocks.append(f'<p class="{cls}">{inline_md(s)}</p>')

    return "\n".join(blocks), chapters


def image_to_data_uri(img_path: Path | None) -> str:
    if not img_path or not img_path.exists():
        return ""
    mime, _ = mimetypes.guess_type(str(img_path))
    mime = mime or "image/jpeg"
    b64 = base64.b64encode(img_path.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{b64}"


def build_story_html(
    story: dict,
    site_dir: Path,
    chapter_pages: dict[str, int] | None = None,
) -> str:
    faction_key = (story.get("factionId") or "default").lower()
    theme = FACTION_THEMES.get(faction_key, FACTION_THEMES["default"])

    number = str(story.get("number") or "01")
    title = story.get("title") or "Sin título"
    faction_name = story.get("faction") or "Zenith"
    epigraph = story.get("epigraph") or "Un mundo en guerra. Un planeta en agonía."
    synopsis = story.get("synopsis") or ""
    reading_mins = story.get("readingMinutes") or 15
    playlist_url = (story.get("playlistUrl") or "").strip()
    playlist_note = (
        story.get("playlistNote")
        or "Para sumergirte por completo en la atmósfera del relato, se recomienda encarecidamente acompañar la lectura con la siguiente lista musical:"
    )

    cover_rel = (story.get("coverImage") or "").lstrip("./")
    cover_path = site_dir / cover_rel if cover_rel else None
    cover_uri = image_to_data_uri(cover_path)

    ending_rel = (story.get("endingImage") or "").lstrip("./")
    ending_path = site_dir / ending_rel if ending_rel else None
    ending_uri = image_to_data_uri(ending_path)
    ending_caption = (story.get("endingCaption") or "").strip()

    body_html, chapters = parse_markdown_body(story.get("markdown") or "", theme["accent"])
    qr_svg = generate_qr_svg(playlist_url, theme["paper"]) if playlist_url else ""

    playlist_block = ""
    if playlist_url:
        qr_col = (
            f'<div class="soundtrack-qr-box">{qr_svg}<div class="qr-caption">Escanear QR</div></div>'
            if qr_svg
            else ""
        )
        playlist_block = f"""
        <aside class="soundtrack-card">
          <div class="soundtrack-info">
            <div class="soundtrack-badge">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="{theme['accent_light']}" stroke-width="2.2">
                <path d="M3 18v-6a9 9 0 0 1 18 0v6"/>
                <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/>
              </svg>
              <span>AMBIENTACIÓN SONORA RECOMENDADA</span>
            </div>
            <h3 class="soundtrack-heading">Escuchá esta playlist mientras leés el relato</h3>
            <p class="soundtrack-copy">{html.escape(playlist_note)}</p>
            <div class="soundtrack-actions">
              <a class="playlist-btn" href="{html.escape(playlist_url)}">▶ Reproducir Playlist en YouTube</a>
              <a class="playlist-url" href="{html.escape(playlist_url)}">{html.escape(playlist_url)}</a>
            </div>
          </div>
          {qr_col}
        </aside>
        """

    toc_items = []
    for ch in chapters:
        pg_html = ""
        if chapter_pages and ch["num"] in chapter_pages:
            pg_html = f'<span class="toc-pg">Pág. {chapter_pages[ch["num"]]}</span>'
        toc_items.append(
            f'<a class="toc-item" href="#cap-{html.escape(ch["num"])}">'
            f'<span><strong>{html.escape(ch["num"])}.</strong> {html.escape(ch["title"])}</span>'
            f"{pg_html}</a>"
        )
    toc_block = (
        f'<div class="preface-toc"><div class="preface-toc-title">Índice de capítulos</div>'
        f'<div class="toc-grid">{"".join(toc_items)}</div></div>'
        if toc_items
        else ""
    )

    cover_art_block = (
        f'<div class="cover-art-wrap"><div class="cover-art-inner">'
        f'<img src="{cover_uri}" alt="Portada — {html.escape(title)}">'
        f"</div></div>"
        if cover_uri
        else ""
    )

    ending_art_block = ""
    if ending_uri:
        cap_html = (
            f'<figcaption class="ending-art-cap">{html.escape(ending_caption)}</figcaption>'
            if ending_caption
            else ""
        )
        ending_art_block = f"""
        <figure class="ending-art-wrap">
          <div class="ending-art-frame">
            <div class="ending-art-inner">
              <img src="{ending_uri}" alt="Ilustración final — {html.escape(title)}">
            </div>
          </div>
          {cap_html}
        </figure>
        """

    colophon_playlist = (
        f' · Banda sonora sugerida: <a href="{html.escape(playlist_url)}">YouTube Playlist</a>'
        if playlist_url
        else ""
    )

    return f"""<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8">
  <title>ZENITH — Antología #{html.escape(number)}: {html.escape(title)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700;800&family=Gelasio:ital,wght@0,400;0,600;0,700;1,400&family=Inter:wght@400;600;700&display=swap" rel="stylesheet">
  <style>
    @page {{
      size: A4 portrait;
      margin: 21mm 20mm 21mm 20mm;
      background-color: {theme['paper']};

      @top-left {{
        content: "ZENITH · ANTOLOGÍA #{html.escape(number)}";
        font-family: "Inter", "Liberation Sans", sans-serif;
        font-size: 7.5pt;
        font-weight: 600;
        letter-spacing: 1.5px;
        color: #646a70;
        border-bottom: 0.75pt solid {theme['border']};
        padding-bottom: 5px;
        vertical-align: bottom;
      }}

      @top-right {{
        content: "{html.escape(title.upper())}";
        font-family: "Inter", "Liberation Sans", sans-serif;
        font-size: 7.5pt;
        font-weight: 600;
        letter-spacing: 1.4px;
        color: {theme['accent']};
        border-bottom: 0.75pt solid {theme['border']};
        padding-bottom: 5px;
        vertical-align: bottom;
      }}

      @bottom-left {{
        content: "EXPEDIENTE N.º {html.escape(number)} · {html.escape(faction_name.upper())}";
        font-family: "Inter", "Liberation Sans", sans-serif;
        font-size: 7.5pt;
        letter-spacing: 1.1px;
        color: #646a70;
        border-top: 0.75pt solid {theme['border']};
        padding-top: 6px;
        vertical-align: top;
      }}

      @bottom-center {{
        content: "◆";
        font-family: "C059", Georgia, serif;
        font-size: 7.5pt;
        color: {theme['accent']};
        border-top: 0.75pt solid {theme['border']};
        padding-top: 5px;
        vertical-align: top;
      }}

      @bottom-right {{
        content: "Página " counter(page) " de " counter(pages);
        font-family: "Inter", "Liberation Sans", sans-serif;
        font-size: 7.5pt;
        font-weight: 600;
        color: #3f444a;
        border-top: 0.75pt solid {theme['border']};
        padding-top: 6px;
        vertical-align: top;
      }}
    }}

    @page :first {{
      margin: 0;
      background-color: {theme['cover_bg']};
      @top-left {{ content: none; border: none; }}
      @top-right {{ content: none; border: none; }}
      @bottom-left {{ content: none; border: none; }}
      @bottom-center {{ content: none; border: none; }}
      @bottom-right {{ content: none; border: none; }}
    }}

    @page preface {{
      margin: 18mm 20mm 20mm 20mm;
      background-color: {theme['paper']};
      @top-left {{ content: none; border: none; }}
      @top-right {{ content: none; border: none; }}
    }}

    * {{
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }}

    html, body {{
      margin: 0;
      padding: 0;
      background-color: {theme['paper']};
      color: #1b1e23;
      font-family: "Gelasio", "C059", "Liberation Serif", Georgia, serif;
      font-size: 10.4pt;
      line-height: 1.58;
    }}

    .cover-page {{
      position: relative;
      width: 210mm;
      height: 297mm;
      background-color: {theme['cover_bg']};
      background-image:
        radial-gradient(circle at 50% 42%, {theme['cover_glow']} 0%, rgba(15, 20, 26, 0) 66%),
        linear-gradient(180deg, {theme['cover_bg_top']} 0%, {theme['cover_bg_mid']} 50%, {theme['cover_bg_top']} 100%);
      padding: 13mm;
      display: flex;
      flex-direction: column;
      page-break-after: always;
      break-after: page;
      overflow: hidden;
    }}

    .cover-outer-frame {{
      position: relative;
      flex: 1;
      border: 1pt solid {theme['frame_outer']};
      padding: 3mm;
      display: flex;
      flex-direction: column;
    }}

    .cover-inner-frame {{
      position: relative;
      flex: 1;
      border: 0.7pt solid {theme['accent']};
      padding: 10mm 13mm 9mm 13mm;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      justify-content: space-between;
    }}

    .cover-rivet {{
      position: absolute;
      width: 10px;
      height: 10px;
      border: 1pt solid {theme['accent_soft']};
      background: {theme['cover_bg']};
      transform: rotate(45deg);
    }}
    .cover-rivet.tl {{ top: -5px; left: -5px; }}
    .cover-rivet.tr {{ top: -5px; right: -5px; }}
    .cover-rivet.bl {{ bottom: -5px; left: -5px; }}
    .cover-rivet.br {{ bottom: -5px; right: -5px; }}

    .cover-page p, .preface-header p, .colophon p {{ text-align: center; }}

    .cover-brand-line {{
      font-family: "Inter", "Liberation Sans", sans-serif;
      font-size: 7.8pt;
      font-weight: 700;
      letter-spacing: 3px;
      text-transform: uppercase;
      color: {theme['accent_soft']};
      margin: 0 0 6px 0;
    }}

    .cover-universe {{
      font-family: "Cinzel", "C059", Georgia, serif;
      font-size: 27pt;
      font-weight: 800;
      letter-spacing: 10px;
      text-indent: 10px;
      color: #eef1f4;
      margin: 0;
      line-height: 1.05;
    }}

    .cover-series-rule {{
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      margin: 8px auto 0 auto;
      width: 78%;
    }}
    .cover-series-rule span.line {{
      flex: 1;
      height: 1px;
      background: linear-gradient(90deg, transparent, {theme['frame_outer']}, transparent);
    }}
    .cover-series-rule span.tag {{
      font-family: "Inter", "Liberation Sans", sans-serif;
      font-size: 7.5pt;
      letter-spacing: 2.2px;
      color: #b4bcc4;
      text-transform: uppercase;
    }}

    .cover-art-wrap {{
      margin: 5mm 0;
      padding: 3mm;
      background-color: #dce2e7;
      border: 1.2pt solid {theme['accent']};
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65);
    }}
    .cover-art-inner {{
      border: 0.75pt solid #1c2228;
      padding: 1.5mm;
      background-color: #12161b;
    }}
    .cover-art-inner img {{
      display: block;
      width: 126mm;
      height: 126mm;
      object-fit: cover;
    }}

    .cover-eyebrow {{
      font-family: "Inter", "Liberation Sans", sans-serif;
      font-size: 7.8pt;
      font-weight: 700;
      letter-spacing: 2.6px;
      color: #b0bac4;
      text-transform: uppercase;
      margin: 0 0 6px 0;
    }}
    .cover-title {{
      font-family: "Cinzel", "C059", Georgia, serif;
      font-size: 22pt;
      font-weight: 700;
      letter-spacing: 2px;
      color: #f6f8fa;
      margin: 0 0 8px 0;
      line-height: 1.18;
    }}
    .cover-epigraph {{
      font-style: italic;
      font-size: 10.2pt;
      color: #cad3dc;
      margin: 0 auto;
      max-width: 86%;
    }}

    .cover-footer {{
      width: 100%;
      border-top: 0.75pt solid #343f4a;
      padding-top: 7px;
      margin-top: 4mm;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-family: "Inter", "Liberation Sans", sans-serif;
      font-size: 7.4pt;
      font-weight: 600;
      letter-spacing: 1.5px;
      color: #9ba6b1;
      text-transform: uppercase;
    }}

    .preface-page {{
      page: preface;
      break-after: page;
      page-break-after: always;
    }}
    .preface-header {{
      border-top: 2.2pt solid #1a1e23;
      border-bottom: 1.2pt solid {theme['accent']};
      padding: 12px 0 11px 0;
      margin-bottom: 16px;
    }}
    .preface-kicker {{
      font-family: "Inter", "Liberation Sans", sans-serif;
      font-size: 8pt;
      font-weight: 700;
      letter-spacing: 2.4px;
      color: {theme['accent']};
      text-transform: uppercase;
      margin: 0 0 4px 0;
    }}
    .preface-title {{
      font-family: "Cinzel", "C059", Georgia, serif;
      font-size: 18pt;
      font-weight: 700;
      color: #161a1d;
      margin: 0 0 4px 0;
      text-align: center;
    }}
    .preface-sub {{
      font-style: italic;
      font-size: 9.8pt;
      color: #4f545a;
      margin: 0;
    }}

    .soundtrack-card {{
      background-color: #161c22;
      color: #f0f3f5;
      border: 1pt solid {theme['frame_outer']};
      border-left: 5pt solid {theme['accent']};
      padding: 16px 18px;
      margin: 0 0 16px 0;
      display: flex;
      gap: 16px;
      align-items: center;
      justify-content: space-between;
      break-inside: avoid;
    }}
    .soundtrack-info {{ flex: 1; }}
    .soundtrack-badge {{
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-family: "Inter", "Liberation Sans", sans-serif;
      font-size: 7.6pt;
      font-weight: 700;
      letter-spacing: 1.8px;
      text-transform: uppercase;
      color: {theme['accent_light']};
      margin-bottom: 6px;
    }}
    .soundtrack-heading {{
      font-family: "Cinzel", "C059", Georgia, serif;
      font-size: 13.2pt;
      font-weight: 700;
      color: #fbfcfd;
      margin: 0 0 7px 0;
      line-height: 1.2;
    }}
    .soundtrack-copy {{
      font-size: 9.5pt;
      line-height: 1.5;
      color: #cfd7df;
      margin: 0 0 12px 0;
      text-align: left;
    }}
    .soundtrack-actions {{
      display: flex;
      flex-direction: column;
      gap: 6px;
      align-items: flex-start;
    }}
    .playlist-btn {{
      display: inline-block;
      background-color: {theme['accent']};
      color: #ffffff !important;
      text-decoration: none;
      font-family: "Inter", "Liberation Sans", sans-serif;
      font-size: 8.5pt;
      font-weight: 700;
      letter-spacing: 1.1px;
      text-transform: uppercase;
      padding: 7px 14px;
      border: 0.75pt solid {theme['accent_soft']};
    }}
    .playlist-url {{
      font-family: "AtkynsonMono Nerd Font", "Liberation Mono", monospace;
      font-size: 8.1pt;
      color: #c8d3de !important;
      text-decoration: underline;
      word-break: break-all;
    }}
    .soundtrack-qr-box {{
      background-color: {theme['paper']};
      border: 1pt solid {theme['frame_outer']};
      padding: 7px 7px 5px 7px;
      text-align: center;
      flex-shrink: 0;
    }}
    .soundtrack-qr-box svg {{
      display: block;
      width: 28mm;
      height: 28mm;
      margin: 0 auto;
    }}
    .qr-caption {{
      font-family: "Inter", "Liberation Sans", sans-serif;
      font-size: 6.4pt;
      font-weight: 700;
      letter-spacing: 1px;
      color: #31363c;
      margin-top: 4px;
      text-transform: uppercase;
    }}

    .synopsis-box {{
      background-color: {theme['paper_card']};
      border: 0.75pt solid {theme['border']};
      border-top: 2pt solid #23282e;
      padding: 12px 15px;
      margin-bottom: 14px;
      font-size: 9.6pt;
      line-height: 1.54;
    }}
    .synopsis-box h3, .lore-note-title {{
      font-family: "Inter", "Liberation Sans", sans-serif;
      font-size: 8pt;
      font-weight: 700;
      letter-spacing: 1.5px;
      text-transform: uppercase;
      color: {theme['accent']};
      margin: 0 0 6px 0;
    }}

    .lore-note {{
      background-color: {theme['paper_card']};
      border-left: 3.5pt solid {theme['accent']};
      padding: 11px 15px;
      margin-bottom: 16px;
      font-size: 9.4pt;
      line-height: 1.52;
      color: #25292e;
    }}

    .preface-toc {{
      border-top: 0.75pt solid {theme['border']};
      padding-top: 10px;
    }}
    .preface-toc-title {{
      font-family: "Inter", "Liberation Sans", sans-serif;
      font-size: 7.8pt;
      font-weight: 700;
      letter-spacing: 1.6px;
      text-transform: uppercase;
      color: #5e656c;
      margin: 0 0 8px 0;
      text-align: center;
    }}
    .toc-grid {{
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 4px 18px;
      font-size: 8.9pt;
    }}
    .toc-item {{
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      border-bottom: 0.5pt dotted {theme['border']};
      padding: 2.5px 0;
      text-decoration: none;
      color: #2d3238;
    }}
    .toc-item strong {{ color: {theme['accent']}; margin-right: 4px; }}
    .toc-pg {{
      font-family: "Inter", "Liberation Sans", sans-serif;
      font-size: 7.8pt;
      font-weight: 600;
      color: #636b73;
      margin-left: 8px;
    }}

    .chapter-spacer {{ height: 14px; }}
    header.chapter-head {{
      text-align: center;
      margin: 22px 0 16px 0;
      padding-top: 4px;
      break-inside: avoid;
      break-after: avoid;
    }}
    header.chapter-head:first-child {{ margin-top: 0; }}
    .chapter-crest {{ display: block; margin: 0 auto 6px auto; }}
    .chapter-kicker {{
      font-family: "Inter", "Liberation Sans", sans-serif;
      font-size: 8pt;
      font-weight: 700;
      letter-spacing: 2.6px;
      color: {theme['accent']};
      text-transform: uppercase;
      margin-bottom: 3px;
    }}
    h2.chapter-title {{
      font-family: "Cinzel", "C059", Georgia, serif;
      font-size: 18pt;
      font-weight: 700;
      color: #161a1d;
      margin: 0 0 8px 0;
      line-height: 1.2;
    }}
    .chapter-rule {{
      width: 64%;
      margin: 0 auto;
      height: 3px;
      border-top: 1.2pt solid #1b1e23;
      border-bottom: 0.6pt solid {theme['accent']};
    }}

    .story-body p {{
      margin: 0 0 7.5pt 0;
      text-align: justify;
      hyphens: auto;
      -webkit-hyphens: auto;
      orphans: 3;
      widows: 3;
    }}
    .story-body p.dialogue {{
      margin: 0 0 5.5pt 0;
      text-align: left;
    }}
    .story-body p.dropcap::first-letter {{
      float: left;
      font-family: "Cinzel", "C059", Georgia, serif;
      font-size: 29pt;
      font-weight: 700;
      line-height: 0.92;
      padding: 3pt 6pt 2pt 5pt;
      margin: 2pt 6pt 0 0;
      color: {theme['accent']};
      background-color: {theme['paper_card']};
      border: 0.75pt solid {theme['border']};
    }}
    .inline-code {{
      font-family: "Inter", "Liberation Sans", sans-serif;
      font-size: 8.2pt;
      font-weight: 700;
      letter-spacing: 0.8px;
      background-color: {theme['paper_card']};
      color: #1f2328;
      padding: 1px 5px;
      border: 0.5pt solid {theme['border']};
    }}
    .scene-break {{
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      margin: 13pt auto;
      width: 56%;
      break-inside: avoid;
    }}
    .sb-line {{ flex: 1; height: 0.6pt; background-color: {theme['border']}; }}

    .artifact-plate {{
      margin: 11pt auto 12pt auto;
      padding: 9px 16px;
      text-align: center;
      break-inside: avoid;
    }}
    .stencil-plate {{
      width: 78%;
      background-color: #ffffff;
      border: 1.2pt solid #2a313a;
    }}
    .plate-label {{
      font-family: "Inter", "Liberation Sans", sans-serif;
      font-size: 7pt;
      font-weight: 700;
      letter-spacing: 1.8px;
      color: #6b7280;
      margin-bottom: 3px;
    }}
    .plate-value {{
      font-family: "AtkynsonMono Nerd Font", "Liberation Mono", monospace;
      font-size: 11pt;
      font-weight: 700;
      letter-spacing: 1.6px;
      color: #161a1d;
    }}
    .specimen-plate {{
      width: 62%;
      background-color: #ffffff;
      border: 1pt solid #1d2228;
      border-top: 3pt solid {theme['accent']};
    }}
    .specimen-barcode {{ display: block; margin: 5px auto 3px auto; }}
    .specimen-code {{
      font-family: "AtkynsonMono Nerd Font", "Liberation Mono", monospace;
      font-size: 12.5pt;
      font-weight: 700;
      letter-spacing: 4.5px;
      color: #161a1d;
    }}

    .ending-art-wrap {{
      margin: 18pt auto 14pt auto;
      text-align: center;
      break-inside: avoid;
      page-break-inside: avoid;
    }}
    .ending-art-frame {{
      display: inline-block;
      padding: 2.5mm;
      background-color: #dce2e7;
      border: 1pt solid {theme['accent']};
      box-shadow: 0 6px 18px rgba(0, 0, 0, 0.22);
    }}
    .ending-art-inner {{
      border: 0.75pt solid #1c2228;
      padding: 1.2mm;
      background-color: #12161b;
    }}
    .ending-art-inner img {{
      display: block;
      width: auto;
      max-width: 118mm;
      max-height: 108mm;
      height: auto;
      margin: 0 auto;
    }}
    .ending-art-cap {{
      margin-top: 7px;
      font-style: italic;
      font-size: 8.8pt;
      color: #555c63;
      text-align: center;
    }}

    .colophon {{
      margin-top: 16px;
      padding: 15px 18px;
      background-color: {theme['paper_card']};
      border-top: 2pt solid #1a1e23;
      border-bottom: 2pt solid {theme['accent']};
      text-align: center;
      break-inside: avoid;
    }}
    .colophon-end {{
      font-family: "Cinzel", "C059", Georgia, serif;
      font-size: 12pt;
      font-weight: 700;
      letter-spacing: 2.5px;
      color: #161a1d;
      margin: 0 0 6px 0;
    }}
    .colophon-quote {{
      font-style: italic;
      font-size: 10.2pt;
      color: {theme['accent']};
      margin: 0 0 10px 0;
    }}
    .colophon-meta {{
      font-family: "Inter", "Liberation Sans", sans-serif;
      font-size: 7.8pt;
      letter-spacing: 1px;
      color: #555c63;
      margin: 0;
    }}
    .colophon-meta a {{ color: {theme['accent']}; text-decoration: underline; }}
  </style>
</head>
<body>
  <section class="cover-page">
    <div class="cover-outer-frame">
      <div class="cover-inner-frame">
        <span class="cover-rivet tl"></span>
        <span class="cover-rivet tr"></span>
        <span class="cover-rivet bl"></span>
        <span class="cover-rivet br"></span>
        <div>
          <p class="cover-brand-line">EXPEDIENTE N.º {html.escape(number)} · {html.escape(theme['eyebrow'])}</p>
          <h1 class="cover-universe">ZENITH</h1>
          <div class="cover-series-rule">
            <span class="line"></span>
            <span class="tag">ANTOLOGÍA LITERARIA</span>
            <span class="line"></span>
          </div>
        </div>
        {cover_art_block}
        <div>
          <p class="cover-eyebrow">CRÓNICA {html.escape(faction_name.upper())}</p>
          <h2 class="cover-title">{html.escape(title.upper())}</h2>
          <p class="cover-epigraph">«{html.escape(epigraph)}»</p>
        </div>
        <div class="cover-footer">
          <span>EXPEDIENTE #{html.escape(number)}</span>
          <span>◆</span>
          <span>FACCIÓN: {html.escape(faction_name.upper())}</span>
          <span>◆</span>
          <span>LECTURA ~{reading_mins} MIN</span>
        </div>
      </div>
    </div>
  </section>

  <section class="preface-page">
    <header class="preface-header">
      <p class="preface-kicker">ZENITH — ANTOLOGÍA #{html.escape(number)} · EXPEDIENTE DE CAMPO</p>
      <h2 class="preface-title">{html.escape(title.upper())}</h2>
      <p class="preface-sub">«Un mundo en guerra. Un planeta en agonía.»</p>
    </header>
    {playlist_block}
    <div class="synopsis-box">
      <h3>Sinopsis del Expediente</h3>
      <p style="margin:0;text-align:left;">{html.escape(synopsis)}</p>
    </div>
    <div class="lore-note">
      <div class="lore-note-title">{html.escape(theme['lore_title'])}</div>
      {html.escape(theme['lore_note'])}
    </div>
    {toc_block}
  </section>

  <main class="story-body">
    {body_html}
    {ending_art_block}
    <footer class="colophon">
      {chapter_crest_svg(theme['accent'])}
      <p class="colophon-end">FIN DEL EXPEDIENTE #{html.escape(number)}</p>
      <p class="colophon-quote">«{html.escape(epigraph)}»</p>
      <p class="colophon-meta">Universo <strong>ZENITH</strong> · Antología #{html.escape(number)}{colophon_playlist}</p>
    </footer>
  </main>
</body>
</html>
"""


def find_chromium() -> str:
    for b in ("chromium", "google-chrome", "chromium-browser"):
        p = shutil.which(b)
        if p:
            return p
    raise RuntimeError("No se encontró Chromium instalado para exportar el PDF.")


def render_story_pdf(story: dict, site_dir: Path, out_pdf: Path) -> Path:
    """Renders a decorated PDF (2-pass when pdftotext exists so TOC page numbers are exact)."""
    browser = find_chromium()
    out_pdf.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_html = Path(tmpdir) / "story.html"
        html_pass1 = build_story_html(story, site_dir, chapter_pages=None)
        tmp_html.write_text(html_pass1, encoding="utf-8")

        subprocess.run(
            [
                browser,
                "--headless=new",
                "--disable-gpu",
                "--no-pdf-header-footer",
                f"--print-to-pdf={out_pdf}",
                f"file://{tmp_html}",
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )

        # Second pass for exact TOC page numbers
        if shutil.which("pdftotext"):
            txt = subprocess.check_output(["pdftotext", str(out_pdf), "-"]).decode("utf-8", errors="replace")
            pages = txt.split("\f")
            _, chapters = parse_markdown_body(story.get("markdown") or "", "#8a3b24")
            chap_pages: dict[str, int] = {}
            for pg_idx, pg_txt in enumerate(pages, 1):
                if pg_idx <= 2:
                    continue
                for ch in chapters:
                    marker = f"CAPÍTULO {ch['num']}"
                    if ch["num"] not in chap_pages and re.search(rf"\b{re.escape(marker)}\b", pg_txt):
                        chap_pages[ch["num"]] = pg_idx
            if chap_pages:
                html_pass2 = build_story_html(story, site_dir, chapter_pages=chap_pages)
                tmp_html.write_text(html_pass2, encoding="utf-8")
                subprocess.run(
                    [
                        browser,
                        "--headless=new",
                        "--disable-gpu",
                        "--no-pdf-header-footer",
                        f"--print-to-pdf={out_pdf}",
                        f"file://{tmp_html}",
                    ],
                    check=True,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )

    return out_pdf

