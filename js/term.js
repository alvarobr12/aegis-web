"use strict";
const Term = (() => {
  const GROUND = "#0a0a0a", INK = "#e4e4e4";
  const BLOCK = { "█": [0, 0, 1, 1], "▀": [0, 0, 1, .5], "▄": [0, .5, 1, .5], "▌": [0, 0, .5, 1], "▐": [.5, 0, .5, 1], "━": [0, .46, 1, .1], "─": [0, .49, 1, .05], "│": [.46, 0, .1, 1], "■": [.1, .29, .8, .4], "ｰ": [.15, .46, .7, .08] };
  const CORNER = { "╭": [1, 1], "╮": [-1, 1], "╰": [1, -1], "╯": [-1, -1] };
  const hex = (c) => (c ? "#" + c : "");

  return (canvas, url) => {
    const x = canvas.getContext("2d", { alpha: false });
    let d, cells, style, cursor = -1, at = -1, clock = 0, last = 0, playing = false, raf = 0, w = 10, h = 21, dpr = 1;

    function paint(i, lit = i === cursor) {
      const X = (i % d.cols) * w, Y = ((i / d.cols) | 0) * h, ch = cells[i];
      const [fg, bg, bold] = d.styles[style[i]], b = BLOCK[ch];
      x.fillStyle = lit ? "#fff" : hex(bg) || GROUND; x.fillRect(X, Y, w, h);
      if (ch === " ") return;
      x.fillStyle = x.strokeStyle = lit ? "#000" : hex(fg) || (bold ? "#fff" : INK);
      if (b) {
        const [l, t, r, e] = [b[0] * w, b[1] * h, (b[0] + b[2]) * w, (b[1] + b[3]) * h].map(Math.round);
        return x.fillRect(X + l, Y + t, Math.max(1, r - l), Math.max(1, e - t));
      }
      x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip();
      draw(ch, X, Y, bold); x.restore();
    }

    function draw(ch, X, Y, bold) {
      const k = CORNER[ch], mx = X + w / 2, my = Y + h / 2, code = ch.codePointAt(0);
      x.beginPath();
      if (k) {
        x.lineWidth = Math.max(1, Math.round(h * .05));
        x.moveTo(mx, Y + (k[1] > 0 ? h : 0)); x.quadraticCurveTo(mx, my, X + (k[0] > 0 ? w : 0), my);
        return x.stroke();
      }
      if (ch === "▲" || ch === "▼") {
        const s = (ch === "▲" ? 1 : -1) * h;
        x.moveTo(mx, my - s * .18); x.lineTo(X + w * .9, my + s * .16); x.lineTo(X + w * .1, my + s * .16);
        return x.fill();
      }
      if (ch === "◉" || ch === "◎" || ch === "○") {
        x.lineWidth = Math.max(1, w * .12); x.arc(mx, my, w * .42, 0, 7); x.stroke();
        if (ch !== "○") { x.beginPath(); x.arc(mx, my, w * (ch === "◉" ? .22 : .12), 0, 7); x.fill(); }
        return;
      }
      const kana = code > 0xff60 && code < 0xffa0;
      x.font = kana ? `${w * 2}px DotGothic16, monospace` : `${bold ? "600 " : ""}${w / .6}px "IBM Plex Mono", Menlo, monospace`;
      x.fillText(ch, X, Y + h * (kana ? .87 : .715));
    }

    function step(n, show) {
      const [, cur, runs] = d.frames[n], dirty = [];
      for (let k = 0, i = 0; k < runs.length; k += 3) {
        i += runs[k];
        for (const ch of runs[k + 2]) { cells[i] = ch; style[i] = runs[k + 1]; dirty.push(i++); }
      }
      if (cur !== cursor) { const old = cursor; cursor = cur; if (old >= 0) dirty.push(old); if (cur >= 0) dirty.push(cur); }
      if (show) dirty.forEach((i) => paint(i));
      at = n;
    }

    function size() {
      if (!d || !canvas.parentElement.clientWidth) return;
      dpr = Math.min(devicePixelRatio || 1, 2.5);
      w = Math.max(3, Math.floor((canvas.parentElement.clientWidth * dpr) / d.cols)); h = Math.round(w * 2.08);
      canvas.width = w * d.cols; canvas.height = h * d.rows;
      canvas.style.width = canvas.width / dpr + "px"; canvas.style.height = canvas.height / dpr + "px";
      x.fillStyle = GROUND; x.fillRect(0, 0, canvas.width, canvas.height);
      if (at >= 0) for (let i = 0; i < cells.length; i++) paint(i);
    }

    function tick(t) {
      if (!playing) return;
      raf = requestAnimationFrame(tick);
      clock += Math.min(t - last, 120); last = t;
      const end = at === d.frames.length - 1;
      while (clock >= (end ? 1600 : d.frames[at + 1][0])) {
        if (end) { clock = 0; step(0, true); return; }
        clock -= d.frames[at + 1][0]; step(at + 1, true);
        if (at === d.frames.length - 1) return;
      }
    }

    return {
      async load() {
        if (d) return;
        const [r] = await Promise.all([fetch(url), ...['20px DotGothic16', '20px "IBM Plex Mono"', '600 20px "IBM Plex Mono"'].map((f) => document.fonts.load(f, "ｱ0A"))]);
        d = await r.json(); canvas.parentElement.style.aspectRatio = `${d.cols} / ${d.rows * 2.08}`; cells = Array(d.cols * d.rows).fill(" "); style = new Uint16Array(cells.length);
        step(0); size(); new ResizeObserver(size).observe(canvas.parentElement);
      },
      play() { if (!d || playing) return; playing = true; last = performance.now(); raf = requestAnimationFrame(tick); },
      pause() { playing = false; cancelAnimationFrame(raf); },
      still(share = .62) { if (d) { for (let i = 0, n = Math.round((d.frames.length - 1) * share); i <= n; i++) step(i); size(); } },
    };
  };
})();
