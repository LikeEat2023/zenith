#!/usr/bin/env python3
"""Zero-dependency Local Admin Studio HTTP server for Zenith (127.0.0.1 only)."""

from __future__ import annotations

import base64
import io
import json
import os
import re
import shutil
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image

SITE_DIR = Path(__file__).resolve().parent.parent
DATA_FILE = SITE_DIR / "data" / "zenith.json"
ALLOWED_FOLDERS = {"media/covers", "media/lore", "media/uploads", "pdfs"}

sys.path.insert(0, str(SITE_DIR / "tools"))
import pdf_generator  # noqa: E402


def sanitize_filename(name: str) -> str:
    clean = re.sub(r"[^a-zA-Z0-9._-]+", "-", Path(name).name).strip("-.")
    return clean or "archivo.bin"


class ZenithStudioHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SITE_DIR), **kwargs)

    def end_headers(self):
        # Avoid stale JSON/JS caching during local editing
        if self.path.startswith("/data/") or self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()

    def send_json(self, payload: dict, status: int = 200) -> None:
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > 45 * 1024 * 1024:
            raise ValueError("Tamaño de solicitud inválido (máx. 45 MB).")
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/health":
            self.send_json({"ok": True, "mode": "local-studio", "siteDir": str(SITE_DIR)})
            return
        super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        try:
            if parsed.path == "/api/save-data":
                data = self.read_json_body()
                if not isinstance(data, dict) or "stories" not in data or "lore" not in data:
                    self.send_json({"error": "Estructura de zenith.json inválida."}, 400)
                    return
                DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
                if DATA_FILE.exists():
                    shutil.copy2(DATA_FILE, DATA_FILE.with_suffix(".json.bak"))
                DATA_FILE.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
                self.send_json({"ok": True})
                return

            if parsed.path == "/api/upload-media":
                body = self.read_json_body()
                folder = str(body.get("folder", "media/uploads")).strip("/")
                if folder not in ALLOWED_FOLDERS:
                    self.send_json({"error": f"Carpeta no permitida: {folder}"}, 400)
                    return
                fname = sanitize_filename(str(body.get("filename", "upload.bin")))
                raw = base64.b64decode(body.get("base64", ""))
                dest_dir = SITE_DIR / folder
                dest_dir.mkdir(parents=True, exist_ok=True)

                ext = Path(fname).suffix.lower()
                if folder.startswith("media/") and ext in (".jpg", ".jpeg", ".png", ".webp"):
                    # Optimize image with Pillow
                    img = Image.open(io.BytesIO(raw))
                    if img.mode in ("RGBA", "P", "LA"):
                        bg = Image.new("RGB", img.size, (18, 21, 26))
                        if img.mode == "P":
                            img = img.convert("RGBA")
                        bg.paste(img, mask=img.split()[-1] if "A" in img.mode else None)
                        img = bg
                    elif img.mode != "RGB":
                        img = img.convert("RGB")
                    w, h = img.size
                    if max(w, h) > 1600:
                        s = 1600 / max(w, h)
                        img = img.resize((int(w * s), int(h * s)), Image.Resampling.LANCZOS)
                    fname = Path(fname).stem + ".jpg"
                    dest = dest_dir / fname
                    img.save(dest, format="JPEG", quality=86, optimize=True, progressive=True)
                else:
                    dest = dest_dir / fname
                    dest.write_bytes(raw)

                rel = "./" + dest.relative_to(SITE_DIR).as_posix()
                self.send_json({"ok": True, "path": rel})
                return

            if parsed.path == "/api/generate-pdf":
                body = self.read_json_body()
                story = body.get("story")
                if not isinstance(story, dict):
                    self.send_json({"error": "Faltan los datos del relato."}, 400)
                    return
                existing_pdf = str(story.get("pdfPath") or "").strip()
                if existing_pdf.startswith("./pdfs/") and existing_pdf.endswith(".pdf"):
                    pdf_name = sanitize_filename(Path(existing_pdf).name)
                else:
                    slug = re.sub(r"[^a-z0-9_-]+", "-", (story.get("slug") or "relato").lower()).strip("-") or "relato"
                    num = re.sub(r"[^a-z0-9]+", "", str(story.get("number") or "00").lower())
                    pdf_name = f"historia_antologia_{num}_{slug}.pdf" if num else f"historia_{slug}.pdf"
                out_pdf = SITE_DIR / "pdfs" / pdf_name
                pdf_generator.render_story_pdf(story, SITE_DIR, out_pdf)
                rel = "./" + out_pdf.relative_to(SITE_DIR).as_posix()
                self.send_json({"ok": True, "pdfPath": rel})
                return

            self.send_json({"error": "Endpoint no encontrado."}, 404)
        except Exception as exc:
            self.send_json({"error": str(exc)}, 500)


def main() -> None:
    port = int(os.environ.get("ZENITH_PORT", "8080"))
    server = ThreadingHTTPServer(("127.0.0.1", port), ZenithStudioHandler)
    print(f"ZENITH Estudio Local corriendo en http://127.0.0.1:{port}")
    print(f"Panel Administrador:             http://127.0.0.1:{port}/#/admin")
    print("Presioná Ctrl+C para detener.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor detenido.")


if __name__ == "__main__":
    main()

