import { db } from "./firebase.js";
import { state } from "./auth.js";
import {
  collection, addDoc, getDocs, query, where, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// High-score: én rad per fullførte runde i `scores` (navn, forsøk, tid brukt, tidspunkt).
// Bare de 10 beste rundene per liste lagres/vises. Rangering: se SORTS.
export const SORTS = {
  // Færrest forsøk, deretter raskest tid.
  moves: (a, b) => a.moves - b.moves || a.secs - b.secs,
  // Raskest tid, deretter færrest forsøk.
  time: (a, b) => a.secs - b.secs || a.moves - b.moves,
  // Flest riktige (lagret i `moves`), deretter raskest tid.
  score: (a, b) => b.moves - a.moves || a.secs - b.secs,
};
const TOP = 10;

const displayName = () => {
  const n = (state.user?.email || "").split("@")[0] || "Ukjent";
  return n.charAt(0).toUpperCase() + n.slice(1);
};

async function load(board) {
  const snap = await getDocs(query(collection(db, "scores"), where("board", "==", board)));
  // Eldre rader uten tid (fra første versjon) hoppes over.
  return snap.docs.map((d) => d.data()).filter((r) => typeof r.secs === "number");
}

export const fmtTime = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// Lagrer runden hvis den er blant de 10 beste i listen.
export async function submitScore(board, moves, secs, sort = "moves") {
  if (!state.user) return;
  try {
    const entry = { moves, secs };
    const rows = (await load(board)).sort(SORTS[sort]);
    if (rows.length >= TOP && SORTS[sort](entry, rows[TOP - 1]) >= 0) return;
    await addDoc(collection(db, "scores"), {
      board, uid: state.user.uid, name: displayName(), moves, secs, at: serverTimestamp(),
    });
  } catch (e) { console.warn("Kunne ikke lagre high-score", e); }
}

const cell = (tag, text, cls) => Object.assign(document.createElement(tag), { textContent: text, className: cls || "" });

// Toppliste-kort. show(listeId) viser de 10 beste rundene for listen.
export function scoreboard(el, { sort = "moves", movesLabel = "Forsøk" } = {}) {
  const box = Object.assign(document.createElement("div"), { className: "card scores" });
  el.append(box);
  let current = null;
  async function show(board) {
    current = board;
    let rows = [];
    try { rows = await load(board); } catch (e) { console.warn(e); }
    if (board !== current) return;
    rows.sort(SORTS[sort]);
    const h = cell("h2", "🏆 High-score");
    if (!rows.length) {
      box.replaceChildren(h, cell("p", "Ingen runder ennå. Bli den første!", "muted"));
      return;
    }
    const table = document.createElement("table");
    const head = document.createElement("tr");
    for (const t of ["#", "Navn", movesLabel, "Tid", "Dato", "Kl."]) head.append(cell("th", t));
    table.append(head);
    rows.slice(0, TOP).forEach((r, i) => {
      const d = r.at?.toDate?.();
      const tr = document.createElement("tr");
      if (r.uid === state.user?.uid) tr.className = "me";
      tr.append(cell("td", i + 1), cell("td", r.name), cell("td", r.moves), cell("td", fmtTime(r.secs)),
        cell("td", d ? d.toLocaleDateString("nb-NO") : ""),
        cell("td", d ? d.toLocaleTimeString("nb-NO", { hour: "2-digit", minute: "2-digit" }) : ""));
      table.append(tr);
    });
    box.replaceChildren(h, Object.assign(document.createElement("div"), { className: "scroll-x" }), );
    box.lastChild.append(table);
  }
  return { show, refresh: () => current && show(current) };
}
