/* Probador: cámara o foto -> MediaPipe Hands (21 puntos por mano) -> red que recorta cada uña real -> uña nueva encima.
   Todo corre en el equipo de la clienta; ninguna imagen se envía. */
window.Probador = (() => {
  const $ = id => document.getElementById(id);
  const FING = [[3, 4], [7, 8], [11, 12], [15, 16], [19, 20]];
  const INI = [[.92, .31, .27, .18, .6], [.98, .34, .27, .15, .59], [.98, .33, .28, .15, .59], [.91, .36, .28, .15, .55], [.92, .40, .28, .13, .59]];
  const EXT = { natural: .12, corto: .75, medio: 1.55, largo: 2.6, xl: 3.6 }; // cuánto pasa la uña de la punta del dedo
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = a => mul(a, 1 / (Math.hypot(...a) + 1e-9)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- red de uñas (WebAssembly con SIMD) ---------- */
  const N = 48, SIDE = 1.7;
  let seg = null;
  const segReady = (async () => {
    try {
      const bin = Uint8Array.from(atob(window.UNAS.wasm), c => c.charCodeAt(0));
      const { instance: { exports: x } } = await WebAssembly.instantiate(bin, {});
      const raw = Uint8Array.from(atob(window.UNAS.w), c => c.charCodeAt(0)).buffer, w = new Float32Array(x.memory.buffer, x.wptr(), 160000);
      let o = 0;
      for (const [off, n, sc] of window.UNAS.t) { // int8 por canal de salida, o float32 si sc es 0
        if (!sc) { w.set(new Float32Array(raw.slice(off, off + n * 4)), o); o += n; continue; }
        const q = new Int8Array(raw, off, n), per = n / sc.length;
        for (let i = 0; i < n; i++) w[o + i] = q[i] * sc[Math.floor(i / per)];
        o += n;
      }
      seg = { x, inp: new Float32Array(x.memory.buffer, x.inptr(), 3 * N * N), out: new Float32Array(x.memory.buffer, x.outptr(), 576) };
    } catch (e) { console.warn('Sin red de uñas:', e.message); }
  })();
  const cc = document.createElement('canvas'), cx = cc.getContext('2d', { willReadFrequently: true });
  function look(img, fr) { // recorte de 48x48 alineado con el dedo, con la punta hacia la derecha
    const ss = clamp(Math.ceil(SIDE * fr.ln / N), 1, 5), n = N * ss, k = n / (SIDE * fr.ln);
    if (cc.width !== n) cc.width = cc.height = n;
    cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, n, n);
    cx.translate(n / 2, n / 2); cx.scale(k, k); cx.rotate(-fr.th); cx.translate(-fr.x, -fr.y); cx.drawImage(img, 0, 0);
    const d = cx.getImageData(0, 0, n, n).data, x = seg.inp, m = [0, 0, 0], a = new Float32Array(N * N), area = ss * ss;
    let cnt = 0;
    for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) {
      let R = 0, G = 0, B = 0, A = 0;
      for (let u = 0; u < ss; u++) for (let v = 0; v < ss; v++) { const i = ((r * ss + u) * n + q * ss + v) * 4; R += d[i]; G += d[i + 1]; B += d[i + 2]; A += d[i + 3]; }
      const j = r * N + q; a[j] = A / area / 255;
      if (a[j] > .5) { x[j] = R / A; x[N * N + j] = G / A; x[2 * N * N + j] = B / A; m[0] += x[j]; m[1] += x[N * N + j]; m[2] += x[2 * N * N + j]; cnt++; }
    }
    if (!cnt) return null;
    for (let c = 0; c < 3; c++) m[c] /= cnt;
    for (let j = 0; j < N * N; j++) if (a[j] <= .5) { x[j] = m[0]; x[N * N + j] = m[1]; x[2 * N * N + j] = m[2]; } // fuera del cuadro: color promedio
    const g = (m[0] + m[1] + m[2]) / 3; let v = 0;
    for (let i = 0; i < 3 * N * N; i++) v += (x[i] - g) ** 2;
    const sd = Math.sqrt(v / (3 * N * N)) + .04;
    const raw = x.slice(); // para medir la luz
    for (let i = 0; i < 3 * N * N; i++) x[i] = (x[i] - m[i / (N * N) | 0]) / sd;
    seg.x.run();
    return { p: Float32Array.from(seg.out, z => 1 / (1 + Math.exp(-z))), raw };
  }
  function geom(r, fr) { // la uña real: centro, ángulo, medio largo y medio ancho, a partir de la máscara
    const p = r.p, M = 24, lb = new Int16Array(M * M);
    let best = 0, bs = -1e9, nl = 0;
    for (let i = 0; i < M * M; i++) if (p[i] > .4 && !lb[i]) { // componentes conectadas
      nl++; let s = 0, sx = 0, sy = 0, k = 0; const st = [i]; lb[i] = nl;
      while (st.length) { const j = st.pop(), y = j / M | 0, xx = j % M; s += p[j]; sx += xx; sy += y; k++;
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = xx + a, Y = y + b, t = Y * M + X; if (X >= 0 && X < M && Y >= 0 && Y < M && !lb[t] && p[t] > .4) { lb[t] = nl; st.push(t); } } }
      const sc = s - 1.2 * Math.hypot(sx / k - 11.5, sy / k - 11.5);
      if (sc > bs) { bs = sc; best = nl; }
    }
    if (!best) return null;
    const near = j => { const y = j / M | 0, x = j % M; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const X = x + b, Y = y + a; if (X >= 0 && X < M && Y >= 0 && Y < M && lb[Y * M + X] === best) return true; } return false; };
    let s = 0, mx = 0, my = 0, pin = 0, kin = 0;
    const w = new Float32Array(M * M);
    for (let j = 0; j < M * M; j++) if (p[j] > .25 && near(j)) { w[j] = p[j]; s += p[j]; mx += p[j] * (j % M); my += p[j] * (j / M | 0); if (lb[j] === best) { pin += p[j]; kin++; } }
    mx /= s; my /= s;
    let xx = 0, yy = 0, xy = 0;
    for (let j = 0; j < M * M; j++) if (w[j]) { const dx = j % M - mx, dy = (j / M | 0) - my; xx += w[j] * dx * dx; yy += w[j] * dy * dy; xy += w[j] * dx * dy; }
    xx /= s; yy /= s; xy /= s;
    let a = .5 * Math.atan2(2 * xy, xx - yy); const h = Math.hypot(xx - yy, 2 * xy), el = Math.sqrt((xx + yy + h) / Math.max(1e-3, xx + yy - h));
    if (Math.abs(a) > Math.PI / 4) a = 0; else a *= clamp((el - 1.08) / .22, 0, 1);
    const ca = Math.cos(a), sa = Math.sin(a); let L = 0, W = 0;
    for (let j = 0; j < M * M; j++) if (w[j]) { const dx = j % M - mx, dy = (j / M | 0) - my, al = dx * ca + dy * sa, la = -dx * sa + dy * ca; L += w[j] * al * al; W += w[j] * la * la; }
    L /= s; W /= s;
    const z = SIDE * fr.ln / M, c = Math.cos(fr.th), sn = Math.sin(fr.th), ox = (mx - 11.5) * z, oy = (my - 11.5) * z;
    // luz: piel junto a la uña y cómo cambia el brillo sobre la uña real
    const raw = r.raw, NN = N * N, skin = [0, 0, 0]; let ks = 0, gx = 0, gy = 0, gl = 0, gk = 0, g2x = 0, g2y = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const pj = p[(y >> 1) * M + (x >> 1)], i = y * N + x, l = (raw[i] + raw[NN + i] + raw[2 * NN + i]) / 3;
      if (pj < .08 && x < mx * 2 - 4 && Math.abs(y - my * 2) < Math.sqrt(W) * 3.6 + 2) { skin[0] += raw[i]; skin[1] += raw[NN + i]; skin[2] += raw[2 * NN + i]; ks++; }
      if (pj > .6) { const u = (x / 2 - mx) * ca + (y / 2 - my) * sa, v = -(x / 2 - mx) * sa + (y / 2 - my) * ca; gl += l; gk++; gx += l * v; gy += l * u; g2x += v * v; g2y += u * u; }
    }
    if (!ks) { for (let c = 0; c < 3; c++) skin[c] = .6; ks = 1; }
    const gm = gl / Math.max(1, gk), sw = Math.sqrt(W) * 1.82, sl = Math.sqrt(L) * 1.8;
    return { x: fr.x + ox * c - oy * sn, y: fr.y + ox * sn + oy * c, th: fr.th + a, hl: sl * z, hw: sw * z, conf: kin ? pin / kin : 0,
      skin: skin.map(v => v / ks), gr: [clamp(gx / Math.max(1e-3, g2x) / gm * sw, -.6, .6), clamp(gy / Math.max(1e-3, g2y) / gm * sl, -.6, .6)] };
  }
  function place(lm, W, H, sg, k) { // pose 3D aproximada de la uña k, solo con los puntos de la mano
    const [d, t] = FING[k], [c, hl, hw, rr, gz] = INI[k], P = i => [lm[i].x * W, lm[i].y * H, lm[i].z * W * gz];
    const D = P(d), v = sub(P(t), D), ln = Math.hypot(...v), dv = unit(v), a = unit(sub(P(5), P(17)));
    let n;
    if (k) n = mul(unit(cross(unit(sub(a, mul(dv, dot(a, dv)))), dv)), sg);
    else { const dor = mul(unit(cross(a, unit(sub(P(9), P(0))))), sg), r = unit(add(mul(dor, .7), mul(a, .65))); n = unit(sub(r, mul(dv, dot(r, dv)))); }
    const s = cross(dv, n), C = add(add(D, mul(dv, c * ln)), mul(n, rr * ln)), f = Math.hypot(dv[0], dv[1]);
    return { x: C[0], y: C[1], th: Math.atan2(dv[1], dv[0]), ln, hl: Math.max(hl * ln * f, .5 * hl * ln), hw: hw * ln * Math.max(.6, Math.hypot(s[0], s[1])),
      vis: -n[2], nx: n[0], sy: clamp(f, .45, 1), palm: Math.hypot(lm[5].x * W - lm[17].x * W, lm[5].y * H - lm[17].y * H) };
  }
  function nail(img, p, prev, passes) { // red sobre el dedo; si no ve una uña, regresa null
    if (!seg) return { ...p, conf: .5, skin: null, gr: [0, 0] };
    let fr = { x: p.x, y: p.y, th: p.th, ln: p.ln };
    if (prev && Math.hypot(prev.x - p.x, prev.y - p.y) < .45 * p.ln) fr = { x: prev.x * .6 + p.x * .4, y: prev.y * .6 + p.y * .4, th: p.th + wrap(prev.th - p.th) * .5, ln: p.ln };
    let g = null;
    for (let i = 0; i < passes; i++) {
      const r = look(img, fr); if (!r) return null;
      const q = geom(r, fr); if (!q) return g && g.conf > .5 ? g : null;
      g = q;
      if (Math.hypot(g.x - fr.x, g.y - fr.y) < .1 * p.ln && i) break;
      fr = { x: g.x, y: g.y, th: p.th + clamp(wrap(g.th - p.th), -.5, .5), ln: p.ln };
    }
    if (!g || Math.abs(wrap(g.th - p.th)) > .75 || Math.hypot(g.x - p.x, g.y - p.y) > .8 * p.ln) return null;
    return { ...p, ...g };
  }

  /* ---------- MediaPipe ---------- */
  let hands = null, got = null, ready = null, isStatic = false;
  const file = f => (window.HAND_FILES && window.HAND_FILES[f]) || new URL('vendor/hands/' + f, document.baseURI).href;
  const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(Error('red')); document.head.append(s); });
  function load() {
    return ready = ready || (async () => {
      // algunos alojamientos no sirven .tflite/.data: ahí los modelos vienen como JSON en base64
      if (window.HAND_JSON) await Promise.all(window.HAND_JSON.map(async n => {
        const r = await fetch('vendor/hands/' + n + '.json'); if (!r.ok) throw Error(n);
        const b = atob((await r.json()).b64), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
        (window.HAND_FILES = window.HAND_FILES || {})[n] = URL.createObjectURL(new Blob([u], { type: 'application/octet-stream' }));
      })).then(() => { window.HAND_JSON = null; });
      if (!window.Hands) await script(file('hands.js'));
      hands = new window.Hands({ locateFile: file });
      hands.setOptions({ maxNumHands: 2, modelComplexity: 1, minDetectionConfidence: .5, minTrackingConfidence: .5, selfieMode: false });
      hands.onResults(r => { got = r; });
      await Promise.all([hands.initialize(), segReady]);
    })().catch(e => { ready = null; throw e; });
  }

  /* ---------- estado ---------- */
  const cv = $('mirror'), ctx = cv.getContext('2d', { alpha: false }), src = document.createElement('canvas'), sx = src.getContext('2d', { alpha: false, willReadFrequently: true });
  const video = document.createElement('video'); video.playsInline = true; video.muted = true;
  const det = document.createElement('canvas'), dx = det.getContext('2d'); let liveFix = '';
  let lastT = 0, frameMs = 0, lite = false, tipShown = false, tick = 0, netMs = 0, mode = 'idle', stream = null, face = 'environment', spec = () => ({}), tracks = [], photo = null, onscreen = true, size = 1, shift = 0, token = 0, pick = () => {}, moved = {};

  const say = t => { const e = $('say'); if (e.textContent !== t) e.textContent = t; e.hidden = !t; };
  const narrow = matchMedia('(max-width:900px)');
  let fromLive = false;
  function full(on) { // en el celular: pantalla completa, y el botón de atrás la cierra
    const sec = $('prueba'), was = sec.classList.contains('full'); if (on === was) return;
    sec.classList.toggle('full', on); document.documentElement.classList.toggle('lock', on);
    const f = $('filters'); (on ? $('p-ideas') : $('booth')).append(f); $('t-ideas').hidden = !on;
    if (on) { try { history.pushState({ probador: 1 }, ''); } catch (e) {} onFull(true); }
    else { onFull(false); }
  }
  let onFull = () => {};
  addEventListener('popstate', () => { if ($('prueba').classList.contains('full')) { halt(); show('idle'); say(''); } });
  function show(m) {
    mode = m; $('booth').dataset.mode = m;
    $('flip').hidden = $('shoot').hidden = m !== 'live'; $('again').hidden = !(m === 'photo' && fromLive); $('share2').hidden = m !== 'photo';
    $('stop').hidden = m === 'idle' || m === 'load'; $('save').hidden = m !== 'photo'; $('tune').hidden = m !== 'photo';
    cv.classList.toggle('mir', m === 'live' && face === 'user'); cv.classList.toggle('cov', m === 'photo' && fromLive && narrow.matches);
    if (narrow.matches) full(m !== 'idle' || !$('nocam').hidden && false);
    if (m === 'idle' && $('prueba').classList.contains('full')) full(false);
  }
  // filtro "One Euro": quieto = firme, rápido = sin retraso
  const euro = (st, v, t, mc = 1, beta = 20) => {
    if (!st.t) { Object.assign(st, { t, v, d: 0 }); return v; }
    const dt = Math.max(1e-3, (t - st.t) / 1000), A = c => 1 / (1 + 1 / (2 * Math.PI * c * dt));
    const d = st.d + ((v - st.v) / dt - st.d) * A(1), c = mc + beta * Math.abs(d), o = st.v + (v - st.v) * A(c);
    Object.assign(st, { t, v: o, d }); return o;
  };
  function nailsOf(r, W, H, still) {
    const out = [], L = r && r.multiHandLandmarks || [], now = performance.now();
    L.forEach((lm0, h) => {
      const sg = r.multiHandedness[h].label === 'Left' ? -1 : 1;
      let tr = still ? null : tracks.find(t => !t.used && Math.hypot(t.x - lm0[9].x, t.y - lm0[9].y) < .25);
      if (!tr) { tr = { f: [], miss: [], ef: [], of: [] }; if (!still) tracks.push(tr); }
      tr.used = true; tr.x = lm0[9].x; tr.y = lm0[9].y; tr.age = 0;
      // puntos de la mano suavizados
      const lm = still ? lm0 : lm0.map((q, i) => { const e = tr.ef[i] = tr.ef[i] || [{}, {}, {}]; return { x: euro(e[0], q.x, now), y: euro(e[1], q.y, now), z: euro(e[2], q.z, now, .8, 4) }; });
      for (let k = 0; k < 5; k++) {
        const p = place(lm, W, H, sg, k), tip = lm[FING[k][1]], old = tr.f[k];
        const off = tip.x < -.01 || tip.x > 1.01 || tip.y < -.01 || tip.y > 1.01 || p.ln < 8 || p.vis < (old ? -.2 : -.08);
        const C = Math.cos(p.th), S = Math.sin(p.th);
        // la uña se guarda como desplazamiento respecto al dedo, y ese desplazamiento casi no cambia
        const fromOff = o => ({ ...o, x: p.x + (o.a * C - o.b * S) * p.ln, y: p.y + (o.a * S + o.b * C) * p.ln, th: p.th + o.dth, hw: o.rw * p.palm, hl: o.rl * p.palm, px: p.x, py: p.y });
        const stride = !still && netMs > 4.5 ? 2 : 1; // en un equipo lento, la red revisa cada uña un cuadro sí y uno no
        if (old && !off && (tick + k) % stride) { const d = fromOff(old); tr.f[k] = d; out.push({ k, g: d }); continue; }
        const t0 = performance.now();
        let g = off ? null : nail(src, p, old, still ? 3 : old ? 1 : 2);
        if (!still) netMs = netMs * .9 + (performance.now() - t0) * .1;
        if (!g || g.conf < (old ? .4 : .48)) { // la red no ve la uña: aguanta unos cuadros y luego la quita
          tr.miss[k] = (tr.miss[k] || 0) + 1;
          if (old && tr.miss[k] < 4 && !off) { const d = fromOff(old); tr.f[k] = d; out.push({ k, g: d }); } else tr.f[k] = null;
          continue;
        }
        tr.miss[k] = 0;
        const dx = g.x - p.x, dy = g.y - p.y;
        const o = { a: (dx * C + dy * S) / p.ln, b: (-dx * S + dy * C) / p.ln, dth: wrap(g.th - p.th), rw: g.hw / p.palm, rl: g.hl / p.palm };
        if (old) { const m = (u, v, k2) => u + (v - u) * k2; // promedio lento: el dedo ya trae el movimiento
          for (const [key, k2] of [['a', .2], ['b', .2], ['dth', .2], ['rw', .1], ['rl', .15]]) o[key] = m(old[key], o[key], k2);
          g = { ...g, skin: old.skin.map((v, i) => v + (g.skin[i] - v) * .15), gr: old.gr.map((v, i) => v + (g.gr[i] - v) * .2), nx: old.nx + (g.nx - old.nx) * .3, sy: old.sy + (g.sy - old.sy) * .3 };
        } else g = { ...g, skin: g.skin || [.6, .5, .45] };
        g = fromOff({ ...g, ...o }); tr.f[k] = g; out.push({ k, g });
      }
    });
    tick++;
    tracks.forEach(t => { if (!t.used) t.age = (t.age || 0) + 1; t.used = false; }); tracks = tracks.filter(t => !t.age || t.age < 6);
    return out;
  }
  const lc = document.createElement('canvas'); lc.width = 24; lc.height = 18; const lx = lc.getContext('2d', { willReadFrequently: true });
  let spc = [1, 1, 1];
  function light() { // color de las luces del lugar: el promedio de lo más brillante de la imagen
    lx.drawImage(src, 0, 0, 24, 18); const d = lx.getImageData(0, 0, 24, 18).data, px = [];
    for (let i = 0; i < d.length; i += 4) px.push([d[i] + d[i + 1] + d[i + 2], d[i], d[i + 1], d[i + 2]]);
    px.sort((a, b) => b[0] - a[0]); const top = px.slice(0, 40), m = [1, 2, 3].map(j => top.reduce((s, p) => s + p[j], 0) / top.length), mx = Math.max(...m, 1);
    const c = m.map(v => .55 + .45 * v / mx); spc = spc.map((v, i) => v + (c[i] - v) * .2);
  }
  function paint(list, X = ctx, bg = true) {
    const d = spec(); if (bg) X.drawImage(src, 0, 0);
    if (!list.length) return;
    light();
    const all = [0, 1, 2].map(i => { const v = list.map(o => o.g.skin[i]).sort((a, b) => a - b); return v[v.length >> 1]; });
    for (const { k, g: g0 } of list) {
      const m = moved[k] || [0, 0], g = { ...g0, x: g0.x + m[0], y: g0.y + m[1] };
      const nk = { ...d, ...d.n[k], seed: k + 1 };
      const un = g.hw * 1.05 * size, C = Math.cos(g.th), S = Math.sin(g.th), bed = clamp(2 * g.hl / un / g.sy, 1.6, 4.4);
      const L = Math.max(bed + .12, Math.min(2.7, bed) + (EXT[nk.largo] ?? 1.5)) + shift * 1.2;
      const b = g.hl * 1.02 - shift * un * .4; // la base de la uña nueva, en la cutícula real
      const tone = g.skin.map((v, i) => v * .3 + all[i] * .7), l = (tone[0] + tone[1] + tone[2]) / 3;
      const ex = clamp(.3 + l * 1.25, .4, 1.12), amb = tone.map((v, i) => ex * (1 + (v / (l + .01) - [1.22, .96, .82][i]) * .25));
      Nails.draw(X, { ...nk, L }, g.x - C * b, g.y - S * b, un, g.th + Math.PI / 2, [g.nx * .5, 0],
        { sy: g.sy, amb, spc, B: bed, soft: clamp(1.4 - un / 18, .2, 1.4), gain: clamp(.25 + l * .9, .3, .85), gr: g.gr });
    }
  }
  const dims = (w, h) => { for (const c of [cv, src]) if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } };
  function hint(list, r, W) {
    if (list.length) {
      const small = list.every(o => o.g.hw * 2 < W * .018);
      return say(small ? 'Acerca un poco la mano a la cámara' : '');
    }
    const lum = (() => { lx.drawImage(src, 0, 0, 24, 18); const d = lx.getImageData(0, 0, 24, 18).data; let m = 0, hi = 0; for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 765; m += l; hi += l > .93; } return [m / 432, hi / 432]; })();
    if (!(r && r.multiHandLandmarks && r.multiHandLandmarks.length)) {
      if (lum[0] < .18) return say('Está muy oscuro. Busca más luz o enciende una lámpara');
      if (lum[1] > .35) return say('Hay mucha luz detrás de tu mano. Voltéate o aléjate de la ventana');
    }
    say(r && r.multiHandLandmarks && r.multiHandLandmarks.length ? 'Voltea la mano para ver tus uñas' : mode === 'photo' ? 'No encontramos tu mano. Prueba con otra foto, con buena luz y toda la mano a la vista' : 'Pon tu mano frente a la cámara, con los dedos separados');
  }

  async function loop(id) {
    while (id === token && mode === 'live') {
      if (!onscreen || document.hidden || video.readyState < 2) { await new Promise(r => setTimeout(r, 120)); continue; }
      const W = video.videoWidth, H = video.videoHeight; dims(W, H); sx.drawImage(video, 0, 0, W, H);
      if (!(tick % 20)) liveFix = fix(src);
      let feed = src;
      if (liveFix) { if (det.width !== W || det.height !== H) { det.width = W; det.height = H; } dx.filter = liveFix; dx.drawImage(src, 0, 0); dx.filter = 'none'; feed = det; }
      try { await hands.send({ image: feed }); } catch (e) { say('Se detuvo el probador. Ciérralo y ábrelo otra vez'); return; }
      if (id !== token) return;
      const list = nailsOf(got, W, H, false); paint(list); hint(list, got, W);
      // si el teléfono va lento, cambia solo a un modelo de mano más ligero
      const ft = performance.now() - (lastT || performance.now()); lastT = performance.now(); frameMs = frameMs ? frameMs * .93 + ft * .07 : ft;
      if (!lite && tick > 40 && frameMs > 120) { lite = true; hands.setOptions({ modelComplexity: 0 }); }
      if (list.length && !tipShown) { tipShown = true; $('tip').hidden = false; setTimeout(() => { $('tip').hidden = true; }, 3800); }
      await new Promise(r => requestAnimationFrame(r));
    }
  }
  function halt() { token++; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; tracks = []; }
  async function live(f) {
    halt(); const id = token; if (f) face = f; fromLive = false; show('load'); say('Pidiendo permiso para usar la cámara…'); moved = {};
    try {
      if (!navigator.mediaDevices) throw Error('sin camara');
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: face, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    } catch (e) {
      show('idle'); $('nocam').hidden = false; say('');
      $('nocam').textContent = e.name === 'NotFoundError' ? 'No encontramos una cámara en este equipo. Usa una foto y verás lo mismo.' : 'Aquí no se pudo abrir la cámara. Revisa el permiso del navegador o usa una foto: verás lo mismo.';
      return;
    }
    if (id !== token) { stream && stream.getTracks().forEach(t => t.stop()); return; }
    $('nocam').hidden = true;
    const real = stream.getVideoTracks()[0].getSettings().facingMode; face = real || (matchMedia('(pointer:coarse)').matches ? face : 'user');
    video.srcObject = stream; await video.play();
    say('Preparando el probador, la primera vez tarda un poco…');
    try { await load(); if (isStatic) { hands.setOptions({ staticImageMode: false }); isStatic = false; } hands.reset(); } catch (e) { return fail(); }
    if (id !== token) return;
    show('live'); loop(id);
  }
  function fail() { halt(); show('idle'); say(''); $('nocam').hidden = false; $('nocam').textContent = 'No se pudo cargar el probador. Revisa tu conexión e inténtalo otra vez.'; }
  // busca la mano; si no aparece, prueba con margen alrededor y de cabeza (fotos muy cercanas o giradas)
  async function find() {
    const W = src.width, H = src.height, t = document.createElement('canvas'), x = t.getContext('2d');
    const fx = fix(src), tries = fx ? [[0, 0, ''], [0, 0, fx], [.35, 0, fx], [0, 0, fx + ' blur(1.5px)'], [0, 1, fx], [.35, 1, ''], [.9, 0, fx]]
      : [[0, 0, ''], [.35, 0, ''], [0, 0, 'blur(1.5px)'], [0, 1, ''], [.35, 1, ''], [.9, 0, '']];
    for (const [pad, rot, flt] of tries) {
      const px = Math.round(W * pad), py = Math.round(H * pad), w = t.width = W + 2 * px, h = t.height = H + 2 * py;
      x.fillStyle = '#8a8a8a'; x.fillRect(0, 0, w, h); if (rot) { x.translate(w, h); x.rotate(Math.PI); } x.filter = flt || 'none'; x.drawImage(src, px, py); x.filter = 'none';
      got = null; hands.reset(); await hands.send({ image: t });
      if (!got || !got.multiHandLandmarks.length) continue;
      got = { multiHandedness: got.multiHandedness, multiHandLandmarks: got.multiHandLandmarks.map(l => l.map(p => {
        const u = rot ? 1 - p.x : p.x, v = rot ? 1 - p.y : p.y; return { x: (u * w - px) / W, y: (v * h - py) / H, z: p.z * w / W }; })) };
      return;
    }
  }
  // corrige exposición y contraste para que el detector encuentre la mano con poca luz o a contraluz
  function fix(img) {
    lx.drawImage(img, 0, 0, 24, 18); const d = lx.getImageData(0, 0, 24, 18).data; let m = 0, q = 0;
    for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 765; m += l; q += l * l; }
    m /= 432; const sd = Math.sqrt(Math.max(0, q / 432 - m * m));
    const b = clamp(.5 / Math.max(m, .05), .75, 3.2), c = clamp(.2 / Math.max(sd, .04), .9, 1.8);
    return Math.abs(b - 1) < .12 && Math.abs(c - 1) < .12 ? '' : `brightness(${b.toFixed(2)}) contrast(${c.toFixed(2)})`;
  }
  async function still(source) { // una foto (archivo) o el cuadro actual de la cámara
    const fromCam = !(source instanceof Blob); let img = source;
    if (!fromCam) {
      halt(); img = new Image(); const url = URL.createObjectURL(source); img.src = url;
      try { await img.decode(); } catch (e) { show('idle'); say(''); $('nocam').hidden = false; $('nocam').textContent = 'No pudimos abrir esa imagen. Prueba con una foto JPG o PNG.'; return; } finally { URL.revokeObjectURL(url); }
    }
    fromLive = fromCam; const id = token, mir = fromCam && face === 'user'; show('load'); say('Acomodando tus uñas…'); $('nocam').hidden = true; moved = {};
    const w0 = img.naturalWidth || img.videoWidth, h0 = img.naturalHeight || img.videoHeight, k = Math.min(1, 1600 / Math.max(w0, h0));
    dims(Math.round(w0 * k), Math.round(h0 * k)); sx.setTransform(1, 0, 0, 1, 0, 0);
    if (mir) { sx.translate(src.width, 0); sx.scale(-1, 1); } // la foto congelada queda como en el espejo
    sx.drawImage(img, 0, 0, src.width, src.height); sx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(src, 0, 0);
    try { await load(); if (!isStatic) { hands.setOptions({ staticImageMode: true }); isStatic = true; } await find(); } catch (e) { return fail(); }
    if (fromCam) halt();
    if (id !== token && !fromCam) return;
    photo = { r: got, list: nailsOf(got, src.width, src.height, true) }; show('photo'); paint(photo.list); hint(photo.list, got, src.width);
  }

  async function save() { // en el celular: compartir directo (WhatsApp, Instagram); si no, descargar
    const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; const x = c.getContext('2d');
    if (cv.classList.contains('mir')) { x.translate(c.width, 0); x.scale(-1, 1); } x.drawImage(cv, 0, 0); x.setTransform(1, 0, 0, 1, 0, 0);
    const s = Math.max(26, c.width * .06); x.font = `${s}px Comforter, cursive`; x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = s * .3; x.textAlign = 'right';
    x.fillText(window.DATOS.nombre, c.width - s * .5, c.height - s * .55);
    const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', .92)), name = 'mis-unas-toledo.jpg';
    try {
      const dl = window.claude && window.claude.use ? await window.claude.use('downloads') : null;
      if (dl) { await dl.save({ filename: name, data: blob }); return; }
    } catch (e) { return; }
    if (navigator.canShare && navigator.canShare({ files: [new File([blob], name, { type: 'image/jpeg' })] }) && matchMedia('(pointer:coarse)').matches) {
      try { await navigator.share({ files: [new File([blob], name, { type: 'image/jpeg' })] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  /* tocar una uña la elige para personalizarla; en una foto, arrastrarla la mueve */
  let drag = null;
  const at = e => { const r = cv.getBoundingClientRect(), k = Math.max(cv.width / r.width, cv.height / r.height), fit = mode === 'photo' && !cv.classList.contains('cov');
    // la foto se ve completa (contain); la cámara llena el cuadro (cover)
    const kk = fit ? k : Math.min(cv.width / r.width, cv.height / r.height), ox = (r.width * kk - cv.width) / 2, oy = (r.height * kk - cv.height) / 2;
    let x = (e.clientX - r.left) * kk - ox; if (cv.classList.contains('mir')) x = cv.width - x; return [x, (e.clientY - r.top) * kk - oy]; };
  const list = () => mode === 'photo' && photo ? photo.list : tracks.flatMap(t => t.f.map((g, k) => g && { k, g }).filter(Boolean));
  cv.addEventListener('pointerdown', e => {
    const [x, y] = at(e); let best = null, bd = 1e9;
    for (const o of list()) { const m = moved[o.k] || [0, 0], d = Math.hypot(o.g.x + m[0] - x, o.g.y + m[1] - y); if (d < bd && d < o.g.ln * .9) { bd = d; best = o; } }
    if (!best) return; pick(best.k);
    if (mode === 'photo') { drag = { k: best.k, x, y, m: moved[best.k] || [0, 0] }; cv.setPointerCapture(e.pointerId); e.preventDefault(); }
  });
  cv.addEventListener('pointermove', e => { if (!drag) return; const [x, y] = at(e); moved[drag.k] = [drag.m[0] + x - drag.x, drag.m[1] + y - drag.y]; redo(); });
  cv.addEventListener('pointerup', () => { drag = null; });

  $('cam').onclick = () => live(matchMedia('(pointer:coarse)').matches ? 'environment' : 'user');
  $('flip').onclick = () => live(face === 'user' ? 'environment' : 'user');
  $('shoot').onclick = () => { if (mode !== 'live') return; cv.animate && cv.animate([{ filter: 'brightness(2.2)' }, { filter: 'none' }], 260); still(video); };
  $('again').onclick = () => live();
  $('stop').onclick = () => { const f = $('prueba').classList.contains('full'); halt(); show('idle'); say(''); if (f) try { history.back(); } catch (e) {} $('cam').focus(); };
  $('save').onclick = $('share2').onclick = save;
  document.querySelectorAll('[data-photo]').forEach(i => i.addEventListener('change', () => { if (i.files[0]) still(i.files[0]); i.value = ''; }));
  const redo = () => { if (mode === 'photo' && photo) paint(photo.list); };
  $('size').oninput = e => { size = +e.target.value; redo(); }; $('shift').oninput = e => { shift = +e.target.value; redo(); };
  $('reset').onclick = () => { moved = {}; size = 1; shift = 0; $('size').value = 1; $('shift').value = 0; redo(); };
  const eye = new IntersectionObserver(e => { onscreen = e[0].isIntersecting; }); eye.observe($('booth'));
  addEventListener('pagehide', halt);
  return { open: () => $('cam').click(), full: f => { onFull = f; }, use: (f, p) => { spec = f; pick = p; }, redo, still, get mode() { return mode; }, _list: () => photo && photo.list, _seg: () => segReady.then(() => !!seg),
    _mask: () => { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; if (photo) paint(photo.list, c.getContext('2d'), false); return c.toDataURL('image/png'); },
    _live: () => tracks.flatMap(t => t.f.map((g, k) => g && [k, g.x, g.y, g.hw, g.hl, g.th]).filter(Boolean)) };
})();
