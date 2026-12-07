# Cómo publicar el Portal ZENITH gratis en GitHub Pages

Esta carpeta (`site/`) está diseñada para subirse directamente a un repositorio de GitHub y funcionar **100 % gratis** en GitHub Pages, sin dominio pago ni servidor propio.

---

## 1. Subir el sitio a GitHub Pages (una sola vez)

1. Creá un repositorio público nuevo en GitHub (por ejemplo, `zenith`).
2. Abrí una terminal dentro de esta carpeta `site/` y ejecutá:

```bash
git init
git branch -M main
git add .
git commit -m "Lanzamiento inicial del portal ZENITH"
git remote add origin https://github.com/TU_USUARIO/zenith.git
git push -u origin main
```

3. En GitHub, entrá a **Settings → Pages**:
   - En **Source**, elegí **Deploy from a branch**.
   - En **Branch**, elegí `main` y carpeta `/ (root)`, y presioná **Save**.
4. En ~1 minuto tu web estará online en:
   `https://TU_USUARIO.github.io/zenith/`

---

## 2. Cómo usar el Modo Administrador

Tenés **dos formas** de agregar relatos, subir imágenes, editar el lore y publicar noticias:

### Opción A — Estudio Local en tu PC (recomendado cuando querés generar PDFs con 1 clic)
Ejecutá en esta carpeta:
```bash
./iniciar-studio.sh
```
Abrí `http://127.0.0.1:8080/#/admin`:
- Todos los cambios se guardan directo en `data/zenith.json` y las imágenes se optimizan en `media/`.
- Podés pulsar **⚙ Generar PDF decorado** en cualquier relato nuevo para que Chromium cree su PDF maquetado con portada y QR automáticamente.
- Cuando termines de editar, publicás tus cambios a GitHub con:
  ```bash
  git add .
  git commit -m "Nuevo contenido de Zenith"
  git push
  ```

### Opción B — Publicar directo desde la web online (incluso desde el celular)
1. En GitHub entrá a **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
2. Seleccioná **Only select repositories** → tu repo `zenith`.
3. En **Repository permissions**, activá **Contents: Read and write** (solo ese permiso).
4. Copiá el token generado (`github_pat_...`).
5. Abrí `https://TU_USUARIO.github.io/zenith/#/admin`, andá a la pestaña **Publicación y GitHub**, pegá usuario, repo y token, y tocá **Guardar y probar conexión**.
   - El token queda guardado únicamente en tu navegador (`localStorage`), nunca en el repositorio.
   - A partir de ahí, cada vez que guardes un relato, noticia o imagen desde `#/admin`, la web hace commit directo en GitHub y se actualiza sola en ~45 segundos.

