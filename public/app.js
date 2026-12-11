import { createAppShell, STORAGE_KEY } from "/src/storage-adapter/adapter.js";

const rootEl = document.getElementById("app-root");
const bannerEl = document.getElementById("storage-banner");
const tabKid = document.getElementById("tab-kid");
const tabParent = document.getElementById("tab-parent");

function resolveLocalStorage() {
  try {
    return window.localStorage;
  } catch (_err) {
    return null;
  }
}

const shell = createAppShell({
  storageBackend: resolveLocalStorage(),
  nowFn: () => new Date(),
});

function showStorageBanner(message) {
  if (message) {
    bannerEl.textContent = message;
    bannerEl.hidden = false;
  } else {
    bannerEl.textContent = "";
    bannerEl.hidden = true;
  }
}

function paint(result) {
  rootEl.innerHTML = result.html;
  tabKid.classList.toggle("tab-btn--active", result.role === "kid");
  tabParent.classList.toggle("tab-btn--active", result.role === "parent");
}

function safeRun(fn) {
  try {
    const res = fn();
    showStorageBanner(null);
    paint(res);
  } catch (err) {
    showStorageBanner(err && err.message ? err.message : "Storage error occurred.");
  }
}

tabKid.addEventListener("click", () => {
  safeRun(() => shell.switchRole("kid"));
});

tabParent.addEventListener("click", () => {
  safeRun(() => shell.switchRole("parent"));
});

rootEl.addEventListener("submit", (e) => {
  const form = e.target;
  if (!(form instanceof HTMLFormElement) || !form.id) return;
  e.preventDefault();
  const data = new FormData(form);
  const fields = {};
  for (const [k, v] of data.entries()) {
    fields[k] = typeof v === "string" ? v : "";
  }
  safeRun(() =>
    shell.dispatch({
      kind: "submit",
      target: form.id,
      fields,
    })
  );
});

rootEl.addEventListener("click", (e) => {
  const btn = e.target instanceof Element ? e.target.closest("button") : null;
  if (!btn || btn.type === "submit" || !btn.id) return;
  safeRun(() =>
    shell.dispatch({
      kind: "button",
      target: btn.id,
      value: null,
    })
  );
});

window.addEventListener("storage", (e) => {
  if (e.key === STORAGE_KEY) {
    safeRun(() => shell.handleExternalStorageChange());
  }
});

safeRun(() => shell.renderCurrent());
