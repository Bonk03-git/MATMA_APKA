// Statyczna aplikacja: wczytuje data/*.json i renderuje zakładki. Adresy: #/teoria[/id][?dzial=], #/zadania[/id][?filtry], #/haki[/id][?dzial=], #/tablica
const main = document.getElementById('main');
const get = async n => {
  const r = await fetch(`data/${n}.json`, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${n}.json: ${r.status}`);
  return r.json();
};

let chapters, concepts, tasks, hooks, concept, chapter;

/* ---------- tekst i rysunki ---------- */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const tex = (s, display = false) => katex.renderToString(s, { displayMode: display, throwOnError: false });
// tekst z danych to HTML z wzorami w $…$; interpunkcja po wzorze nie może spaść do nowej linii
const rich = s => s.replace(/\$([^$]+)\$([.,;:)]*)/g, (_, f, p) => `<span${f.length > 30 ? '' : ' class="nb"'}>${tex(f)}${p}</span>`);
const figure = f => f ? `<figure class="fig" role="img" aria-label="${esc(f.alt)}"><svg viewBox="0 0 ${f.w} ${f.h}" aria-hidden="true">${f.svg}</svg>${
  f.labels.map(l => `<span aria-hidden="true" style="left:${l.x / f.w * 100}%;top:${l.y / f.h * 100}%;font-size:${l.size / f.w * 100}cqw;color:${l.color}">${l.text}</span>`).join('')}</figure>` : '';
const plural = (n, one, few, many) => `${n} ${n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many}`;
const nTasks = n => plural(n, 'zadanie', 'zadania', 'zadań');

/* ---------- działy i poziomy według podstawy programowej (Dz.U. 2024 poz. 1019) ---------- */
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII'];
const LEVEL = { P: 'zakres podstawowy', R: 'zakres rozszerzony', '+': 'dodatek spoza podstawy programowej' };
const mark = l => l === '+' ? '(+)' : l;
const badge = x => `<abbr class="lvl lvl-${x.level === '+' ? 'x' : x.level}" title="${LEVEL[x.level]}">${mark(x.level)}</abbr>`;
const chName = ch => `${ROMAN[ch.number]}. ${ch.title}`;
const legend = `<p class="legend">${Object.entries(LEVEL).map(([level, name]) => `<span>${badge({ level })} ${name}</span>`).join('')}</p>`;
const basisText = b => {
  const [part, scope, point] = b.split(' ');
  return `${part === 'dowody' ? 'lista twierdzeń z dowodami' : `dział ${part}`}, ${LEVEL[scope]}, pkt ${point}`;
};
// skróty do działów na górze zakładki; działy bez treści są wyszarzone
const chapterNav = (tab, count, current) => `<nav class="toc" aria-label="Działy"><ol>${chapters.map(ch => {
  const n = count(ch);
  if (!n && tab === 'haki') return `<li><span class="none">${esc(chName(ch))}</span></li>`;
  return `<li><a href="#/${tab}?dzial=${ch.id}"${n ? '' : ' class="none"'}${ch.id === current ? ' aria-current="true"' : ''}>${esc(chName(ch))}${n ? ` <span>(${n})</span>` : ''}</a></li>`;
}).join('')}</ol>${current ? `<p class="all"><a href="#/${tab}">← Wszystkie działy</a></p>` : ''}</nav>`;

/* ---------- zależności liczone z tasks.concepts ---------- */
const practice = c => c.task_kind ? [] : tasks.filter(t => t.concepts.length === 1 && t.concepts[0] === c.id);
const challenges = c => c.task_kind ? tasks.filter(t => t.kind === c.task_kind) : tasks.filter(t => t.concepts.length > 1 && t.concepts.includes(c.id));
const taskChapters = t => [...new Set(t.concepts.map(id => concept.get(id).chapter))];
const taskName = t => t.origin === 'cke' ? t.source : `Zadanie ${t.id}`;

/* ---------- karta zadania ---------- */
const taskCard = t => `<article class="task" id="z-${t.id}">
  <div class="task-head"><h3><a href="#/zadania/${t.id}">${esc(taskName(t))}</a></h3><span class="pts">${plural(t.points, 'punkt', 'punkty', 'punktów')}</span>${t.origin === 'own' ? '<span class="mute">zadanie własne</span>' : ''}</div>
  <div class="split${t.figure ? '' : ' nofig'}"><div>
    <p class="text">${rich(t.text)}</p>
    <p class="needs-h">Potrzebne zagadnienia:</p>
    <ul class="needs">${t.concepts.map(id => `<li><a href="#/teoria/${id}">${esc(concept.get(id).title)} ${badge(concept.get(id))}</a></li>`).join('')}</ul>
    <button class="toggle" type="button" aria-expanded="false" aria-controls="r-${t.id}" data-solution="${t.id}">Pokaż rozwiązanie</button>
  </div>${figure(t.figure)}</div>
  <div class="solution" id="r-${t.id}" hidden></div>
</article>`;

const solution = t => `<div class="split${t.figure_solution ? '' : ' nofig'}"><div>
  <ol>${t.solution_steps.map(s => `<li>${rich(s)}</li>`).join('')}</ol>
  <p class="answer">${rich(t.answer)}</p>
  ${t.note ? `<p><b>Inny sposób.</b> ${rich(t.note.replace(/^Sposób II: /, ''))}</p>` : ''}
</div>${figure(t.figure_solution)}</div>`;

main.addEventListener('click', e => {
  const b = e.target.closest('[data-solution]');
  if (!b) return;
  const box = document.getElementById(b.getAttribute('aria-controls'));
  if (!box.innerHTML) box.innerHTML = solution(tasks.find(t => t.id === b.dataset.solution));
  box.hidden = !box.hidden;
  b.setAttribute('aria-expanded', String(!box.hidden));
  b.textContent = box.hidden ? 'Pokaż rozwiązanie' : 'Ukryj rozwiązanie';
});

/* ---------- Teoria ---------- */
function groups() {   // wszystkie działy w kolejności z podstawy, podzielone na podrozdziały
  return chapters.map(ch => {
    const own = concepts.filter(c => c.chapter === ch.id);
    const secs = ch.sections
      ? ch.sections.map((title, i) => ({ title: `${i + 1}. ${title}`, items: own.filter(c => c.section === i + 1) }))
      : [{ title: null, items: own }];
    return { ch, secs: secs.filter(s => s.items.length) };
  });
}
const ordered = () => groups().flatMap(g => g.secs.flatMap(s => s.items));

function theoryIndex(dzial) {   // dzial: pokaż tylko ten dział
  const link = c => `<li><a href="#/teoria/${c.id}"><span class="nm">${badge(c)} <span>${esc(c.title)}</span></span><span class="ct">${nTasks(practice(c).length + challenges(c).length)}</span></a></li>`;
  const req = (ch, l) => `<h4>${badge({ level: l })} ${LEVEL[l]}</h4><ol>${ch.requirements[l].map(t => `<li>${rich(t)}</li>`).join('')}</ol>`;
  return `<h1>Teoria</h1>
  <p class="lead">Działy są ułożone jak w podstawie programowej. Wybierz zagadnienie: znajdziesz w nim krótkie wyjaśnienie i zadania, w których jest potrzebne.</p>
  ${legend}${chapterNav('teoria', ch => concepts.filter(c => c.chapter === ch.id).length, chapter.has(dzial) ? dzial : null)}
  ${groups().filter(g => !chapter.has(dzial) || g.ch.id === dzial).map(({ ch, secs }) => `<section class="chapter" id="d-${ch.id}"><h2>${esc(chName(ch))}</h2>
    ${secs.length ? `<div class="sections">${secs.map(s => `<section class="section">${s.title ? `<h3>${esc(s.title)}</h3>` : ''}<ul>${s.items.map(link).join('')}</ul></section>`).join('')}</div>` : '<p class="mute">Zagadnienia w przygotowaniu.</p>'}
    <details><summary>Czego wymaga podstawa programowa</summary><div class="req"><div>${req(ch, 'P')}</div><div>${req(ch, 'R')}</div></div></details>
  </section>`).join('')}
  <p class="mute">Wymagania w skrócie na podstawie Dz.U. 2024 poz. 1019.</p>`;
}

function theoryPage(c) {
  const ch = chapter.get(c.chapter), all = ordered(), i = all.indexOf(c);
  const p = practice(c), w = challenges(c), hs = hooks.filter(h => h.concepts.includes(c.id));
  const list = a => a.map(taskCard).join('');
  return `<p class="crumb"><a href="#/teoria">Teoria</a> / <a href="#/teoria?dzial=${ch.id}">${esc(chName(ch))}</a>${c.section ? ` / ${esc(ch.sections[c.section - 1])}` : ''}</p>
  <h1>${esc(c.title)} ${badge(c)}</h1>
  <p class="mute">${c.level === '+' ? 'Spoza podstawy programowej. Jeśli użyjesz tego na maturze, powołaj się na nazwę twierdzenia.' : c.basis ? `Podstawa programowa: ${basisText(c.basis)}.` : `Poziom: ${LEVEL[c.level]}.`}</p>
  <div class="split${c.figure ? '' : ' nofig'}"><div><div class="formula">${tex(c.formula_latex, true)}</div><div class="expl">${rich(c.explanation_latex)}</div></div>${figure(c.figure)}</div>
  ${hs.length ? `<h2>Haki</h2><ul>${hs.map(h => `<li><a href="#/haki/${h.id}">${esc(h.title)}</a> ${badge(h)}</li>`).join('')}</ul>` : ''}
  ${c.task_kind ? `<h2>Zadania dowodowe (${w.length})</h2>${list(w)}` : `
  <h2>Praktyka (${p.length})</h2><p class="mute">Zadania, w których wystarczy tylko to zagadnienie.</p>${p.length ? list(p) : '<p class="empty">Nie ma tu jeszcze zadań.</p>'}
  <h2>Zadania-wyzwania (${w.length})</h2><p class="mute">Tu potrzebujesz też innych zagadnień.</p>${w.length ? list(w) : '<p class="empty">Nie ma tu jeszcze zadań.</p>'}`}
  <div class="pager"><span>${all[i - 1] ? `<a href="#/teoria/${all[i - 1].id}">← ${esc(all[i - 1].title)}</a>` : ''}</span><span>${all[i + 1] ? `<a href="#/teoria/${all[i + 1].id}">${esc(all[i + 1].title)} →</a>` : ''}</span></div>`;
}

/* ---------- Zadania ---------- */
const filterTasks = q => tasks.filter(t =>
  (!q.get('dzial') || taskChapters(t).includes(q.get('dzial'))) &&
  (!q.get('zagadnienie') || t.concepts.includes(q.get('zagadnienie'))) &&
  (!q.get('zrodlo') || t.origin === q.get('zrodlo')) &&
  (!q.get('typ') || t.kind === q.get('typ')));

function tasksPage(q) {
  // licznik przy opcji = ile zadań zostanie po jej wybraniu przy pozostałych filtrach
  const count = (key, val) => { const n = new URLSearchParams(q); n.set(key, val); if (key === 'dzial') n.delete('zagadnienie'); return filterTasks(n).length; };
  const opt = (key, val, label) => { const n = count(key, val); return n || q.get(key) === val ? `<option value="${val}"${q.get(key) === val ? ' selected' : ''}>${esc(label)} (${n})</option>` : ''; };
  const d = q.get('dzial');
  const conceptOpts = groups().filter(g => !d || g.ch.id === d).flatMap(g => g.secs.map(s => {
    const o = s.items.filter(c => !c.task_kind).map(c => opt('zagadnienie', c.id, `${c.title} ${c.level === '+' ? '(+)' : `[${c.level}]`}`)).join('');
    return o && `<optgroup label="${esc(s.title ? `${ROMAN[g.ch.number]}. ${s.title.replace(/^\d+\. /, '')}` : chName(g.ch))}">${o}</optgroup>`;
  })).join('');
  const found = filterTasks(q);
  return `<h1>Zadania</h1>
  <form class="filters">
    <label>Dział<select name="dzial"><option value="">Wszystkie działy</option>${chapters.map(c => opt('dzial', c.id, chName(c))).join('')}</select></label>
    <label>Zagadnienie<select name="zagadnienie"><option value="">Wszystkie zagadnienia</option>${conceptOpts}</select></label>
    <label>Źródło<select name="zrodlo"><option value="">Wszystkie</option>${opt('zrodlo', 'cke', 'CKE')}${opt('zrodlo', 'own', 'Własne')}</select></label>
    <label>Typ<select name="typ"><option value="">Wszystkie</option>${opt('typ', 'dowód', 'Z dowodem')}${opt('typ', 'obliczeniowe', 'Obliczeniowe')}</select></label>
  </form>
  <div class="status"><p role="status">${nTasks(found.length)}</p>${[...q].length ? '<a class="link" href="#/zadania">Wyczyść filtry</a>' : ''}</div>
  ${found.map(taskCard).join('') || '<p class="empty">Żadne zadanie nie pasuje do tych filtrów. Wyczyść filtry albo zmień jeden z nich.</p>'}`;
}

main.addEventListener('change', e => {
  const f = e.target.closest('.filters');
  if (!f) return;
  const q = new URLSearchParams([...new FormData(f)].filter(([, v]) => v));
  if (e.target.name === 'dzial' && q.get('zagadnienie') && q.get('dzial') && concept.get(q.get('zagadnienie')).chapter !== q.get('dzial')) q.delete('zagadnienie');
  const name = e.target.name;
  history.pushState(null, '', `#/zadania${[...q].length ? `?${q}` : ''}`);
  main.innerHTML = tasksPage(q);
  main.querySelector(`[name=${name}]`).focus();
});

const taskPage = t => `<p class="crumb"><a href="#/zadania">Zadania</a></p>${taskCard(t)}${(hs => hs.length ? `<h2>Haki z tego zadania</h2><ul>${hs.map(h => `<li><a href="#/haki/${h.id}">${esc(h.title)}</a> ${badge(h)}</li>`).join('')}</ul>` : '')(hooks.filter(h => h.tasks.includes(t.id)))}`;

/* ---------- Haki ---------- */
const hookCard = h => `<article class="hook" id="h-${h.id}"><div class="split${h.figure ? '' : ' nofig'}"><div>
  <h3>${esc(h.title)} ${badge(h)}</h3><div class="formula">${tex(h.latex, true)}</div>
  <p class="proof"><b>Dlaczego?</b> ${rich(h.proof)}</p>
  ${h.concepts.length ? `<p class="rel">Zagadnienia: ${h.concepts.map(id => `<a href="#/teoria/${id}">${esc(concept.get(id).title)}</a>`).join(', ')}</p>` : ''}
  ${h.tasks.length ? `<p class="rel">Użyj w: ${h.tasks.map(id => `<a href="#/zadania/${id}">${esc(taskName(tasks.find(t => t.id === id)))}</a>`).join('; ')}</p>` : ''}
</div>${figure(h.figure)}</div></article>`;
function hooksPage(dzial) {   // dzial: pokaż tylko ten dział   // działy jak w podstawie, w dziale kolejność podrozdziałów
  const sec = h => Math.min(99, ...h.concepts.map(id => concept.get(id)).filter(c => c.chapter === h.chapter && c.section).map(c => c.section));
  const of = ch => hooks.filter(h => h.chapter === ch.id).sort((a, b) => sec(a) - sec(b));
  return `<h1>Haki</h1><p class="lead">Zależności, które skracają rozwiązanie. Każdy hak ma uzasadnienie. Na maturze je zapisz.</p>
  ${legend}${chapterNav('haki', ch => of(ch).length, chapter.has(dzial) ? dzial : null)}
  ${chapters.filter(ch => of(ch).length && (!chapter.has(dzial) || ch.id === dzial)).map(ch => `<section class="chapter" id="d-${ch.id}"><h2>${esc(chName(ch))}</h2>${of(ch).map(hookCard).join('')}</section>`).join('')}`;
}

/* ---------- Tablica ---------- */
const PDF = 'pdf/wybrane-wzory-matematyczne-cke.pdf';
const boardPage = () => `<h1>Tablica</h1>
  <p class="lead">„Wybrane wzory matematyczne” CKE. Te same tablice dostaniesz na maturze.</p>
  <p><a class="open" href="${PDF}" target="_blank" rel="noopener">Otwórz PDF w nowej karcie</a></p>
  <iframe class="pdf" src="${PDF}" title="Wybrane wzory matematyczne na egzamin maturalny, PDF"></iframe>
  <p class="mute">Źródło: Centralna Komisja Egzaminacyjna, formuła 2023.</p>`;

/* ---------- nawigacja ---------- */
const notFound = () => '<h1>Nie ma takiej strony</h1><p>Wróć do <a href="#/teoria">teorii</a> albo <a href="#/zadania">zadań</a>.</p>';
function route(first) {
  if (location.hash === '#main') return;   // link „Przejdź do treści”
  const [path, query] = location.hash.slice(2).split('?');
  const [tab = '', id] = path.split('/').map(decodeURIComponent);
  let html, title;
  if (!tab || tab === 'teoria') {
    const c = concept.get(id);
    const dz = new URLSearchParams(query).get('dzial');
    html = c ? theoryPage(c) : id ? notFound() : theoryIndex(dz); title = c?.title ?? (chapter.has(dz) ? chName(chapter.get(dz)) : 'Teoria');
  } else if (tab === 'zadania') {
    const t = tasks.find(x => x.id === id);
    html = t ? taskPage(t) : id ? notFound() : tasksPage(new URLSearchParams(query)); title = t ? taskName(t) : 'Zadania';
  } else if (tab === 'haki') { const dz = new URLSearchParams(query).get('dzial'); html = hooksPage(dz); title = chapter.has(dz) ? `Haki: ${chName(chapter.get(dz))}` : 'Haki'; } else if (tab === 'tablica') { html = boardPage(); title = 'Tablica'; } else { html = notFound(); title = 'Brak strony'; }
  main.innerHTML = html;
  document.title = `${title} · Matura rozszerzona z matematyki`;
  for (const a of document.querySelectorAll('nav a')) a.dataset.tab === (tab || 'teoria') ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
  const target = tab === 'haki' && id ? document.getElementById(`h-${id}`) : null;   // wybrany dział jest jedynym na stronie, więc bez przewijania
  if (target) target.scrollIntoView(); else scrollTo(0, 0);
  if (first !== true) main.focus({ preventScroll: true });
}

try {
  [chapters, concepts, tasks, hooks] = await Promise.all(['chapters', 'concepts', 'tasks', 'hooks'].map(get));
  concept = new Map(concepts.map(c => [c.id, c]));
  chapter = new Map(chapters.map(c => [c.id, c]));
  addEventListener('hashchange', route);
  route(true);
} catch (e) {
  console.error(e);
  main.innerHTML = '<h1>Nie udało się wczytać zadań</h1><p>Odśwież stronę. Jeśli otwierasz ją z dysku, uruchom lokalny serwer (instrukcja w README).</p>';
}
