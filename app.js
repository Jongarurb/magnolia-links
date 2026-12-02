/* Magnolia Links · aplicación */
(function () {
'use strict';
const { hav, calcRound, girOf, courseHcp, ratingFor, resolveRating, whs, bestIdx, greenDist, nearFar, distToPolyline, r1 } = Lib;
const D = window.DATA;
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const fmtDate = d => { if (!d) return ''; const [y, m, dd] = d.split('-'); return dd + '/' + m + '/' + y; };
const num = v => { const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? null : n; };
const fmtPar = n => n === 0 ? 'E' : (n > 0 ? '+' + n : '' + n);
const parCls = n => n < 0 ? 'under' : '';

/* ---------- Estado y persistencia ---------- */
const KS = 'ml2-state', KC = 'ml2-courses';
let S = null, C = {};
try { S = JSON.parse(localStorage.getItem(KS)); } catch (e) {}
try { C = JSON.parse(localStorage.getItem(KC)) || {}; } catch (e) {}
if (!S || !Array.isArray(S.players)) S = { v: 2, players: [], active: null, rounds: [], clubs: [], lastTee: 'yellow' };
function save() { try { localStorage.setItem(KS, JSON.stringify(S)); } catch (e) { U.msg = 'No se pudo guardar (almacenamiento lleno).'; } }
function saveC() { try { localStorage.setItem(KC, JSON.stringify(C)); } catch (e) { U.msg = 'No se pudo guardar el campo (almacenamiento lleno).'; } }

// campos duplicados (p. ej. el mismo club guardado antes de existir la base): se queda el de la base
(function dedupe() {
  let ch = false;
  Object.keys(C).forEach(id => {
    const c = C[id]; if (!c || COURSE_DB.some(x => x.id === id)) return;
    const d = CourseDB.match({ id, name: c.name, lat: c.lat, lon: c.lon }); if (!d || d.id === id) return;
    const used = S.rounds.some(r => r.courseId === id);
    if (C[d.id] && used) { S.rounds.forEach(r => { if (r.courseId === id) r.courseId = d.id; }); }
    if (!used || C[d.id]) { delete C[id]; ch = true; }
  });
  if (ch) { try { localStorage.setItem(KC, JSON.stringify(C)); localStorage.setItem(KS, JSON.stringify(S)); } catch (e) {} }
})();

const U = { tab: 'home', mode: 'live', results: null, resultsTitle: '', loading: null, msg: '', su: null, round: null, view: 'hole', hole: 0,
  modal: null, confirm: null, groupPick: null, target: null, manual: null, q: '', mark: null };
const GPS = { pos: null, acc: null, watch: null, err: null };

const playerOf = id => S.players.find(p => p.id === id);
const activeP = () => playerOf(S.active) || S.players[0] || null;
const getCourse = id => C[id];
const ser = (pid, f) => { const p = playerOf(pid); return p ? Lib.series(p, S.rounds, getCourse, f) : { rs: [], hi: 0, diffs: [], all: [] }; };
const hiAt = (pid, date, rid) => ser(pid, x => x.id !== rid && x.date < date).hi;
function stats(pid) {
  const s = ser(pid); let fh = 0, fn = 0, gh = 0, gn = 0, gs = 0, gc = 0, pt = 0, pc = 0;
  s.rs.forEach(({ k }) => {
    fh += k.fh; fn += k.fn; gh += k.gh; gn += k.gn;
    if (k.complete && k.total === 18) { gs += k.gross; gc++; }
    if (k.pn === k.total && k.total === 18) { pt += k.putts; pc++; }
  });
  return { n: s.rs.length, avg: gc ? r1(gs / gc) : null, fw: fn ? Math.round(100 * fh / fn) : null, gir: gn ? Math.round(100 * gh / gn) : null, putts: pc ? r1(pt / pc) : null, hi: s.hi };
}
const rangeOf = (c, key) => key === 'front' ? [0, 9] : key === 'back' ? [9, 18] : key === 'double' ? [0, 18] : [0, c.nHoles];
const holeAt = (c, i) => Lib.holeAt(c, i);
const siEff = (c, n, i) => { const si = holeAt(c, i).si; return c.nHoles === 9 && n === 18 ? (i < 9 ? 2 * si - 1 : 2 * si) : si; };
function normSi9(c) { if (c.nHoles !== 9) return; c.holes.map((h, i) => [h.si, i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).forEach(([, i], r) => { c.holes[i].si = r + 1; }); }
const teeInfo = k => D.tees.find(t => t[0] === k) || D.tees[1];

/* ---------- GPS ---------- */
let wake = null;
function gpsStart() {
  if (GPS.watch != null) return;
  if (!navigator.geolocation) { GPS.err = 'Este dispositivo no ofrece GPS.'; return; }
  GPS.watch = navigator.geolocation.watchPosition(p => {
    GPS.pos = [p.coords.latitude, p.coords.longitude]; GPS.acc = p.coords.accuracy; GPS.err = null; onGps();
  }, e => {
    GPS.err = e.code === 1 ? 'Permiso de ubicación denegado: actívalo en los ajustes del navegador.' : 'Sin señal GPS por ahora.'; onGps();
  }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 25000 });
  try { if (navigator.wakeLock) navigator.wakeLock.request('screen').then(w => { wake = w; }).catch(() => {}); } catch (e) {}
}
function gpsStop() {
  if (GPS.watch != null && navigator.geolocation) navigator.geolocation.clearWatch(GPS.watch);
  GPS.watch = null; try { if (wake) wake.release(); } catch (e) {} wake = null;
}
const curPos = () => GPS.pos || U.manual;
function getPos() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('Este dispositivo no ofrece ubicación.'));
    navigator.geolocation.getCurrentPosition(p => res([p.coords.latitude, p.coords.longitude]),
      e => rej(new Error(e.code === 1 ? 'Permiso de ubicación denegado. Actívalo en los ajustes del navegador o busca el campo por nombre.' : 'No se pudo obtener tu ubicación.')),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 30000 });
  });
}

/* ---------- Mapa propio: teselas (satélite / mapa) + hoyos en SVG, sin librerías ---------- */
function curRound() { return S.rounds.find(r => r.id === U.round); }
function curCourse() { const r = curRound(); return r ? C[r.courseId] : null; }
let BASE = 'sat';
try { BASE = localStorage.getItem('ml-base2') || 'sat'; } catch (e) {}
const ESQ = { k: 1, tx: 0, ty: 0, whole: false, ptr: new Map(), moved: false, d0: 0, tiles: new Map(), ok: 0, err: 0 };
const NS = 'http://www.w3.org/2000/svg';
const TILES = {
  sat: { url: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`, max: 18, attr: 'Esri, Maxar, Earthstar Geographics' },
  osm: { url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`, max: 19, attr: '© OpenStreetMap' }
};
const esqProj = c => { const kk = Math.cos(c.lat * Math.PI / 180); return { f: p => [(p[1] - c.lon) * kk * 111320, -(p[0] - c.lat) * 111320], i: (x, y) => [c.lat - y / 111320, c.lon + x / (kk * 111320)] }; };
const esqEl = () => $('#esq');
function setMapStatus(t) { const e = $('#mapstat'); if (e) { e.textContent = t; e.style.display = t ? 'block' : 'none'; } }
function esqPoints(c, whole) {
  const pts = [], add = h => { if (!h) return; (h.line || []).forEach(p => pts.push(p)); if (h.green) { if (h.green.c) pts.push(h.green.c); (h.green.poly || []).forEach(p => pts.push(p)); } };
  if (whole) c.holes.forEach(add); else add(holeAt(c, U.hole));
  return pts;
}
function esqFit(whole) {
  const el = esqEl(), c = curCourse(); if (!el || !c) return;
  const P = esqProj(c), W = el.clientWidth || 320, H = el.clientHeight || 300, me = curPos();
  let pts = esqPoints(c, whole);
  if (!pts.length) { ESQ.k = .7; const m = me && hav(me, [c.lat, c.lon]) < 1200 ? me : [c.lat, c.lon]; const q = P.f(m); ESQ.tx = W / 2 - q[0] * ESQ.k; ESQ.ty = H / 2 - q[1] * ESQ.k; esqDraw(); return; }
  if (!whole && me && hav(me, pts[0]) < 1500) pts = pts.concat([me]);   // tu posición solo cuenta si estás en el hoyo
  const w = pts.map(P.f), xs = w.map(q => q[0]), ys = w.map(q => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), pad = 28;
  ESQ.k = Math.min((W - 2 * pad) / Math.max(x1 - x0, 40), (H - 2 * pad) / Math.max(y1 - y0, 40), 6);
  ESQ.tx = W / 2 - (x0 + x1) / 2 * ESQ.k; ESQ.ty = H / 2 - (y0 + y1) / 2 * ESQ.k;
  esqDraw();
}
const lon2x = (lon, z) => (lon + 180) / 360 * Math.pow(2, z);
const lat2y = (lat, z) => (1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2 * Math.pow(2, z);
const x2lon = (x, z) => x / Math.pow(2, z) * 360 - 180;
const y2lat = (y, z) => Math.atan(Math.sinh(Math.PI * (1 - 2 * y / Math.pow(2, z)))) * 180 / Math.PI;
function drawTiles(el, c, P, W, H) {
  const svg = el.querySelector('#esqt'); if (!svg) return;
  const T = TILES[BASE]; if (!T) { svg.innerHTML = ''; ESQ.tiles.clear(); return; }
  svg.setAttribute('width', W); svg.setAttribute('height', H);
  const tl = P.i(-ESQ.tx / ESQ.k, -ESQ.ty / ESQ.k), br = P.i((W - ESQ.tx) / ESQ.k, (H - ESQ.ty) / ESQ.k);
  let z = Math.round(Math.log2(156543.03 * Math.cos(c.lat * Math.PI / 180) * ESQ.k)); z = Math.max(2, Math.min(T.max, z));
  let x0, x1, y0, y1;
  for (;;) {
    x0 = Math.floor(lon2x(tl[1], z)); x1 = Math.floor(lon2x(br[1], z)); y0 = Math.floor(lat2y(tl[0], z)); y1 = Math.floor(lat2y(br[0], z));
    if ((x1 - x0 + 1) * (y1 - y0 + 1) <= 42 || z <= 2) break; z--;
  }
  const need = new Set();
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
    const n = 1 << z, xx = ((x % n) + n) % n; if (y < 0 || y >= n) continue;
    const key = BASE + '/' + z + '/' + xx + '/' + y + '/' + x; need.add(key);
    const a = P.f([y2lat(y, z), x2lon(x, z)]), b = P.f([y2lat(y + 1, z), x2lon(x + 1, z)]);
    const px = a[0] * ESQ.k + ESQ.tx, py = a[1] * ESQ.k + ESQ.ty, pw = (b[0] - a[0]) * ESQ.k, ph = (b[1] - a[1]) * ESQ.k;
    let im = ESQ.tiles.get(key);
    if (!im) {
      im = document.createElementNS(NS, 'image'); im.setAttribute('preserveAspectRatio', 'none');
      im.addEventListener('load', () => { ESQ.ok++; if (ESQ.ok === 1) setMapStatus(''); });
      im.addEventListener('error', () => { ESQ.err++; tileFail(); });
      im.setAttribute('href', T.url(z, xx, y)); svg.appendChild(im); ESQ.tiles.set(key, im);
    }
    im.setAttribute('x', px.toFixed(1)); im.setAttribute('y', py.toFixed(1)); im.setAttribute('width', (pw + .6).toFixed(1)); im.setAttribute('height', (ph + .6).toFixed(1));
  }
  ESQ.tiles.forEach((im, key) => { if (!need.has(key)) { im.remove(); ESQ.tiles.delete(key); } });
}
function tileFail() {
  if (ESQ.ok > 0 || ESQ.err < 6 || BASE === 'esq') return;
  ESQ.err = 0;
  if (BASE === 'sat') { setBase('osm'); setMapStatus('Sin imágenes de satélite: cambiado a mapa.'); }
  else { setBase('esq'); setMapStatus('No cargan los mapas de fondo: se muestra el esquema del campo.'); }
}
function esqDraw() {
  const el = esqEl(), c = curCourse(); if (!el || !c) return;
  const v = el.querySelector('#esqv'); if (!v) return;
  const P = esqProj(c), k = ESQ.k, S2 = p => { const q = P.f(p); return (q[0] * k + ESQ.tx).toFixed(1) + ',' + (q[1] * k + ESQ.ty).toFixed(1); };
  const W = el.clientWidth || 320, H = el.clientHeight || 300, T = BASE !== 'esq';
  drawTiles(el, c, P, W, H);
  const pl = (a, st) => `<polygon points="${a.map(S2).join(' ')}" ${st}/>`;
  let o = '';
  c.holes.forEach((h, j) => {
    const cur = j === U.hole % c.nHoles, op = cur ? 1 : .6;
    (h.fw || []).forEach(f => o += pl(f, `fill="#4a9a62" opacity="${op * (T ? .3 : .8)}"`));
    (h.hz || []).forEach(z => o += pl(z.poly, z.k === 'water' ? `fill="#5ab0ff" opacity="${op * (T ? .45 : 1)}"` : `fill="#f1e0a0" opacity="${op * (T ? .45 : 1)}"`));
    if (h.green && h.green.poly) o += pl(h.green.poly, `fill="#a8ec96" fill-opacity="${T ? .3 : 1}" stroke="#fff" stroke-width="${cur ? 2 : 1}" opacity="${op}"`);
    if (h.line) o += `<polyline points="${h.line.map(S2).join(' ')}" fill="none" stroke="#fff" stroke-opacity="${cur ? .95 : .45}" stroke-width="${cur ? 2 : 1.2}" ${cur ? 'stroke-dasharray="6 6"' : ''}/>`;
  });
  c.holes.forEach((h, j) => {
    const cur = j === U.hole % c.nHoles, t = h.line ? h.line[0] : (h.green && h.green.c);
    if (t) { const [x, y] = S2(t).split(','); o += `<circle cx="${x}" cy="${y}" r="${cur ? 11 : 9}" fill="${cur ? '#e4c85a' : '#04372a'}" stroke="#fff" stroke-width="1.5"/><text x="${x}" y="${+y + 4}" text-anchor="middle" font-size="11" font-weight="700" fill="${cur ? '#04372a' : '#fff'}">${j + 1}</text>`; }
    if (cur && h.green && h.green.c) { const [x, y] = S2(h.green.c).split(','); o += `<circle cx="${x}" cy="${y}" r="6" fill="#e4c85a" stroke="#04372a" stroke-width="2"/>`; }
  });
  const me = curPos();
  if (me) { const [x, y] = S2(me).split(','); if (GPS.pos && GPS.acc) o += `<circle cx="${x}" cy="${y}" r="${Math.max(GPS.acc * k, 3)}" fill="#2f80ed" opacity=".15"/>`; o += `<circle cx="${x}" cy="${y}" r="7" fill="#2f80ed" stroke="#fff" stroke-width="3"/>`; }
  if (U.target) { const [x, y] = S2(U.target).split(','); o += `<circle cx="${x}" cy="${y}" r="7" fill="#e4c85a" stroke="#fff" stroke-width="2"/>`; }
  const m = [10, 20, 50, 100, 200, 500, 1000].find(q => q * k >= 60) || 1000;
  o += `<g transform="translate(12,${H - 14})"><line x1="0" y1="0" x2="${m * k}" y2="0" stroke="#fff" stroke-width="3"/><text x="0" y="-6" fill="#fff" font-size="11" stroke="#000" stroke-width=".4">${m} m</text></g>`;
  if (T) o += `<text x="${W - 6}" y="${H - 5}" text-anchor="end" fill="#fff" font-size="9" stroke="#000" stroke-width=".3">${TILES[BASE].attr}</text>`;
  if (!esqPoints(c, true).length) o += `<text x="${W / 2}" y="22" text-anchor="middle" fill="#fff" font-size="12" stroke="#000" stroke-width=".3">Sin geometría de hoyos en este campo</text>`;
  v.setAttribute('width', W); v.setAttribute('height', H); v.innerHTML = o; I18N.apply(v);
}
function esqZoom(f, cx, cy) {
  const k2 = Math.min(Math.max(ESQ.k * f, .15), 30), r = k2 / ESQ.k;
  ESQ.tx = cx - (cx - ESQ.tx) * r; ESQ.ty = cy - (cy - ESQ.ty) * r; ESQ.k = k2; esqDraw();
}
function esqInit() {
  const el = esqEl(); if (!el) return;
  ESQ.tiles.clear(); ESQ.ok = 0; ESQ.err = 0;
  el.innerHTML = '<svg id="esqt"></svg><svg id="esqv"></svg>';
  const rel = e => { const b = el.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  el.addEventListener('pointerdown', e => { try { el.setPointerCapture(e.pointerId); } catch (x) {} ESQ.ptr.set(e.pointerId, rel(e)); ESQ.moved = false; if (ESQ.ptr.size === 2) { const [a, b] = [...ESQ.ptr.values()]; ESQ.d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  el.addEventListener('pointermove', e => {
    if (!ESQ.ptr.has(e.pointerId)) return;
    const prev = ESQ.ptr.get(e.pointerId), now = rel(e);
    if (ESQ.ptr.size === 1) { const dx = now[0] - prev[0], dy = now[1] - prev[1]; if (Math.hypot(dx, dy) > 1) ESQ.moved = true; if (dx || dy) { ESQ.tx += dx; ESQ.ty += dy; ESQ.ptr.set(e.pointerId, now); esqDraw(); } }
    else if (ESQ.ptr.size === 2) {
      ESQ.ptr.set(e.pointerId, now); const [a, b] = [...ESQ.ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (ESQ.d0) { ESQ.moved = true; esqZoom(d / ESQ.d0, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); } ESQ.d0 = d;
    }
  });
  const up = e => {
    const had = ESQ.ptr.size === 1 && ESQ.ptr.has(e.pointerId), pos = rel(e);
    ESQ.ptr.delete(e.pointerId);
    if (had && !ESQ.moved) { const c = curCourse(); if (c) { const q = esqProj(c).i((pos[0] - ESQ.tx) / ESQ.k, (pos[1] - ESQ.ty) / ESQ.k); onMapClick(q); } }
  };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', e => ESQ.ptr.delete(e.pointerId));
  el.addEventListener('wheel', e => { e.preventDefault(); const p = rel(e); esqZoom(e.deltaY < 0 ? 1.2 : 1 / 1.2, p[0], p[1]); }, { passive: false });
}
function applyBase() { const el = esqEl(); if (el) el.className = 'esq ' + BASE; ESQ.ok = 0; ESQ.err = 0; ESQ.tiles.clear(); const t = el && el.querySelector('#esqt'); if (t) t.innerHTML = ''; esqFit(ESQ.whole); }
function setBase(b) { BASE = b; try { localStorage.setItem('ml-base2', b); } catch (e) {} applyBase(); updateBaseBtn(); }
function updateBaseBtn() { const e = $('#basebtn'); if (e) e.textContent = BASE === 'esq' ? 'Vista: Esquema' : BASE === 'sat' ? 'Vista: Satélite' : 'Vista: Mapa'; }
function toggleBase() { setBase({ sat: 'osm', osm: 'esq', esq: 'sat' }[BASE] || 'sat'); setMapStatus(''); }
function toggleWhole() {
  ESQ.whole = !ESQ.whole; esqFit(ESQ.whole);
  const e = $('#wholebtn'); if (e) e.textContent = ESQ.whole ? 'Ver hoyo' : 'Ver campo entero';
}
function drawHole() { esqFit(ESQ.whole); }
function updateMe() { if (esqEl()) esqDraw(); }
function setPoint(kind, ll) {
  const c = curCourse(), h = holeAt(c, U.hole);
  if (kind === 'green') h.green = { c: ll, poly: null }; else h.teePt = ll;
  const tee = h.teePt || (h.line && h.line[0]);
  if (tee && h.green) { h.line = [tee, h.green.c]; h.len = Math.round(hav(tee, h.green.c)); }
  c.noGeo = c.holes.every(x => !x.green);
  U.mark = null; saveC(); render();
}
function onMapClick(ll) {
  if (U.mark) { setPoint(U.mark, ll); return; }
  if (!GPS.pos) { U.manual = ll; updateLive(); return; }   // sin GPS: el toque coloca tu posición
  U.target = ll; esqDraw(); updateLive();
}

/* ---------- Imágenes de hoyo (foto de la tarjeta, croquis…) guardadas en este dispositivo ---------- */
const IMG = {
  db: null,
  open() { return this.db ? Promise.resolve(this.db) : new Promise((res, rej) => { const q = indexedDB.open('ml-img', 1); q.onupgradeneeded = () => q.result.createObjectStore('h'); q.onsuccess = () => { this.db = q.result; res(this.db); }; q.onerror = () => rej(q.error); }); },
  async get(k) { const d = await this.open(); return new Promise(res => { const q = d.transaction('h').objectStore('h').get(k); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); },
  async put(k, b) { const d = await this.open(); return new Promise((res, rej) => { const t = d.transaction('h', 'readwrite'); t.objectStore('h').put(b, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); },
  async del(k) { const d = await this.open(); return new Promise(res => { const t = d.transaction('h', 'readwrite'); t.objectStore('h').delete(k); t.oncomplete = res; t.onerror = res; }); }
};
const imgKey = () => { const r = curRound(); return r ? r.courseId + '|' + (U.hole % (curCourse() || { nHoles: 18 }).nHoles) : null; };
function shrinkImage(file) {
  return new Promise((res, rej) => {
    const im = new Image(), u = URL.createObjectURL(file);
    im.onload = () => { const s = Math.min(1, 1400 / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * s); cv.height = Math.round(im.height * s); cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); URL.revokeObjectURL(u); cv.toBlob(b => b ? res(b) : rej(new Error('img')), 'image/jpeg', .8); };
    im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('img')); };
    im.src = u;
  });
}
let imgUrl = null;
async function holeImgInit() {
  const bar = $('#imgbar'), key = imgKey(); if (!bar || !key) return;
  if (imgUrl) { URL.revokeObjectURL(imgUrl); imgUrl = null; }
  let blob = null; try { blob = await IMG.get(key); } catch (e) {}
  if (!$('#imgbar') || imgKey() !== key) return;
  const b2 = $('#imgbar');
  if (blob) {
    imgUrl = URL.createObjectURL(blob);
    b2.innerHTML = `<button class="btn ghost sm" data-a="imgShow">🖼 Ver imagen del hoyo</button><button class="btn ghost sm" data-a="imgPick">Cambiar imagen</button>${delBtn('delImg', '', 'Quitar imagen')}`;
    const v = $('#himgv'); if (v) { v.innerHTML = `<button class="btn sm himgx" data-a="imgShow">✕</button><img src="${imgUrl}" alt="">`; }
  } else b2.innerHTML = `<button class="btn ghost sm" data-a="imgPick">🖼 Añadir imagen del hoyo</button><span class="muted" style="font-size:12px">p. ej. foto de la tarjeta del campo</span>`;
  I18N.apply(b2);
}

/* ---------- Distancias en vivo ---------- */
function updateLive() {
  const c = curCourse(), r = curRound();
  if (!c || !r || U.tab !== 'play' || U.view !== 'hole') return;
  const h = holeAt(c, U.hole), p = curPos();
  const set = (id, v) => { const e = document.getElementById(id); if (e) e.textContent = v; };
  updateMe();
  const gp = $('#gpsinfo');
  if (gp) gp.textContent = GPS.pos ? 'GPS ±' + Math.round(GPS.acc) + ' m' : (U.manual ? 'Posición manual (toca el mapa)' : (GPS.err || 'Buscando GPS… o toca el mapa para colocarte'));
  if (!p || !h || !h.green) { set('d-f', '–'); set('d-c', '–'); set('d-b', '–'); const z = $('#hzl'); if (z) z.innerHTML = ''; }
  else {
    const g = greenDist(p, h.green);
    set('d-f', g.f); set('d-c', g.c); set('d-b', g.b);
    const hz = h.hz.map(z => { const [n, f] = nearFar(p, z.poly); return { k: z.k, n, f }; })
      .filter(z => z.f > 3 && z.n < g.c + 5).sort((a, b) => a.n - b.n).slice(0, 6);
    const el = $('#hzl');
    if (el) el.innerHTML = hz.length ? hz.map(z => `<span class="pill ${z.k}">${z.k === 'water' ? 'Agua' : 'Bunker'} ${z.n === 0 ? 'aquí' : z.n}–${z.f} m</span>`).join('') : '<span class="muted">Sin obstáculos por delante</span>';
  }
  const tg = $('#tgt');
  if (tg) {
    if (U.target && p && h && h.green) tg.textContent = 'Punto: ' + Math.round(hav(p, U.target)) + ' m desde ti · ' + Math.round(hav(U.target, h.green.c)) + ' m al green';
    else tg.textContent = GPS.pos ? 'Toca el mapa para medir a un punto (p. ej. tu golpe de colocación)' : '';
  }
  const sg = $('#sugg');
  if (sg) {
    sg.innerHTML = '';
    if (p) {
      const [a, b] = r.range; let best = -1, bd = 70;
      for (let i = a; i < b; i++) { const hh = holeAt(c, i); if (hh && hh.line) { const d = distToPolyline(p, hh.line); if (d < bd) { bd = d; best = i; } } }
      if (best >= 0 && best !== U.hole) sg.innerHTML = `<button class="btn gold sm" data-a="gh" data-id="${best}">¿Estás en el hoyo ${best + 1}? Cambiar</button>`;
    }
  }
  I18N.apply($('#app'));
}
function onGps() {
  if (U.round && U.tab === 'play') updateLive();
}

/* ---------- Render ---------- */
const IC = {
  home: '<path d="M3 11l9-8 9 8v10H3z"/><path d="M9 21v-7h6v7"/>',
  play: '<path d="M6 21V3"/><path d="M6 4h12l-3 4 3 4H6"/>',
  hcp: '<path d="M3 20h18"/><path d="M5 16l5-6 3 3 6-8"/>',
  players: '<circle cx="12" cy="8" r="3.5"/><path d="M5 21c0-4 3-6 7-6s7 2 7 6"/>',
  stats: '<path d="M4 20V11"/><path d="M10 20V4"/><path d="M16 20v-9"/><path d="M2 20h20"/>',
  bag: '<path d="M8 3h8l1 4H7z"/><path d="M7 7l-1 14h12L17 7"/><path d="M10 11h4"/>'
};
const TABS = [['home', 'Inicio'], ['play', 'Jugar'], ['hcp', 'Hándicap'], ['stats', 'Análisis'], ['players', 'Jugadores'], ['bag', 'Bolsa']];
const logo = '<svg width="34" height="34" viewBox="0 0 34 34"><circle cx="17" cy="17" r="15.5" fill="none" stroke="#e4c85a" stroke-width="1.5"/><path d="M13 27V7" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/><path d="M13 8h10l-2.5 3.5L23 15H13z" fill="#e4c85a"/><ellipse cx="17" cy="27.5" rx="7" ry="1.8" fill="#e4c85a" opacity=".5"/></svg>';
const empty = t => `<div class="empty">${t}</div>`;
const fld = (l, n, v, t, x) => `<label class="f"><span>${l}</span><input name="${n}" type="${t || 'text'}" value="${esc(v)}" ${x || ''}></label>`;
const sel = (l, n, opts, v) => `<label class="f"><span>${l}</span><select name="${n}">${opts.map(o => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${val == v ? 'selected' : ''}>${esc(lab)}</option>`; }).join('')}</select></label>`;
const delBtn = (act, id, txt) => `<button class="btn danger sm" data-a="${act}" data-id="${id || ''}">${U.confirm === act + (id || '') ? '¿Seguro? Pulsa de nuevo' : (txt || 'Eliminar')}</button>`;

function render() {
  const p = activeP();
  const mapNeeded = U.tab === 'play' && U.round && U.view === 'hole';
  if (!mapNeeded) ESQ.tiles.clear();
  $('#app').innerHTML =
    `<header class="top"><div class="brand">${logo}<div><div class="t">Magnolia Links</div><div class="s">Club de golf privado</div></div></div>
    <div class="hctl"><div class="langchip"><select data-f="lang" aria-label="Idioma">${I18N.LANGS.map(([k, l]) => `<option value="${k}" ${I18N.lang === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
    ${S.players.length ? `<div class="pchip"><select data-f="active">${S.players.map(x => `<option value="${x.id}" ${p && x.id === p.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></div>` : ''}</div></header>
    <main>${U.msg ? `<div class="msg">${esc(U.msg)}</div>` : ''}${VIEWS[U.tab]()}</main>
    <nav class="tabs"><div class="in">${TABS.map(([k, l]) => `<button class="${U.tab === k ? 'on' : ''}" data-a="tab" data-id="${k}"><svg viewBox="0 0 24 24">${IC[k]}</svg>${l}</button>`).join('')}</div></nav>
    ${U.modal ? modalHtml() : ''}`;
  I18N.apply($('#app'));
  if (mapNeeded) {
    const slot = $('#mapslot');
    if (slot) {
      ESQ.whole = false; esqInit(); applyBase(); updateBaseBtn(); holeImgInit();
    }
    updateLive();
  }
}

/* --- Inicio --- */
function viewHome() {
  const p = activeP();
  if (!p) return `<div class="board"><div class="label">Bienvenido</div><h2 style="margin:6px 0 4px;font-size:28px">Tu club, en el bolsillo</h2>
    <p style="margin:0 0 14px;color:#cfe3da">Crea tu primer jugador con tu hándicap oficial de la RFEG como punto de partida.</p></div>
    <div class="card">${fld('Nombre', 'name', '')}${fld('Hándicap inicial (RFEG)', 'hi', '', 'text', 'inputmode="decimal" placeholder="p. ej. 18,4"')}
    <p class="note">Búscalo en <a href="https://rfegolf.es/aprende-mejora/consulta-handicap" target="_blank" rel="noopener">la consulta de hándicap de la RFEG</a> y escríbelo aquí. Al editar el jugador luego, podrás pegar el resultado y la app extrae licencia y hándicap.</p>
    <button class="btn block" data-a="firstPlayer">Comenzar</button></div>`;
  const s = ser(p.id), st = stats(p.id), delta = r1(s.hi - p.hi);
  const draft = S.rounds.find(r => r.playerId === p.id && !r.done);
  const recent = s.rs.slice(-5).reverse();
  return `<div class="board"><div class="label">${esc(p.name)} · Índice de hándicap</div>
    <div class="hi">${s.hi.toFixed(1)}<small>${delta === 0 ? 'sin cambios' : (delta > 0 ? '▲ ' : '▼ ') + Math.abs(delta).toFixed(1) + ' vs inicial'}</small></div>
    <div class="sub">${s.all.length < 3 ? 'Faltan ' + (3 - s.all.length) + ' tarjeta(s) completa(s) para calcular el índice; se mantiene el inicial (' + p.hi.toFixed(1) + ').' : 'Calculado con las ' + s.diffs.length + ' últimas tarjetas completas.'}</div></div>
    ${draft ? `<div class="card gold"><div class="label">Ronda sin terminar</div><div class="row" data-a="openRound" data-id="${draft.id}"><div class="main"><b>${esc((C[draft.courseId] || {}).name || '')}</b><span>${fmtDate(draft.date)}</span></div><span class="btn sm">Continuar</span></div></div>` : ''}
    <div class="btns" style="margin:0 0 14px"><button class="btn gold" data-a="goPlay" data-id="live">Empezar ronda</button><button class="btn ghost" data-a="goPlay" data-id="past">Tarjeta pasada</button></div>
    <div class="tiles" style="margin-bottom:14px"><div class="tile"><b>${st.n}</b><span>Rondas</span></div><div class="tile"><b>${st.avg == null ? '–' : st.avg}</b><span>Media golpes</span></div><div class="tile"><b>${st.putts == null ? '–' : st.putts}</b><span>Putts/ronda</span></div>
    <div class="tile"><b>${st.fw != null ? st.fw + '%' : '–'}</b><span>Calles</span></div><div class="tile"><b>${st.gir != null ? st.gir + '%' : '–'}</b><span>GIR</span></div><div class="tile"><b>${S.clubs.filter(c => c.inBag).length}/14</b><span>Palos bolsa</span></div></div>
    <div class="card"><h3>Últimas tarjetas</h3>${recent.length ? recent.map(roundRow).join('') : empty('Todavía no hay tarjetas guardadas.')}</div>`;
}
function roundRow({ r, k, c }) {
  const t = teeInfo(r.tee);
  return `<div class="row" data-a="openRound" data-id="${r.id}"><span class="teedot" style="background:${t[2]}"></span><div class="main"><b>${esc(c.name)}</b><span>${fmtDate(r.date)} · ${k.total === 9 ? '9 hoyos · ' : ''}${k.diff != null ? 'Dif. ' + k.diff.toFixed(1) + (k.est ? ' (estim.)' : '') + ' · SF ' + k.sf : k.n + '/' + k.total + ' hoyos'}</span></div>
   <div class="num">${k.n ? k.gross : '–'}</div><div class="num sm ${parCls(k.vs)}">${k.n ? fmtPar(k.vs) : ''}</div></div>`;
}

/* --- Jugar: selector de campo → preparación → ronda --- */
function viewPlay() {
  if (!S.players.length) return empty('Crea primero un jugador en la pestaña Jugadores.');
  if (U.round) return roundView();
  if (U.groupPick) return groupView();
  if (U.su) return setupView();
  return pickerView();
}
function pickerView() {
  const dbIds = new Set(COURSE_DB.map(d => d.id));
  const allCourses = COURSE_DB.map(d => { const c = C[d.id]; return { id: d.id, name: d.name, nHoles: c ? c.nHoles : d.nHoles, db: true, saved: !!c, noGeo: c && c.noGeo, lastPlayed: c && c.lastPlayed }; })
    .concat(Object.values(C).filter(c => !dbIds.has(c.id) && !CourseDB.match(c)).map(c => ({ id: c.id, name: c.name, nHoles: c.nHoles, db: false, saved: true, noGeo: c.noGeo, lastPlayed: c.lastPlayed })))
    .sort((a, b) => (b.lastPlayed || '').localeCompare(a.lastPlayed || '') || (b.db - a.db) || a.name.localeCompare(b.name));
  return `
   ${S.rounds.some(r => !r.done) ? `<div class="card"><h3>Rondas sin terminar</h3>${S.rounds.filter(r => !r.done).map(r => `<div class="row"><div class="main" data-a="openRound" data-id="${r.id}"><b>${esc((C[r.courseId] || {}).name || 'Campo')}</b><span>${fmtDate(r.date)} · ${esc((playerOf(r.playerId) || {}).name || '')}</span></div>${delBtn('delRound', r.id, '🗑')}</div>`).join('')}</div>` : ''}
   <div class="seg" style="margin-bottom:12px"><button class="${U.mode === 'live' ? 'on' : ''}" data-a="setPlayMode" data-id="live">Jugar ahora</button><button class="${U.mode === 'past' ? 'on' : ''}" data-a="setPlayMode" data-id="past">Tarjeta pasada</button></div>
   <div class="card"><h3>Elige el campo</h3>
    <button class="btn block" data-a="findNearby">📍 Campos cerca de mí</button>
    <div class="searchrow"><input id="q" placeholder="Buscar por nombre (p. ej. Real Club…)" value="${esc(U.q)}" data-f="q"><button class="btn" data-a="doSearch">Buscar</button></div>
    ${U.loading ? `<div class="loading">${esc(U.loading)}</div>` : ''}
    ${U.results ? `<div class="label" style="margin-top:12px">${esc(U.resultsTitle)}</div>${U.results.length ? U.results.map(x => `<div class="row" data-a="pickCourse" data-id="${esc(x.id)}"><div class="main"><b>${esc(x.name)}</b><span>${x.dist != null ? (x.dist / 1000).toFixed(1) + ' km' : esc(x.sub || '')}${C[x.id] ? ' · ✓ guardado' : ''}</span></div><span class="chev">›</span></div>`).join('') : empty('Sin resultados. Prueba con otro nombre o amplía la búsqueda.')}` : ''}
   </div>
   <div class="card"><h3>Campos</h3>${allCourses.length ? allCourses.map(x => `<div class="row" data-a="${x.db ? 'pickDb' : 'pickCourse'}" data-id="${esc(x.id)}"><div class="main"><b>${esc(x.name)}</b><span>${x.nHoles} hoyos${x.db ? ' · con CR/slope' : ''}${x.saved ? (x.noGeo ? ' · sin mapa' : ' · ✓ guardado') : ''}${x.lastPlayed ? ' · último ' + fmtDate(x.lastPlayed) : ''}</span></div><span class="chev">›</span></div>`).join('') : empty('Aún no hay campos.')}</div>
   <p class="note">Datos de campos de OpenStreetMap. La RFEG no publica CR/slope en un formato que la app pueda leer, así que se introducen una vez por campo y tee y quedan guardados.</p>`;
}
function groupView() {
  const g = U.groupPick;
  return `<div class="card"><h3>${esc(g.item.name)}</h3><p class="muted">Este campo tiene varios recorridos. ¿Cuál vas a jugar?</p>
   ${g.parsed.groups.map((x, i) => `<div class="row" data-a="chooseGroup" data-id="${i}"><div class="main"><b>${esc(x.name || 'Recorrido ' + (i + 1))}</b><span>${x.holes.length} hoyos</span></div><span class="chev">›</span></div>`).join('')}
   <div class="btns"><button class="btn ghost" data-a="cancelSetup">Cancelar</button></div></div>`;
}
function setupRange(su, c) { return rangeOf(c, c.nHoles === 9 ? (su.range === 'double' ? 'double' : 'all') : su.range); }
function setupRating(su, c) {
  const t = (c.tees[su.tee] = c.tees[su.tee] || {});
  if (c.nHoles === 9 && su.range !== 'double') return (t.f = t.f || {});
  if (c.nHoles === 18 && su.range === 'front') return (t.f = t.f || {});
  if (c.nHoles === 18 && su.range === 'back') return (t.b = t.b || {});
  return t;
}
function phText(su, c) {
  const range = setupRange(su, c), rs = setupRating(su, c), n = range[1] - range[0], hi = hiAt(su.pid, su.date);
  const est = `Sin CR/slope: hándicap de juego = tu índice, ${Math.round(n === 18 ? hi : hi / 2)} golpes (estimado), repartidos por el HCP de cada hoyo.`;
  const base = rs.cr && rs.slope ? { cr: +rs.cr, slope: +rs.slope } : ratingFor(c, { tee: su.tee, range });
  if (!base) return est;
  let par = 0; for (let i = range[0]; i < range[1]; i++) par += holeAt(c, i).par;
  const r = resolveRating(base, par, n);
  if (!r.rating) return 'El CR/slope escrito no cuadra con el par (' + par + ') de ' + n + ' hoyos: se ignora. ' + est;
  return `Hándicap de juego: ${courseHcp(hi, r.rating, par, n)}  ·  índice ${hi.toFixed(1)} · par ${par}` + (r.fixed || base.derived ? ` · CR de 18 hoyos convertido a ${r.rating.cr.toFixed(1)} para 9` : '');
}
function setupView() {
  const su = U.su, c = C[su.cid]; if (!c) { U.su = null; return pickerView(); }
  const rs = setupRating(su, c);
  const warns = [];
  if (c.noGeo) warns.push('OpenStreetMap no tiene dibujados los hoyos de este campo. Verás igualmente el mapa de satélite y el GPS; solo tendrás que marcar el green de cada hoyo una vez (queda guardado).');
  if (c.siMissing) warns.push('Faltan los índices de dificultad (HCP) de los hoyos: ponlos desde «Editar hoyos» (están en la tarjeta del campo).');
  if (c.parMissing && !c.noGeo) warns.push('Algunos pares no estaban en el mapa y se han puesto a 4: revísalos en «Editar hoyos».');
  return `<div class="card"><div class="label">${su.mode === 'past' ? 'Tarjeta pasada' : 'Nueva ronda'}</div><h3 style="margin-bottom:4px">${esc(c.name)}</h3>
    <div class="muted">${c.nHoles} hoyos detectados · <a href="#" data-a="setN" data-id="${c.nHoles === 18 ? 9 : 18}">son ${c.nHoles === 18 ? 9 : 18}</a> · <a href="#" data-a="editHoles">Editar hoyos</a></div>
    ${warns.map(w => `<div class="msg">${esc(w)}</div>`).join('')}
    ${c.dbId ? `<div class="note" style="margin-top:8px">📋 Datos precargados de webs de terceros (no oficiales): contrástalos con tu tarjeta. ${esc(c.dbNote)}</div>` : ''}</div>
   <div class="card">
    ${S.players.length > 1 ? `<label class="f"><span>Jugador</span><select data-f="su" data-k="pid">${S.players.map(p => `<option value="${p.id}" ${p.id === su.pid ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>` : ''}
    <label class="f"><span>Fecha</span><input type="date" data-f="su" data-k="date" value="${su.date}"></label>
    ${c.nHoles === 18 || c.nHoles === 9 ? `<div class="label">Recorrido</div><div class="seg" style="margin-bottom:12px">${(c.nHoles === 9 ? [['all', '9 hoyos'], ['double', '18 hoyos (2 vueltas)']] : [['all', '18 hoyos'], ['front', 'Primeros 9'], ['back', 'Últimos 9']]).map(([k, l]) => `<button class="${su.range === k ? 'on' : ''}" data-a="setRange" data-id="${k}">${l}</button>`).join('')}</div>` : ''}
    <div class="label">Salida (barras)</div>
    <div class="tees">${D.tees.map(([k, l, col]) => `<button class="tee ${su.tee === k ? 'on' : ''}" data-a="setTee" data-id="${k}"><i style="background:${col}"></i>${l}</button>`).join('')}</div>
    <div class="grid2" style="margin-top:12px"><label class="f"><span>Course Rating (CR)</span><input inputmode="decimal" data-f="rate" data-k="cr" value="${rs.cr != null ? String(rs.cr).replace('.', ',') : ''}" placeholder="71,5"></label>
    <label class="f"><span>Slope</span><input inputmode="numeric" data-f="rate" data-k="slope" value="${rs.slope != null ? rs.slope : ''}" placeholder="130"></label></div>
    <p class="note">CR y slope (opcionales) de estas barras${su.range === 'double' ? ' a 18 hoyos' : (setupRange(su, c)[1] - setupRange(su, c)[0] === 9 ? ' para esos 9 hoyos' : '')}: están en la tarjeta del campo. Se guardan para la próxima vez. Si los dejas vacíos, se usa tu índice como hándicap de juego y la tarjeta cuenta como <b>estimada</b>; al poner el slope más tarde, todo se recalcula solo.</p>
    <div class="board slim" id="phl">${esc(phText(su, c))}</div>
    <div class="btns"><button class="btn ghost" data-a="cancelSetup">Cambiar de campo</button><button class="btn gold" data-a="startRound">${su.mode === 'past' ? 'Rellenar tarjeta' : 'Empezar ronda'}</button></div></div>`;
}

/* --- Ronda --- */
function roundView() {
  const r = curRound(); if (!r) { U.round = null; return pickerView(); }
  const c = C[r.courseId], p = playerOf(r.playerId);
  if (!c || !p) return empty('Falta el campo o el jugador de esta tarjeta.') + `<div class="btns"><button class="btn ghost" data-a="closeRound">Volver</button></div>`;
  const hi = r.hiPlay != null && !r.done ? r.hiPlay : hiAt(p.id, r.date, r.id), k = calcRound(r, c, hi), t = teeInfo(r.tee);
  const [a, b] = r.range;
  const head = `<div class="rhead"><div><div class="serif rtitle">${esc(c.name)}</div><div class="muted"><span class="teedot" style="background:${t[2]}"></span>${t[1]} · ${esc(p.name)} · hándicap de juego ${k && k.ch != null ? k.ch : '–'}</div></div><button class="btn ghost sm" data-a="closeRound">✕</button></div>
    <div class="seg" style="margin:10px 0"><button class="${U.view === 'hole' ? 'on' : ''}" data-a="setView" data-id="hole">Hoyo</button><button class="${U.view === 'card' ? 'on' : ''}" data-a="setView" data-id="card">Tarjeta</button></div>`;
  return head + (U.view === 'hole' ? holeView(r, c, k, a, b) : cardView(r, c, k, a, b));
}
function summaryHtml(k) {
  return `<div class="board slim"><div class="tiles4">${[['Golpes', k.n ? k.gross : '–'], ['Vs par', k.n ? fmtPar(k.vs) : '–'], ['Stableford', k.n ? k.sf : '–'], ['Putts', k.pn ? k.putts : '–']].map(([l, v]) => `<div><div class="serif big">${v}</div><div class="label">${l}</div></div>`).join('')}</div>
   <div class="sub" style="text-align:center">${k.total === 18 ? `Out ${k.out || '–'} · In ${k.inn || '–'} · ` : ''}Calles ${k.fn ? k.fh + '/' + k.fn : '–'} · GIR ${k.gn ? k.gh + '/' + k.gn : '–'}${k.diff != null ? ' · Diferencial ' + k.diff.toFixed(1) : ' · ' + k.n + '/' + k.total + ' hoyos'}</div></div>`;
}
const shortClub = c => c.type === 'Driver' ? 'Dr' : c.type === 'Hierro' ? 'H' + (c.label || '') : c.type === 'Híbrido' ? 'Hb' + (c.label || '') : c.type === 'Madera' ? (c.label || 'Mad') : c.label || c.type;
function holeView(r, c, k, a, b) {
  const i = U.hole, h = r.holes[i], hc = holeAt(c, i);
  if (!hc) return '';
  const g = girOf(h, hc.par);
  const n = b - a, sis = Array.from({ length: n }, (_, j) => siEff(c, n, a + j)).sort((x, y) => x - y);
  const rc = k && k.ch > 0 ? Math.floor(k.ch / n) + ((k.ch % n) >= sis.indexOf(siEff(c, n, i)) + 1 ? 1 : 0) : 0;
  const ctr = (lab, key, val) => `<div class="ctr"><div class="label">${lab}</div><div class="counter"><button data-a="dec" data-id="${key}">−</button><div class="cv">${val == null ? '–' : val}</div><button data-a="inc" data-id="${key}">+</button></div></div>`;
  const bag = S.clubs.filter(x => x.inBag && x.type !== 'Putter').sort(clubSort);
  const used = (h.clubs || []).map(id => S.clubs.find(x => x.id === id)).filter(Boolean);
  const len = hc.line ? hc.len : '';
  return `${summaryHtml(k)}
  <div class="chips">${Array.from({ length: b - a }, (_, j) => a + j).map(j => `<button class="${j === i ? 'cur' : (r.holes[j].s != null ? 'done' : '')}" data-a="gh" data-id="${j}">${j + 1}</button>`).join('')}</div>
  ${`<div class="distboard"><div><b id="d-f">–</b><span>Frente (m)</span></div><div class="c"><b id="d-c">–</b><span>Centro (m)</span></div><div><b id="d-b">–</b><span>Fondo (m)</span></div></div>
   <div id="mapslot" class="mapslot"><div id="esq" class="esq"></div><div id="himgv" class="himgv" style="display:none"></div></div><div id="mapstat" class="msg" style="display:none"></div><div class="maptools"><span id="gpsinfo" class="muted"></span><button class="btn ghost sm" id="wholebtn" data-a="toggleWhole">Ver campo entero</button><button class="btn ghost sm" id="basebtn" data-a="toggleBase">Vista: Esquema</button></div>
   <div id="sugg"></div>
   ${!(hc.green && hc.green.c) ? '<div class="msg">Este hoyo no tiene green en el mapa. Márcalo una vez (queda guardado): toca «Marcar green» y luego el green en el mapa, o ponte en el green y usa «Mi posición = green».</div>' : ''}
   ${U.mark ? `<div class="msg">Toca en el mapa dónde está ${U.mark === 'green' ? 'el centro del green' : 'la salida'}. <a href="#" data-a="markMode" data-id="">Cancelar</a></div>` : ''}
   <div id="imgbar" class="btns tools"></div><input type="file" id="himg" accept="image/*" hidden>
   <div class="btns tools"><button class="btn ghost sm" data-a="markMode" data-id="green">Marcar green</button><button class="btn ghost sm" data-a="markMode" data-id="tee">Marcar salida</button><button class="btn ghost sm" data-a="locate">📍 Localizar campo</button><button class="btn ghost sm" data-a="markHere" data-id="green">Mi posición = green</button></div>
   <div id="hzl" class="hzl"></div><div id="tgt" class="note" style="margin:4px 0 8px"></div>`}
  <div class="card"><div class="hhead"><div class="hnum">Hoyo ${i + 1}</div><div class="muted">Par ${hc.par} · HCP ${hc.si}${len ? ' · ' + len + ' m' : ''}${rc ? '<br>' + '● '.repeat(Math.min(rc, 6)) + ' ventaja: ' + rc + (rc > 1 ? ' golpes' : ' golpe') + '<br>objetivo neto: ' + (hc.par + rc) + ' golpes = ' + 2 + ' pts' : '<br>sin golpes de ventaja'}</div></div>
   <div class="ctrs">${ctr('Golpes', 's', h.s)}${ctr('Putts', 'p', h.p)}</div>
   <div class="center serif ${h.s != null && h.s < hc.par ? 'under' : ''}" style="height:22px">${h.s != null ? scoreName(h.s, hc.par) : ''}</div>
   ${hc.par > 3 ? `<div class="label center" style="margin:10px 0 6px">Calle</div><div class="seg"><button class="${h.f === 'left' ? 'on' : ''}" data-a="fw" data-id="left">◀ Izquierda</button><button class="${h.f === 'hit' ? 'on' : ''}" data-a="fw" data-id="hit">● En calle</button><button class="${h.f === 'right' ? 'on' : ''}" data-a="fw" data-id="right">Derecha ▶</button></div>` : ''}
   <div class="label center" style="margin:12px 0 6px">Green en regulación${h.g == null && g != null ? ' (auto)' : ''}</div>
   <div class="seg"><button class="${g === true ? 'on' : ''}" data-a="girTog" data-id="1">Sí</button><button class="${g === false ? 'on' : ''}" data-a="girTog" data-id="0">No</button><button data-a="girTog" data-id="auto">Auto</button></div>
   <div class="label center" style="margin:12px 0 6px">Palos usados <span class="muted">(opcional)</span></div>
   ${bag.length ? `<div class="clubchips">${bag.map(x => `<button data-a="useClub" data-id="${x.id}">${esc(shortClub(x))}</button>`).join('')}</div>` : '<div class="note center">Añade palos a tu bolsa para anotarlos aquí.</div>'}
   ${used.length ? `<div class="usedrow">${used.map(x => esc(shortClub(x))).join(' → ')} <button class="btn ghost sm" data-a="undoClub">↩</button></div>` : ''}
   <div class="btns"><button class="btn ghost" data-a="prevHole">‹ Anterior</button><button class="btn" data-a="nextHole">${i === b - 1 ? 'Revisar tarjeta' : 'Siguiente ›'}</button></div>
   <div class="btns">${delBtn('delRound', r.id, 'Eliminar esta ronda')}</div></div>`;
}
function scoreName(s, par) { const d = s - par; if (s === 1) return 'Hoyo en uno'; if (d <= -3) return 'Albatros'; return { '-2': 'Eagle', '-1': 'Birdie', '0': 'Par', '1': 'Bogey', '2': 'Doble bogey' }[d] || '+' + d; }
function cardView(r, c, k, a, b) {
  const rows = [];
  for (let i = a; i < b; i++) {
    const h = r.holes[i], hc = holeAt(c, i);
    rows.push(`<tr><td>${i + 1}</td><td>${hc.par}</td><td>${hc.si}</td>
    <td><input type="number" inputmode="numeric" min="1" max="20" data-f="cell" data-i="${i}" data-k="s" value="${h.s == null ? '' : h.s}"></td>
    <td><input type="number" inputmode="numeric" min="0" max="10" data-f="cell" data-i="${i}" data-k="p" value="${h.p == null ? '' : h.p}"></td>
    <td>${hc.par > 3 ? `<select data-f="cell" data-i="${i}" data-k="f">${[['', '–'], ['hit', '●'], ['left', '◀'], ['right', '▶']].map(([v, l]) => `<option value="${v}" ${(h.f || '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select>` : '·'}</td>
    <td><select data-f="cell" data-i="${i}" data-k="g">${[['', 'auto'], ['1', '✓'], ['0', '✗']].map(([v, l]) => `<option value="${v}" ${(h.g == null ? '' : (h.g ? '1' : '0')) === v ? 'selected' : ''}>${l}</option>`).join('')}</select></td></tr>`);
  }
  return `<div id="sum">${summaryHtml(k)}</div><div class="card" style="padding:6px"><table class="sc"><tr><th>H</th><th>Par</th><th>HCP</th><th>Golpes</th><th>Putts</th><th>Calle</th><th>GIR</th></tr>${rows.join('')}</table></div>
   <div class="card"><div class="btns" style="margin-top:0"><button class="btn gold" data-a="saveRound">Guardar tarjeta</button></div>
   <div class="btns">${delBtn('delRound', r.id, 'Eliminar tarjeta')}</div>
   <p class="note" style="margin-bottom:0">${k && k.diff == null ? 'La tarjeta incompleta no cuenta para el hándicap.' : (k && k.est ? 'Cuenta para tu hándicap de forma estimada (sin CR/slope: se asume CR = par y slope 113).' : 'Esta tarjeta cuenta para tu hándicap.')}</p></div>`;
}

/* --- Hándicap --- */
function viewHcp() {
  const p = activeP(); if (!p) return empty('Crea primero un jugador.');
  const s = ser(p.id), st = stats(p.id), used = bestIdx(s.diffs), w = whs(s.diffs.length);
  const pts = [{ v: p.hi }].concat(s.rs.map(x => ({ v: x.after })));
  let chart = '<p class="note">La gráfica aparece cuando hay al menos una tarjeta guardada.</p>';
  if (pts.length > 1) {
    const W = 320, H = 150, P = 24, vs = pts.map(x => x.v), mn = Math.min(...vs) - 1, mx = Math.max(...vs) + 1;
    const X = i => P + (W - 2 * P) * (i / (pts.length - 1)), Y = v => H - P - (H - 2 * P) * ((v - mn) / (mx - mn || 1));
    chart = `<svg viewBox="0 0 ${W} ${H}" style="width:100%"><line x1="${P}" y1="${H - P}" x2="${W - P}" y2="${H - P}" stroke="#d9d2b8"/>
      <polyline fill="none" stroke="#c9a227" stroke-width="2.5" points="${pts.map((x, i) => X(i) + ',' + Y(x.v)).join(' ')}"/>
      ${pts.map((x, i) => `<circle cx="${X(i)}" cy="${Y(x.v)}" r="4" fill="#006747"/>`).join('')}
      <text x="${P}" y="${Y(pts[0].v) - 8}" font-size="11" fill="#04372a">${pts[0].v.toFixed(1)}</text>
      <text x="${W - P}" y="${Y(pts[pts.length - 1].v) - 8}" font-size="11" text-anchor="end" fill="#04372a">${pts[pts.length - 1].v.toFixed(1)}</text></svg>`;
  }
  const list = s.rs.slice().reverse(), off = s.all.length - s.diffs.length;
  return `<div class="board"><div class="label">${esc(p.name)}</div><div class="hi">${s.hi.toFixed(1)}<small>índice actual</small></div>
    <div class="sub">Inicial ${p.hi.toFixed(1)}${p.hiDate ? ' (' + fmtDate(p.hiDate) + ')' : ''} · ${s.diffs.length} tarjetas válidas${w ? ' · se promedian las ' + w[0] + ' mejores' + (w[1] ? ' con ajuste ' + w[1].toFixed(1) : '') : ''}</div></div>
   <div class="card"><h3>Evolución</h3>${chart}</div>
   <div class="tiles" style="margin-bottom:14px"><div class="tile"><b>${st.avg == null ? '–' : st.avg}</b><span>Media golpes</span></div><div class="tile"><b>${st.fw != null ? st.fw + '%' : '–'}</b><span>Calles</span></div><div class="tile"><b>${st.gir != null ? st.gir + '%' : '–'}</b><span>GIR</span></div></div>
   <div class="card"><h3>Tarjetas y diferenciales</h3>${list.length ? list.map(x => `<div class="row" data-a="openRound" data-id="${x.r.id}"><span class="teedot" style="background:${teeInfo(x.r.tee)[2]}"></span><div class="main"><b>${esc(x.c.name)}</b><span>${fmtDate(x.r.date)} · ${x.k.diff != null ? 'AGS ' + x.k.ags + (x.k.est ? ' · estimado (sin CR/slope)' : '') : 'no cuenta (incompleta)'}</span></div>
     ${x.k.diff != null ? `<div class="num">${x.k.diff.toFixed(1)}</div><div class="dotu">${(() => { const rel = x.dpos - off; return rel >= 0 && used.includes(rel) ? '●' : ''; })()}</div>` : ''}</div>`).join('') : empty('Sin tarjetas todavía.')}
    <p class="note">● = diferencial usado. Diferencial = (113 ÷ slope) × (golpes ajustados − CR); golpes limitados a doble bogey neto. En 9 hoyos se suma el diferencial esperado de los otros 9 (0,52 × índice + 1,2). Estimación orientativa: el hándicap oficial lo emite la RFEG.</p></div>`;
}

/* --- Análisis estadístico --- */
const fmtN = (x, d = 1) => x == null || isNaN(x) ? '–' : Number(x).toFixed(d).replace('.', ',');
const fmtV = x => x == null ? '–' : (x > 0 ? '+' : '') + fmtN(x);
function trendChart(rounds, series, o) {
  // series: [{key,color,label}]; o: {fmt, zero, dec}
  const W = 320, H = 150, PL = 32, PR = 10, PT = 12, PB = 24;
  const pts = series.map(se => rounds.map((r, i) => ({ i, v: r[se.key] })).filter(p => p.v != null));
  const all = [].concat(...pts).map(p => p.v);
  if (!all.length) return '<p class="note">Sin datos todavía para esta gráfica.</p>';
  let mn = Math.min(...all), mx = Math.max(...all); if (o.zero) { mn = Math.min(mn, 0); mx = Math.max(mx, 0); }
  if (mx - mn < 2) { mx += 1; mn -= 1; } const pad = (mx - mn) * .1; mn -= pad; mx += pad;
  const nx = Math.max(rounds.length - 1, 1), X = i => PL + (W - PL - PR) * (rounds.length === 1 ? .5 : i / nx), Y = v => PT + (H - PT - PB) * (1 - (v - mn) / (mx - mn));
  let g = ''; for (let t = 0; t <= 3; t++) { const v = mn + (mx - mn) * t / 3, y = Y(v); g += `<line x1="${PL}" y1="${y.toFixed(1)}" x2="${W - PR}" y2="${y.toFixed(1)}" stroke="#e7e0c8"/><text x="${PL - 4}" y="${(y + 3).toFixed(1)}" font-size="9" text-anchor="end" fill="#6b6b5a">${fmtN(v, o.dec == null ? 0 : o.dec)}</text>`; }
  if (o.zero) g += `<line x1="${PL}" y1="${Y(0).toFixed(1)}" x2="${W - PR}" y2="${Y(0).toFixed(1)}" stroke="#04372a" stroke-width="1.2"/>`;
  let body = '';
  series.forEach((se, si) => {
    const p = pts[si]; if (!p.length) return;
    body += `<polyline fill="none" stroke="${se.color}" stroke-width="1.6" stroke-opacity=".55" points="${p.map(q => X(q.i).toFixed(1) + ',' + Y(q.v).toFixed(1)).join(' ')}"/>`;
    if (p.length >= 4) { const ma = p.map((q, j) => { const w = p.slice(Math.max(0, j - 2), j + 1); return { i: q.i, v: w.reduce((a, x) => a + x.v, 0) / w.length }; }); body += `<polyline fill="none" stroke="${se.color}" stroke-width="3" points="${ma.map(q => X(q.i).toFixed(1) + ',' + Y(q.v).toFixed(1)).join(' ')}"/>`; }
    body += p.map(q => `<circle cx="${X(q.i).toFixed(1)}" cy="${Y(q.v).toFixed(1)}" r="3.2" fill="${se.color}"/>`).join('');
  });
  const d0 = rounds[0].date, d1 = rounds[rounds.length - 1].date, sd = d => d.slice(8, 10) + '/' + d.slice(5, 7);
  const ax = `<text x="${PL}" y="${H - 6}" font-size="9" fill="#6b6b5a">${sd(d0)}</text>` + (rounds.length > 1 ? `<text x="${W - PR}" y="${H - 6}" font-size="9" text-anchor="end" fill="#6b6b5a">${sd(d1)}</text>` : '');
  const leg = series.length > 1 ? `<div class="legend">${series.map(se => `<span><i style="background:${se.color}"></i>${se.label}</span>`).join('')}</div>` : '';
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%">${g}${body}${ax}</svg>${leg}${rounds.length >= 4 ? '<p class="note" style="margin:4px 0 0">Línea gruesa = media móvil de 3 rondas.</p>' : ''}`;
}
const barRows = (items, max, cls) => items.map(it => `<div class="bar"><span>${it.l}</span><div class="bt"><i class="${cls || ''}" style="width:${max ? Math.max(2, Math.round(100 * Math.abs(it.v) / max)) : 0}%;${it.color ? 'background:' + it.color : ''}"></i></div><b>${it.t}</b></div>`).join('');
function viewStats() {
  const p = activeP(); if (!p) return empty('Crea primero un jugador.');
  const s = ser(p.id), A = Lib.analyze(s.rs, { last: U.stN || 0 });
  const seg = `<div class="seg" style="margin:10px 0 0">${[[0, 'Todas'], [10, 'Últimas 10'], [5, 'Últimas 5']].map(([v, l]) => `<button class="${(U.stN || 0) === v ? 'on' : ''}" data-a="stN" data-id="${v}">${l}</button>`).join('')}</div>`;
  if (!A.n) return `<div class="board"><div class="label">${esc(p.name)}</div><div class="hi" style="font-size:30px">Análisis</div><div class="sub">Estadísticas de cada jugador a partir de sus tarjetas.</div></div>${empty('Guarda al menos una tarjeta para ver el análisis.')}`;
  const R = A.rel, nh = A.nh || 1, pc = x => Math.round(100 * x / nh);
  const tiles = [['Rondas', A.n], ['Golpes (18)', fmtN(A.avgGross18)], ['Vs par (18)', fmtV(A.avgVs18)], ['Stableford (18)', fmtN(A.avgSf18, 0)], ['Putts (18)', fmtN(A.avgPutts18)],
    ['Mejor ronda', A.best ? fmtV(A.best.vs18) : '–']];
  const fwP = A.fw.n ? Math.round(100 * A.fw.hit / A.fw.n) : null;
  const girN = A.byPar[3].girN + A.byPar[4].girN + A.byPar[5].girN, girH = A.byPar[3].gir + A.byPar[4].gir + A.byPar[5].gir, girP = girN ? Math.round(100 * girH / girN) : null;
  // ---- conclusiones
  const ins = [];
  if (A.trend) ins.push(`Últimas 3 rondas: ${fmtV(A.trend.last)} sobre par (18 hoyos), ${A.trend.delta <= 0 ? 'mejor' : 'peor'} que las anteriores en ${fmtN(Math.abs(A.trend.delta))} golpes.`);
  const pars = [3, 4, 5].filter(q => A.byPar[q].n >= 3).map(q => [q, A.byPar[q].rel / A.byPar[q].n]);
  if (pars.length > 1) { pars.sort((a, b) => b[1] - a[1]); ins.push(`Donde más pierdes: par ${pars[0][0]} (${fmtV(pars[0][1])} por hoyo). Donde mejor: par ${pars[pars.length - 1][0]} (${fmtV(pars[pars.length - 1][1])}).`); }
  if (A.putts.n >= 9) ins.push(`3 putts o más en el ${Math.round(100 * A.putts.p3 / A.putts.n)}% de los hoyos (${fmtN(A.putts.p3 / A.n)} por ronda). Media: ${fmtN(A.putts.sum / A.putts.n, 2)} putts por hoyo.`);
  if (A.putts.onGirN >= 5 && A.putts.offGirN >= 5) ins.push(`Con green en regulación haces ${fmtN(A.putts.onGir / A.putts.onGirN, 2)} putts de media; sin él, ${fmtN(A.putts.offGir / A.putts.offGirN, 2)}.`);
  if (A.fw.n >= 10 && A.fw.left + A.fw.right >= 5) ins.push(`Cuando fallas la calle, ${A.fw.left >= A.fw.right ? 'vas más a la izquierda' : 'vas más a la derecha'} (${Math.round(100 * Math.max(A.fw.left, A.fw.right) / (A.fw.left + A.fw.right))}% de los fallos).`);
  if (A.scr.att >= 8) ins.push(`Salvas el par en el ${Math.round(100 * A.scr.made / A.scr.att)}% de los greens que fallas (${A.scr.made} de ${A.scr.att}).`);
  if (R.dbl) ins.push(`Dobles bogeys o peor: ${fmtN(R.dbl / A.n)} por ronda (${pc(R.dbl)}% de los hoyos).`);
  // ---- distribución de resultados
  const segs = [['Eagle o mejor', R.eagle, '#c9a227'], ['Birdie', R.birdie, '#2f9e6b'], ['Par', R.par, '#7fb89c'], ['Bogey', R.bogey, '#e0b97c'], ['Doble o peor', R.dbl, '#b0583c']];
  const stack = `<div class="stack">${segs.map(([l, v, c]) => v ? `<i style="width:${(100 * v / nh).toFixed(1)}%;background:${c}" title="${l}">${pc(v) >= 7 ? pc(v) + '%' : ''}</i>` : '').join('')}</div><div class="legend">${segs.map(([l, v, c]) => `<span><i style="background:${c}"></i>${l} ${pc(v)}%</span>`).join('')}</div>`;
  // ---- por tipo de hoyo
  const pr = [3, 4, 5].filter(q => A.byPar[q].n).map(q => ({ l: 'Par ' + q, v: A.byPar[q].rel / A.byPar[q].n, t: fmtV(A.byPar[q].rel / A.byPar[q].n) + (A.byPar[q].girN ? ' · GIR ' + Math.round(100 * A.byPar[q].gir / A.byPar[q].girN) + '%' : ''), color: A.byPar[q].rel / A.byPar[q].n > 1 ? '#b0583c' : '#c9a227' }));
  const pmax = Math.max(1, ...pr.map(x => Math.abs(x.v)));
  // ---- putts
  const pt = A.putts, pn = pt.n || 1;
  const putBars = pt.n ? barRows([{ l: '1 o menos', v: pt.p1 / pn, t: Math.round(100 * pt.p1 / pn) + '%' }, { l: '2 putts', v: pt.p2 / pn, t: Math.round(100 * pt.p2 / pn) + '%' }, { l: '3 o más', v: pt.p3 / pn, t: Math.round(100 * pt.p3 / pn) + '%', color: '#b0583c' }], 1) : '<p class="note">Apunta los putts en la tarjeta para ver su análisis.</p>';
  // ---- calles
  const fwBars = A.fw.n ? barRows([{ l: '◀ Izquierda', v: A.fw.left, t: Math.round(100 * A.fw.left / A.fw.n) + '%' }, { l: '● En calle', v: A.fw.hit, t: Math.round(100 * A.fw.hit / A.fw.n) + '%', color: '#2f9e6b' }, { l: 'Derecha ▶', v: A.fw.right, t: Math.round(100 * A.fw.right / A.fw.n) + '%' }], A.fw.n) : '<p class="note">Apunta las calles (izquierda, calle, derecha) para ver su análisis.</p>';
  // ---- campos
  const crs = Object.values(A.courses);
  if (!crs.some(c => c.id === U.stCourse)) U.stCourse = (crs.slice().sort((a, b) => b.rounds - a.rounds)[0] || {}).id;
  const cc = A.courses[U.stCourse];
  const holeGrid = cc ? `<div class="hgrid">${cc.holes.map((h, i) => { const a = h.n ? h.rel / h.n : null, col = a == null ? '#eee' : a <= .25 ? '#bfe3cf' : a <= 1 ? '#f1e0a0' : '#e3a58f'; return `<div style="background:${col}"><small>${i + 1}</small><b>${a == null ? '–' : fmtV(a)}</b><em>par ${h.par}</em></div>`; }).join('')}</div>` : '';
  // ---- palos
  const cl = Object.entries(A.clubs).map(([id, n]) => ({ c: S.clubs.find(x => x.id === id), n })).filter(x => x.c).sort((a, b) => b.n - a.n).slice(0, 8);
  const clubName = c => esc([c.brand, c.model, c.label].filter(Boolean).join(' ') || c.type);
  const clubBars = cl.length ? barRows(cl.map(x => ({ l: clubName(x.c), v: x.n, t: x.n })), cl[0].n) : '<p class="note">Anota los palos usados en cada hoyo para ver cuáles empleas más.</p>';
  const rounds = A.rounds, sf = [{ key: 'sf18', color: '#006747', label: 'Stableford' }];
  return `<div class="board"><div class="label">${esc(p.name)}</div><div class="hi" style="font-size:30px">Análisis</div><div class="sub">${A.n} ${A.n === 1 ? 'tarjeta' : 'tarjetas'} · ${A.nh} hoyos anotados · índice ${s.hi.toFixed(1)}</div>${seg}</div>
   <div class="tiles" style="margin-bottom:14px">${tiles.map(([l, v]) => `<div class="tile"><b>${v}</b><span>${l}</span></div>`).join('')}
    <div class="tile"><b>${fwP != null ? fwP + '%' : '–'}</b><span>Calles</span></div><div class="tile"><b>${girP != null ? girP + '%' : '–'}</b><span>GIR</span></div><div class="tile"><b>${A.scr.att ? Math.round(100 * A.scr.made / A.scr.att) + '%' : '–'}</b><span>Par salvado</span></div></div>
   ${ins.length ? `<div class="card"><h3>Lo que dicen tus tarjetas</h3><ul class="ins">${ins.map(x => `<li>${x}</li>`).join('')}</ul></div>` : ''}
   <div class="card"><h3>Golpes sobre par (18 hoyos)</h3>${trendChart(rounds, [{ key: 'vs18', color: '#006747', label: 'Vs par' }], { zero: true })}</div>
   <div class="card"><h3>Stableford (18 hoyos)</h3>${trendChart(rounds, sf, { dec: 0 })}</div>
   <div class="card"><h3>Putts por ronda (18 hoyos)</h3>${trendChart(rounds, [{ key: 'putts18', color: '#8a6d12', label: 'Putts' }], {})}</div>
   <div class="card"><h3>Calles y greens en regulación</h3>${trendChart(rounds, [{ key: 'fw', color: '#2f9e6b', label: 'Calles %' }, { key: 'gir', color: '#c9a227', label: 'GIR %' }], { dec: 0 })}</div>
   <div class="card"><h3>Diferencial por ronda</h3>${trendChart(rounds, [{ key: 'diff', color: '#04372a', label: 'Diferencial' }], {})}</div>
   <div class="card"><h3>Resultados por hoyo</h3>${stack}</div>
   <div class="card"><h3>Por tipo de hoyo</h3>${pr.length ? barRows(pr, pmax) : ''}<p class="note" style="margin-bottom:0">Media de golpes sobre par por hoyo.</p></div>
   <div class="card"><h3>Putts</h3>${putBars}${pt.n ? `<p class="note" style="margin-bottom:0">${fmtN(pt.sum / pt.n, 2)} putts por hoyo.</p>` : ''}</div>
   <div class="card"><h3>Calles</h3>${fwBars}</div>
   <div class="card"><h3>Por campo</h3>${crs.map(c => `<div class="row" data-a="stCourseSel" data-id="${esc(c.id)}"><div class="main"><b>${esc(c.name)}</b><span>${c.rounds} ${c.rounds === 1 ? 'ronda' : 'rondas'}</span></div><div class="num">${c.vsN ? fmtV(c.vsSum / c.vsN) : '–'}</div></div>`).join('')}
    ${cc ? `<h3 style="margin-top:14px">Hoyo a hoyo · ${esc(cc.name)}</h3>${holeGrid}<p class="note" style="margin-bottom:0">Media de golpes sobre par en cada hoyo; en rojo, los que más te cuestan.</p>` : ''}</div>
   <div class="card"><h3>Palos más usados</h3>${clubBars}</div>`;
}

/* --- Jugadores --- */
function viewPlayers() {
  return `<div class="card"><h3>Jugadores</h3>${S.players.length ? S.players.map(p => { const st = stats(p.id); return `<div class="row" style="cursor:default"><div class="main"><b>${esc(p.name)}${p.id === S.active ? ' ✦' : ''}</b><span>Inicial ${p.hi.toFixed(1)} · Actual ${st.hi.toFixed(1)} · ${st.n} tarjetas${p.lic ? ' · Lic. ' + esc(p.lic) : ''}</span></div>
     <button class="btn ghost sm" data-a="pickPlayer" data-id="${p.id}">Elegir</button><button class="btn ghost sm" data-a="editPlayer" data-id="${p.id}">Editar</button></div>`; }).join('') : empty('No hay jugadores.')}
   <div class="btns"><button class="btn" data-a="newPlayer">+ Añadir jugador</button></div></div>
   <div class="card"><h3>Copia de seguridad</h3><p class="note">Los datos viven en este dispositivo. Descarga una copia para no perderlos o para pasarlos a otro móvil.</p>
    <div class="btns"><button class="btn ghost" data-a="exportData">Descargar copia</button><label class="btn ghost" style="text-align:center;cursor:pointer">Importar<input type="file" accept="application/json" data-f="import" hidden></label></div></div>`;
}

/* --- Bolsa --- */
const clubSort = (a, b) => D.types.indexOf(a.type) - D.types.indexOf(b.type) || ((num(a.loft) == null ? 99 : num(a.loft)) - (num(b.loft) == null ? 99 : num(b.loft)));
const clubTitle = c => (c.type + ' ' + (c.label || '')).trim();
function usage(id) { let n = 0; S.rounds.forEach(r => r.holes.forEach(h => { (h.clubs || []).forEach(x => { if (x === id) n++; }); })); return n; }
function clubCard(c) {
  const sh = [c.shaft, c.flex, c.weight ? c.weight + ' g' : ''].filter(Boolean).join(' · ');
  const pills = [c.loft ? c.loft + '° loft' : '', c.length ? c.length + '″' : '', c.lie ? c.lie + '° lie' : '', c.grip ? 'Grip ' + c.grip : '', c.carry ? c.carry + ' m carry' : ''].filter(Boolean);
  const u = usage(c.id);
  return `<div class="club"><div class="badge">${esc(c.label || c.type[0])}</div><div class="info"><b>${esc(clubTitle(c))}</b><div class="muted">${esc([c.brand, c.model].filter(Boolean).join(' '))}</div>
   ${sh ? `<div class="muted">Varilla: ${esc(sh)}</div>` : ''}<div>${pills.map(x => `<span class="pill">${esc(x)}</span>`).join('')}${u ? `<span class="pill g">${u} usos</span>` : ''}</div>${c.notes ? `<div class="note">${esc(c.notes)}</div>` : ''}
   <div class="btns" style="margin-top:6px"><button class="btn ${c.inBag ? '' : 'ghost'} sm" data-a="toggleBag" data-id="${c.id}">${c.inBag ? 'En la bolsa ✓' : 'Meter en bolsa'}</button><button class="btn ghost sm" data-a="editClub" data-id="${c.id}">Editar</button></div></div></div>`;
}
function viewBag() {
  const inBag = S.clubs.filter(c => c.inBag).sort(clubSort), rest = S.clubs.filter(c => !c.inBag).sort(clubSort);
  return `<div class="board"><div class="label">Mi bolsa</div><div class="hi">${inBag.length}<small>/ 14 palos</small></div>${inBag.length > 14 ? '<div class="sub" style="color:var(--gold2)">⚠ Las reglas permiten un máximo de 14 palos.</div>' : ''}</div>
   <div class="btns" style="margin:0 0 14px"><button class="btn gold" data-a="newIrons">+ Juego de hierros</button><button class="btn" data-a="newWedges">+ Wedges</button><button class="btn ghost" data-a="newClub">+ Palo suelto</button></div>
   <div class="card"><h3>En la bolsa</h3>${inBag.length ? inBag.map(clubCard).join('') : empty('Tu bolsa está vacía. Añade palos y mételos en la bolsa.')}</div>
   <div class="card"><h3>Armario</h3>${rest.length ? rest.map(clubCard).join('') : empty('No tienes más palos en el armario.')}</div>`;
}
const VIEWS = { home: viewHome, play: viewPlay, hcp: viewHcp, stats: viewStats, players: viewPlayers, bag: viewBag };

/* ---------- Modales ---------- */
const dl = (id, arr) => `<datalist id="${id}">${arr.map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;
const lst = (l, n, v, id, ph) => `<label class="f"><span>${l}</span><input name="${n}" list="${id}" value="${esc(v)}" placeholder="${esc(ph || '')}"></label>`;
function modalHtml() {
  const m = U.modal;
  const wrap = (t, body, act) => `<div class="ov"><div class="md"><h3>${t}</h3>${body}<div class="mbtns"><button class="btn ghost" data-a="closeModal">Cancelar</button><button class="btn" data-a="${act}">Guardar</button></div>${m.del ? `<div class="btns">${m.del}</div>` : ''}</div></div>`;
  const lists = dl('dl-b', D.brands) + dl('dl-s', D.shafts) + dl('dl-g', D.grips) + dl('dl-f', D.flexes);
  if (m.type === 'player') {
    const p = m.id ? playerOf(m.id) : { name: '', hi: '', lic: '', hiDate: today() };
    m.del = m.id ? delBtn('delPlayer', m.id, 'Eliminar jugador y sus tarjetas') : '';
    return wrap(m.id ? 'Editar jugador' : 'Nuevo jugador', fld('Nombre', 'name', p.name) + fld('Hándicap inicial (RFEG)', 'hi', p.hi === '' ? '' : String(p.hi).replace('.', ','), 'text', 'inputmode="decimal"') + fld('Fecha de ese hándicap', 'hiDate', p.hiDate || today(), 'date') + fld('Nº de licencia (opcional)', 'lic', p.lic || '') + `<div class="note">Busca tu nombre o licencia en <a href="https://rfegolf.es/aprende-mejora/consulta-handicap" target="_blank" rel="noopener">la consulta de hándicap de la RFEG</a>, copia el resultado y pégalo aquí:</div>
     <label class="f"><textarea name="paste" rows="2" placeholder="Pega aquí el texto del resultado"></textarea></label><button class="btn ghost sm" data-a="parseRfeg">Detectar licencia y hándicap</button><div id="parsed" class="note" style="margin:6px 0 10px"></div>`, 'savePlayer');
  }
  if (m.type === 'holes') {
    const c = C[m.id];
    return wrap('Hoyos de ' + esc(c.name), `<table class="sc"><tr><th>H</th><th>Par</th><th>HCP</th></tr>${c.holes.map((h, i) => `<tr><td>${i + 1}</td><td><input name="par${i}" type="number" value="${h.par}"></td><td><input name="si${i}" type="number" value="${h.si}"></td></tr>`).join('')}</table>
      <p class="note">El HCP (1–${c.nHoles === 9 ? 9 : 18}) es el índice de dificultad de cada hoyo, sin repetir. Está en la tarjeta del campo.</p>`, 'saveHoles');
  }
  if (m.type === 'club') {
    const c = m.id ? S.clubs.find(x => x.id === m.id) : { type: 'Driver', inBag: true };
    m.del = m.id ? delBtn('delClub', m.id, 'Eliminar palo') : '';
    return wrap(m.id ? 'Editar palo' : 'Nuevo palo', lists + sel('Tipo', 'type', D.types, c.type) + fld('Etiqueta (3W, 5, 7…)', 'label', c.label || '') + `<div class="grid2">${lst('Marca', 'brand', c.brand || '', 'dl-b')}${fld('Modelo', 'model', c.model || '')}</div>
     <div class="grid3">${fld('Loft (°)', 'loft', c.loft || '', 'text', 'inputmode="decimal"')}${fld('Longitud (″)', 'length', c.length || '', 'text', 'inputmode="decimal"')}${fld('Lie (°)', 'lie', c.lie || '', 'text', 'inputmode="decimal"')}</div>
     ${lst('Varilla', 'shaft', c.shaft || '', 'dl-s')}<div class="grid2">${lst('Flex', 'flex', c.flex || '', 'dl-f')}${fld('Peso varilla (g)', 'weight', c.weight || '', 'text', 'inputmode="numeric"')}</div>
     <div class="grid2">${lst('Grip', 'grip', c.grip || '', 'dl-g')}${fld('Carry medio (m)', 'carry', c.carry || '', 'text', 'inputmode="numeric"')}</div>
     <label class="f"><span>Notas</span><textarea name="notes" rows="2">${esc(c.notes || '')}</textarea></label>
     <label class="f"><span><input type="checkbox" name="inBag" ${c.inBag ? 'checked' : ''}> En la bolsa</span></label>`, 'saveClub');
  }
  if (m.type === 'irons') {
    return wrap('Juego de hierros', lists + `<div class="grid2">${lst('Marca', 'brand', '', 'dl-b')}${fld('Modelo', 'model', '')}</div>
     <div class="grid2">${sel('Del (el más largo)', 'from', D.ironRange, '4')}${sel('Al (el más corto)', 'to', D.ironRange, 'PW')}</div>
     ${lst('Varilla', 'shaft', '', 'dl-s')}<div class="grid2">${lst('Flex', 'flex', '', 'dl-f')}${lst('Grip', 'grip', '', 'dl-g')}</div>
     <label class="f"><span>Lofts (opcional, del más largo al más corto, separados por coma)</span><input name="lofts" placeholder="21, 24, 27, 31, 35, 39, 43, 47"></label>
     <p class="note">Se crean todos los hierros del rango con la misma marca, modelo y varilla, y entran en la bolsa. Luego puedes editar cualquiera.</p>`, 'saveIrons');
  }
  if (m.type === 'wedges') {
    return wrap('Wedges', lists + `<div class="grid2">${lst('Marca', 'brand', '', 'dl-b')}${fld('Modelo', 'model', '')}</div>
     <label class="f"><span>Lofts (separados por coma)</span><input name="lofts" placeholder="50, 54, 58"></label>${lst('Varilla', 'shaft', '', 'dl-s')}<div class="grid2">${lst('Flex', 'flex', '', 'dl-f')}${lst('Grip', 'grip', '', 'dl-g')}</div>`, 'saveWedges');
  }
  return '';
}
const mv = n => { const e = document.querySelector('.md [name="' + n + '"]'); return e ? (e.type === 'checkbox' ? e.checked : e.value) : ''; };

/* ---------- Acciones ---------- */
function newClubObj(o) { return Object.assign({ id: uid(), type: 'Hierro', label: '', brand: '', model: '', loft: '', length: '', lie: '', shaft: '', flex: '', weight: '', grip: '', carry: '', notes: '', inBag: true }, o); }
function setHole(fn) {
  const r = curRound(), c = curCourse(); if (!r) return;
  const h = r.holes[U.hole]; if (!h.clubs) h.clubs = [];
  fn(h, holeAt(c, U.hole)); save(); render();
}
async function fetchCourseData(item, db, onStep) {
  let geo = null;
  if (db && db.q) { if (onStep) onStep('Localizando el campo…'); geo = await Osm.geocode(db.q); }
  if (geo) {
    const bb = geo.isCourse ? [geo.bb[0] - .002, geo.bb[1] - .003, geo.bb[2] + .002, geo.bb[3] + .003] : [geo.lat - .012, geo.lon - .016, geo.lat + .012, geo.lon + .016];
    item = Object.assign({}, item, { lat: geo.lat, lon: geo.lon, bb, geo: true });
  } else if (!item.bb) item = Object.assign({}, item, { bb: [item.lat - 0.02, item.lon - 0.026, item.lat + 0.02, item.lon + 0.026] });
  let parsed = Osm.parse(await Osm.fetchFeatures(item.bb));
  if (!parsed.groups.length) {   // reintento con un área mayor
    if (onStep) onStep('Ampliando la búsqueda de hoyos…');
    const w = 0.01; parsed = Osm.parse(await Osm.fetchFeatures([item.lat - w, item.lon - w * 1.3, item.lat + w, item.lon + w * 1.3]));
  }
  return { item, parsed };
}
async function loadCourse(item) {
  const db = CourseDB.match(item);
  if (db) item = Object.assign({}, item, { id: db.id, name: item.name || db.name });
  if (C[item.id] && (!C[item.id].noGeo || C[item.id].geo)) { openSetup(item.id); return; }   // ya guardado con mapa: abrir al instante
  U.loading = 'Descargando el campo…'; U.msg = ''; render();
  try {
    const r = await fetchCourseData(item, db, t => { U.loading = t; render(); });
    U.loading = null;
    if (!r.parsed.groups.length && C[item.id]) { Object.assign(C[item.id], { lat: r.item.lat, lon: r.item.lon, geo: !!r.item.geo }); saveC(); openSetup(item.id); return; }
    if (r.parsed.groups.length > 1) { U.groupPick = { item: r.item, parsed: r.parsed, db }; render(); return; }
    finishLoad(r.item, r.parsed, r.parsed.groups[0], db);
  } catch (e) {
    U.loading = null;
    if (C[item.id]) { openSetup(item.id); return; }
    if (db) { finishLoad(item, { groups: [], feats: [] }, null, db); U.msg = 'No hay conexión con OpenStreetMap: se abre el campo solo con sus datos (sin mapa por ahora).'; render(); return; }
    U.msg = e.message; render();
  }
}
// precarga silenciosa de los campos habituales (una vez, con conexión, uno tras otro)
let prefetching = false;
async function prefetchDb() {
  if (prefetching || !navigator.onLine) return; prefetching = true;
  for (const db of COURSE_DB) {
    if (C[db.id] && !C[db.id].noGeo) continue;
    if (C[db.id] && Date.now() - (C[db.id].pf || 0) < 864e5) continue;   // no insistir más de una vez al día
    try {
      const r = await fetchCourseData({ id: db.id, name: db.name, lat: db.lat, lon: db.lon }, db);
      const g = r.parsed.groups; if (!g.length) { if (C[db.id]) { Object.assign(C[db.id], { lat: r.item.lat, lon: r.item.lon, geo: !!r.item.geo, pf: Date.now() }); saveC(); } continue; }
      const c = Osm.build(r.item, g[0], r.parsed.feats);
      if (C[db.id] && C[db.id].tees) c.tees = C[db.id].tees;
      if (r.item.geo) c.geo = true; CourseDB.apply(c, db); normSi9(c); c.pf = Date.now(); C[db.id] = c; saveC();
      if (!U.su && !U.round && !U.loading && U.tab === 'play') render();
    } catch (e) {}
    await new Promise(r => setTimeout(r, 1500));
  }
  prefetching = false;
}
function finishLoad(item, parsed, group, db) {
  let c;
  if (group) c = Osm.build(item, group, parsed.feats);
  else c = { id: item.id, name: item.name, lat: item.lat, lon: item.lon, nHoles: 18, holes: Osm.blankHoles(18), tees: {}, noGeo: true, geo: !!item.geo, siMissing: false, parMissing: false, fetched: Date.now() };
  if (C[item.id] && C[item.id].tees) c.tees = C[item.id].tees;
  if (item.geo) c.geo = true;
  if (db) CourseDB.apply(c, db);
  normSi9(c);
  C[item.id] = c; saveC(); U.groupPick = null; openSetup(item.id);
}
function openSetup(cid) {
  const c = C[cid];
  U.su = { cid, tee: S.lastTee || 'yellow', date: today(), range: 'all', pid: (activeP() || {}).id, mode: U.mode };
  U.results = null; U.msg = ''; render(); window.scrollTo(0, 0);
}
const A = {
  tab(id) { U.tab = id; U.msg = ''; render(); window.scrollTo(0, 0); },
  goPlay(id) { U.mode = id; U.tab = 'play'; U.round = null; U.su = null; render(); window.scrollTo(0, 0); },
  setPlayMode(id) { U.mode = id; render(); },
  firstPlayer() {
    const n = $('[name=name]').value.trim(), h = num($('[name=hi]').value);
    if (!n || h == null) { U.msg = 'Indica tu nombre y tu hándicap.'; render(); return; }
    const p = { id: uid(), name: n, hi: Math.min(54, h), hiDate: today(), lic: '' };
    S.players.push(p); S.active = p.id; U.msg = ''; save(); render();
  },
  newPlayer() { U.modal = { type: 'player' }; render(); },
  editPlayer(id) { U.modal = { type: 'player', id }; render(); },
  savePlayer() {
    const n = mv('name').trim(), h = num(mv('hi')); if (!n || h == null) return;
    if (U.modal.id) Object.assign(playerOf(U.modal.id), { name: n, hi: Math.min(54, h), hiDate: mv('hiDate'), lic: mv('lic') });
    else { const p = { id: uid(), name: n, hi: Math.min(54, h), hiDate: mv('hiDate'), lic: mv('lic') }; S.players.push(p); if (!S.active) S.active = p.id; }
    U.modal = null; save(); render();
  },
  delPlayer(id) { S.players = S.players.filter(p => p.id !== id); S.rounds = S.rounds.filter(r => r.playerId !== id); if (S.active === id) S.active = S.players[0] ? S.players[0].id : null; U.modal = null; U.round = null; save(); render(); },
  pickPlayer(id) { S.active = id; U.round = null; save(); render(); },
  closeModal() { U.modal = null; render(); },
  parseRfeg() {
    const t = mv('paste'), out = [], set = (n, v) => { const e = document.querySelector('.md [name="' + n + '"]'); if (e) e.value = v; };
    const h = /h[aá]ndicap[^0-9+\-]{0,30}([+\-]?\d{1,2}[.,]\d)/i.exec(t);
    if (h) { let n = parseFloat(h[1].replace(',', '.')); if (h[1][0] === '+') n = -Math.abs(n); set('hi', String(n).replace('.', ',')); out.push('hándicap ' + String(n).replace('.', ',')); }
    const l = /licencia[^A-Za-z0-9]{0,12}([A-Za-z0-9]{4,14})/i.exec(t);
    if (l) { set('lic', l[1]); out.push('licencia ' + l[1]); }
    const e = $('#parsed'); if (e) e.textContent = out.length ? 'Detectado: ' + out.join(' · ') + '. Revísalo antes de guardar.' : 'No reconozco hándicap ni licencia en ese texto. Escríbelos a mano.';
  },
  /* selector de campo */
  async findNearby() {
    U.loading = 'Buscando tu ubicación…'; U.msg = ''; render();
    try {
      const pos = await getPos(); U.loading = 'Buscando campos en 25 km…'; render();
      const osm = (await Osm.nearby(pos[0], pos[1], 25000)).filter(x => !CourseDB.match(x));
      const dbs = COURSE_DB.map(d => ({ id: d.id, name: d.name, sub: 'CR/slope precargados', lat: d.lat, lon: d.lon, bb: null, dist: Math.round(hav(pos, [d.lat, d.lon])) })).filter(x => x.dist <= 25000);
      U.results = dbs.concat(osm).sort((a, b) => a.dist - b.dist); U.resultsTitle = 'Campos cerca de ti';
    } catch (e) { U.msg = e.message; }
    U.loading = null; render();
  },
  async doSearch() {
    const q = ($('#q') ? $('#q').value : U.q).trim(); U.q = q; if (!q) return;
    U.loading = 'Buscando…'; U.msg = ''; render();
    const dbs = CourseDB.search(q).map(d => ({ id: d.id, name: d.name, sub: 'CR/slope precargados', lat: d.lat, lon: d.lon, bb: null }));
    U.results = dbs; U.resultsTitle = 'Resultados';
    try { U.results = dbs.concat((await Osm.search(q)).filter(x => !CourseDB.match(x))); } catch (e) { U.msg = e.message; }
    U.loading = null; render();
  },
  pickCourse(id) {
    if (C[id]) { openSetup(id); return; }
    const item = (U.results || []).find(x => x.id === id); if (item) loadCourse(item);
  },
  chooseGroup(i) { const g = U.groupPick; finishLoad(g.item, g.parsed, g.parsed.groups[+i], g.db); },
  pickDb(id) { const d = COURSE_DB.find(x => x.id === id); if (d) loadCourse({ id: d.id, name: d.name, lat: d.lat, lon: d.lon, bb: null }); },
  cancelSetup() { U.su = null; U.groupPick = null; render(); },
  setTee(id) { U.su.tee = id; render(); },
  setRange(id) { U.su.range = id; render(); },
  setN(id, ev) {
    const c = C[U.su.cid], n = +id; if (n === c.nHoles) return;
    c.nHoles = n; c.holes = c.holes.slice(0, n);
    while (c.holes.length < n) c.holes.push(Osm.blankHoles(n)[c.holes.length]);
    if (n === 9) U.su.range = 'all'; saveC(); render();
  },
  editHoles() { U.modal = { type: 'holes', id: U.su.cid }; render(); },
  saveHoles() {
    const c = C[U.modal.id];
    c.holes.forEach((h, i) => { h.par = Math.max(3, Math.min(6, parseInt(mv('par' + i)) || 4)); h.si = parseInt(mv('si' + i)) || (i + 1); });
    c.siMissing = false; c.parMissing = false; U.modal = null; saveC(); render();
  },
  startRound() {
    const su = U.su, c = C[su.cid]; if (!c || !su.pid) return;
    const rs = setupRating(su, c);
    const range = setupRange(su, c);
    const hi = hiAt(su.pid, su.date);
    const r = { id: uid(), playerId: su.pid, courseId: c.id, tee: su.tee, date: su.date, range, done: false, hiPlay: hi,
      holes: Array.from({ length: range[1] }, () => ({ s: null, p: null, f: null, g: null, clubs: [] })) };
    S.rounds.push(r); S.lastTee = su.tee; c.lastPlayed = su.date; save(); saveC();
    U.round = r.id; U.su = null; U.msg = ''; U.hole = range[0]; U.view = su.mode === 'past' ? 'card' : 'hole'; U.target = null; U.manual = null;
    if (su.mode !== 'past') gpsStart();
    render(); window.scrollTo(0, 0);
  },
  openRound(id) {
    const r = S.rounds.find(x => x.id === id); if (!r || !C[r.courseId]) { U.msg = 'El campo de esta tarjeta ya no está guardado.'; render(); return; }
    U.round = id; U.tab = 'play'; U.view = r.done ? 'card' : 'hole'; U.su = null; U.msg = '';
    const i = r.holes.findIndex((h, j) => j >= r.range[0] && j < r.range[1] && h.s == null);
    U.hole = i < 0 ? r.range[0] : i;
    if (!r.done) gpsStart();
    render(); window.scrollTo(0, 0);
  },
  closeRound() { U.round = null; gpsStop(); render(); },
  setView(id) { U.view = id; render(); window.scrollTo(0, 0); },
  gh(id) { U.hole = +id; U.target = null; render(); },
  prevHole() { const r = curRound(); U.hole = Math.max(r.range[0], U.hole - 1); U.target = null; render(); window.scrollTo(0, 0); },
  nextHole() { const r = curRound(); if (U.hole >= r.range[1] - 1) U.view = 'card'; else U.hole++; U.target = null; render(); window.scrollTo(0, 0); },
  inc(k) { setHole((h, hc) => { if (h[k] == null) h[k] = k === 's' ? hc.par : 2; else h[k] = Math.min(k === 's' ? 20 : 10, h[k] + 1); if (k === 'p' && h.s != null && h.p > h.s) h.s = h.p; }); },
  dec(k) { setHole(h => { if (h[k] == null) return; h[k]--; if (h[k] < (k === 's' ? 1 : 0)) h[k] = null; }); },
  fw(id) { setHole(h => { h.f = h.f === id ? null : id; }); },
  girTog(id) { setHole(h => { h.g = id === 'auto' ? null : id === '1'; }); },
  useClub(id) { setHole(h => { h.clubs.push(id); }); },
  undoClub() { setHole(h => { h.clubs.pop(); }); },
  toggleBase() { toggleBase(); },
  toggleWhole() { toggleWhole(); },
  stN(id) { U.stN = +id; render(); },
  stCourseSel(id) { U.stCourse = id; render(); },
  async locate() {
    const c = curCourse(); if (!c) return;
    const db = CourseDB.match({ id: c.id, name: c.name, lat: c.lat, lon: c.lon });
    setMapStatus('Localizando el campo…');
    const g = await Osm.geocode((db && db.q) || [c.name + ' golf', c.name]);
    if (!g) { setMapStatus('No he podido localizar el campo (¿sin conexión?). Mueve el mapa con el dedo hasta el campo.'); return; }
    c.lat = g.lat; c.lon = g.lon; c.geo = true; saveC(); setMapStatus(''); ESQ.whole = false; esqFit(false);
  },
  imgPick() { const f = $('#himg'); if (f) f.click(); },
  imgShow() { const v = $('#himgv'); if (v) v.style.display = v.style.display === 'none' ? 'block' : 'none'; },
  delImg() { const k = imgKey(); if (k) IMG.del(k).then(() => { U.confirm = null; render(); }); },
  markMode(id) { U.mark = id || null; render(); },
  markHere(id) { const p = curPos(); if (!p) { U.msg = 'Aún no tengo tu posición: espera al GPS o toca el mapa para colocarte.'; render(); return; } setPoint(id, p); },
  saveRound() { const r = curRound(); if (!r) return; r.done = true; save(); U.round = null; gpsStop(); U.tab = 'hcp'; render(); window.scrollTo(0, 0); },
  delRound(id) { S.rounds = S.rounds.filter(r => r.id !== id); U.round = null; gpsStop(); save(); render(); },
  /* bolsa */
  newClub() { U.modal = { type: 'club' }; render(); },
  newIrons() { U.modal = { type: 'irons' }; render(); },
  newWedges() { U.modal = { type: 'wedges' }; render(); },
  editClub(id) { U.modal = { type: 'club', id }; render(); },
  saveClub() {
    const o = { type: mv('type'), label: mv('label').trim(), brand: mv('brand').trim(), model: mv('model').trim(), loft: mv('loft'), length: mv('length'), lie: mv('lie'), shaft: mv('shaft').trim(), flex: mv('flex').trim(), weight: mv('weight'), grip: mv('grip').trim(), carry: mv('carry'), notes: mv('notes').trim(), inBag: mv('inBag') };
    if (U.modal.id) Object.assign(S.clubs.find(c => c.id === U.modal.id), o); else S.clubs.push(newClubObj(o));
    U.modal = null; save(); render();
  },
  saveIrons() {
    const rng = D.ironRange, a = rng.indexOf(mv('from')), b = rng.indexOf(mv('to'));
    if (a < 0 || b < a) { U.msg = 'El rango de hierros no es válido (del más largo al más corto).'; U.modal = null; render(); return; }
    const lofts = mv('lofts').split(',').map(s => s.trim());
    const base = { brand: mv('brand').trim(), model: mv('model').trim(), shaft: mv('shaft').trim(), flex: mv('flex').trim(), grip: mv('grip').trim() };
    rng.slice(a, b + 1).forEach((l, i) => S.clubs.push(newClubObj(Object.assign({ type: 'Hierro', label: l, loft: lofts[i] || '' }, base))));
    U.modal = null; save(); render();
  },
  saveWedges() {
    const lofts = mv('lofts').split(',').map(s => s.trim()).filter(Boolean);
    const base = { brand: mv('brand').trim(), model: mv('model').trim(), shaft: mv('shaft').trim(), flex: mv('flex').trim(), grip: mv('grip').trim() };
    lofts.forEach(l => S.clubs.push(newClubObj(Object.assign({ type: 'Wedge', label: l + '°', loft: l }, base))));
    U.modal = null; save(); render();
  },
  delClub(id) { S.clubs = S.clubs.filter(c => c.id !== id); U.modal = null; save(); render(); },
  toggleBag(id) { const c = S.clubs.find(x => x.id === id); c.inBag = !c.inBag; save(); render(); },
  exportData() {
    const blob = new Blob([JSON.stringify({ state: S, courses: C }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'magnolia-links-' + today() + '.json'; document.body.appendChild(a); a.click(); a.remove();
  }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, id = b.dataset.id, prev = U.confirm;
  if (b.tagName === 'A') e.preventDefault();
  U.confirm = null;
  if (/^del/.test(a) && prev !== a + id) { U.confirm = a + id; render(); return; }
  if (A[a]) A[a](id);
});
document.addEventListener('change', e => {
  if (e.target.id === 'himg') {
    const f = e.target.files && e.target.files[0], k = imgKey(); if (!f || !k) return;
    shrinkImage(f).then(b => IMG.put(k, b)).then(() => { render(); const v = $('#himgv'); setTimeout(() => { if ($('#himgv')) $('#himgv').style.display = 'block'; }, 150); })
      .catch(() => { U.msg = 'No se pudo guardar la imagen.'; render(); });
    return;
  }
  const t = e.target, f = t.dataset && t.dataset.f; if (!f) return;
  if (f === 'lang') { I18N.set(t.value); render(); }
  else if (f === 'active') { S.active = t.value; U.round = null; save(); render(); }
  else if (f === 'q') U.q = t.value;
  else if (f === 'su') { U.su[t.dataset.k] = t.value; render(); }
  else if (f === 'rate') {
    const su = U.su, c = C[su.cid], rs = setupRating(su, c), v = num(t.value);
    rs[t.dataset.k] = v; saveC(); const e2 = $('#phl'); if (e2) e2.textContent = phText(su, c);
  } else if (f === 'cell') {
    const r = curRound(); if (!r) return;
    const h = r.holes[+t.dataset.i], k = t.dataset.k; let v = t.value;
    if (k === 's' || k === 'p') { v = v === '' ? null : Math.max(k === 's' ? 1 : 0, parseInt(v)); if (v != null && isNaN(v)) v = null; }
    else if (k === 'f') v = v || null; else v = v === '' ? null : v === '1';
    h[k] = v; save();
    const c = C[r.courseId], k2 = calcRound(r, c, r.hiPlay != null ? r.hiPlay : hiAt(r.playerId, r.date, r.id)); $('#sum').innerHTML = summaryHtml(k2);
  } else if (f === 'import') {
    const file = t.files[0]; if (!file) return;
    file.text().then(txt => {
      const d = JSON.parse(txt);
      if (d.state && Array.isArray(d.state.players)) { S = d.state; C = d.courses || {}; save(); saveC(); U.msg = 'Copia importada.'; render(); }
      else { U.msg = 'El archivo no parece una copia de Magnolia Links.'; render(); }
    }).catch(() => { U.msg = 'No se pudo leer el archivo.'; render(); });
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'q') A.doSearch(); });

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
window.__ML = { S: () => S, C: () => C, U, GPS, A, render };   // útil para pruebas
render();
setTimeout(prefetchDb, 3000);
})();
