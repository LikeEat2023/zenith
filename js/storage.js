/**
 * Dual storage backend for Zenith Admin:
 * 1) Local Python Studio API (./api/* on 127.0.0.1)
 * 2) Direct GitHub REST API (Fine-Grained PAT stored only in localStorage)
 * 3) Local draft + JSON download fallback
 */

const GH_CFG_KEY = "zenith_github_cfg_v1";
const DRAFT_KEY = "zenith_local_draft_v1";

export function getGitHubConfig() {
  try {
    return JSON.parse(localStorage.getItem(GH_CFG_KEY) || "null") || {
      owner: "",
      repo: "",
      branch: "main",
      basePath: "",
      token: "",
    };
  } catch {
    return { owner: "", repo: "", branch: "main", basePath: "", token: "" };
  }
}

export function saveGitHubConfig(cfg) {
  localStorage.setItem(GH_CFG_KEY, JSON.stringify(cfg));
}

export function clearGitHubConfig() {
  localStorage.removeItem(GH_CFG_KEY);
}

export function hasGitHubReady(cfg = getGitHubConfig()) {
  return Boolean(cfg.owner?.trim() && cfg.repo?.trim() && cfg.token?.trim() && cfg.verified === true);
}

export function isAdminAuthorized(localStudio, cfg = getGitHubConfig()) {
  return Boolean(localStudio || hasGitHubReady(cfg));
}

export async function detectLocalStudio() {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1400);
    const res = await fetch("./api/health", { signal: ctrl.signal, cache: "no-store" });
    clearTimeout(timer);
    if (!res.ok) return null;
    const json = await res.json();
    return json?.ok ? json : null;
  } catch {
    return null;
  }
}

export async function loadZenithData() {
  const res = await fetch(`./data/zenith.json?t=${Date.now()}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`No se pudo cargar data/zenith.json (${res.status})`);
  const remoteData = await res.json();

  // If user has an unsynced browser draft (static mode without local studio), apply option
  const draftRaw = localStorage.getItem(DRAFT_KEY);
  if (draftRaw) {
    try {
      const draft = JSON.parse(draftRaw);
      return { data: draft, hasDraft: true, remoteData };
    } catch {
      localStorage.removeItem(DRAFT_KEY);
    }
  }
  return { data: remoteData, hasDraft: false, remoteData };
}

export function clearLocalDraft() {
  localStorage.removeItem(DRAFT_KEY);
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function arrayBufferToBase64(buf) {
  const bytes = new Uint8Array(buf);
  const chunk = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function repoPath(cfg, relPath) {
  const cleanRel = relPath.replace(/^\.?\//, "");
  const prefix = (cfg.basePath || "").trim().replace(/^\/+|\/+$/g, "");
  return prefix ? `${prefix}/${cleanRel}` : cleanRel;
}

async function githubPutFile(cfg, relPath, base64Content, message) {
  const fullPath = repoPath(cfg, relPath);
  const branch = cfg.branch?.trim() || "main";
  const apiUrl = `https://api.github.com/repos/${encodeURIComponent(cfg.owner.trim())}/${encodeURIComponent(cfg.repo.trim())}/contents/${fullPath
    .split("/")
    .map(encodeURIComponent)
    .join("/")}`;

  const headers = {
    Authorization: `Bearer ${cfg.token.trim()}`,
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json",
  };

  // Get existing SHA if updating
  let sha = undefined;
  const getRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(branch)}`, { headers });
  if (getRes.ok) {
    const existing = await getRes.json();
    sha = existing.sha;
  } else if (getRes.status !== 404) {
    const errTxt = await getRes.text();
    throw new Error(`Error al leer archivo en GitHub (${getRes.status}): ${errTxt}`);
  }

  const body = { message, content: base64Content, branch };
  if (sha) body.sha = sha;

  const putRes = await fetch(apiUrl, {
    method: "PUT",
    headers,
    body: JSON.stringify(body),
  });
  if (!putRes.ok) {
    const errTxt = await putRes.text();
    throw new Error(`Error al publicar en GitHub (${putRes.status}): ${errTxt}`);
  }
  return await putRes.json();
}

export async function testGitHubConnection(cfg) {
  const res = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(cfg.owner.trim())}/${encodeURIComponent(cfg.repo.trim())}`,
    {
      headers: {
        Authorization: `Bearer ${cfg.token.trim()}`,
        Accept: "application/vnd.github+json",
      },
    }
  );
  if (!res.ok) {
    throw new Error(`GitHub respondió ${res.status}. Verificá usuario, repositorio y permisos del token.`);
  }
  const repo = await res.json();
  const push = Boolean(repo.permissions?.push);
  if (!push) {
    throw new Error(`El token no tiene permisos de escritura (Contents: Read & Write) sobre ${repo.full_name}.`);
  }
  return { fullName: repo.full_name, push, defaultBranch: repo.default_branch };
}

export async function saveZenithData(data, { localStudio, commitMessage = "Actualizar contenido de Zenith" } = {}) {
  data.meta = data.meta || {};
  data.meta.updatedAt = new Date().toISOString();

  if (localStudio) {
    const res = await fetch("./api/save-data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Error al guardar en disco local: ${txt}`);
    }
    localStorage.removeItem(DRAFT_KEY);
    return { target: "local", message: "Guardado directamente en site/data/zenith.json" };
  }

  const gh = getGitHubConfig();
  if (hasGitHubReady(gh)) {
    const jsonStr = JSON.stringify(data, null, 2);
    await githubPutFile(gh, "data/zenith.json", utf8ToBase64(jsonStr), commitMessage);
    localStorage.removeItem(DRAFT_KEY);
    return {
      target: "github",
      message: "Publicado en GitHub. GitHub Pages actualizará la web en ~45 segundos.",
    };
  }

  // Fallback: save draft in browser
  localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
  return {
    target: "draft",
    message: "Guardado como borrador en este navegador. Conectá GitHub o descargá zenith.json para publicar.",
  };
}

export async function uploadAssetFile(file, folder = "media/uploads", { localStudio } = {}) {
  const safeName = file.name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const stamp = Date.now().toString(36).slice(-4);
  const dotIdx = safeName.lastIndexOf(".");
  const finalName =
    dotIdx > 0 ? `${safeName.slice(0, dotIdx)}-${stamp}${safeName.slice(dotIdx)}` : `${safeName}-${stamp}`;

  const buf = await file.arrayBuffer();
  const b64 = arrayBufferToBase64(buf);

  if (localStudio) {
    const res = await fetch("./api/upload-media", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ folder, filename: finalName, base64: b64 }),
    });
    if (!res.ok) throw new Error(await res.text());
    const out = await res.json();
    return out.path;
  }

  const gh = getGitHubConfig();
  if (hasGitHubReady(gh)) {
    const relPath = `${folder}/${finalName}`;
    await githubPutFile(gh, relPath, b64, `Subir archivo ${relPath} desde Admin Zenith`);
    return `./${relPath}`;
  }

  throw new Error(
    "Para subir archivos necesitás iniciar el Estudio Local (./iniciar-studio.sh) o configurar tu token de GitHub en la pestaña «Publicación»."
  );
}

export async function generateDecoratedPdf(story) {
  const res = await fetch("./api/generate-pdf", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ story }),
  });
  if (!res.ok) throw new Error(await res.text());
  return await res.json();
}

export function downloadZenithJson(data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "zenith.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

