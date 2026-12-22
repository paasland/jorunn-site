import { confetti } from "../confetti.js";
import { submitScore, scoreboard } from "../scores.js";
import { imagesByTag, thumbUrl } from "../images.js";

// Variant: hver spiller har tre brikker. Når alle tre er lagt ut, flytter man en av sine
// egne brikker til et ledig felt (ingen nye brikker). Første med tre på rad vinner.
const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
const PIECES = 3;

const count = (b, p) => b.reduce((n, v) => n + (v === p), 0);
const other = (p) => (p === "X" ? "O" : "X");

function winnerOf(b) {
  for (const l of LINES) if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return { who: b[l[0]], line: l };
  return null;
}

function movesFor(b, p) {
  const empty = b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
  if (count(b, p) < PIECES) return empty.map((to) => ({ from: null, to }));
  const own = b.map((v, i) => (v === p ? i : -1)).filter((i) => i >= 0);
  return own.flatMap((from) => empty.map((to) => ({ from, to })));
}

function apply(b, m, p) {
  const n = b.slice();
  if (m.from !== null) n[m.from] = null;
  n[m.to] = p;
  return n;
}

// Negamax med alfa-beta. Verdi sett fra spilleren `p` som skal trekke.
function negamax(b, p, depth, alpha, beta) {
  const w = winnerOf(b);
  if (w) return (w.who === p ? 1 : -1) * (100 + depth);
  if (depth === 0) return 0;
  let best = -Infinity;
  for (const m of movesFor(b, p)) {
    const v = -negamax(apply(b, m, p), other(p), depth - 1, -beta, -alpha);
    if (v > best) best = v;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

// randomChance = sannsynlighet for et tilfeldig (dumt) trekk i stedet for beste trekk.
const RANDOM_CHANCE = { easy: 0.4, medium: 0.12, hard: 0 };

function computerMove(b, level) {
  const all = movesFor(b, "O");
  if (Math.random() < RANDOM_CHANCE[level]) return all[Math.floor(Math.random() * all.length)];
  let best = -Infinity, bestMoves = [];
  for (const m of all) {
    const v = -negamax(apply(b, m, "O"), "X", 5, -Infinity, Infinity);
    if (v > best) { best = v; bestMoves = [m]; }
    else if (v === best) bestMoves.push(m);
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)];
}

export async function render(el) {
  el.innerHTML = "<h1>3 på rad</h1>";
  const [selfs, opps] = await Promise.all([imagesByTag("face-self"), imagesByTag("face-opp")]);
  if (!selfs.length || !opps.length) {
    el.append("Mangler bilder: trenger ett bilde med «face-self» (Jorunn) og minst ett med «face-opp» (motstandere).");
    return;
  }
  const status = Object.assign(document.createElement("div"), { className: "status" });
  const boardEl = Object.assign(document.createElement("div"), { className: "board" });
  const controls = Object.assign(document.createElement("div"), { className: "row" });
  const again = Object.assign(document.createElement("button"), { textContent: "Nytt spill" });
  const level = document.createElement("select");
  level.innerHTML = `<option value="easy">Lett</option><option value="medium">Middels</option><option value="hard">Vanskelig</option>`;
  const help = Object.assign(document.createElement("p"), {
    className: "help",
    textContent: ["Slik spiller du:",
      "1. Trykk på ledige felt for å legge ut tre brikker.",
      "2. Når alle tre er lagt ut, flytter du en brikke: trykk først på en av dine egne brikker, "
      + "og deretter på et ledig felt. Du kan også dra brikken til et ledig felt.",
      "3. Du kan ikke legge ut en fjerde brikke. Flytt en av de du har."].join("\n"),
  });
  const flash = () => {
    help.classList.remove("flash");
    void help.offsetWidth; // start animasjonen på nytt
    help.classList.add("flash");
  };
  controls.append(level, again);
  el.append(status, boardEl, controls, help);
  const hs = scoreboard(el, { movesLabel: "Trekk" });
  const boardId = () => `tictactoe-${level.value}`;
  level.onchange = () => hs.show(boardId());

  let board, over, busy, selected, faces, timer, myMoves, t0;

  const start = async () => {
    clearTimeout(timer);
    board = Array(9).fill(null);
    over = false; busy = false; selected = null; myMoves = 0; t0 = Date.now();
    const me = selfs[0]; // alltid Jorunns eget ansiktsbilde
    const opp = opps[Math.floor(Math.random() * opps.length)];
    faces = { X: await thumbUrl(me.id), O: await thumbUrl(opp.id) };
    prompt();
    draw();
    hs.show(boardId());
  };

  function prompt() {
    status.textContent = count(board, "X") < PIECES ? "Din tur: legg ut en brikke"
      : selected === null ? "Din tur: velg en av dine brikker" : "Velg hvor brikken skal flyttes";
  }

  function draw(win) {
    boardEl.replaceChildren(...board.map((v, i) => {
      const c = Object.assign(document.createElement("button"), { className: "cell" });
      c.setAttribute("aria-label", `Rute ${i + 1}`);
      if (win?.line.includes(i)) c.classList.add("win");
      if (i === selected) c.classList.add("sel");
      if (v) c.append(Object.assign(document.createElement("img"), { src: faces[v], alt: v }));
      let dragged = false;
      c.onclick = () => { if (!dragged) tap(i); };
      if (v === "X" && !win && !over && !busy && count(board, "X") >= PIECES) {
        c.classList.add("mine");
        c.onpointerdown = (e) => {
          if (e.button > 0) return;
          const sx = e.clientX, sy = e.clientY;
          let ghost = null;
          c.setPointerCapture(e.pointerId);
          const mv = (ev) => {
            if (!ghost) {
              if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 6) return;
              dragged = true;
              const r = c.getBoundingClientRect();
              ghost = Object.assign(document.createElement("img"), { src: faces.X, className: "ttt-ghost" });
              ghost.style.width = r.width + "px"; ghost.style.height = r.height + "px";
              document.body.append(ghost);
              c.classList.add("dragging");
            }
            ghost.style.left = ev.clientX - ghost.offsetWidth / 2 + "px";
            ghost.style.top = ev.clientY - ghost.offsetHeight / 2 + "px";
          };
          const up = (ev) => {
            c.removeEventListener("pointermove", mv);
            c.removeEventListener("pointerup", up);
            c.removeEventListener("pointercancel", up);
            if (!ghost) return;
            ghost.remove();
            c.classList.remove("dragging");
            setTimeout(() => { dragged = false; }, 80);
            const t = ev.type === "pointerup" ? document.elementFromPoint(ev.clientX, ev.clientY)?.closest(".cell") : null;
            const to = t ? [...boardEl.children].indexOf(t) : -1;
            if (to >= 0 && to !== i && !board[to]) { selected = i; tap(to); }
          };
          c.addEventListener("pointermove", mv);
          c.addEventListener("pointerup", up);
          c.addEventListener("pointercancel", up);
        };
      }
      return c;
    }));
  }

  function finish() {
    const w = winnerOf(board);
    if (!w) return false;
    over = true;
    status.textContent = w.who === "X" ? "Du vant! 🎉" : "Datamaskinen vant";
    draw(w);
    if (w.who === "X") { submitScore(boardId(), myMoves, Math.round((Date.now() - t0) / 1000)).then(() => hs.refresh()); confetti({ count: 260 }); setTimeout(() => confetti({ count: 160 }), 700); }
    return true;
  }

  function tap(i) {
    if (over || busy) return;
    let move = null;
    if (count(board, "X") < PIECES) {
      if (!board[i]) move = { from: null, to: i };
    } else if (board[i] === "X") {
      selected = selected === i ? null : i;
      prompt(); draw();
      return;
    } else if (!board[i] && selected !== null) {
      move = { from: selected, to: i };
    } else if (!board[i]) {
      flash(); // forsøk på å sette en fjerde brikke: få hjelpeteksten til å blinke
      return;
    }
    if (!move) return;
    board = apply(board, move, "X");
    myMoves++;
    selected = null;
    draw();
    if (finish()) return;
    busy = true;
    status.textContent = "Datamaskinen tenker…";
    timer = setTimeout(() => {
      board = apply(board, computerMove(board, level.value), "O");
      busy = false;
      draw();
      if (!finish()) { prompt(); }
    }, 600);
  }

  again.onclick = start;
  await start();
  return () => clearTimeout(timer);
}
