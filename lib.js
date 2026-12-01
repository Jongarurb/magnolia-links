/* Magnolia Links · lógica pura (geometría y hándicap WHS). Sin DOM, testable en Node. */
(function (root) {
'use strict';
const R = 6371000, rad = x => x * Math.PI / 180;
const r1 = x => Math.round(x * 10) / 10;

/* ---------- Geometría (puntos = [lat, lon]) ---------- */
function hav(a, b) {
  const dl = rad(b[0] - a[0]), dn = rad(b[1] - a[1]);
  const x = Math.sin(dl / 2) ** 2 + Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(dn / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
// proyección local (metros) alrededor de un origen: x = este, y = norte
function projector(o) {
  const k = Math.cos(rad(o[0]));
  return p => [(p[1] - o[1]) * Math.PI / 180 * R * k, (p[0] - o[0]) * Math.PI / 180 * R];
}
function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], l2 = dx * dx + dy * dy;
  let t = l2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}
function centroid(poly) {
  let la = 0, lo = 0;
  poly.forEach(p => { la += p[0]; lo += p[1]; });
  return [la / poly.length, lo / poly.length];
}
function distToPolyline(p, line) {
  if (!line || !line.length) return Infinity;
  const P = projector(p), L = line.map(P);
  if (L.length === 1) return Math.hypot(L[0][0], L[0][1]);
  let m = Infinity;
  for (let i = 0; i < L.length - 1; i++) m = Math.min(m, segDist([0, 0], L[i], L[i + 1]));
  return m;
}
function pathLength(line) {
  let s = 0;
  for (let i = 0; i < line.length - 1; i++) s += hav(line[i], line[i + 1]);
  return s;
}
function pointInPoly(pt, poly) {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [yi, xi] = poly[i], [yj, xj] = poly[j];
    if ((yi > pt[0]) !== (yj > pt[0]) && pt[1] < (xj - xi) * (pt[0] - yi) / (yj - yi) + xi) ins = !ins;
  }
  return ins;
}
// distancia (m) desde "me" hasta el borde más cercano y más lejano de un polígono (bunker, agua)
function nearFar(me, poly) {
  const P = projector(me), L = poly.map(P);
  let near = Infinity, far = 0;
  for (let i = 0; i < L.length; i++) {
    far = Math.max(far, Math.hypot(L[i][0], L[i][1]));
    const j = (i + 1) % L.length;
    near = Math.min(near, segDist([0, 0], L[i], L[j]));
  }
  if (pointInPoly(me, poly)) near = 0;
  return [Math.round(near), Math.round(far)];
}
// frente / centro / fondo del green medidos a lo largo de la línea jugador→centro
function greenDist(me, green) {
  const c = green.c, d = hav(me, c);
  const half = 12;
  if (!green.poly || green.poly.length < 3 || d < 1) {
    return { f: Math.max(0, Math.round(d - half)), c: Math.round(d), b: Math.round(d + half) };
  }
  const P = projector(me), C = P(c), n = Math.hypot(C[0], C[1]);
  const u = [C[0] / n, C[1] / n];
  let mn = 0, mx = 0;
  green.poly.map(P).forEach(v => {
    const t = (v[0] - C[0]) * u[0] + (v[1] - C[1]) * u[1];
    mn = Math.min(mn, t); mx = Math.max(mx, t);
  });
  return { f: Math.max(0, Math.round(n + mn)), c: Math.round(n), b: Math.round(n + mx) };
}

/* ---------- Hándicap (World Handicap System) ---------- */
function whs(n) {
  if (n < 3) return null;
  const t = { 3: [1, -2], 4: [1, -1], 5: [1, 0], 6: [2, -1], 7: [2, 0], 8: [2, 0], 9: [3, 0], 10: [3, 0], 11: [3, 0],
    12: [4, 0], 13: [4, 0], 14: [4, 0], 15: [5, 0], 16: [5, 0], 17: [6, 0], 18: [6, 0], 19: [7, 0], 20: [8, 0] };
  return t[Math.min(n, 20)];
}
function bestIdx(diffs) {
  const w = whs(diffs.length);
  if (!w) return [];
  return diffs.map((d, i) => [d, i]).sort((a, b) => a[0] - b[0]).slice(0, w[0]).map(x => x[1]);
}
function indexFrom(diffs) {
  const w = whs(diffs.length);
  if (!w) return null;
  const idx = bestIdx(diffs);
  const avg = idx.reduce((a, i) => a + diffs[i], 0) / idx.length;
  return Math.min(54, r1(avg + w[1]));
}
const girOf = (h, par) => h.g != null ? h.g : (h.s != null && h.p != null ? (h.s - h.p) <= par - 2 : null);

// hoyo del campo para la posición i de la ronda (en campos de 9 hoyos jugados dos veces, i = 0..17)
const holeAt = (course, i) => course.holes[i % course.nHoles];
// rating (CR/slope) aplicable a una ronda según el recorrido jugado.
// Campo de 18: t = 18 hoyos, t.f / t.b = primeros / últimos 9.  Campo de 9: t = 18 hoyos (2 vueltas), t.f = 9 hoyos.
function ratingFor(course, r) {
  const t = course.tees && course.tees[r.tee];
  if (!t) return null;
  const n = r.range[1] - r.range[0];
  let x = null;
  if (n === 18) x = t;
  else if (n === 9 && course.nHoles === 18) x = r.range[0] === 0 ? t.f : t.b;
  else if (n === 9 && course.nHoles === 9) x = t.f;
  if ((!x || !x.cr || !x.slope) && n === 9 && t.cr && t.slope) x = { cr: +t.cr / 2, slope: +t.slope, derived: true };  // sólo hay dato de 18 hoyos: CR/2, mismo slope
  if (!x || !x.cr || !x.slope) return null;
  return { cr: +x.cr, slope: +x.slope, derived: !!x.derived };
}
// hándicap de campo = índice × slope/113 + (CR − par). En 9 hoyos se usa la mitad del índice.
function courseHcp(hi, rating, par, n) {
  return Math.round((n === 18 ? hi : hi / 2) * rating.slope / 113 + (rating.cr - par));
}
// normaliza el CR/slope escrito: en 9 hoyos un CR > 50 es de 18 hoyos (se divide entre 2); un CR muy lejos del par se descarta
function resolveRating(rating, par, n) {
  let est = !!(rating && rating.derived), fixed = false;
  if (rating && n === 9 && rating.cr > 50) { rating = { cr: rating.cr / 2, slope: rating.slope }; est = true; fixed = true; }
  if (rating && Math.abs(rating.cr - par) > 8) rating = null;
  return { rating, est, fixed };
}
function calcRound(r, course, hi) {
  if (!course) return null;
  const [a, b] = r.range, n = b - a;
  const idxs = []; for (let i = a; i < b; i++) idxs.push(i);
  const par = idxs.reduce((s, i) => s + (holeAt(course, i) ? holeAt(course, i).par : 4), 0);
  // sin CR/slope se estima con CR = par y slope 113: el hándicap de juego es el índice redondeado
  const rr = resolveRating(ratingFor(course, r), par, n); let rating = rr.rating, est = rr.est;
  if (!rating) { rating = { cr: par, slope: 113 }; est = true; }
  const ch = courseHcp(hi, rating, par, n);
  // índice de dificultad efectivo; en 9 hoyos jugados dos veces: 1.ª vuelta impares, 2.ª pares
  const siEff = i => { const si = holeAt(course, i).si; return course.nHoles === 9 && n === 18 ? (i < 9 ? 2 * si - 1 : 2 * si) : si; };
  const sis = idxs.map(siEff).sort((x, y) => x - y);
  const k = { rating, est, ch, par, n: 0, gross: 0, ags: 0, sf: 0, putts: 0, pn: 0, fh: 0, fn: 0, gh: 0, gn: 0, parPlayed: 0, out: 0, inn: 0, total: n };
  idxs.forEach(i => {
    const hc = holeAt(course, i), h = r.holes[i] || {};
    const rank = sis.indexOf(siEff(i)) + 1;
    const rc = ch == null || ch <= 0 ? 0 : Math.floor(ch / n) + ((ch % n) >= rank ? 1 : 0);
    if (h.s != null) {
      k.n++; k.gross += h.s; k.parPlayed += hc.par;
      k.ags += Math.min(h.s, hc.par + 2 + rc);
      k.sf += Math.max(0, 2 + hc.par - (h.s - rc));
      if (i < 9) k.out += h.s; else k.inn += h.s;
    }
    if (h.p != null) { k.putts += h.p; k.pn++; }
    if (hc.par > 3 && h.f) { k.fn++; if (h.f === 'hit') k.fh++; }
    const g = girOf(h, hc.par);
    if (g != null) { k.gn++; if (g) k.gh++; }
  });
  k.complete = k.n === n;
  k.vs = k.gross - k.parPlayed;
  k.diff = null;
  if (k.complete) {
    const d = r1(113 / rating.slope * (k.ags - rating.cr));
    // 9 hoyos: se suma el diferencial esperado de los otros 9 (WHS)
    k.diff = n === 18 ? d : r1(d + 0.52 * hi + 1.2);
  }
  return k;
}
// evolución del índice: tarjetas completas en orden cronológico
function series(player, rounds, getCourse, filter) {
  let hi = player.hi;
  const rs = rounds.filter(r => r.playerId === player.id && r.done && (!filter || filter(r)))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const diffs = [], out = [];
  for (const r of rs) {
    const c = getCourse(r.courseId); if (!c) continue;
    const k = calcRound(r, c, hi); if (!k) continue;
    const before = hi;
    if (k.diff != null) {
      diffs.push(k.diff);
      const idx = indexFrom(diffs.slice(-20));
      if (idx != null) hi = idx;
    }
    out.push({ r, k, c, before, after: hi, dpos: k.diff != null ? diffs.length - 1 : null });
  }
  return { rs: out, hi, diffs: diffs.slice(-20), all: diffs };
}

const api = { holeAt, r1, hav, projector, centroid, distToPolyline, pathLength, pointInPoly, nearFar, greenDist,
  whs, bestIdx, indexFrom, girOf, ratingFor, resolveRating, courseHcp, calcRound, series };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Lib = api;
})(typeof window !== 'undefined' ? window : globalThis);
