"use strict";
window.AEGIS = true;
(() => {
  const html = document.documentElement;
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const calm = matchMedia("(prefers-reduced-motion: reduce)"), phone = matchMedia("(max-width: 820px)");
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ease = (k) => k * k * (3 - 2 * k);
  const watch = (els, f, o) => { const io = new IntersectionObserver((list) => list.forEach((e) => f(e.target, e.isIntersecting, io)), o); els.forEach((x) => io.observe(x)); };

  const texts = $$("[data-i18n]"), labels = $$("[data-i18n-label]"), onLang = [];
  for (const el of texts) EN[el.dataset.i18n] ??= el.tagName === "META" ? el.content : el.innerHTML;
  for (const el of labels) EN[el.dataset.i18nLabel] ??= el.getAttribute("aria-label");
  const t = (key) => (html.lang === "es" && ES[key]) || EN[key] || "";
  function speak(lang, keep) {
    html.lang = lang;
    for (const el of texts) {
      const s = t(el.dataset.i18n);
      if (el.tagName === "META") el.content = s; else if (el.innerHTML !== s) el.innerHTML = s;
    }
    for (const el of labels) el.setAttribute("aria-label", t(el.dataset.i18nLabel));
    for (const b of $$("[data-lang]")) b.setAttribute("aria-pressed", b.dataset.lang === lang);
    if (keep) try { localStorage.setItem("aegis-lang", lang); } catch { }
    onLang.forEach((f) => f());
  }
  for (const b of $$("[data-lang]")) b.addEventListener("click", () => speak(b.dataset.lang, true));
  const says = (open) => t(open ? (open === 1 ? "says.one" : "says.many") : "says.none").replace("{n}", open);

  const mark = Pixels($("#mark"), { cols: 48 }), number = Pixels($("#note .num"), { cols: 28, right: true });
  const Story = (() => {
    const steps = $$("#track i"), beats = $$("#beats .beat"), note = $("#note");
    let now = null, open = 0, value = 0, timers = [];
    const later = (ms, f) => timers.push(setTimeout(f, calm.matches ? 0 : ms));
    const label = () => ($("p", note).textContent = says(open));
    const rate = (score, still) => { number.write(String(score), { red: score < value }); open = still; value = score; note.classList.toggle("open", !!still); label(); };
    const set = (phase, lit, wounds, score) => { Scene.phase(phase); Scene.rules(lit); Scene.wounds(wounds); rate(score, wounds.length); };
    const shoot = (ms, blocked) => later(ms, () => { Scene.shoot(); if (blocked) Scene.block(); });
    const ACTS = [
      () => { set("attack", 3, [], 100); shoot(350); later(1450, () => { Scene.wounds([2]); rate(60, 1); }); },
      () => { set(null, 3, [2], 60); shoot(500); },
      () => { set("defense", 3, [2], 60); later(450, () => { Scene.patch(); Scene.rules(Scene.PLATES); }); },
      () => { set(null, Scene.PLATES, [2], 60); shoot(500, true); later(1060, () => { Scene.wounds([]); rate(100, 0); }); },
    ];
    onLang.push(label);
    return {
      enter(i) {
        if (i === now) return;
        timers.forEach(clearTimeout); timers = []; Scene.clear(); now = i;
        beats.forEach((b, k) => b.classList.toggle("on", k === clamp(i, 0, 3)));
        steps.forEach((s, k) => (s.className = k < i ? "past" : k === i ? "past" + (i ? "" : " hot") : ""));
        ACTS[i] ? ACTS[i]() : set(null, Scene.PLATES, [], 100);
      },
    };
  })();

  const nav = $("#nav");
  const slot = Object.fromEntries($$(".slot").map((s) => [s.dataset.slot, s]));
  let at, pose, zone = "", hero = true;
  function measure() {
    const y = scrollY, max = html.scrollHeight - innerHeight, top = (s) => $(s).getBoundingClientRect().top;
    const box = (el, dy) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2 + dy, Math.min(r.width, r.height) / 2]; };
    const cube = box(slot.cube, -top(".pin")), none = [cube[0], cube[1], 0];
    cube[2] /= 1.6;
    pose = { hero: [...box(slot.hero, y), ...none], fight: [...box(slot.shield, -top(".pin")), ...cube], end: [...box(slot.end, y - Math.min($("#start").offsetTop, max)), ...none] };
    at = { how: $("#how").offsetTop, see: $("#see").offsetTop, end: $("#start").offsetTop, max };
    scroll();
  }
  function scroll() {
    const y = scrollY, H = innerHeight;
    if (y < at.see) {
      const k = ease(clamp((y / at.how - .12) / .8));
      Scene.place(pose.hero.map((v, i) => v + (pose.fight[i] - v) * k), zone !== "top");
      Scene.view(k > .5); Scene.rain(k < .5); Scene.run(true); zone = "top"; hero = y < at.how * .3;
      Story.enter(y < at.how * .7 ? -1 : clamp(Math.floor(((y - at.how) / (at.see - H - at.how)) * 4), 0, 3));
    } else if (y + H > at.end + 1) {
      if (zone !== "end") { Story.enter(4); Scene.view(false); Scene.rain(false); }
      const past = Math.max(0, y - Math.min(at.end, at.max));
      Scene.place(pose.end.map((v, i) => (i === 1 ? v - past : v)), zone !== "end" || past > 0); Scene.run(true); zone = "end"; hero = false;
    } else { Scene.run(false); zone = ""; hero = false; }

    nav.classList.toggle("down", y > 24);
  }
  let waiting = false;
  addEventListener("scroll", () => { if (!waiting) { waiting = true; requestAnimationFrame(() => { waiting = false; scroll(); }); } }, { passive: true });

  function film(fig, load) {
    const button = $(".pause", fig); let on = false, held = calm.matches, play = null;
    const go = () => { button.classList.toggle("held", held); play?.(on && !held); };
    button.addEventListener("click", () => { held = !held; go(); });
    watch([fig], (_, yes, io) => { if (yes) { io.disconnect(); load().then((p) => { play = p; go(); }, console.error); } }, { rootMargin: "900px 0px" });
    watch([fig], (_, yes) => { on = yes; go(); }, { rootMargin: "-50% 0px" });
  }
  film($("#filmTerm"), async () => {
    const term = Term($("#term"), phone.matches ? "data/term-s.json" : "data/term.json");
    await term.load(); if (calm.matches) term.still();
    return (on) => (on ? term.play() : term.pause());
  });
  film($("#filmWeb"), () => new Promise((done) => {
    const box = $("#panel"), f = document.createElement("iframe"); let started = false;
    const fit = () => box.style.setProperty("--s", box.clientWidth / f.clientWidth);
    f.src = "panel/index.html"; f.inert = true; f.tabIndex = -1; f.setAttribute("aria-hidden", "true");
    box.append(f); fit(); new ResizeObserver(fit).observe(box);
    addEventListener("message", (e) => {
      if (e.source !== f.contentWindow || e.origin !== location.origin || !e.data.ready) return;
      const demo = f.contentWindow.Demo;
      if (calm.matches) demo.still();
      f.classList.add("ready");
      done((on) => { demo.run(on); if (on && !started) { started = true; demo.play(); } });
    });
  }));

  const toy = (() => {
    const box = $("#toy"), label = $("#toySays"), adds = $$("#adds [data-cost]"), fix = $("#fix"), open = new Map();
    let pixels, shown = 100;
    const total = () => [...open.values()].reduce((a, b) => a + b, 0);
    const score = () => Math.max(0, 100 - [...open].reduce((s, [b, n]) => s + n * b.dataset.cost, 0));
    function show() {
      const n = total(), value = score();
      pixels.ink(value < 50 ? [255, 51, 51] : [0, 0, 0]); pixels.write(String(value), { red: value < shown }); shown = value;
      label.textContent = says(n); label.classList.toggle("open", !!n); fix.disabled = !n;
      for (const b of adds) open.get(b) ? (b.dataset.n = open.get(b)) : delete b.dataset.n;
    }
    function build() {
      $("canvas", box)?.remove();
      pixels = Pixels(box, { cols: phone.matches ? 28 : 58, right: !phone.matches, ink: [0, 0, 0] }); show();
    }
    for (const b of adds) b.addEventListener("click", () => { open.set(b, (open.get(b) || 0) + 1); pixels.strike(show, phone.matches ? .5 : .72); });
    fix.addEventListener("click", () => { open.clear(); show(); pixels.touch(0, 0, 1e4); });
    phone.addEventListener("change", build); build(); onLang.push(show);
    return { tick: (now) => pixels.tick(now) };
  })();

  for (const b of $$(".copy")) b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("code", b.parentElement).textContent); } catch { return; }
    b.textContent = t("copied"); b.classList.add("done");
    setTimeout(() => { b.textContent = t("copy"); b.classList.remove("done"); }, 1500);
  });

  speak(html.lang === "es" ? "es" : "en");
  html.classList.remove("swap");
  Scene.start({ fine: true });
  if (!Scene.ok) html.classList.add("no-gl");
  Scene.wake();
  measure();
  onLang.push(measure);
  new ResizeObserver(measure).observe(document.body);
  addEventListener("resize", measure);
  const appear = () => mark.write("AEGIS", { sweep: 800 });
  document.fonts.load("16px DotGothic16", "ｱ0A").then(appear, appear);
  if (calm.matches) return;
  $(".hero").addEventListener("pointermove", (e) => { if (e.pointerType !== "touch") mark.touch(e.clientX, e.clientY, 2.3); });
  setTimeout(function shot() { if (hero && !document.hidden) { Scene.shoot(); Scene.block(); } setTimeout(shot, 3300); }, 2300);
  requestAnimationFrame(function loop(now) {
    requestAnimationFrame(loop);
    if (hero) for (const s of Scene.shots) {
      const [a, b] = [s.was || s.xy, s.xy]; if (!b) continue;
      const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9);
      for (let i = 1; i <= n; i++) mark.touch(a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n, 1.7, true);
      s.was = b;
    }
    mark.tick(now); number.tick(now); toy.tick(now);
  });
})();
