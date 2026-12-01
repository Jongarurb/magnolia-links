/* Magnolia Links · campos precargados.
   CR/slope, pares y HCP recogidos de webs de terceros (GolfPass, 1golf, 18Birdies…), NO oficiales:
   contrástalos con la tarjeta del campo. Los valores que escribas tú siempre mandan sobre estos.
   Convención de barras: amarillas = yellow; blancas = white; azules = blue; rojas = red.
   Campo de 18: tee = {cr, slope, f:{…9 primeros}, b:{…9 últimos}}.  Campo de 9: tee = {cr, slope} a 18 hoyos (2 vueltas), f = 9 hoyos.
   Las coordenadas son aproximadas: sirven para listar el campo cerca de ti; el contorno real se busca en OpenStreetMap. */
window.COURSE_DB = [
  { id: 'db:zarautz', q: ["Real Golf Club de Zarauz, Zarautz", "Golf Zarautz Lauaxeta, Zarautz"], name: 'Real Golf Club de Zarauz', alias: ['zarautz', 'zarauz'], lat: 43.2878, lon: -2.1685, nHoles: 9,
    par: [3, 4, 3, 3, 4, 4, 5, 4, 4], si: [6, 4, 3, 8, 9, 7, 2, 1, 5],
    tees: { yellow: { cr: 68.1, slope: 119, f: { cr: 34.0, slope: 119 } }, red: { cr: 67.8, slope: 109, f: { cr: 33.9, slope: 109 } } },
    note: 'Valores de caballeros (amarillas) y señoras (rojas). Fuentes: GolfPass, 1golf.' },
  { id: 'db:goiburu', q: ["Goiburu Golf, Andoain", "Goiburu Golf Club"], name: 'Goiburu Golf', alias: ['goiburu'], lat: 43.2200, lon: -2.0170, nHoles: 9,
    par: [4, 3, 4, 4, 5, 4, 4, 3, 4], si: [5, 3, 6, 2, 1, 7, 8, 4, 9],
    tees: { white: { cr: 69.4, slope: 139 } },
    note: 'Solo hay un dato fiable (blancas, 18 hoyos). Las webs discrepan en el resto: pon tú las amarillas.' },
  { id: 'db:riojaalta', q: ["Rioja Alta Golf", "Rioja Alta Golf, Cirueña"], name: 'Rioja Alta Golf', alias: ['rioja alta'], lat: 42.4000, lon: -2.8100, nHoles: 18,
    tees: { white: { cr: 73.8, slope: 132 }, yellow: { cr: 72.4, slope: 130 } },
    note: 'Otra web da 72,5 / 137 para amarillas: verifica con tu tarjeta.' },
  { id: 'db:rcgsansebastian', q: ["Real Club de Golf de San Sebastián, Hondarribia", "Real Golf Club de San Sebastián Jaizubia, Hondarribia"], name: 'Real Club de Golf de San Sebastián', alias: ['real club de golf de san sebastian', 'real golf club de san sebastian', 'jaizkibel'], lat: 43.3590, lon: -1.8110, nHoles: 18,
    si: [8, 11, 5, 15, 4, 17, 1, 16, 10, 18, 2, 12, 3, 9, 14, 13, 7, 6],
    tees: { white: { cr: 71.0, slope: 138 }, yellow: { cr: 70.1, slope: 136 }, blue: { cr: 67.1, slope: 128 }, red: { cr: 65.6, slope: 124 } },
    note: 'Valores de caballeros. Otras webs dan 71,5 / 133 para blancas: verifica con tu tarjeta.' },
  { id: 'db:basozabal', q: ["Real Nuevo Club de Golf de San Sebastián Basozabal, Donostia", "Basozabal golf, Donostia San Sebastián"], name: 'Real Nuevo Club de Golf de San Sebastián (Basozabal)', alias: ['basozabal'], lat: 43.2870, lon: -1.9560, nHoles: 18,
    si: [4, 14, 2, 16, 12, 18, 8, 6, 10, 13, 11, 3, 5, 15, 1, 17, 9, 7],
    tees: { white: { cr: 74.5, slope: 130 }, yellow: { cr: 72.1, slope: 127 }, blue: { cr: 74.0, slope: 129 }, red: { cr: 71.1, slope: 121 } },
    note: 'Varias webs coinciden en estos valores (azules y rojas son de señoras).' },
  { id: 'db:ilbarritz', q: ["Golf d'Ilbarritz, Bidart", "Golf Ilbarritz Bidart"], name: "Centre International d'Entraînement d'Ilbarritz", alias: ['ilbarritz', 'centre international'], lat: 43.4420, lon: -1.5780, nHoles: 9,
    par: [4, 4, 3, 3, 3, 3, 4, 5, 3], si: [4, 6, 7, 9, 1, 2, 5, 3, 8],
    tees: { black: { f: { cr: 31.8, slope: 108 } }, white: { f: { cr: 31.7, slope: 108 } }, yellow: { f: { cr: 30.9, slope: 101 } }, blue: { f: { cr: 31.5, slope: 101 } }, red: { f: { cr: 30.1, slope: 96 } } },
    note: 'Solo valores a 9 hoyos (par 32). Para jugar 18 hoyos falta el rating de 18.' }
];
window.CourseDB = {
  norm: s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(),
  // campo de la base que corresponde a un resultado (por id, nombre o cercanía)
  match(item) {
    const z = x => this.norm(x).replace(/tz/g, 'z'), n = z(item.name);
    return window.COURSE_DB.find(d => d.id === item.id) ||
      window.COURSE_DB.find(d => d.alias.some(a => n.includes(z(a)))) ||
      window.COURSE_DB.find(d => item.lat != null && Lib.hav([d.lat, d.lon], [item.lat, item.lon]) < 2500) || null;
  },
  search(q) { const n = this.norm(q); return n ? window.COURSE_DB.filter(d => this.norm(d.name).includes(n) || d.alias.some(a => this.norm(a).includes(n) || n.includes(this.norm(a)))) : []; },
  // aplica los datos a un campo cargado; lo que el usuario ya haya escrito no se pisa
  apply(c, d) {
    if (!d) return;
    c.dbId = d.id; c.dbNote = d.note || '';
    if (d.nHoles && c.nHoles !== d.nHoles) {
      c.nHoles = d.nHoles; c.holes = c.holes.slice(0, d.nHoles);
      while (c.holes.length < d.nHoles) c.holes.push(Osm.blankHoles(d.nHoles)[c.holes.length]);
    }
    c.holes.forEach((h, i) => {
      if (d.par && !h.parKnown) { h.par = d.par[i]; h.parKnown = true; }
      if (d.si && (c.siMissing || c.noGeo)) h.si = d.si[i];
    });
    if (d.par) c.parMissing = false;
    if (d.si) c.siMissing = false;
    Object.keys(d.tees || {}).forEach(k => { if (!c.tees[k]) c.tees[k] = JSON.parse(JSON.stringify(d.tees[k])); });
  }
};
