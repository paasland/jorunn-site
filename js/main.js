import { watchAuth, login, register, logout, state } from "./auth.js";

const app = document.getElementById("app");
const topbar = document.getElementById("topbar");

// Rute -> sidemodul. Hver modul eksporterer render(container) og kan returnere en cleanup-funksjon.
const routes = {
  "": () => import("./pages/home.js?v=10"),
  "tidslinje": () => import("./pages/timeline.js?v=10"),
  "tictactoe": () => import("./pages/tictactoe.js?v=10"),
  "kabal": () => import("./pages/solitaire.js?v=10"),
  // billedlotto, puslespill og quiz vises som "kommer snart" til de åpnes i admin.html.
  "billedlotto": () => import("./pages/lotto.js?v=10"),
  "puslespill": () => import("./pages/puzzle.js?v=10"),
  "quiz": () => import("./pages/quiz.js?v=10"),
  "album": () => import("./pages/album.js?v=10"),
  "admin": () => import("./pages/admin.js?v=10"),
};

// Admin ser antall ventende forespørsler som et tall på "Admin"-lenken.
async function updateAdminBadge() {
  const link = document.getElementById("adminLink");
  link.hidden = !state.admin;
  if (!state.admin) return;
  try {
    const { db } = await import("./firebase.js");
    const { collection, getDocs, query, where } =
      await import("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js");
    const snap = await getDocs(query(collection(db, "users"), where("approved", "==", false)));
    const n = snap.docs.filter((d) => !d.data().rejected).length;
    link.textContent = n ? `Admin (${n})` : "Admin";
    link.style.fontWeight = n ? "bold" : "";
  } catch (e) { console.warn(e); }
}

// Faner som admin har åpnet (admin.html) mister "kommer snart"-merket.
async function applyFeatures() {
  const { getFeatures } = await import("./features.js");
  const flags = await getFeatures();
  document.querySelectorAll("#nav a[data-feature]").forEach((a) => {
    const on = flags[a.dataset.feature] === true;
    a.classList.toggle("soon", !on);
    if (on) { a.href = `#/${a.dataset.feature}`; a.removeAttribute("aria-disabled"); a.removeAttribute("tabindex"); a.removeAttribute("title"); }
    else { a.removeAttribute("href"); a.setAttribute("aria-disabled", "true"); a.tabIndex = -1; a.title = "Kommer snart"; }
  });
}

let cleanup = null;

function msg(text) {
  return Object.assign(document.createElement("p"), { textContent: text, className: "muted" });
}

function loginView() {
  topbar.hidden = true;
  app.innerHTML = `
    <div class="card center">
      <h1>Hei Jorunn 👋</h1>
      <form id="loginForm">
        <input id="id" placeholder="Brukernavn eller e-post" autocomplete="username" autocapitalize="none" required>
        <input id="pw" type="password" placeholder="Passord" autocomplete="current-password" required>
        <button type="submit">Logg inn</button>
        <div class="error" id="err"></div>
      </form>
      <hr>
      <p class="muted">Ny her?</p>
      <button class="secondary" id="toReg" type="button">Be om tilgang</button>
    </div>`;
  app.querySelector("#loginForm").onsubmit = async (e) => {
    e.preventDefault();
    try { await login(app.querySelector("#id").value, app.querySelector("#pw").value); }
    catch { app.querySelector("#err").textContent = "Feil brukernavn eller passord."; }
  };
  app.querySelector("#toReg").onclick = registerView;
}

function registerView() {
  app.innerHTML = `
    <div class="card center">
      <h1>Be om tilgang</h1>
      <form id="regForm">
        <input id="email" type="email" placeholder="E-post" autocomplete="email" required>
        <input id="pw" type="password" placeholder="Passord (minst 8 tegn)" minlength="8" autocomplete="new-password" required>
        <button type="submit">Send forespørsel</button>
        <div class="error" id="err"></div>
      </form>
      <p class="muted">Du får tilgang når forespørselen er godkjent.</p>
      <button class="secondary" id="back" type="button">Tilbake</button>
    </div>`;
  app.querySelector("#back").onclick = loginView;
  app.querySelector("#regForm").onsubmit = async (e) => {
    e.preventDefault();
    try { await register(app.querySelector("#email").value, app.querySelector("#pw").value); }
    catch (err) { app.querySelector("#err").textContent = "Kunne ikke opprette: " + (err.code || err.message); }
  };
}

function pendingView() {
  topbar.hidden = true;
  app.innerHTML = `
    <div class="card center">
      <h1>Venter på godkjenning</h1>
      <p>Forespørselen din er sendt. Du får tilgang så snart den er godkjent.</p>
      <button id="out" type="button">Logg ut</button>
    </div>`;
  app.querySelector("#out").onclick = logout;
}

async function route() {
  if (!state.user) return loginView();
  if (!state.approved) return pendingView();
  topbar.hidden = false;
  updateAdminBadge();
  await applyFeatures();
  const name = location.hash.replace(/^#\/?/, "");
  document.querySelectorAll("#nav a").forEach((a) => a.classList.toggle("active", a.hash === `#/${name}`));
  setMenu(false);
  const cur = document.querySelector("#nav a.active");
  document.getElementById("curPage").textContent = cur ? cur.textContent : "";
  if (cleanup) { cleanup(); cleanup = null; }
  const load = routes[name];
  app.replaceChildren(msg(load ? "Laster…" : "Siden kommer snart."));
  if (!load) return;
  const mod = await load();
  app.replaceChildren();
  cleanup = (await mod.render(app)) || null;
}

// Mobilmeny: ☰ åpner/lukker listen; trykk utenfor eller Escape lukker den.
const menuBtn = document.getElementById("menuBtn");
function setMenu(open) {
  topbar.classList.toggle("open", open);
  menuBtn.setAttribute("aria-expanded", String(open));
  menuBtn.textContent = open ? "✕" : "☰";
}
menuBtn.onclick = () => setMenu(!topbar.classList.contains("open"));
document.addEventListener("click", (e) => { if (!topbar.contains(e.target) || e.target.closest("#nav a")) setMenu(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });

document.getElementById("logout").onclick = logout;
window.addEventListener("hashchange", route);
watchAuth(route);
