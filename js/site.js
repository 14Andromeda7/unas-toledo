{
const D = window.DATOS, $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const by = (list, id) => list.find(x => (x.id || x[0]) === id);
const len = id => by(D.largos, id);
const money = n => '$' + n.toLocaleString('es-MX');
const mins = t => { const h = Math.floor(t / 60), m = t % 60; return (h ? h + ' h' : '') + (h && m ? ' ' : '') + (m ? m + ' min' : ''); };
const TWO = ['aura', 'marmol', 'flores', 'corazones', 'puntos', 'leopardo', 'ondas', 'estrellas']; // usan un segundo color
const LONG = ['bailarina', 'stiletto'];             // formas que necesitan extensión
const DEDOS = ['Pulgar', 'Índice', 'Medio', 'Anular', 'Meñique'];
const hex = /^x[0-9a-f]{6}$/;
const mix = (h, k, t) => '#' + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * (1 - t) + k * t).toString(16).padStart(2, '0')).join('');
// un color de la paleta, o uno libre (x + hex)
const col = id => by(D.colores, id) || (hex.test(id) ? { id, n: 'Tu color', c: '#' + id.slice(1), g: mix('#' + id.slice(1), 255, .72), k: mix('#' + id.slice(1), 0, .78) } : null);

/* ---------- estado: forma y largo para toda la mano; color, diseño y acabado por uña ---------- */
const nail = (c, c2, a, d, x = 'nada') => ({ c, c2, a, d, x });
let S = { forma: 'almendra', largo: 'medio', n: [0, 1, 2, 3, 4].map(k => nail('cerezo', 'coco', 'brillante', k === 2 || k === 3 ? 'flores' : 'liso')) };
let E = 'all'; // qué uña se está editando
const ok = s => s && by(D.formas, s.forma) && len(s.largo) && Array.isArray(s.n) && s.n.length === 5 && s.n.every(x => col(x.c) && col(x.c2) && by(D.acabados, x.a) && by(D.disenos, x.d) && by(D.detalles, x.x));
const code = s => [s.forma, s.largo, ...s.n.flatMap(x => [x.c, x.c2, x.a, x.d, x.x])].join('-');
const decode = t => { const v = t.split('-'); return { forma: v[0], largo: v[1], n: [0, 1, 2, 3, 4].map(k => nail(...v.slice(2 + k * 5, 7 + k * 5))) }; };
const link = s => `${D.url}#set-${code(s)}`; // un enlace abre este mismo diseño
try {
  const h = /^#set-(.+)$/.exec(location.hash), o = h ? decode(h[1]) : JSON.parse(localStorage.getItem('toledo-set2') || 'null');
  if (ok(o)) S = o;
} catch (e) {}
const spec = s => ({ shape: s.forma, L: len(s.largo).L, largo: s.largo, ...one(s.n[2]), n: s.n.map(one) });
const one = x => ({ c1: col(x.c).c, c2: col(x.c2).c, finish: x.a, art: x.d, extra: x.x });
function quote(s) {
  const l = len(s.largo); let p = 0, t = 0;
  for (const x of s.n) { const a = by(D.acabados, x.a), d = by(D.disenos, x.d), e = by(D.detalles, x.x); p += (a[2] + d[2] + e[2]) / 5; t += (a[3] + d[3] + e[3]) / 5; }
  return { p: l.p + Math.round(p / 10) * 10, t: l.t + Math.round(t / 5) * 5 };
}
const nailWords = x => { const d = by(D.disenos, x.d)[1].toLowerCase(); return `${col(x.c).n.toLowerCase()} ${by(D.acabados, x.a)[1].toLowerCase()}` + (x.d === 'liso' ? '' : `, diseño ${d}${TWO.includes(x.d) ? ' en ' + col(x.c2).n.toLowerCase() : ''}`) + (x.x === 'nada' ? '' : `, ${by(D.detalles, x.x)[1].toLowerCase()}`); };
function words(s) {
  let t = `${len(s.largo).w} en forma ${by(D.formas, s.forma)[1].toLowerCase()}`;
  const g = []; s.n.forEach((x, k) => { const w = nailWords(x), o = g.find(y => y.w === w); o ? o.k.push(k) : g.push({ w, k: [k] }); });
  if (g.length === 1) return `${t}, ${g[0].w}.`;
  const names = k => { const n = k.map(i => DEDOS[i].toLowerCase()); return n.length > 1 ? n.slice(0, -1).join(', ') + ' y ' + n.at(-1) : n[0]; };
  g.sort((a, b) => b.k.length - a.k.length);
  return `${t}. ` + g.map((y, i) => (i === 0 && y.k.length > 2 ? 'Casi todas' : names(y.k)[0].toUpperCase() + names(y.k).slice(1)) + ': ' + y.w + '.').join(' ');
}

/* ---------- luz ---------- */
const light = { x: 0, y: 0, tx: 0, ty: 0 };
let raf = 0, dirty = { fan: true, float: true };
const seen = new Map();
const vis = new IntersectionObserver(es => { es.forEach(e => seen.set(e.target, e.isIntersecting)); kick(); }, { rootMargin: '80px' });
const kick = () => { if (!raf) raf = requestAnimationFrame(frame); };

/* ---------- abanico ---------- */
const FAN = [['cajeta', 'brillante', 'marmol', 'horchata'], ['nopal', 'gato', 'liso'], ['talavera', 'brillante', 'talavera'], ['jacaranda', 'cromo', 'liso'],
  ['cerezo', 'brillante', 'flores', 'coco'], ['jamaica', 'brillante', 'liso'], ['rosa', 'glitter', 'liso'], ['mamey', 'mate', 'liso'], ['obsidiana', 'brillante', 'perlas']];
const fan = $('fan'), tips = FAN.map(([id, finish, art, c2], i) => {
  const b = document.createElement('button'), c = document.createElement('canvas');
  b.type = 'button'; b.dataset.color = id; b.setAttribute('aria-label', 'Color ' + col(id).n);
  b.append(c); fan.insertBefore(b, fan.querySelector('.moon'));
  b.onclick = () => { E = 'all'; S.n.forEach(x => { x.c = id; if (x.c2 === id) x.c2 = id === 'coco' ? 'jamaica' : 'coco'; }); sync(); petals(b); };
  return { b, c, a: (i - 4) * 19.5, now: calm ? (i - 4) * 19.5 : 0, d: { shape: 'almendra', L: 5.6, finish, art, c1: col(id).c, c2: col(c2 || 'coco').c, seed: i + 2 } };
});
const PETAL = '<svg viewBox="-10 -20 20 22"><path d="M0 1C-9-5-9-15-3-19L0-16 3-19C9-15 9-5 0 1Z" fill="currentColor"/></svg>';
function petals(b) { // pétalos del color que tocaste
  if (calm || !b.animate) return;
  const h = $('inicio').getBoundingClientRect(), r = b.getBoundingClientRect(), x = r.left + r.width / 2 - h.left, y = r.top + r.height / 2 - h.top;
  for (let i = 0; i < 14; i++) {
    const p = document.createElement('i'), a = Math.random() * 6.28, d = 60 + Math.random() * 190, s = 14 + Math.random() * 16, t = Math.random() * 360;
    p.className = 'petal'; p.innerHTML = PETAL; p.style.cssText = `left:${x}px;top:${y}px;width:${s}px;color:${col(b.dataset.color).c}`; $('inicio').append(p);
    p.animate([{ transform: `rotate(${t}deg) scale(.2)`, opacity: 1 }, { transform: `translate(${Math.cos(a) * d}px,${Math.sin(a) * d * .7 - 60}px) rotate(${t + 160}deg)`, opacity: 1, offset: .45, easing: 'ease-in' },
      { transform: `translate(${Math.cos(a) * d * 1.3}px,${Math.sin(a) * d * .7 + 190}px) rotate(${t + 420}deg)`, opacity: 0 }], { duration: 1500 + Math.random() * 900, easing: 'cubic-bezier(.1,.7,.3,1)' }).onfinish = () => p.remove();
  }
}
let t0 = 0;
const EASE = t => 1 - Math.pow(1 - t, 4);
function drawFan() {
  for (const t of tips) {
    const [ctx, w, h] = Nails.fit(t.c); if (!w) continue;
    const un = w / (2 * (1 + Nails.PAD)), r = t.now * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    // el canvas ya está girado por CSS: solo se gira la luz
    Nails.draw(ctx, t.d, w / 2, h - Nails.PAD * un, un, 0, [light.x * c + light.y * s + s * .75, light.y * c - light.x * s + (1 - c) * .3]);
  }
}
function frame(ts) {
  raf = 0;
  let more = false;
  if (!calm && t0 !== -1) {
    if (!t0) t0 = ts;
    const k = (ts - t0) / 1500;
    tips.forEach(t => { t.now = t.a * EASE(Math.min(1, k)); });
    if (k >= 1) t0 = -1; else more = true;
    dirty.fan = true;
  }
  const dx = light.tx - light.x, dy = light.ty - light.y;
  if (Math.abs(dx) + Math.abs(dy) > .002) { light.x += dx * .12; light.y += dy * .12; dirty.fan = dirty.float = true; more = true; }
  if (dirty.fan && seen.get(fan) !== false) { tips.forEach(t => t.b.style.setProperty('--a', t.now + 'deg')); drawFan(); dirty.fan = false; }
  if (dirty.float && seen.get($('float')) && $('booth').dataset.mode === 'idle') { Nails.drawSet($('float'), spec(S), [light.x, light.y]); dirty.float = false; }
  if (more && (seen.get($('float')) || seen.get(fan) !== false)) kick();
}
if (!calm && matchMedia('(hover:hover)').matches) addEventListener('pointermove', e => {
  light.tx = (e.clientX / innerWidth - .5) * 1.1; light.ty = (.5 - e.clientY / innerHeight) * .8; kick();
}, { passive: true });
else if (!calm) addEventListener('scroll', () => { light.tx = Math.sin(scrollY / 260) * .4; kick(); }, { passive: true });
[fan, $('float')].forEach(e => vis.observe(e));
const sized = new ResizeObserver(() => { dirty.fan = dirty.float = true; kick(); });
[fan, $('float')].forEach(e => sized.observe(e));

/* ---------- controles ---------- */
const plus = n => n ? `<small>+${money(n)}</small>` : '';
const radio = (name, v, html, cls = '', label = '') => `<label class="opt ${cls}"><input type="radio" name="${name}" value="${v}"${label ? ` aria-label="${label}"` : ''}><span>${html}</span></label>`;
const tone = name => D.colores.map(c => radio(name, c.id, '', 'tone', c.n).replace('<span>', `<span style="--c:${c.c}" title="${c.n}">`)).join('')
  + `<label class="opt tone free" title="Elige cualquier color"><input type="color" name="${name}" aria-label="Elegir otro color"><span>+</span></label>`;
$('o-who').innerHTML = radio('who', 'all', 'Todas') + DEDOS.map((n, k) => radio('who', k, `<canvas aria-hidden="true" data-k="${k}"></canvas>${n}`, 'finger')).join('');
$('o-forma').innerHTML = D.formas.map(([v, n]) => radio('forma', v, `<svg viewBox="-1.6 0 3.2 4.4" aria-hidden="true"><path d="${Nails.outline(v, 4.4)}" fill="currentColor"/></svg>${n}`, 'shape')).join('');
$('o-largo').innerHTML = D.largos.map(l => radio('largo', l.id, `${l.n} <small>${money(l.p)}</small>`)).join('');
$('o-color').innerHTML = tone('c'); $('o-color2').innerHTML = tone('c2');
$('o-acabado').innerHTML = D.acabados.map(([v, n, p]) => radio('a', v, `<canvas aria-hidden="true"></canvas>${n}${plus(p)}`, 'look')).join('');
$('o-diseno').innerHTML = D.disenos.map(([v, n, p]) => radio('d', v, `<canvas aria-hidden="true"></canvas>${n}${plus(p)}`, 'look')).join('');
$('o-extra').innerHTML = D.detalles.map(([v, n, p]) => radio('x', v, `<canvas aria-hidden="true"></canvas>${n}${plus(p)}`, 'look')).join('');
const minis = [...document.querySelectorAll('#o-who canvas, #o-acabado canvas, #o-diseno canvas, #o-extra canvas')];
function drawMinis() { // cada opción se ve con los colores de la uña que estás editando
  const k = E === 'all' ? 2 : E, d = spec(S);
  for (const c of minis) {
    const [ctx, w, h] = Nails.fit(c); if (!w) continue;
    const inp = c.closest('label').querySelector('input'), kk = c.dataset.k != null ? +c.dataset.k : k;
    const x = { ...d, ...d.n[kk], L: Math.min(d.L, 4.4), seed: kk + 1 };
    if (inp.name === 'a') x.finish = inp.value; if (inp.name === 'd') x.art = inp.value; if (inp.name === 'x') x.extra = inp.value;
    const un = Math.min(w / 2.7, h / (x.L + 1.1)); Nails.draw(ctx, x, w / 2, h - un * .45, un);
  }
}
new ResizeObserver(drawMinis).observe($('lab'));

const root = document.documentElement.style;
function editing() { const c = $('editing'); c.hidden = E === 'all' || $('booth').dataset.mode === 'idle'; if (!c.hidden) c.textContent = `Cambiando: ${DEDOS[E].toLowerCase()} ✕`; }
$('editing').onclick = () => { E = 'all'; sync(false); };
function sync(save = true) {
  const k = E === 'all' ? 2 : E, x = S.n[k], c = col(S.n[2].c), q = quote(S), set = (n, v) => { const i = document.querySelector(`#lab input[type=radio][name="${n}"][value="${v}"]`); if (i) i.checked = true; else document.querySelectorAll(`#lab input[type=radio][name="${n}"]`).forEach(i => { i.checked = false; }); };
  set('who', E); set('forma', S.forma); set('largo', S.largo); set('c', x.c); set('c2', x.c2); set('a', x.a); set('d', x.d); set('x', x.x);
  root.setProperty('--polish', c.c); root.setProperty('--ground', c.g); root.setProperty('--ink', c.k);
  document.querySelector('meta[name=theme-color]').content = c.g;
  tips.forEach(t => t.b.setAttribute('aria-pressed', S.n.every(y => y.c === t.b.dataset.color)));
  $('tone').textContent = c.n; $('n-color').textContent = col(x.c).n + (E === 'all' ? '' : ` (${DEDOS[E].toLowerCase()})`); $('n-color2').textContent = col(x.c2).n;
  $('f-color2').hidden = !TWO.includes(x.d) && !(E === 'all' && S.n.some(y => TWO.includes(y.d)));
  $('desc').textContent = words(S); $('price').textContent = money(q.p); document.querySelectorAll('[data-price]').forEach(e => { e.textContent = money(q.p); }); $('time').textContent = 'Unas ' + mins(q.t);
  $('opt-set').textContent = `Mi diseño: ${by(D.formas, S.forma)[1].toLowerCase()} ${c.n.toLowerCase()}, ${money(q.p)}`;
  if (save) try { localStorage.setItem('toledo-set2', JSON.stringify(S)); } catch (e) {}
  dirty.float = true; kick(); compose(); marks(); drawMinis(); editing(); Probador.redo();
}
function change(name, value) {
  if (name === 'who') { E = value === 'all' ? 'all' : +value; return sync(false); }
  if (name === 'forma' || name === 'largo') {
    S[name] = value;
    if (S.largo === 'natural' && LONG.includes(S.forma)) { if (name === 'forma') S.largo = 'corto'; else S.forma = 'almendra'; } // bailarina y stiletto necesitan extensión
  } else for (const [k, x] of S.n.entries()) if (E === 'all' || E === k) {
    x[name] = value;
    if (name === 'd' && TWO.includes(value) && x.c2 === x.c) x.c2 = x.c === 'coco' ? 'jamaica' : 'coco';
  }
  sync();
}
$('lab').addEventListener('change', e => { const t = e.target; if (!t.name) return; try { navigator.vibrate && navigator.vibrate(8); } catch (x) {} change(t.name, t.type === 'color' ? 'x' + t.value.slice(1) : t.value); });
$('lab').addEventListener('input', e => { const t = e.target; if (t.type === 'color') change(t.name, 'x' + t.value.slice(1)); });
$('lab').addEventListener('submit', e => e.preventDefault());
// pestañas
const tabs = [...document.querySelectorAll('[role=tab]')];
const tab = t => { tabs.forEach(b => { const on = b === t; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $(b.getAttribute('aria-controls')).hidden = !on; }); drawMinis(); };
tabs.forEach((b, i) => { b.onclick = () => tab(b); b.onkeydown = e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; tab(n); n.focus(); } }; });
const r = a => { const x = a[Math.floor(Math.random() * a.length)]; return x.id || x[0]; };
$('rand').onclick = () => {
  const c = r(D.colores), c2 = r(D.colores.filter(x => x.id !== c)), a = r(D.acabados), d = r(D.disenos), accent = Math.random() < .5;
  const x = Math.random() < .4 ? r(D.detalles.slice(1)) : 'nada';
  S = { forma: r(D.formas), largo: r(D.largos.slice(1)), n: [0, 1, 2, 3, 4].map(k => nail(c, c2, a, !accent || k === 3 ? d : 'liso', k === 3 ? x : 'nada')) }; E = 'all';
  sync();
};
document.querySelectorAll('[data-useset]').forEach(a => a.addEventListener('click', () => { $('serv').value = 'set'; compose(); if ($('prueba').classList.contains('full')) $('stop').click(); }));
if (D.url) { $('share').hidden = false; $('share').onclick = async () => { try { await navigator.clipboard.writeText(link(S)); $('share').textContent = 'Enlace copiado'; } catch (e) { $('share').textContent = 'No se pudo copiar'; } setTimeout(() => { $('share').textContent = 'Copiar enlace'; }, 2500); }; }

/* ---------- ideas ---------- */
const toSet = ([n, forma, largo, c, c2, a, d, donde, x]) => ({ n, s: { forma, largo, n: [0, 1, 2, 3, 4].map(k => nail(c, c2, a, donde === 'dos' && k !== 2 && k !== 3 ? 'liso' : d, x && k === 3 ? x : 'nada')) } });
const sets = D.sets.map(toSet);
const copy = s => JSON.parse(JSON.stringify(s));
$('rail').innerHTML = sets.map((x, i) => `<li class="set" style="--g:${col(x.s.n[2].c).g}"><div class="pic"><canvas data-i="${i}" aria-hidden="true"></canvas></div>
  <div class="txt"><h3>${x.n}</h3><p class="p">${money(quote(x.s).p)}</p><p class="d">${words(x.s)}</p><button class="link" type="button" data-i="${i}" aria-label="Probarme ${x.n}">Probármelo</button></div></li>`).join('');
const paintIdeas = new ResizeObserver(es => es.forEach(e => Nails.drawSet(e.target, spec(sets[e.target.dataset.i].s), [0, 0])));
const lazy = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { paintIdeas.observe(e.target); lazy.unobserve(e.target); } }), { rootMargin: '500px' });
$('rail').querySelectorAll('canvas').forEach(c => lazy.observe(c));
const glide = calm ? 'auto' : 'smooth';
$('rail').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  S = copy(sets[b.dataset.i].s); E = 'all'; sync(); $('prueba').scrollIntoView({ behavior: glide });
});
const slide = n => $('rail').scrollBy({ left: n * 410, behavior: glide });
document.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => slide(+b.dataset.go); });
$('rail').addEventListener('keydown', e => { if (e.target === $('rail') && /^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); slide(e.key === 'ArrowRight' ? 1 : -1); } });

/* ---------- ideas dentro del probador ---------- */
$('filters').innerHTML = sets.map((x, i) => `<button type="button" data-i="${i}" aria-label="${x.n}" title="${x.n}" style="--g:${col(x.s.n[2].c).g}"><canvas aria-hidden="true"></canvas></button>`).join('');
const dots = [...$('filters').children];
const paintDots = new ResizeObserver(es => es.forEach(({ target: c }) => {
  const [ctx, w, h] = Nails.fit(c), d = spec(sets[c.parentNode.dataset.i].s), un = Math.min(w * .3, h * .86 / d.L); if (!w) return;
  Nails.draw(ctx, { ...d, ...d.n[3], seed: 3 }, w * .42, h / 2 + d.L * un * .47, un, .28);
}));
dots.forEach(b => { paintDots.observe(b.firstChild); b.onclick = () => { S = copy(sets[b.dataset.i].s); E = 'all'; sync(); b.scrollIntoView({ behavior: glide, inline: 'center', block: 'nearest' }); }; });
function marks() { dots.forEach(b => b.setAttribute('aria-pressed', code(sets[b.dataset.i].s) === code(S))); }
Probador.use(() => spec(S), k => { E = k; sync(false); if (!$('prueba').classList.contains('full')) tab(tabs[1]); else if ($('t-ideas').getAttribute('aria-selected') === 'true') tab(tabs[1]); });
Probador.full(on => { tab(on ? tabs[0] : tabs[1]); drawMinis(); });
// en el celular, el botón de la portada abre la cámara de una vez
document.querySelectorAll('[data-open]').forEach(a => a.addEventListener('click', e => { if (matchMedia('(max-width:900px)').matches) { e.preventDefault(); Probador.open(); } }));

/* ---------- cita ---------- */
const DAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'], FULL = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MON = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
// hora del local, aunque la clienta esté en otra zona
const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/Mexico_City', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date()).map(p => [p.type, +p.value]));
const today = new Date(parts.year, parts.month - 1, parts.day), nowH = parts.hour + parts.minute / 60;
const clock = h => `${(h + 11) % 12 + 1}:00\u00a0${h < 12 ? 'a.m.' : 'p.m.'}`;
const dates = [];
for (let i = 0; dates.length < 12; i++) {
  const d = new Date(today); d.setDate(d.getDate() + i);
  const h = D.horario[d.getDay()]; if (!h || (i === 0 && nowH + 2 > h[1] - 2)) continue;
  dates.push({ d, h, i });
}
$('days').innerHTML = dates.map((x, k) => radio('dia', k, `<small>${x.i === 0 ? 'Hoy' : DAYS[x.d.getDay()]}</small><b>${x.d.getDate()}</b><small>${MON[x.d.getMonth()].slice(0, 3)}</small>`, '', `${FULL[x.d.getDay()]} ${x.d.getDate()} de ${MON[x.d.getMonth()]}`)).join('');
let B = { dia: null, hora: null };
function slots() {
  const x = dates[B.dia ?? 0], out = [];
  for (let h = x.h[0]; h <= x.h[1] - 2; h++) if (x.i > 0 || h > nowH + 1) out.push(h);
  if (!out.includes(B.hora)) B.hora = null;
  $('hours').innerHTML = out.map(h => radio('hora', h, clock(h))).join('');
  if (B.hora) $('hours').querySelector(`[value="${B.hora}"]`).checked = true;
}
function compose() {
  const v = $('serv').value, x = dates[B.dia], q = quote(S), l = [`Hola, ${D.nombre}. Quiero pedir una cita.`];
  if ($('name').value.trim()) l.push(`Soy ${$('name').value.trim()}.`);
  l.push(v === 'set' ? `Diseño que armé en su página: ${words(S)} Precio estimado en la página: ${money(q.p)}.${D.url ? ' ' + link(S) : ''}` : `Servicio: ${v}.`);
  if (x && B.hora) l.push(`Día: ${FULL[x.d.getDay()]} ${x.d.getDate()} de ${MON[x.d.getMonth()]}, ${clock(B.hora)}`);
  if ($('note').value.trim()) l.push(`Nota: ${$('note').value.trim()}`);
  $('send').href = `https://wa.me/${D.whatsapp}?text=${encodeURIComponent(l.join('\n'))}`;
}
const bad = () => ({ dia: B.dia === null, hora: !B.hora, name: !$('name').value.trim() });
let tried = false;
function check() { const b = bad(); for (const k in b) $('e-' + k).hidden = !(tried && b[k]); $('name').setAttribute('aria-invalid', tried && b.name); return b; }
$('form').addEventListener('input', e => {
  if (e.target.name === 'dia') { B.dia = +e.target.value; slots(); }
  if (e.target.name === 'hora') B.hora = +e.target.value;
  check(); compose();
});
$('form').addEventListener('submit', e => e.preventDefault());
$('send').addEventListener('click', e => {
  tried = true; const b = check(), first = Object.keys(b).find(k => b[k]);
  if (first) { e.preventDefault(); (first === 'name' ? $('name') : $('f-' + first).querySelector('input')).focus(); }
});
document.querySelectorAll('[data-serv]').forEach(a => a.addEventListener('click', () => { $('serv').value = a.dataset.serv; compose(); }));
slots();

/* huecos de fotos: solo en la versión de muestra */
document.querySelectorAll('[data-hueco]').forEach(li => {
  const img = li.querySelector('img'), lab = li.querySelector('label'), cap = li.querySelector('figcaption'), del = li.querySelector('button'), inp = li.querySelector('input'), key = 'toledo-foto-' + li.dataset.hueco;
  const set = u => { img.hidden = cap.hidden = del.hidden = !u; lab.hidden = !!u; if (u) img.src = u; else img.removeAttribute('src'); };
  try { set(localStorage.getItem(key)); } catch (e) {}
  inp.addEventListener('change', async () => {
    const f = inp.files[0]; inp.value = ''; if (!f) return;
    const i = new Image(), u = URL.createObjectURL(f); i.src = u;
    try { await i.decode(); } catch (e) { lab.querySelector('span').textContent = 'No se pudo abrir. Usa JPG o PNG'; return; }
    const k = Math.min(1, 1000 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = i.naturalWidth * k; c.height = i.naturalHeight * k;
    c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
    const d = c.toDataURL('image/jpeg', .82); set(d); try { localStorage.setItem(key, d); } catch (e) {}
  });
  del.onclick = () => { set(null); try { localStorage.removeItem(key); } catch (e) {} inp.focus(); };
});

/* abierto ahora */
const hoy = D.horario[today.getDay()], op = $('open');
op.hidden = false;
if (hoy && nowH >= hoy[0] && nowH < hoy[1]) op.textContent = `Abierto ahora, hasta las ${clock(hoy[1])}`;
else if (hoy && nowH < hoy[0]) op.textContent = `Hoy abrimos a las ${clock(hoy[0])}`;
else { let i = 1; while (!D.horario[(today.getDay() + i) % 7]) i++; const n = (today.getDay() + i) % 7; op.textContent = `Cerrado. Abrimos ${i === 1 ? 'mañana' : 'el ' + FULL[n]} a las ${clock(D.horario[n][0])}`; }
document.querySelectorAll('.hours [data-d]').forEach(e => { if (e.dataset.d.split(',').includes(String(today.getDay()))) e.classList.add('now'); });

/* barra de agendar en celular: aparece al salir de la portada y se quita en el formulario y el diseñador */
const zone = new Map(), dock = new IntersectionObserver(es => {
  es.forEach(e => zone.set(e.target.id, e.isIntersecting));
  $('dock').classList.toggle('on', ![...zone.values()].some(Boolean));
}, { rootMargin: '0px 0px -25% 0px' });
['inicio', 'prueba', 'visita'].forEach(i => dock.observe($(i)));

sync(false); kick();
if (document.fonts) document.fonts.ready.then(() => { dirty.fan = true; kick(); });
}
