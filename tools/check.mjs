// Kontrola danych: node tools/check.mjs
// Sprawdza unikalność id, powiązania między plikami, kompletność zadań i to, czy każdy wzór renderuje się w KaTeX-u.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const katex = createRequire(import.meta.url)('../vendor/katex/katex.min.js');
const load = n => JSON.parse(readFileSync(new URL(`../data/${n}.json`, import.meta.url), 'utf8'));
const [chapters, concepts, tasks, hooks] = ['chapters', 'concepts', 'tasks', 'hooks'].map(load);
const errors = [];
let formulas = 0;
const fail = (where, msg) => errors.push(`${where}: ${msg}`);
const ids = (name, list) => {
  const s = new Set();
  for (const x of list) { if (!x.id || s.has(x.id)) fail(name, `brak lub powtórzone id "${x.id}"`); s.add(x.id); }
  return s;
};
const chapterIds = ids('chapters', chapters), conceptIds = ids('concepts', concepts), taskIds = ids('tasks', tasks);
ids('hooks', hooks);
const math = (where, tex) => {
  formulas++;
  try { katex.renderToString(tex, { throwOnError: true, strict: 'error' }); } catch (e) { fail(where, e.message); }
};
const text = (where, s) => {
  if (!s) return fail(where, 'pusty tekst');
  const parts = s.split('$');
  if (parts.length % 2 === 0) return fail(where, 'nieparzysta liczba znaków $');
  parts.forEach((p, i) => { if (i % 2) math(where, p); });
};
const figure = (where, f) => {
  if (!f) return;
  if (!(f.w && f.h && f.svg && f.alt)) fail(where, 'niepełny rysunek');
  if (/<text/.test(f.svg)) fail(where, 'rysunek zawiera <text>');
  if (/<script|\son\w+=/i.test(f.svg)) fail(where, 'niedozwolony kod w rysunku');
};
const LEVELS = ['P', 'R', '+'], ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII'];
const reqs = {};
chapters.forEach((c, i) => {
  if (c.number !== i + 1) fail(`dział ${c.id}`, 'zła kolejność lub numer');
  reqs[ROMAN[c.number]] = c.requirements;
  for (const l of ['P', 'R']) { if (!c.requirements[l]?.length) fail(`dział ${c.id}`, `brak wymagań ${l}`); c.requirements[l].forEach(t => text(`dział ${c.id}`, t)); }
});
for (const c of concepts) {
  if (!LEVELS.includes(c.level)) fail(`zagadnienie ${c.id}`, `nieznany poziom ${c.level}`);
  if (c.basis) {
    const [part, scope, point] = c.basis.split(' ');
    if (scope !== c.level) fail(`zagadnienie ${c.id}`, 'poziom niezgodny z punktem ustawy');
    if (part !== 'dowody' && !reqs[part]?.[scope]?.[point - 1]) fail(`zagadnienie ${c.id}`, `nie ma w ustawie: ${c.basis}`);
  }
  const w = `zagadnienie ${c.id}`, ch = chapters.find(x => x.id === c.chapter);
  if (!ch) fail(w, `nieznany dział ${c.chapter}`);
  else if (c.section && !ch.sections?.[c.section - 1]) fail(w, `nieznany podrozdział ${c.section}`);
  math(w, c.formula_latex); text(w, c.explanation_latex); figure(w, c.figure);
}
for (const t of tasks) {
  const w = `zadanie ${t.id}`;
  if (!t.concepts.length) fail(w, 'brak zagadnień');
  if (new Set(t.concepts).size !== t.concepts.length) fail(w, 'powtórzone zagadnienie');
  for (const c of t.concepts) if (!conceptIds.has(c)) fail(w, `nieznane zagadnienie ${c}`);
  if (!(t.points > 0) || !t.source || !['cke', 'own'].includes(t.origin)) fail(w, 'punkty / źródło / origin');
  if (!t.solution_steps.length) fail(w, 'brak rozwiązania');
  text(w, t.text); text(w, t.answer); t.solution_steps.forEach(s => text(w, s)); if (t.note) text(w, t.note);
  figure(w, t.figure); figure(w, t.figure_solution);
}
for (const h of hooks) {
  if (!LEVELS.includes(h.level)) fail(`hak ${h.id}`, `nieznany poziom ${h.level}`);
  const w = `hak ${h.id}`;
  if (!chapterIds.has(h.chapter)) fail(w, `nieznany dział ${h.chapter}`);
  for (const c of h.concepts) if (!conceptIds.has(c)) fail(w, `nieznane zagadnienie ${c}`);
  for (const t of h.tasks) if (!taskIds.has(t)) fail(w, `nieznane zadanie ${t}`);
  if (!h.tables_note?.trim()) fail(w, 'brak tables_note: sprawdź, czy haka nie ma w tablicach CKE');
  math(w, h.latex); text(w, h.proof); figure(w, h.figure);
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
console.log(`OK: ${concepts.length} zagadnień, ${tasks.length} zadań, ${hooks.length} haków, ${formulas} wzorów`);
const without = concepts.filter(c => !c.task_kind && !tasks.some(t => t.concepts.length === 1 && t.concepts[0] === c.id));
console.log(`Bez praktyki (${without.length}): ${without.map(c => c.id).join(', ')}`);
