"use strict";
window.Demo = (() => {
  const FACTS = {
    model: "deepseek-v4-pro", ready: true, target: "", mode: "normal", last: null,
    modes: [
      { key: "quick", label: "Quick", note: "the obvious issues, fast and cheap" },
      { key: "normal", label: "Normal", note: "balanced, the recommended one" },
      { key: "deep", label: "Deep", note: "twice the steps and more rounds: finds more, takes longer and costs more" },
    ],
    words: { open: { label: "Open", means: "The attack still works." }, resolved: { label: "Fixed", means: "The code no longer allows it." } },
  };
  const get = (id) => document.getElementById(id);
  let socket, on = false, due = null, last = 0;

  window.fetch = async () => ({ json: async () => structuredClone(FACTS) });
  window.WebSocket = class {
    constructor() { this.readyState = 1; socket = this; setTimeout(() => this.hear({ type: "hello", past: [], busy: false })); }
    hear(m) { this.onmessage({ data: JSON.stringify(m) }); }
    send() {}
  };

  const wait = (ms) => new Promise((ok) => { due = { left: ms, ok }; });
  requestAnimationFrame(function tick(t) {
    requestAnimationFrame(tick);
    const dt = Math.min(t - last, 100); last = t;
    if (on && due && (due.left -= dt) <= 0) { const { ok } = due; due = null; ok(); }
  });

  function hear(m) {
    if (m.type === "engagement_start" || m.type === "end") m.ts = Date.now() / 1000;
    socket.hear(m);
  }
  async function press(id) {
    const b = get(id), r = b.getBoundingClientRect(), hand = get("hand");
    hand.style.transform = `translate(${r.left + Math.min(r.width * .6, 120)}px, ${r.top + r.height * .55}px)`;
    hand.classList.add("seen"); await wait(850);
    hand.classList.add("down"); b.classList.add("pressed"); await wait(150);
    hand.classList.remove("down"); b.classList.remove("pressed"); b.click();
    await wait(200); hand.classList.remove("seen");
  }
  async function play() {
    if (document.documentElement.dataset.view === "combat") get("again").click();
    for (;;) {
      const box = get("target"); box.value = "";
      await wait(1100);
      for (const ch of "./my-shop") { box.value += ch; await wait(75); }
      await wait(250); await press("start");
      for (const [gap, m] of COMBAT) { if (gap > 8) await wait(gap); hear(m); }
      hear({ type: "idle" });
      await wait(2800); await press("tabChanges");
      const pane = get("changes"), end = pane.scrollHeight - pane.clientHeight;
      await wait(700);
      for (let i = 1; i <= 110 && end > 0; i++) { pane.scrollTop = end * (.5 - Math.cos(Math.PI * i / 110) / 2); await wait(16); }
      await wait(1500); await press("again");
    }
  }

  return {
    run(v) {
      if (v === on) return;
      on = v; Scene.run(v);
      const now = Date.now() / 1000;
      if (S?.from && !S.end) v ? (S.from += now - S.to, S.to = 0) : (S.to = now);
    },
    play,
    still() { hear({ type: "reset" }); COMBAT.forEach(([, m]) => hear(m)); },
  };
})();
addEventListener("load", () => setTimeout(() => { Scene.run(false); parent.postMessage({ ready: true }, location.origin); }, 90));
