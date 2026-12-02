/* Magnolia Links · idiomas (es · en · eu · de). El texto base está en español; se traduce por frase al pintar. */
(function (root) {
'use strict';
const LANGS = [['es', 'Español'], ['en', 'English'], ['eu', 'Euskara'], ['de', 'Deutsch']];
let lang = 'es';
try { lang = localStorage.getItem('ml-lang') || ((navigator.language || 'es').slice(0, 2)); } catch (e) {}
if (!LANGS.some(l => l[0] === lang)) lang = 'es';
const IDX = { en: 1, eu: 2, de: 3 };
let EX = null, PH = null;
function build() {
  EX = {}; PH = [];
  const i = IDX[lang]; if (!i) return;
  (root.I18N_EXACT || []).forEach(r => { if (r[i]) EX[r[0]] = r[i]; });
  (root.I18N_PHRASE || []).forEach(r => { if (r[i]) PH.push([r[0], r[i]]); });
  PH.sort((a, b) => b[0].length - a[0].length);
}
const NUM = /[+-]?\d+(?:[.,]\d+)?/g;
function tr(text) {
  if (lang === 'es' || !text) return text;
  if (!EX) build();
  const m = text.match(/^(\s*)([\s\S]*?)(\s*)$/), core = m[2]; if (!core) return text;
  const nums = []; const key = core.replace(NUM, x => { nums.push(x); return '#'; });
  let hit = EX[key];
  if (hit != null) { let n = 0; return m[1] + hit.replace(/#/g, () => nums[n++] != null ? nums[n - 1] : '#') + m[3]; }
  let out = core, changed = false;
  for (const [a, b] of PH) if (out.indexOf(a) >= 0) { out = out.split(a).join(b); changed = true; }
  if (!changed && root.__miss && /[A-Za-zÁÉÍÓÚáéíóúñÑ¿¡]{3}/.test(core)) root.__miss.add(key);
  return m[1] + out + m[3];
}
function apply(el) {
  if (lang === 'es' || !el) return;
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
  const nodes = []; for (let n = w.nextNode(); n; n = w.nextNode()) { const p = n.parentNode && n.parentNode.nodeName; if (p !== 'SCRIPT' && p !== 'STYLE') nodes.push(n); }
  nodes.forEach(n => { const t = tr(n.nodeValue); if (t !== n.nodeValue && !root.__keepEs) n.nodeValue = t; });
  el.querySelectorAll('[placeholder],[title],[aria-label]').forEach(e => ['placeholder', 'title', 'aria-label'].forEach(a => { const v = e.getAttribute(a); if (v) { const t = tr(v); if (t !== v) e.setAttribute(a, t); } }));
}
root.I18N = {
  LANGS, tr, apply,
  get lang() { return lang; },
  set(l) { if (!LANGS.some(x => x[0] === l)) return; lang = l; EX = null; try { localStorage.setItem('ml-lang', l); } catch (e) {} document.documentElement.lang = l; }
};
document.documentElement.lang = lang;
})(typeof window !== 'undefined' ? window : globalThis);
