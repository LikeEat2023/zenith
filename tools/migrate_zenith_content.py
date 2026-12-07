#!/usr/bin/env python3
"""Migrates all Zenith lore, illustrations, stories and PDFs into site/."""

from __future__ import annotations

import base64
import io
import json
import re
import shutil
import sys
from pathlib import Path
from bs4 import BeautifulSoup
from PIL import Image

ROOT_DIR = Path("/home/papafocona/Descargas/Zenith")
SITE_DIR = ROOT_DIR / "site"
MEDIA_LORE = SITE_DIR / "media" / "lore"
MEDIA_COVERS = SITE_DIR / "media" / "covers"
PDFS_DIR = SITE_DIR / "pdfs"
DATA_DIR = SITE_DIR / "data"

COVER_01_SRC = Path(
    "/home/papafocona/.gemini/antigravity/brain/8c8de641-d39d-4efc-9033-aec0e9cba608/.user_uploaded/media_1796619372406_cd9ba6d0.jpg"
)
COVER_02_SRC = Path(
    "/home/papafocona/.gemini/antigravity/brain/8c8de641-d39d-4efc-9033-aec0e9cba608/.user_uploaded/media_1796622809595_3ecfa7d8.jpg"
)

sys.path.insert(0, str(SITE_DIR / "tools"))
import pdf_generator  # noqa: E402


def save_optimized_jpg(raw_bytes: bytes, dest: Path, max_dim: int = 1600, quality: int = 86) -> str:
    dest.parent.mkdir(parents=True, exist_ok=True)
    img = Image.open(io.BytesIO(raw_bytes))
    if img.mode in ("RGBA", "P", "LA"):
        bg = Image.new("RGB", img.size, (18, 21, 26))
        if img.mode == "P":
            img = img.convert("RGBA")
        bg.paste(img, mask=img.split()[-1] if "A" in img.mode else None)
        img = bg
    elif img.mode != "RGB":
        img = img.convert("RGB")

    w, h = img.size
    if max(w, h) > max_dim:
        scale = max_dim / max(w, h)
        img = img.resize((int(w * scale), int(h * scale)), Image.Resampling.LANCZOS)
    img.save(dest, format="JPEG", quality=quality, optimize=True, progressive=True)
    return "./" + dest.relative_to(SITE_DIR).as_posix()


def extract_img_bytes(src: str) -> bytes:
    if src.startswith("data:"):
        _, b64 = src.split(",", 1)
        return base64.b64decode(b64)
    return (ROOT_DIR / src).read_bytes()


def clean_text(el) -> str:
    txt = re.sub(r"\s+", " ", el.get_text(" ", strip=True)).strip()
    return re.sub(r"\s+([.,;:!?»\)])", r"\1", txt)


def split_label_desc(text: str) -> tuple[str, str]:
    if ":" in text:
        head, rest = text.split(":", 1)
        return head.strip(), rest.strip()
    return "", text.strip()


def strip_story_header(md_text: str) -> str:
    """Keep body starting from first ### chapter, stripping top #/##/quote header."""
    lines = md_text.splitlines()
    out = []
    started = False
    for line in lines:
        s = line.strip()
        if s.startswith("### "):
            started = True
        if not started:
            continue
        if s.startswith("*FIN DEL EXPEDIENTE") or s.startswith("*«"):
            continue
        if s == "---" and out and out[-1].strip() == "":
            continue
        out.append(line)
    # Trim trailing separators/blank lines
    while out and (not out[-1].strip() or out[-1].strip() == "---"):
        out.pop()
    return "\n".join(out).strip()


def estimate_minutes(md_text: str) -> int:
    words = len(md_text.split())
    return max(1, round(words / 225))


def main() -> None:
    for d in (MEDIA_LORE, MEDIA_COVERS, PDFS_DIR, DATA_DIR):
        d.mkdir(parents=True, exist_ok=True)

    soup = BeautifulSoup((ROOT_DIR / "zenith.html").read_text(encoding="utf-8"), "html.parser")
    sections = soup.body.find_all("section", recursive=False)

    # ---- Export images from zenith.html in exact order ----
    all_imgs = soup.find_all("img")
    img_names = [
        "faction-felswand.jpg",
        "faction-urks.jpg",
        "faction-vesp.jpg",
        "faction-nacreos.jpg",
        "faction-galures.jpg",
        "xiscars-arca.jpg",
        "xiscars-activos.jpg",
        "machines-felswand.jpg",
        "machines-urks.jpg",
        "machines-vesp.jpg",
        "machines-nacreos.jpg",
        "machines-galures-saurak.jpg",
        "machines-galures-convoy.jpg",
        "concept-galeria-14.jpg",
    ]
    lore_img_map: dict[str, str] = {}
    for idx, img_tag in enumerate(all_imgs):
        fname = img_names[idx] if idx < len(img_names) else f"lore-extra-{idx}.jpg"
        raw = extract_img_bytes(img_tag.get("src", ""))
        rel = save_optimized_jpg(raw, MEDIA_LORE / fname)
        lore_img_map[fname] = rel

    # Also copy Saurak hi-res if assets/img-005.jpg is cleaner
    if (ROOT_DIR / "assets" / "img-005.jpg").exists():
        lore_img_map["saurak-sheet.jpg"] = save_optimized_jpg(
            (ROOT_DIR / "assets" / "img-005.jpg").read_bytes(),
            MEDIA_LORE / "saurak-sheet.jpg",
        )

    cover_01_rel = save_optimized_jpg(COVER_01_SRC.read_bytes(), MEDIA_COVERS / "antologia-01-felswand.jpg")
    cover_02_rel = save_optimized_jpg(COVER_02_SRC.read_bytes(), MEDIA_COVERS / "antologia-02-urks.jpg")

    # ---- Parse Section 01: Premise ----
    sec_premise = sections[0]
    premise_ps = [clean_text(p) for p in sec_premise.find_all("p", recursive=False)]
    premise = {
        "title": "La Premisa",
        "intro": premise_ps[:2],
        "climateTitle": "El cambio climático regional",
        "climate": premise_ps[2:],
    }

    # ---- Parse Section 03: Five Native Peoples ----
    sec_factions = sections[1]
    faction_meta = [
        ("felswand", "Felswand", "Los de las Profundidades", "#9e4429", lore_img_map["faction-felswand.jpg"], lore_img_map["machines-felswand.jpg"]),
        ("urks", "Urks", "Los del Hielo", "#4a7a99", lore_img_map["faction-urks.jpg"], lore_img_map["machines-urks.jpg"]),
        ("vesp", "Vesp", "Los de las Cortes Dinásticas", "#8c6d2f", lore_img_map["faction-vesp.jpg"], lore_img_map["machines-vesp.jpg"]),
        ("nacreos", "Nacreos", "Nacidos del Abismo", "#2d7c7a", lore_img_map["faction-nacreos.jpg"], lore_img_map["machines-nacreos.jpg"]),
        ("galures", "Gálures", "Los del Desierto", "#a86c36", lore_img_map["faction-galures.jpg"], lore_img_map["machines-galures-convoy.jpg"]),
    ]

    # Collect chunks by h3 in sec_factions
    factions_raw: list[dict] = []
    curr = None
    for el in sec_factions.find_all(["h3", "p", "ul"], recursive=False):
        if el.name == "h3":
            curr = {"paragraphs": [], "bullets": []}
            factions_raw.append(curr)
        elif curr is not None:
            if el.name == "p":
                t = clean_text(el)
                if t:
                    curr["paragraphs"].append(t)
            elif el.name == "ul":
                for li in el.find_all("li"):
                    lbl, desc = split_label_desc(clean_text(li))
                    curr["bullets"].append({"label": lbl, "text": desc})

    # Parse Section 07: War Machines by h3
    sec_machines = sections[5]
    machines_raw: list[dict] = []
    curr_m = None
    for el in sec_machines.find_all(["h3", "p", "ul"], recursive=False):
        if el.name == "h3":
            curr_m = {"name": clean_text(el), "intro": "", "units": [], "weakness": ""}
            machines_raw.append(curr_m)
        elif curr_m is not None:
            if el.name == "p":
                t = clean_text(el)
                if not t:
                    continue
                if not curr_m["intro"] and not curr_m["units"]:
                    curr_m["intro"] = t
                else:
                    curr_m["weakness"] = t[0].upper() + t[1:] if t else ""
            elif el.name == "ul":
                for li in el.find_all("li"):
                    lbl, desc = split_label_desc(clean_text(li))
                    curr_m["units"].append({"name": lbl, "description": desc})

    short_summaries = {
        "felswand": "Especie topoide maestra de la metalurgia pesada, la guerra de túneles y los gremios subterráneos.",
        "urks": "Clanes polares aferrados a ciudades-generador térmicas y trenes blindados que defienden el último carbón.",
        "vesp": "Monarquías matriarcales insectoides con ejércitos fanáticos, caminantes arácnidos y guerra química.",
        "nacreos": "Talasocracias anfibias cefalópodas dueñas del Nácar Negro, acorazados sumergibles e incursiones costeras.",
        "galures": "Clanes aviares del desierto, carroñeros mecánicos de acorazados reciclados, planeadores y dragones Saurak.",
    }

    factions = []
    for idx, (fid, name, epithet, accent, portrait, machine_img) in enumerate(faction_meta):
        raw = factions_raw[idx]
        mraw = machines_raw[idx]
        extra_imgs = []
        if fid == "galures":
            extra_imgs.append(
                {
                    "src": lore_img_map.get("saurak-sheet.jpg", lore_img_map["machines-galures-saurak.jpg"]),
                    "caption": "Saurak — Bestia dracónica blindada de apoyo aéreo cercano (CAS)",
                }
            )
        factions.append(
            {
                "id": fid,
                "name": name,
                "epithet": epithet,
                "accentColor": accent,
                "shortSummary": short_summaries[fid],
                "portrait": portrait,
                "warMachineImage": machine_img,
                "extraImages": extra_imgs,
                "overview": raw["paragraphs"],
                "traits": raw["bullets"],
                "warMachineIntro": mraw["intro"],
                "units": mraw["units"],
                "weakness": mraw["weakness"],
            }
        )

    # ---- Parse Section 04 & 08: Xiscars ----
    sec_xiscars = sections[2]
    xiscar_quote = clean_text(sec_xiscars.find("blockquote")) if sec_xiscars.find("blockquote") else ""
    x_blocks: list[dict] = []
    curr_x = {"title": "La caída del Arca", "paragraphs": []}
    x_blocks.append(curr_x)
    for el in sec_xiscars.find_all(["h3", "p"], recursive=False):
        if el.name == "h3":
            curr_x = {"title": clean_text(el), "paragraphs": []}
            x_blocks.append(curr_x)
        elif el.name == "p":
            t = clean_text(el)
            if t:
                curr_x["paragraphs"].append(t)

    sec_more = sections[6]
    classified_ps = []
    in_x_truth = False
    for el in sec_more.find_all(["h3", "p"], recursive=False):
        if el.name == "h3":
            h_txt = clean_text(el)
            in_x_truth = "XISCARS" in h_txt.upper()
        elif el.name == "p" and in_x_truth:
            t = clean_text(el)
            if t:
                classified_ps.append(t)

    xiscar_machines = machines_raw[5] if len(machines_raw) > 5 else {"intro": "", "units": [], "weakness": ""}

    xiscars = {
        "id": "xiscars",
        "name": "Xiscars",
        "epithet": "«Los Sin Vida» · El Arca",
        "accentColor": "#9aa6b2",
        "shortSummary": "Los ~5.000 restos de la élite humana que destruyó la Tierra: tecnócratas escasos, supremacistas y tecnológicamente letales.",
        "quote": xiscar_quote,
        "portrait": lore_img_map["xiscars-arca.jpg"],
        "activosImage": lore_img_map["xiscars-activos.jpg"],
        "sections": x_blocks,
        "warMachineIntro": xiscar_machines["intro"],
        "units": xiscar_machines["units"],
        "weakness": xiscar_machines["weakness"],
        "classifiedTitle": "¿Quiénes son realmente los Xiscars?",
        "classified": classified_ps,
    }

    # ---- Parse Section 05: Geography ----
    sec_geo = sections[3]
    geo_intro = clean_text(sec_geo.find("p")) if sec_geo.find("p") else ""
    geo_regions = []
    for li in sec_geo.find_all("li"):
        lbl, desc = split_label_desc(clean_text(li))
        geo_regions.append({"name": lbl, "description": desc})

    # ---- Parse Section 06: Conflicts ----
    sec_conf = sections[4]
    conflicts = []
    for li in sec_conf.find_all("li"):
        lbl, desc = split_label_desc(clean_text(li))
        conflicts.append({"title": lbl, "description": desc})

    # ---- Stories ----
    md_01 = strip_story_header((ROOT_DIR / "historia_antologia_01_relato.md").read_text(encoding="utf-8"))
    md_02 = strip_story_header((ROOT_DIR / "historia_antologia_02_relato.md").read_text(encoding="utf-8"))

    # Copy existing PDFs
    shutil.copy2(ROOT_DIR / "Zenith.pdf", PDFS_DIR / "Zenith.pdf")
    shutil.copy2(ROOT_DIR / "historia_antologia_01.pdf", PDFS_DIR / "historia_antologia_01.pdf")

    story_01 = {
        "id": "antologia-01",
        "slug": "la-guerra-bajo-nuestros-pies",
        "number": "01",
        "title": "La guerra bajo nuestros pies",
        "faction": "Felswand",
        "factionId": "felswand",
        "synopsis": "Tras un asalto en las trincheras de ceniza, la Cuadrilla Fronteriza 14 desciende al Nivel -4 para buscar tres patrullas desaparecidas y descubre el verdadero horror que cosecha la montaña.",
        "epigraph": "Ningún Felswand abandona a un compañero en una galería.",
        "readingMinutes": estimate_minutes(md_01),
        "coverImage": cover_01_rel,
        "pdfPath": "./pdfs/historia_antologia_01.pdf",
        "playlistUrl": "https://www.youtube.com/watch?v=D_d67KLsOOo",
        "playlistNote": "Se recomienda encarecidamente leer este relato escuchando esta playlist para sumergirse en las trincheras y el silencio de la Galería 14.",
        "publishedAt": "2026-12-07",
        "featured": True,
        "status": "published",
        "markdown": md_01,
    }

    story_02 = {
        "id": "antologia-02",
        "slug": "donde-se-apaga-el-fuego",
        "number": "02",
        "title": "Donde se apaga el fuego",
        "faction": "Urks",
        "factionId": "urks",
        "synopsis": "A horas de una ventisca polar de setenta grados bajo cero, el observador de artillería Borr debe decidir si bombardear las defensas enemigas pegadas al Generador de Koldra o condenar a su propia ciudad a morir congelada.",
        "epigraph": "El calor y el carbón se comparten con cualquier viajero. Quien rompe una caldera camina solo hacia la ventisca.",
        "readingMinutes": estimate_minutes(md_02),
        "coverImage": cover_02_rel,
        "pdfPath": "./pdfs/historia_antologia_02.pdf",
        "playlistUrl": "https://www.youtube.com/watch?v=Rn0xfWSPpeQ",
        "playlistNote": "Se recomienda encarecidamente acompañar la lectura con esta playlist mientras avanza el Frente Blanco sobre el valle de Koldra.",
        "publishedAt": "2026-12-07",
        "featured": False,
        "status": "published",
        "markdown": md_02,
    }

    print("Generando PDF decorado del Relato #02 (Urks)...")
    pdf_generator.render_story_pdf(story_02, SITE_DIR, PDFS_DIR / "historia_antologia_02.pdf")
    print("PDF #02 generado correctamente.")

    # ---- Initial Devlog ----
    devlog = [
        {
            "id": "log-003",
            "date": "2026-12-07",
            "tag": "Relato nuevo",
            "title": "Nuevo expediente #02: «Donde se apaga el fuego» (Urks)",
            "summary": "Se suma a la antología la primera crónica del Continente Polar, con portada ilustrada del blindado de tornillo helicoidal, playlist recomendada y edición PDF descargable.",
            "body": "El segundo relato oficial del universo Zenith traslada el foco al frente helado de los Urks y a la regla tácita de nunca bombardear un generador central. Ya se puede leer completo desde el navegador (en tema oscuro o pergamino) o descargar su edición maquetada en PDF.",
            "image": cover_02_rel,
            "relatedStorySlug": "donde-se-apaga-el-fuego",
        },
        {
            "id": "log-002",
            "date": "2026-12-07",
            "tag": "Relato nuevo",
            "title": "Expediente #01 publicado: «La guerra bajo nuestros pies»",
            "summary": "La crónica completa de la Cuadrilla Fronteriza 14 en la Galería 14 inaugura la antología, con lectura web cómoda para celular y edición PDF decorada.",
            "body": "El relato inaugural recorre el combate en las trincheras de ceniza, el descenso al Nivel -4 y el primer choque real contra el horror industrial de los Xiscars bajo la montaña. Incluye recomendación sonora en YouTube y código QR en la edición PDF.",
            "image": cover_01_rel,
            "relatedStorySlug": "la-guerra-bajo-nuestros-pies",
        },
        {
            "id": "log-001",
            "date": "2026-12-06",
            "tag": "Arte conceptual",
            "title": "Archivo del Mundo centralizado con las 5 especies nativas y los Xiscars",
            "summary": "Se migraron al archivo interactivo las fichas de lore, conflictos, máquinas de guerra y las ilustraciones conceptuales del compendio original de Zenith.",
            "body": "Ahora es posible explorar la premisa climática, las cinco especies nativas (Felswand, Urks, Vesp, Nacreos y Gálures), el trasfondo del Arca y el archivo visual de máquinas de guerra —incluyendo el Saurak blindado de apoyo aéreo— sin tener que descargar el compendio entero para empezar.",
            "image": lore_img_map.get("saurak-sheet.jpg", lore_img_map["concept-galeria-14.jpg"]),
            "relatedStorySlug": "",
        },
    ]

    # ---- Gallery index for reuse in Admin ----
    gallery = [
        {"label": "Portada Antología #02 — Urks en la Cresta", "path": cover_02_rel, "category": "Portadas"},
        {"label": "Portada Antología #01 — Galería 14", "path": cover_01_rel, "category": "Portadas"},
        {"label": "Combate en Galería 14 (Arte conceptual)", "path": lore_img_map["concept-galeria-14.jpg"], "category": "Concept Art"},
        {"label": "Saurak — Dragón blindado Gálure", "path": lore_img_map.get("saurak-sheet.jpg", lore_img_map["machines-galures-saurak.jpg"]), "category": "Máquinas"},
        {"label": "Felswand — Retrato", "path": lore_img_map["faction-felswand.jpg"], "category": "Facciones"},
        {"label": "Urks — Retrato", "path": lore_img_map["faction-urks.jpg"], "category": "Facciones"},
        {"label": "Vesp — Retrato", "path": lore_img_map["faction-vesp.jpg"], "category": "Facciones"},
        {"label": "Nacreos — Retrato", "path": lore_img_map["faction-nacreos.jpg"], "category": "Facciones"},
        {"label": "Gálures — Retrato", "path": lore_img_map["faction-galures.jpg"], "category": "Facciones"},
        {"label": "Xiscars — Guardia y Directorio del Arca", "path": lore_img_map["xiscars-arca.jpg"], "category": "Facciones"},
        {"label": "Xiscars — Activos Lobotomizados", "path": lore_img_map["xiscars-activos.jpg"], "category": "Facciones"},
    ]

    data = {
        "meta": {
            "version": 1,
            "updatedAt": "2026-12-07T02:55:00-03:00",
        },
        "home": {
            "title": "ZENITH",
            "tagline": "Un mundo en guerra. Un planeta en agonía.",
            "pitch": "Un planeta industrializado y ecológicamente exhausto donde cinco pueblos nativos luchan por calor, agua y supervivencia sobre fronteras que nunca descansan, mientras los últimos restos de la humanidad descendidos del Arca los cosechan desde la sombra.",
            "heroImage": cover_02_rel,
            "featuredStorySlug": "la-guerra-bajo-nuestros-pies",
            "compendiumPdf": "./pdfs/Zenith.pdf",
        },
        "lore": {
            "premise": premise,
            "factions": factions,
            "xiscars": xiscars,
            "geographyIntro": geo_intro,
            "geography": geo_regions,
            "conflicts": conflicts,
            "extraConceptArt": lore_img_map["concept-galeria-14.jpg"],
        },
        "stories": [story_01, story_02],
        "devlog": devlog,
        "gallery": gallery,
    }

    out_json = DATA_DIR / "zenith.json"
    out_json.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Migración completa -> {out_json} ({out_json.stat().st_size} bytes)")
    print(f"Imágenes lore: {len(lore_img_map)} | Relatos: {len(data['stories'])} | Bitácora: {len(devlog)}")


if __name__ == "__main__":
    main()
