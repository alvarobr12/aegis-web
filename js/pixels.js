"use strict";
const Pixels = (() => {
  const ROWS = 14, WIDE = 8, GAP = 2, RED = [255, 51, 51];
  const FONT = {
    0: "3c 7e c3 c3 c3 c3 c3 c3 c3 c3 c3 e6 7e 3c", 1: "3c 1c 0c 0c 0c 0c 0c 0c 0c 0c 0c 0c 0c 0c", 2: "3c 7e c3 c3 c3 06 0c 38 70 e0 c0 c0 ff ff",
    3: "3c 7e c3 c3 03 06 3c 1e 07 c3 c3 e6 7e 3c", 4: "02 06 06 0e 0e 1e 12 32 22 62 ff ff 02 02", 5: "fe fc c0 c0 c0 fc fe c7 43 03 c3 e6 7e 3c",
    6: "3c 7e c3 c3 c0 fc fe c7 c3 c3 c3 e6 7e 3c", 7: "ff 7f 06 06 0c 0c 0c 18 18 18 38 30 30 30", 8: "3c 7e c3 c3 c3 66 3c 7e e7 c3 c3 e6 7e 3c",
    9: "3c 7e c3 c3 c3 c3 c3 67 3f 3f c3 e6 7e 3c", A: "18 18 18 3c 3c 3c 66 66 66 7e ff c3 c3 c3", E: "ff fe c0 c0 c0 c0 fe fc c0 c0 c0 c0 ff ff",
    G: "3c 7e c3 c3 c0 c0 df cf c3 c3 c3 e6 7e 3c", I: "18 18 18 18 18 18 18 18 18 18 18 18 18 18", S: "3c 7e c3 c3 c0 60 3c 1e 07 c3 c3 e6 7e 3c",
  };
  const GLYPHS = "ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789#$%&*<>[]{}";
  const calm = matchMedia("(prefers-reduced-motion: reduce)");

  return (box, { cols, right = false, ink = [255, 255, 255] }) => {
    const cv = document.createElement("canvas"), x = cv.getContext("2d");
    const cells = Array.from({ length: cols * ROWS }, (_, i) => ({ c: i % cols, r: (i / cols) | 0, on: false, to: false, at: 0, heat: 0, red: 0, trail: 0, seed: (Math.random() * 999) | 0 }));
    let s = 2, last = 0, dirty = true, strikes = [], tint = ink;
    const color = (k) => `rgb(${tint.map((v, i) => Math.round(v + (RED[i] - v) * k)).join(" ")})`;

    function size() {
      const dpr = Math.min(devicePixelRatio || 1, 3);
      s = Math.max(2, Math.floor((box.clientWidth * dpr) / cols));
      cv.width = s * cols; cv.height = s * ROWS;
      cv.style.width = cv.width / dpr + "px"; cv.style.height = cv.height / dpr + "px";
      dirty = true; tick(performance.now());
    }
    function near(cx, cy, radius, f) { for (const k of cells) if (Math.hypot(k.c - cx, k.r - cy) < radius) f(k); }

    function tick(now) {
      const dt = Math.min(now - last, 60); last = now;
      strikes = strikes.filter((z) => {
        for (const end = z.p + dt / 520; z.p < end; z.p += .012) near(z.p * (cols + 2) - 2, z.from + (z.to - z.from) * z.p, 1.5, (k) => { k.trail = 1; if (k.on) k.heat = k.red = 1; });
        if (z.hit && z.p > z.when) { z.hit(); z.hit = null; }
        return z.p < 1;
      });
      if (!dirty && !strikes.length && !cells.some((k) => k.heat > 0 || k.trail > 0 || k.on !== k.to)) return;
      dirty = false;
      x.clearRect(0, 0, cv.width, cv.height);
      x.font = `${s * 1.25}px DotGothic16, monospace`; x.textAlign = "center"; x.textBaseline = "middle";
      const solid = new Path2D();
      for (const k of cells) {
        if (k.on !== k.to && now >= k.at) { k.on = k.to; k.heat = calm.matches ? 0 : 1; }
        if (k.on && k.heat <= 0) { solid.rect(k.c * s, k.r * s, s, s); k.trail = 0; continue; }
        const ghost = Math.max(k.on ? 1 : k.heat, k.trail);
        if (ghost <= 0) continue;
        x.globalAlpha = Math.min(1, ghost); x.fillStyle = color(k.trail > 0 || k.red ? 1 : 0);
        x.fillText(GLYPHS[(k.seed + ((now / 70) | 0)) % GLYPHS.length], (k.c + .5) * s, (k.r + .5) * s);
        k.heat -= dt / (k.red ? 620 : 380); k.trail -= dt / 420;
        if (k.heat <= 0) { k.red = 0; dirty = true; }
      }
      x.globalAlpha = 1; x.fillStyle = color(0); x.fill(solid);
    }

    box.prepend(cv); new ResizeObserver(size).observe(box);
    return {
      tick,
      write(text, { sweep = 0, red = false } = {}) {
        const now = performance.now(), want = new Set(), x0 = right ? cols - text.length * (WIDE + GAP) + GAP : 0;
        [...text].forEach((ch, i) => FONT[ch].split(" ").forEach((row, r) => {
          for (let b = 0; b < WIDE; b++) if ((parseInt(row, 16) >> (WIDE - 1 - b)) & 1) want.add(r * cols + x0 + i * (WIDE + GAP) + b);
        }));
        cells.forEach((k, i) => {
          if (k.to === want.has(i)) return;
          k.to = !k.to; if (red) k.red = 1;
          k.at = calm.matches ? 0 : now + (sweep ? (k.c / cols) * sweep + Math.random() * 160 : Math.random() * 240);
        });
        dirty = true; if (calm.matches) tick(now);
      },
      ink(rgb) { tint = rgb; dirty = true; if (calm.matches) tick(performance.now()); },
      touch(px, py, radius, red) {
        const r = cv.getBoundingClientRect(), u = r.width / cols;
        near((px - r.left) / u - .5, (py - r.top) / u - .5, radius, (k) => { if (k.on) { k.heat = 1; if (red) k.red = 1; } });
      },
      strike(hit, when = .7) {
        if (calm.matches) return hit();
        strikes.push({ p: 0, from: 1 + Math.random() * 12, to: 3 + Math.random() * 8, hit, when });
      },
    };
  };
})();
