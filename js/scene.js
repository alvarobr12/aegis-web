"use strict";
const Scene = (() => {
  const PLATES = 12, SHOTS = 10, HITS = 8, WOUNDS = 8;

  const VERT = `#version 300 es
  in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;

  const TRACE = `#version 300 es
  precision highp float;
  out vec4 o;
  uniform vec2 uGrid; uniform float uA, uT, uLit, uView, uRed, uBlue, uWin, uYaw, uBlink, uRain;
  uniform vec3 uS, uC; uniform vec2 uLook, uFlash;
  uniform vec4 uShot[${SHOTS}]; uniform float uShotA[${SHOTS}];
  uniform vec4 uHit[${HITS}]; uniform float uWound[${WOUNDS}];
  const float TAU = 6.2831853;
  const vec3 RED = vec3(1., .13, .13);
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  vec3 steel(float l){ return vec3(min(pow(max(l, 0.), 1.25) * 1.08, 1.3)); }

  vec3 background(vec2 p, vec2 cell){
    float h = hash(vec2(cell.x, 3.)), sp = .05 + .16 * hash(vec2(cell.x, 9.));
    float tr = fract(cell.y / uGrid.y * (.6 + h) + uT * sp + h * 17.);
    return vec3(pow(1. - tr, 9.) * step(.72, h) * .15 * uRain * (1. - .45 * uView));
  }

  vec4 cube(vec2 p){
    if (uC.z < .01) return vec4(0.);
    float a = uT * .22, ca = cos(a), sa = sin(a), cb = cos(.52), sb = sin(.52);
    mat3 M = mat3(ca, 0., -sa, 0., 1., 0., sa, 0., ca) * mat3(1., 0., 0., 0., cb, sb, 0., -sb, cb);
    vec3 ro = M * vec3((p - uC.xy) / uC.z, -6.), rd = M * vec3(0., 0., 1.);
    vec3 inv = 1. / (rd + 1e-5), t0 = (-1. - ro) * inv, t1 = (1. - ro) * inv, mn = min(t0, t1), mx = max(t0, t1);
    float tn = max(max(mn.x, mn.y), mn.z), tf = min(min(mx.x, mx.y), mx.z);
    if (tn > tf) return vec4(0.);
    vec3 h = ro + rd * tn, ah = abs(h);
    float id = ah.y > .999 ? 1. : ah.x > .999 ? 2. + step(0., h.x) : 4. + step(0., h.z);
    vec2 f = id < 1.5 ? h.xz : id < 3.5 ? h.zy : h.xy;
    float shade = id < 1.5 ? .95 : id < 3.5 ? .62 : .42;
    float row = floor((f.y + 1.) * 4.5), len = hash(vec2(row, id));
    float on = step(f.x * .5 + .5, .2 + .7 * len) * step(.12, f.x * .5 + .5) * step(.42, fract((f.y + 1.) * 4.5));
    float edge = smoothstep(.88, .95, max(abs(f.x), abs(f.y)));
    float scan = uBlue * exp(-pow((h.y - (fract(uT * .5) * 2.6 - 1.3)) * 5., 2.));
    vec3 c = vec3(1.) * (shade * (.05 + .42 * on) + edge * .9 * shade + scan * .9);
    c += vec3(1.) * uFlash.y * (.2 + on * .8);
    vec3 W[${WOUNDS}] = vec3[${WOUNDS}](vec3(1.,.3,-.3), vec3(-.3,1.,.2), vec3(-1.,-.2,.4), vec3(.4,.1,1.), vec3(-.4,.4,-1.), vec3(.5,1.,-.5), vec3(1.,-.5,.5), vec3(-1.,.5,-.5));
    for (int i = 0; i < ${WOUNDS}; i++) {
      float d = distance(h, W[i]);
      float g = uWound[i] * exp(-d * d * 7.) * (.85 + .3 * sin(uT * 4. + float(i) * 2.));
      c = mix(c, RED * 1.3 + vec3(.3, .12, .12) * g, min(g * 1.2, 1.));
    }
    c += RED * uFlash.x * 1.1 * (.35 + on);
    return vec4(c, 1.);
  }

  vec4 shield(vec2 p){
    float R = uS.z, SR = 1.35, D = sqrt(SR * SR - 1.);
    float pitch = .10 + .04 * sin(uT * .7), yaw = uYaw;
    vec3 n = vec3(-sin(yaw) * cos(pitch), sin(pitch), -cos(yaw) * cos(pitch));
    vec3 u = normalize(cross(n, vec3(0., 1., 0.))), v = cross(u, n);
    vec3 cen = -n * D, ro = vec3((p - uS.xy) / R, -6.);
    float b = ro.z - cen.z, cc = dot(ro - cen, ro - cen) - SR * SR, disc = b * b - cc;
    if (disc < 0.) return vec4(0.);
    float sq = sqrt(disc);
    vec3 h = ro + vec3(0., 0., -b - sq); bool back = false;
    if (dot(h - cen, n) < D) { h = ro + vec3(0., 0., -b + sq); back = true; if (dot(h - cen, n) < D) return vec4(0.); }
    vec3 N = normalize(h - cen);
    if (back) return vec4(steel(.10 + .10 * hash(floor(p * 40.))), 1.);
    vec2 q = vec2(dot(h, u), dot(h, v)); float r = length(q), a = atan(q.y, q.x);

    vec3 L = normalize(vec3(-.55, .75, -.75));
    float dif = max(dot(N, L), 0.), spec = pow(max(dot(reflect(-L, N), vec3(0., 0., -1.)), 0.), 22.);
    float sheen = pow(max(0., sin(a * 2. + uT * .5 + r * 2.)), 6.) * .16;
    float l = .16 + .62 * dif;

    if (r > .87) {
      float bead = smoothstep(.12, .3, abs(fract(a / TAU * 44.) - .5));
      l = (.45 + .75 * dif) * mix(.42, 1.1, bead) * (r > .975 ? 1.2 : 1.) * .92;
    } else if (r > .535) {
      float s = fract(a / TAU + .75) * ${PLATES}.;
      float k = floor(s), fs = fract(s), lit = clamp(uLit - k, 0., 1.);
      float gap = smoothstep(.035, .09, min(fs, 1. - fs)) * smoothstep(.535, .57, r) * smoothstep(.87, .84, r);
      float vein = .55 + .45 * step(.42, fract((r + abs(fs - .5) * .22) * 9.));
      l = gap * vein * mix(.12 + .10 * dif, .30 + .62 * dif, lit);
      l += (1. - gap) * .03;
    } else {
      l *= .30 + .22 * step(.5, fract(r * 13.));
      float X = q.x / .47, lid = .27 * (1. - X * X) * uBlink, y = abs(q.y);
      if (abs(X) < 1.12) {
        float rim = smoothstep(.075, .02, abs(y - max(lid, 0.) - .02));
        if (y < lid) {
          vec2 e = q - uLook * vec2(.19, .07); float er = length(e), ea = atan(e.y, e.x);
          l = .10 + .10 * dif;
          if (er < .205) l = (.55 + .5 * step(.5, fract(ea / TAU * 14.))) * smoothstep(.205, .17, er) * smoothstep(.04, .16, er) * 1.25;
          if (abs(e.x) < .042 * (1. - pow(e.y / .19, 2.)) && abs(e.y) < .19) l = 0.;
          l += smoothstep(.05, .01, distance(e, vec2(-.07, .08))) * 1.2;
        }
        l = max(l, rim * (.7 + .6 * dif));
      }
    }
    l += spec * .55 + sheen;
    vec3 c = steel(l);
    c += RED * uRed * .12 * pow(max(dot(N, normalize(vec3(-1., -.1, -.25))), 0.), 3.);
    for (int i = 0; i < ${HITS}; i++) {
      float age = uHit[i].z; if (age > 1.6) continue;
      float d = distance(q, uHit[i].xy);
      float w = exp(-pow((d - age * 1.5) * 8., 2.)) * exp(-age * 2.) + exp(-d * d * 30.) * exp(-age * 5.) * 1.6;
      c += vec3(1.) * w * 1.4;
    }
    return vec4(c, 1.);
  }

  void main(){
    vec3 acc = vec3(0.);
    for (int k = 0; k < 4; k++) {
      vec2 j = vec2(float(k & 1), float(k >> 1)) * .5 + .25 - .5;
      vec2 p = ((gl_FragCoord.xy + j) / uGrid * 2. - 1.) * vec2(uA, 1.);
      vec3 c = background(p, floor(gl_FragCoord.xy));
      vec4 q = cube(p);   c = mix(c, q.rgb, q.a);
      vec4 s = shield(p); c = mix(c, s.rgb, s.a);
      acc += c;
    }
    vec3 c = acc * .25;
    vec2 p = (gl_FragCoord.xy / uGrid * 2. - 1.) * vec2(uA, 1.);
    for (int i = 0; i < ${SHOTS}; i++) {
      if (uShotA[i] <= 0.) continue;
      vec2 A = uShot[i].xy, B = uShot[i].zw, ab = A - B;
      float t = clamp(dot(p - B, ab) / max(dot(ab, ab), 1e-4), 0., 1.), d = length(p - B - ab * t);
      float w = exp(-d * d * 900.) * t * t;
      c += (RED * 1.3 * w + vec3(1.) * exp(-dot(p - A, p - A) * 700.)) * uShotA[i];
    }
    if (uWin < 3.) {
      float d = length(p - uS.xy);
      c += vec3(1.) * exp(-pow((d - uWin * 1.5) * 6., 2.)) * exp(-uWin * 1.1) * .9;
    }
    o = vec4(min(c, 1.6) / 1.6, 1.);
  }`;

  const GLYPH = `#version 300 es
  precision highp float;
  out vec4 o;
  uniform sampler2D uScene, uAtlas; uniform vec2 uGrid, uCell, uSets; uniform float uT, uH;
  float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  vec3 at(vec2 c){ return texture(uScene, c / uGrid).rgb * 1.6; }
  void main(){
    vec2 px = vec2(gl_FragCoord.x, gl_FragCoord.y), g = px / uCell, cell = floor(g), f = fract(g);
    vec3 c = at(cell + .5); float l = max(c.r, max(c.g, c.b));
    float lev = clamp(floor(pow(l, .8) * uSets.y), 0., uSets.y - 1.);
    float h = hash(cell), var = floor(hash(cell + floor(uT * (.4 + h * 2.5) + h * 9.) * 7.1) * uSets.x);
    float ink = texture(uAtlas, (vec2(var, lev) + vec2(f.x, 1. - f.y)) / uSets).r;
    vec3 glow = vec3(0.);
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 2.399963, r = 1.2 + float(i) * .75;
      glow += at(g + vec2(cos(a), sin(a) * .55) * r) * exp(-float(i) * .17);
    }
    glow /= 5.6;
    vec3 col = c * ink * 1.4 + c * .07 + glow * glow * .16;
    o = vec4(col, 1.);
  }`;

  const cv = document.getElementById("scene");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  let gl, P1, P2, tex, fbo, atlas, ready = false, W = 0, H = 0, dpr = 1, cw = 7, ch = 13, cols = 1, rows = 1, A = 1, last = 0, T = 0, fine = false;
  const LEVELS = 10, VARIANTS = 12;

  const st = {
    view: 0, viewTo: 0, lit: PLATES, litTo: PLATES, red: 0, redTo: 0, blue: 0, blueTo: 0, rain: 1, rainTo: 1, win: 9, blink: 1, nextBlink: 3,
    look: [0, 0], pointer: null, flash: [0, 0], shots: [], hits: [], wounds: new Float32Array(WOUNDS), woundsTo: new Float32Array(WOUNDS),
    pose: null, at: null, on: true, wake: 1,
  };

  function program(fs) {
    const p = gl.createProgram();
    for (const [t, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(t);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p);
    const u = {};
    return { p, u: (n) => (n in u ? u[n] : (u[n] = gl.getUniformLocation(p, n))) };
  }

  function buildAtlas() {
    const w = Math.round(cw * dpr), h = Math.round(ch * dpr), all = [..."ｱｲｳｴｵｶｷｸｹｺｻｼｽｾｿﾀﾁﾂﾃﾄﾅﾆﾇﾈﾉﾊﾋﾌﾍﾎﾏﾐﾑﾒﾓﾔﾕﾖﾗﾘﾙﾚﾛﾜﾝ0123456789ABCDEFGHKMNRSXZ<>{}[]#$%&*/=+-:;.,'\"|_~^?!@"];
    const c = document.createElement("canvas"), x = c.getContext("2d", { willReadFrequently: true });
    const font = `${h}px DotGothic16, monospace`;
    c.width = w; c.height = h;
    const inked = all.map((g) => {
      x.fillStyle = "#000"; x.fillRect(0, 0, w, h); x.fillStyle = "#fff"; x.font = font; x.textAlign = "center"; x.textBaseline = "middle";
      x.fillText(g, w / 2, h / 2);
      const d = x.getImageData(0, 0, w, h).data; let s = 0;
      for (let i = 0; i < d.length; i += 4) s += d[i];
      return [g, s];
    }).sort((a, b) => a[1] - b[1]);
    c.width = w * VARIANTS; c.height = h * LEVELS;
    x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height);
    x.fillStyle = "#fff"; x.font = font; x.textAlign = "center"; x.textBaseline = "middle";
    for (let l = 1; l < LEVELS; l++) for (let v = 0; v < VARIANTS; v++) {
      const i = Math.min(inked.length - 1, Math.round(((l - 1) / (LEVELS - 1)) * (inked.length - VARIANTS)) + v);
      x.save(); x.beginPath(); x.rect(v * w, l * h, w, h); x.clip();
      x.fillText(inked[i][0], (v + .5) * w, (l + .5) * h); x.restore();
    }
    gl.bindTexture(gl.TEXTURE_2D, atlas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  }

  function resize() {
    const r = cv.getBoundingClientRect();
    if (!r.width || !r.height) return;
    W = r.width; H = r.height;
    dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(9e6 / (W * H)));
    ch = fine ? Math.max(8, Math.min(12, Math.round(Math.min(W, H) / 90))) : Math.max(9, Math.min(13, Math.round(H / 70))); cw = Math.max(5, Math.round(ch / 2));
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cols = Math.ceil(W / cw); rows = Math.ceil(H / ch); A = (cols * cw) / (rows * ch);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    ready = true;
    buildAtlas();
    draw(0);
  }

  function frame(dt) {
    const m = (a, b) => a + (b - a) * st.view, narrow = W < 760;
    const yaw = m(.42 + Math.sin(T * .35) * .22, .66 + Math.sin(T * .5) * .07) + .68 * (1 - st.wake) ** 3;
    if (st.pose) {
      const k = dt ? 1 - Math.exp(-dt * 18) : 1, w = cols * cw, h = rows * ch;
      st.at = st.at ? st.at.map((v, i) => v + (st.pose[i] - v) * k) : [...st.pose];
      const put = (x, y, r) => [(x / w * 2 - 1) * A, (H - y) / h * 2 - 1, r / h * 2];
      return { s: put(...st.at.slice(0, 3)), c: put(...st.at.slice(3)), yaw };
    }
    const intro = narrow ? [0, .62, Math.min(.32, A * .8)] : [A * .47, .02, Math.min(.88, A * .5)];
    const fight = narrow ? [-A * .42, 0, Math.min(.82, A * .52)] : [-A * .46, .06, .86];
    return {
      s: intro.map((v, i) => m(v, fight[i])),
      c: narrow ? [A * .52, 0, .42 * st.view] : [A * .13, .04, .48 * st.view],
      yaw,
    };
  }

  function draw(dt) {
    if (!ready) return;
    T += dt;
    const ease = (a, b, k) => a + (b - a) * (dt ? 1 - Math.exp(-dt * k) : 1);
    st.view = ease(st.view, st.viewTo, 4); st.lit = ease(st.lit, st.litTo, 3);
    st.red = ease(st.red, st.redTo, 4); st.blue = ease(st.blue, st.blueTo, 4); st.rain = ease(st.rain, st.rainTo, 4);
    st.flash = st.flash.map((f) => (dt ? f * Math.exp(-dt * 4) : 0));
    for (let i = 0; i < WOUNDS; i++) st.wounds[i] = ease(st.wounds[i], st.woundsTo[i], 5);
    st.win += dt;
    if (T > st.nextBlink) { st.blink = Math.max(.02, Math.abs((T - st.nextBlink) / .13 - 1)); if (T > st.nextBlink + .26) { st.blink = 1; st.nextBlink = T + 3 + Math.random() * 5; } }
    if (st.wake < 1) { st.wake = dt ? Math.min(1, st.wake + dt / 1.5) : 1; st.blink = Math.max(.02, Math.min(1, st.wake * 2.4 - 1.2)); }
    const f = frame(dt), [sx, sy, R] = f.s;

    let aim = st.viewTo ? [-.55, 0] : st.pointer ? [(st.pointer[0] * A - sx) / A, st.pointer[1] - sy] : [Math.sin(T * .6) * .7, Math.sin(T * .37) * .4];
    st.shots = st.shots.filter((s) => {
      const was = s.p; s.p += dt / .55;
      if (was < 1 && s.p >= 1 && s.blocked) { hit(s.q); return false; }
      if (s.p >= 2) { st.flash[0] = 1; return false; }
      return true;
    });
    if (st.shots.length) { const s = st.shots[st.shots.length - 1]; aim = s.p > 1 ? [1, 0] : [-1, s.y0 * .9]; }
    const cl = (v) => Math.max(-1, Math.min(1, v));
    st.look = [ease(st.look[0], cl(aim[0]), 7), ease(st.look[1], cl(aim[1]), 7)];
    st.hits.forEach((h) => (h[2] += dt)); st.hits = st.hits.filter((h) => h[2] < 1.6);

    const shotA = new Float32Array(SHOTS), shot = new Float32Array(SHOTS * 4), hits = new Float32Array(HITS * 4).fill(9);
    const at = (s, p) => {
      p = Math.max(0, p);
      const b = [sx + (s.q[0] * Math.cos(f.yaw) - .3 * Math.sin(f.yaw)) * R, sy + s.q[1] * R];
      if (p < 1) return [-A * 1.05 + (b[0] + A * 1.05) * p, s.y0 + (b[1] - s.y0) * p * p];
      return [b[0] + (f.c[0] - b[0]) * (p - 1), b[1] + (f.c[1] - b[1]) * (p - 1)];
    };
    st.shots.forEach((s) => { const [X, Y] = at(s, s.p); s.xy = [(X / A + 1) / 2 * cols * cw, H - (Y + 1) / 2 * rows * ch]; });
    st.shots.slice(-SHOTS).forEach((s, i) => { shot.set([...at(s, s.p), ...at(s, s.p - .42)], i * 4); shotA[i] = 1; });
    st.hits.slice(-HITS).forEach((h, i) => hits.set([h[0], h[1], h[2], 0], i * 4));

    gl.disable(gl.BLEND);
    gl.useProgram(P1.p); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, cols, rows);
    gl.uniform2f(P1.u("uGrid"), cols, rows);
    for (const [k, v] of Object.entries({ uA: A, uT: T, uLit: st.lit, uView: st.view, uRed: st.red, uBlue: st.blue, uWin: st.win, uYaw: f.yaw, uBlink: st.blink, uRain: st.rain })) gl.uniform1f(P1.u(k), v);
    gl.uniform3f(P1.u("uS"), ...f.s); gl.uniform3f(P1.u("uC"), ...f.c);
    gl.uniform2f(P1.u("uLook"), ...st.look); gl.uniform2f(P1.u("uFlash"), ...st.flash);
    gl.uniform4fv(P1.u("uShot"), shot); gl.uniform1fv(P1.u("uShotA"), shotA);
    gl.uniform4fv(P1.u("uHit"), hits); gl.uniform1fv(P1.u("uWound"), st.wounds);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.useProgram(P2.p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(P2.u("uScene"), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, atlas); gl.uniform1i(P2.u("uAtlas"), 1);
    gl.activeTexture(gl.TEXTURE0);
    gl.uniform2f(P2.u("uGrid"), cols, rows); gl.uniform2f(P2.u("uCell"), cw * dpr, ch * dpr);
    gl.uniform2f(P2.u("uSets"), VARIANTS, LEVELS); gl.uniform1f(P2.u("uT"), T);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function hit(q) { st.hits.push([q[0], q[1], 0]); }
  function still() { if (gl && calm.matches) draw(0); }
  function loop(t) {
    requestAnimationFrame(loop);
    if (!st.on || calm.matches || t - last < 30) return;
    draw(Math.min((t - last) / 1000, .1)); last = t;
  }

  return {
    PLATES,
    start(o = {}) {
      fine = !!o.fine;
      gl = cv.getContext("webgl2", { alpha: false, antialias: false });
      if (!gl) { cv.hidden = true; return; }
      try { P1 = program(TRACE); P2 = program(GLYPH); }
      catch (e) { console.error(e); gl = null; cv.hidden = true; return; }
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      tex = gl.createTexture(); atlas = gl.createTexture(); fbo = gl.createFramebuffer();
      cv.addEventListener("webglcontextlost", () => { gl = null; cv.hidden = true; });
      new ResizeObserver(() => gl && resize()).observe(cv);
      document.fonts.load("16px DotGothic16", "ｱ0A").then(() => gl && (buildAtlas(), draw(0)), () => {});
      addEventListener("pointermove", (e) => { const r = cv.getBoundingClientRect(); st.pointer = [(e.clientX - r.left - r.width / 2) / innerWidth * 2, (r.top + r.height / 2 - e.clientY) / innerHeight * 2]; });
      requestAnimationFrame(function go(t) { if (gl) loop(t); });
    },
    get ok() { return !!gl; },
    get shots() { return st.shots; },
    place(p, jump) { st.pose = p; if (jump) st.at = null; still(); },
    run(on) { st.on = on; },
    rain(on) { st.rainTo = on ? 1 : 0; still(); },
    wake() { if (!calm.matches) { st.wake = 0; st.lit = 0; } },
    view(combat) { st.viewTo = combat ? 1 : 0; still(); },
    phase(p) { st.redTo = p === "attack" || p === "bypass" ? 1 : 0; st.blueTo = p === "defense" ? 1 : 0; still(); },
    rules(n) { st.litTo = Math.min(PLATES, n); still(); },
    shoot() {
      if (!gl || calm.matches || st.shots.length >= SHOTS) return;
      const a = Math.random() * 6.283, r = .15 + Math.random() * .6;
      st.shots.push({ p: 0, y0: (Math.random() - .5) * 1.5, q: [Math.cos(a) * r, Math.sin(a) * r], blocked: false });
    },
    block() { const s = st.shots.findLast((x) => !x.blocked); if (s) { s.blocked = true; if (s.p >= 1) { hit(s.q); st.shots = st.shots.filter((x) => x !== s); } } },
    patch() { st.flash[1] = 1; },
    wounds(open) { st.woundsTo.fill(0); open.forEach((i) => (st.woundsTo[i % WOUNDS] = 1)); still(); },
    verdict() { st.win = 0; },
    clear() { st.shots = []; st.hits = []; st.woundsTo.fill(0); st.win = 9; still(); },
  };
})();
