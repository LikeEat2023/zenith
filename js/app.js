import { loadZenithData, detectLocalStudio } from "./storage.js";
import { renderHome } from "./views/home.js";
import { renderLore, bindLoreEvents } from "./views/lore.js";
import { renderAnthology, bindAnthologyEvents } from "./views/anthology.js";
import { renderReader, bindReaderEvents } from "./views/reader.js";
import { renderDevlog, bindDevlogEvents } from "./views/devlog.js";
import { renderAdmin, bindAdminEvents } from "./views/admin.js";

const root = document.getElementById("app-root");
const navLinks = document.getElementById("nav-links");
const navToggle = document.getElementById("nav-toggle");
const lightbox = document.getElementById("lightbox");
const lightboxImg = document.getElementById("lightbox-img");
const lightboxCaption = document.getElementById("lightbox-caption");
const toastContainer = document.getElementById("toast-container");

let appData = null;
let hasDraft = false;
let localStudio = null;
let cleanupView = null;
let anthologyFilter = "all";
let devlogFilter = "all";

function toast(message, kind = "") {
  const el = document.createElement("div");
  el.className = `toast ${kind}`;
  el.textContent = message;
  toastContainer.appendChild(el);
  setTimeout(() => el.remove(), 4200);
}

function parseRoute() {
  const raw = (location.hash || "#/").slice(1);
  const [pathPart, queryPart] = raw.split("?");
  const path = (pathPart || "/").replace(/\/+$/, "") || "/";
  const params = {};
  if (queryPart) {
    for (const [k, v] of new URLSearchParams(queryPart)) {
      params[k] = v;
    }
  }
  return { path, params };
}

function setActiveNav(routeKey) {
  navLinks.querySelectorAll("a[data-route]").forEach((a) => {
    a.classList.toggle("active", a.dataset.route === routeKey);
  });
  navLinks.classList.remove("open");
  navToggle.setAttribute("aria-expanded", "false");
}

function openLightbox(src, caption = "") {
  lightboxImg.src = src;
  lightboxImg.alt = caption;
  lightboxCaption.textContent = caption;
  lightbox.hidden = false;
}

function closeLightbox() {
  lightbox.hidden = true;
  lightboxImg.src = "";
}

document.getElementById("lightbox-close")?.addEventListener("click", closeLightbox);
lightbox?.addEventListener("click", (e) => {
  if (e.target === lightbox) closeLightbox();
});
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !lightbox.hidden) closeLightbox();
});

navToggle?.addEventListener("click", () => {
  const open = navLinks.classList.toggle("open");
  navToggle.setAttribute("aria-expanded", String(open));
});

root.addEventListener("click", (e) => {
  const trigger = e.target.closest("[data-lightbox]");
  if (trigger) {
    openLightbox(trigger.dataset.lightbox, trigger.dataset.caption || "");
  }
});

function renderCurrentRoute() {
  if (!appData) return;
  if (cleanupView) {
    cleanupView();
    cleanupView = null;
  }

  const { path, params } = parseRoute();
  window.scrollTo({ top: 0, behavior: "instant" });

  if (path === "/" || path === "/portada") {
    document.title = `${appData.home?.title || "ZENITH"} — Archivo del Universo`;
    setActiveNav("home");
    root.innerHTML = renderHome(appData);
    return;
  }

  if (path === "/mundo") {
    document.title = "El Mundo — ZENITH";
    setActiveNav("mundo");
    root.innerHTML = renderLore(appData, params);
    bindLoreEvents(root, appData);
    return;
  }

  if (path === "/antologia") {
    document.title = "Antología — ZENITH";
    setActiveNav("antologia");
    const draw = (f) => {
      anthologyFilter = f;
      root.innerHTML = renderAnthology(appData, anthologyFilter);
      bindAnthologyEvents(root, appData, draw);
    };
    draw(anthologyFilter);
    return;
  }

  if (path.startsWith("/relato/")) {
    const slug = decodeURIComponent(path.slice("/relato/".length));
    const st = (appData.stories || []).find((s) => s.slug === slug);
    document.title = st ? `${st.title} — ZENITH` : "Relato — ZENITH";
    setActiveNav("antologia");
    root.innerHTML = renderReader(appData, slug);
    cleanupView = bindReaderEvents(root);
    return;
  }

  if (path === "/bitacora") {
    document.title = "Bitácora — ZENITH";
    setActiveNav("bitacora");
    const draw = (t) => {
      devlogFilter = t;
      root.innerHTML = renderDevlog(appData, devlogFilter);
      bindDevlogEvents(root, draw);
    };
    draw(devlogFilter);
    return;
  }

  if (path === "/admin") {
    document.title = "Modo Administrador — ZENITH";
    setActiveNav("admin");
    const ctx = {
      localStudio,
      hasDraft,
      toast,
      rerenderAdmin: () => renderCurrentRoute(),
      reloadData: async () => {
        const loaded = await loadZenithData();
        appData = loaded.data;
        hasDraft = loaded.hasDraft;
        renderCurrentRoute();
      },
    };
    root.innerHTML = renderAdmin(appData, ctx);
    bindAdminEvents(root, appData, ctx);
    return;
  }

  location.hash = "#/";
}

async function boot() {
  try {
    const [loaded, studio] = await Promise.all([loadZenithData(), detectLocalStudio()]);
    appData = loaded.data;
    hasDraft = loaded.hasDraft;
    localStudio = studio;
    window.addEventListener("hashchange", renderCurrentRoute);
    renderCurrentRoute();
  } catch (err) {
    root.innerHTML = `
      <div class="container" style="text-align:center;padding-top:80px;">
        <p class="eyebrow">ERROR AL CARGAR ARCHIVO</p>
        <h1 class="page-title">No se pudo leer data/zenith.json</h1>
        <p class="page-lead" style="margin:12px auto;">Si abriste index.html con doble clic (<code>file://</code>), el navegador bloquea la lectura de JSON local. Ejecutá <code>./iniciar-studio.sh</code> o subilo a GitHub Pages.</p>
      </div>
    `;
    console.error(err);
  }
}

boot();

