"use strict";
const $ = (id) => document.getElementById(id);
const el = (tag, cls, ...kids) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  n.append(...kids);
  return n;
};
const root = document.documentElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const TEAMS = { red: "Red Team", blue: "Blue Team", aegis: "AEGIS" };

let facts = { words: {}, hosts: [], modes: [], ready: true };
let S;
let live = false;
let socket;

function reset() {
  S = { phase: "", round: 0, rounds: 1, scores: {}, score: null, scoreOpen: 0, scoreTotal: 0, findings: new Map(), open: new Set(), patches: 0, from: 0, to: 0, end: null, turn: null, last: {}, busy: true };
  $("story").replaceChildren(el("p", "empty", "Starting the application."));
  for (const id of ["changes", "findings", "track"]) $(id).replaceChildren();
  for (const id of ["acts", "notes", "again", "tabChanges"]) $(id).hidden = true;
  $("stop").hidden = false; $("stop").disabled = false;
  $("score").textContent = "--"; $("score").parentElement.className = "score"; $("grade").textContent = "";
  $("clock").textContent = "00:00"; $("headline").textContent = "Preparing the combat";
  $("right-notes")?.remove();
  tab("Story"); Scene.clear(); Scene.phase(null); posture();
}

function view(v) {
  if (root.dataset.view === v) return;
  root.dataset.view = v;
  root.toggleAttribute("data-live", live);
  Scene.view(v === "combat");
  scrollTo(0, 0);
}

function problem(text, hint = "", log = "") {
  $("problem").hidden = !text;
  $("problemText").textContent = text; $("problemHint").textContent = hint; $("problemLog").textContent = log;
  $("problemMore").hidden = !log;
}
function permit() { const p = $("permit"); if (p) p.hidden = true; }
function modeNote() {
  const m = facts.modes.find((x) => x.key === $("launch").elements.mode?.value);
  $("modeNote").textContent = m ? m.note[0].toUpperCase() + m.note.slice(1) + "." : "";
}
async function prepare() {
  try { facts = await (await fetch("/api/config")).json(); } catch { return; }
  if (!$("modes").querySelector("label")) {
    $("modes").append(...facts.modes.map((m) => {
      const i = el("input"); i.type = "radio"; i.name = "mode"; i.value = m.key; i.checked = m.key === facts.mode;
      return el("label", "", i, m.label);
    }));
    $("target").value = facts.target;
    modeNote();
  }
  permit();
  $("model").textContent = facts.model;
  $("start").disabled = !facts.ready;
  if (!facts.ready) problem("No AI connected.", "In the AEGIS terminal type /connect and pick one. Come back here and you can start.");
  else if ($("problemText").textContent.startsWith("No AI connected")) problem("");
  if (facts.last) {
    const a = el("a", "", "ver informe"); a.href = facts.last.report; a.target = "_blank"; a.rel = "noopener";
    $("last").replaceChildren(`Last combat: ${facts.last.name}, ${facts.last.score == null ? "no score" : facts.last.score + "/100"}, `, a);
  }
}
$("target").addEventListener("input", permit);
$("modes").addEventListener("change", modeNote);
$("launch").addEventListener("submit", (e) => {
  e.preventDefault();
  problem("");
  send({ action: "start", target: $("target").value.trim(), mode: $("launch").elements.mode.value });
});

function posture() {
  const all = [...S.findings.values()], open = all.filter((f) => f.status === "open").length;
  $("standing").textContent = S.score == null ? "The score comes after the attack" : S.scoreOpen ? plural(S.scoreOpen, "open finding", "open findings") : S.scoreTotal ? "Nothing is still open" : "No findings";
  $("count").textContent = all.length ? `${open} open of ${all.length}` : "";
  $("none").hidden = !!all.length;
  $("wall").textContent = S.patches ? plural(S.patches, "patch", "patches") : "";
  Scene.rules(S.patches);
  Scene.wounds(all.flatMap((f, i) => (f.status === "open" ? [i] : [])));
}
function score(value, grade) {
  const from = S.score ?? 100, box = $("score").parentElement, mine = S, t0 = performance.now();
  S.score = value;
  box.className = "score known" + (value < 50 ? " low" : "");
  $("grade").textContent = grade; $("score").textContent = value;
  if (live && !calm.matches && from !== value) requestAnimationFrame(function step(now) {
    if (mine !== S || S.score !== value) return;
    const p = Math.min(1, Math.max(0, (now - t0) / 700));
    $("score").textContent = Math.round(from + (value - from) * (1 - (1 - p) ** 3));
    if (p < 1) requestAnimationFrame(step);
  });
  posture();
}
function track() {
  const steps = [["post-attack", "Attack"], ...Array.from({ length: S.rounds }, (_, i) => [`round-${i + 1}`, `Defense ${i + 1}`]), ["final", "Verdict"]];
  const now = S.end || !S.phase ? "" : S.round ? `round-${S.round}` : "post-attack";
  $("track").replaceChildren(...steps.map(([key, name]) => {
    const hot = key === now && (S.phase === "attack" || S.phase === "bypass");
    const shown = key === now && S.phase === "bypass" ? `Counter ${S.round}` : name;
    const li = el("li", "", el("span", "", shown)), v = S.scores[key];
    if (v != null) {
      li.className = "past" + (v < 50 ? " low" : "");
      li.style.setProperty("--w", Math.max(v, 1) + "%");
      li.append(el("b", "", v));
    } else if (key === now) { li.className = "on" + (hot ? " hot" : ""); li.setAttribute("aria-current", "step"); }
    return li;
  }));
}
setInterval(() => {
  if (!S?.from) return;
  const s = Math.max(0, ((S.to || Date.now() / 1000) - S.from) | 0);
  $("clock").textContent = `${String((s / 60) | 0).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}, 250);

function sticky(fn) {
  const box = $("story"), stick = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  fn(box);
  if (stick) box.scrollTop = box.scrollHeight;
}
const toStory = (team, fn) => sticky((box) => {
  box.querySelector(":scope > .empty")?.remove();
  if (S.turn?.dataset.team !== team) {
    S.turn = box.appendChild(el("article", "turn " + team, el("h4", "", TEAMS[team])));
    S.turn.dataset.team = team;
  }
  fn(S.turn);
  while (box.childElementCount > 40) box.firstElementChild.remove();
});
const rich = (text) => text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/).filter(Boolean).map((x) =>
  x.length > 2 && x[0] === "`" && x.at(-1) === "`" ? el("code", "", x.slice(1, -1)) : /^\*\*.+\*\*$/.test(x) ? el("strong", "", x.slice(2, -2)) : x);
function say(m) {
  const last = S.turn?.lastElementChild;
  if (S.turn?.dataset.team === m.team && last?.said != null && last.dataset.kind === m.kind) last.said += m.text;
  else {
    if (!m.text.trim()) return;
    toStory(m.team, (t) => { const n = t.appendChild(el("div", `say ${m.kind}`)); n.dataset.kind = m.kind; n.said = m.text.trimStart(); });
  }
  const n = S.turn.lastElementChild;
  if (n.waiting) return;
  n.waiting = true;
  const paint = () => { n.waiting = false; sticky(() => n.replaceChildren(el("div", "", ...rich(n.said.trimEnd())))); };
  live ? requestAnimationFrame(paint) : queueMicrotask(paint);
}
$("story").addEventListener("click", (e) => { if (!String(getSelection())) e.target.closest(".think")?.classList.toggle("all"); });
function act(m) {
  toStory(m.team, (t) => { const row = t.appendChild(el("div", "do", el("b", "", m.verb), el("span", "", m.what), el("em"))); row.title = m.what; S.last[m.team] = row; });
}
function note(text, label = "", tone = "") { toStory("aegis", (t) => t.append(label ? el("div", "do note", el("span", "", text), el("em", tone, label)) : el("p", "say " + tone, text))); }

function copy(text, button) {
  navigator.clipboard.writeText(text).then(() => { button.textContent = "Copiado"; setTimeout(() => (button.textContent = "Copiar"), 1500); }, () => {});
}
function details(f) {
  const dl = el("dl"), add = (name, value) => value && dl.append(el("div", "", el("dt", "", name), el("dd", "", value)));
  add("Status", f.retest || facts.words[f.status]?.means);
  add("Proof", f.evidence); add("Impact", f.impact); add("How to fix", f.recommendation);
  add("References", [f.cwe, f.owasp, f.fid].filter(Boolean).join("   "));
  if (f.curl) {
    const b = el("button", "", "Copiar"); b.type = "button"; b.addEventListener("click", () => copy(f.curl, b));
    dl.append(el("div", "", el("dt", "", "Reproduce it yourself", b), el("dd", "", el("pre", "", f.curl))));
  }
  return dl;
}
function findings() {
  const order = ["open", "resolved"], focus = document.activeElement?.dataset?.fid;
  const sorted = [...S.findings.values()].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || b.level - a.level);
  $("findings").replaceChildren(...sorted.map((f) => {
    const on = S.open.has(f.fid), b = el("button", "", el("i"), el("b", "", f.title), el("em", "", facts.words[f.status]?.label || ""), el("small", "", [f.severity, f.endpoint].filter(Boolean).join("   ")));
    b.type = "button"; b.dataset.fid = f.fid; b.setAttribute("aria-expanded", on);
    b.addEventListener("click", () => { on ? S.open.delete(f.fid) : S.open.add(f.fid); findings(); });
    const li = el("li", `f ${f.status}`, b);
    li.style.setProperty("--n", f.level);
    if (on) li.append(details(f));
    return li;
  }));
  if (focus) $("findings").querySelector(`[data-fid="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true });
  posture();
}
function judge(fid, status, why) {
  const f = S.findings.get(fid);
  if (f) { f.status = status; f.retest = why; findings(); }
  return f;
}

function tab(which) {
  for (const t of ["Story", "Changes"]) { $("tab" + t).setAttribute("aria-selected", t === which); $(t.toLowerCase()).hidden = t !== which; }
}
for (const t of ["Story", "Changes"]) $("tab" + t).addEventListener("click", () => tab(t));
function changes(m) {
  const files = m.patches.map((p) => {
    const count = (sign) => p.diff.filter((x) => x.startsWith(sign)).length;
    const lines = p.diff.map((x) => el("div", x[0] === "+" ? "add" : x[0] === "-" ? "del" : "", x.startsWith("@@") ? "…" : x || " "));
    const n = el("section", "change", el("h4", "", p.path, el("span", "", p.new ? "new file" : `+${count("+")} −${count("-")}`)), el("div", "diff", ...lines));
    if (p.why) n.append(el("p", "", `Won't be copied: ${p.why}.`));
    return n;
  });
  $("changes").replaceChildren(...files);
  $("tabChanges").hidden = !files.length;
  S.files = m.patches.filter((p) => !p.why).map((p) => p.path);
  $("apply").hidden = !S.files.length;
}
$("apply").addEventListener("click", () => {
  $("confirmFiles").replaceChildren(...S.files.map((f) => el("li", "", f)));
  $("confirm").returnValue = ""; $("confirm").showModal();
});
$("confirm").addEventListener("close", () => { if ($("confirm").returnValue === "yes") send({ action: "apply" }); });
$("check").addEventListener("click", () => send({ action: "check" }));
$("stop").addEventListener("click", () => { $("stop").disabled = true; $("headline").textContent = "Interrupting the combat"; send({ action: "stop" }); });
$("again").addEventListener("click", () => { live = true; view("intro"); prepare(); });

function busy(on) {
  S.busy = on;
  for (const id of ["apply", "check", "again"]) $(id).disabled = on;
}
function finish(m) {
  S.end = m;
  S.rounds = Math.max(0, ...Object.keys(S.scores).map((k) => +(/^round-(\d+)$/.exec(k)?.[1] || 0)));
  S.findings = new Map(m.findings.map((f) => [f.fid, f]));
  if (m.score != null) { S.scores.final = m.score; score(m.score, m.grade); if (m.score >= 85 && live) Scene.verdict(); }
  findings(); track(); Scene.phase(null); changes(m);
  $("headline").textContent = m.inconclusive ? `No score: ${m.inconclusive}` : m.says;
  $("notes").textContent = m.notes.join("\n"); $("notes").hidden = !m.notes.length;
  if (m.unverified.length) {
    const n = el("div", "loose", el("h4", "", `${plural(m.unverified.length, "unconfirmed suspicion", "unconfirmed suspicions")}`), el("p", "", "What AEGIS can't reproduce doesn't count toward the score."), ...m.unverified.map((u) => el("p", "", u.title)));
    n.id = "right-notes"; $("findings").after(n);
  }
  $("report").href = m.report; $("check").hidden = !m.check;
  $("acts").hidden = false; $("stop").hidden = true; $("again").hidden = false;
}

const ON = {
  reset() { reset(); view("combat"); },
  engagement_start(m) { S.from = m.ts; S.rounds = m.rounds; $("name").textContent = m.target; $("model").textContent = m.model; track(); },
  phase(m) { S.phase = m.name; S.round = m.round; $("headline").textContent = m.title; Scene.phase(m.name); track(); },
  say, do(m) { act(m); if (m.http && live) Scene.shoot(); },
  done(m) { const e = S.last[m.team]?.lastElementChild; if (e) { e.textContent = m.label; e.className = m.tone; } },
  finding(m) { S.findings.set(m.fid, m); findings(); },
  verdict(m) { const f = judge(m.finding_id, m.status, m.evidence); if (f) note(f.title, facts.words[m.status]?.label, m.status === "open" ? "bad" : ""); },
  patch() { S.patches++; if (live) Scene.patch(); posture(); },
  score(m) { S.scores[m.phase] = m.score; S.scoreOpen = m.open; S.scoreTotal = m.total; score(m.score, m.grade); track(); },
  log(m) { note(m.message, "", (m.level || "info") === "info" ? "" : "bad"); },
  end(m) { S.to = m.ts; finish(m); },
  aborted(m) { S.to = m.ts; live = true; view("intro"); problem(m.reason, m.hint, m.log); },
  applied(m) { changes(m); note(m.files.length ? `Copied to your project: ${m.files.join(", ")}. The originals are in ${m.backup}` : "Nothing to copy."); $("headline").textContent = "Changes copied. Replay the attacks to check."; },
  checking() { busy(true); $("headline").textContent = "Replaying the attacks against your application"; },
  checked(m) { const known = m.status !== "unknown", f = known ? judge(m.fid, m.status, m.why && m.why[0].toUpperCase() + m.why.slice(1) + ".") : S.findings.get(m.fid); if (f) note(f.title, { open: "Still works", resolved: "No longer works", unknown: "Check by hand" }[m.status], m.status === "open" ? "bad" : ""); },
  check_end(m) { $("headline").textContent = m.open ? `${plural(m.open, "finding", "findings")} still to fix in your application.` : "None of the replayed attacks work anymore."; },
  problem(m) { if (root.dataset.view === "intro") problem(m.text); else note(m.text, "", "bad"); },
  idle() { if (S) busy(false); },
};
function handle(m) { try { ON[m.type]?.(m); } catch (e) { console.error(m.type, e); } }

function send(m) {
  if (socket?.readyState === 1) socket.send(JSON.stringify(m));
  else problem("No connection to AEGIS.", "Check that the terminal is still open.");
}
function connect() {
  socket = new WebSocket(`ws://${location.host}/ws`);
  socket.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.type !== "hello") return handle(m);
    if ($("problemText").textContent.startsWith("No connection")) problem("");
    live = false;
    m.past.forEach(handle);
    if (S) busy(m.busy);
    requestAnimationFrame(() => { $("story").scrollTop = 1e9; live = true; });
  };
  socket.onclose = () => {
    if (S?.busy && root.dataset.view === "combat") $("headline").textContent = "No connection to AEGIS. Is the terminal still open?";
    setTimeout(connect, 2000);
  };
}

Scene.start();
prepare().then(connect);
addEventListener("focus", () => { if (root.dataset.view === "intro") prepare(); });
