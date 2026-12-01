/* Magnolia Links · acceso a OpenStreetMap (Overpass + Nominatim) y conversión a campo */
(function (root) {
'use strict';
const Lib = (typeof require !== 'undefined' && typeof module !== 'undefined') ? require('./lib.js') : root.Lib;
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];

async function overpass(query, ms) {
  // se lanzan los espejos a la vez y gana el primero que responde bien
  const ctl = OVERPASS.map(() => new AbortController());
  const timers = ctl.map(c => setTimeout(() => c.abort(), ms || 20000));
  try {
    return await Promise.any(OVERPASS.map((url, i) => fetch(url, { method: 'POST', signal: ctl[i].signal, body: 'data=' + encodeURIComponent(query), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })
      .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })));
  } catch (e) {
    throw new Error('No se pudo contactar con OpenStreetMap');
  } finally { timers.forEach(clearTimeout); ctl.forEach(c => { try { c.abort(); } catch (e) {} }); }
}
const bbOf = e => e.bounds ? [e.bounds.minlat, e.bounds.minlon, e.bounds.maxlat, e.bounds.maxlon] : null;
function toItem(e, from) {
  const c = e.center || (e.lat ? { lat: e.lat, lon: e.lon } : null);
  if (!c || !e.tags) return null;
  const bb = bbOf(e) || [c.lat - 0.012, c.lon - 0.015, c.lat + 0.012, c.lon + 0.015];
  const item = { id: e.type + '/' + e.id, name: e.tags.name || 'Campo sin nombre', lat: c.lat, lon: c.lon, bb };
  if (from) item.dist = Math.round(Lib.hav(from, [c.lat, c.lon]));
  return item;
}
async function nearby(lat, lon, radius) {
  const q = `[out:json][timeout:25];(way["leisure"="golf_course"](around:${radius},${lat},${lon});relation["leisure"="golf_course"](around:${radius},${lat},${lon}););out tags bb center;`;
  const j = await overpass(q);
  return j.elements.map(e => toItem(e, [lat, lon])).filter(Boolean).sort((a, b) => a.dist - b.dist);
}
async function search(text) {
  const url = 'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=12&q=' + encodeURIComponent(text + ' golf');
  const res = await fetch(url, { headers: { 'Accept-Language': 'es' } });
  if (!res.ok) throw new Error('Búsqueda no disponible (HTTP ' + res.status + ')');
  const arr = await res.json();
  return arr.filter(x => x.osm_type && (x.type === 'golf_course' || /golf/i.test(x.display_name))).map(x => {
    const bb = x.boundingbox ? [+x.boundingbox[0], +x.boundingbox[2], +x.boundingbox[1], +x.boundingbox[3]] : [+x.lat - 0.012, +x.lon - 0.015, +x.lat + 0.012, +x.lon + 0.015];
    return { id: x.osm_type + '/' + x.osm_id, name: (x.name || x.display_name.split(',')[0]), sub: x.display_name.split(',').slice(1, 3).join(',').trim(), lat: +x.lat, lon: +x.lon, bb };
  });
}
async function fetchFeatures(bb) {
  const p = 0.0008, b = `${bb[0] - p},${bb[1] - p},${bb[2] + p},${bb[3] + p}`;
  const q = `[out:json][timeout:60];(way["golf"="hole"](${b});way["golf"~"^(green|tee|bunker|water_hazard|lateral_water_hazard|fairway)$"](${b}););out geom tags;`;
  return (await overpass(q)).elements;
}

/* ---------- Conversión ---------- */
const rd = p => [Math.round(p.lat * 1e6) / 1e6, Math.round(p.lon * 1e6) / 1e6];
const geom = w => w.geometry.map(rd);
// Agrupa los hoyos por recorrido (campos de 27/36 hoyos). Devuelve {groups:[{name,holes:[way...]}], feats}
function parse(els) {
  const ways = els.filter(e => e.type === 'way' && e.geometry && e.geometry.length > 1 && e.tags);
  const holes = ways.filter(w => w.tags.golf === 'hole');
  const feats = ways.filter(w => w.tags.golf !== 'hole');
  const map = new Map();
  holes.forEach(w => {
    const name = w.tags['golf:course:name'] || w.tags['golf:course'] || '';
    if (!map.has(name)) map.set(name, []);
    map.get(name).push(w);
  });
  const groups = [...map.entries()].map(([name, ws]) => ({ name, holes: ws }));
  return { groups, feats };
}
// Construye el campo a partir de un grupo de hoyos
function build(meta, group, feats) {
  const seen = new Set(), hs = [];
  group.holes.slice().sort((a, b) => (parseInt(a.tags.ref) || 99) - (parseInt(b.tags.ref) || 99)).forEach(w => {
    const ref = parseInt(w.tags.ref);
    if (ref && seen.has(ref)) return;
    if (ref) seen.add(ref);
    hs.push(w);
  });
  const holes = hs.map((w, i) => {
    const line = geom(w), par = parseInt(w.tags.par), si = parseInt(w.tags.handicap);
    return { n: i + 1, par: par >= 3 && par <= 6 ? par : 4, si: si >= 1 && si <= 18 ? si : null, parKnown: par >= 3 && par <= 6,
      len: Math.round(Lib.pathLength(line)), line, green: { c: line[line.length - 1], poly: null }, hz: [], fw: [], teePts: {} };
  });
  const nearestHole = (pt, max) => {
    let best = null, bd = max;
    holes.forEach(h => { const d = Lib.distToPolyline(pt, h.line); if (d < bd) { bd = d; best = h; } });
    return best;
  };
  feats.forEach(w => {
    const kind = w.tags.golf, poly = geom(w), c = Lib.centroid(poly);
    if (kind === 'green') {
      let best = null, bd = 80;
      holes.forEach(h => { const d = Lib.hav(c, h.line[h.line.length - 1]); if (d < bd) { bd = d; best = h; } });
      if (best) best.green = { c, poly };
    } else if (kind === 'bunker' || /water_hazard/.test(kind)) {
      const h = nearestHole(c, 50);
      if (h) h.hz.push({ k: kind === 'bunker' ? 'bunker' : 'water', poly });
    } else if (kind === 'fairway') {
      const h = nearestHole(c, 30);
      if (h) h.fw.push(poly);
    } else if (kind === 'tee') {
      const color = (w.tags.tee || '').toLowerCase();
      if (!color) return;
      const ref = parseInt(w.tags.ref);
      const h = ref ? holes[ref - 1] : (() => { let b = null, bd = 60; holes.forEach(x => { const d = Lib.hav(c, x.line[0]); if (d < bd) { bd = d; b = x; } }); return b; })();
      if (h) h.teePts[color] = c;
    }
  });
  const n = holes.length;
  // si faltan los índices de dificultad, se rellenan en orden y se avisa
  const siMissing = holes.some(h => !h.si);
  if (siMissing) holes.forEach((h, i) => { h.si = i + 1; });
  const nHoles = n === 0 ? 18 : (n <= 9 ? 9 : 18);
  return { id: meta.id, name: meta.name + (group.name ? ' · ' + group.name : ''), lat: meta.lat, lon: meta.lon, nHoles,
    holes, tees: {}, noGeo: n === 0, siMissing, parMissing: holes.some(h => !h.parKnown), fetched: Date.now() };
}
function blankHoles(n) {
  return Array.from({ length: n }, (_, i) => ({ n: i + 1, par: 4, si: i + 1, len: 0, line: null, green: null, hz: [], fw: [], teePts: {} }));
}

// localiza un campo por nombre/dirección con Nominatim; devuelve centro y contorno si lo hay
async function geocode(queries) {
  for (const q of queries) {
    try {
      const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 8000);
      const res = await fetch('https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&q=' + encodeURIComponent(q), { headers: { 'Accept-Language': 'es' }, signal: ctl.signal });
      clearTimeout(tm); if (!res.ok) continue;
      const arr = await res.json();
      const g = arr.find(x => x.type === 'golf_course') || arr.find(x => /golf/i.test((x.name || '') + ' ' + x.display_name));
      if (g) { const bb = g.boundingbox ? [+g.boundingbox[0], +g.boundingbox[2], +g.boundingbox[1], +g.boundingbox[3]] : null; return { lat: +g.lat, lon: +g.lon, bb, isCourse: g.type === 'golf_course' && !!bb, name: g.name || '' }; }
    } catch (e) {}
  }
  return null;
}
const api = { geocode, nearby, search, fetchFeatures, parse, build, blankHoles };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Osm = api;
})(typeof window !== 'undefined' ? window : globalThis);
