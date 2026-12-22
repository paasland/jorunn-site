import { db } from "./firebase.js";
import { state } from "./auth.js";
import {
  collection, doc, getDoc, getDocs, query, where, setDoc, serverTimestamp,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// High-score: ett dokument per bruker og liste i `scores` (id = "<liste>__<uid>").
// dir "asc" = lavest er best (trekk, sekunder), "desc" = høyest er best (poeng, seiere).
const displayName = () => {
  const e = state.user?.email || "";
  const n = e.split("@")[0] || "Ukjent";
  return n.charAt(0).toUpperCase() + n.slice(1);
};

// mode "best": lagre bare hvis bedre enn forrige. mode "add": legg til `value` (f.eks. antall seiere).
export async function submitScore(board, value, dir = "asc", mode = "best") {
  if (!state.user) return;
  const ref = doc(db, "scores", `${board}__${state.user.uid}`);
  try {
    const old = (await getDoc(ref)).data()?.value;
    let next = value;
    if (mode === "add") next = (old || 0) + value;
    else if (old !== undefined && (dir === "asc" ? old <= value : old >= value)) return;
    await setDoc(ref, { board, uid: state.user.uid, name: displayName(), value: next, updatedAt: serverTimestamp() });
  } catch (e) { console.warn("Kunne ikke lagre high-score", e); }
}

// Toppliste-kort. show(listeId) henter og viser topp 10 for listen.
export function scoreboard(el, { dir = "asc", fmt = (v) => v, unit = "" } = {}) {
  const box = Object.assign(document.createElement("div"), { className: "card scores" });
  el.append(box);
  let current = null;
  async function show(board) {
    current = board;
    let rows = [];
    try {
      const snap = await getDocs(query(collection(db, "scores"), where("board", "==", board)));
      rows = snap.docs.map((d) => d.data());
    } catch (e) { console.warn(e); }
    if (board !== current) return;
    rows.sort((a, b) => (dir === "asc" ? a.value - b.value : b.value - a.value));
    const h = Object.assign(document.createElement("h2"), { textContent: "🏆 High-score" });
    if (!rows.length) {
      box.replaceChildren(h, Object.assign(document.createElement("p"), { className: "muted", textContent: "Ingen resultater ennå. Bli den første!" }));
      return;
    }
    const ol = document.createElement("ol");
    for (const r of rows.slice(0, 10)) {
      const li = document.createElement("li");
      if (r.uid === state.user?.uid) li.className = "me";
      li.append(Object.assign(document.createElement("span"), { textContent: r.name }),
        Object.assign(document.createElement("b"), { textContent: `${fmt(r.value)}${unit}` }));
      ol.append(li);
    }
    box.replaceChildren(h, ol);
  }
  return { show, refresh: () => current && show(current) };
}
