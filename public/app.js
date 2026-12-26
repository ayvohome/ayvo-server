// Ayvo Server: Oberfläche der Server-Verwaltung. Spricht nur mit /api/… desselben Servers.
const $ = (s, r = document) => r.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
const ICONS = {
  play: '<path d="M8 5.5v13l10.5-6.5z"/>', stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2"/>',
  restart: '<path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4.5V9h-4.5"/>', overview: '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>',
  term: '<rect x="3" y="4.5" width="18" height="15" rx="2.5"/><path d="M7.5 10l3 2.5-3 2.5M13 15h3.5"/>',
  git: '<circle cx="6" cy="6" r="2.25"/><circle cx="6" cy="18" r="2.25"/><circle cx="18" cy="8" r="2.25"/><path d="M6 8.25v7.5M18 10.25c0 3.5-3 4.5-9.5 6"/>',
  down: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14"/>', copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.5a2 2 0 0 0 2 2h2.5"/>',
  check: '<path d="M5 12.5 10 17.5 19 7"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>', ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>', next: '<path d="m9 5 7 7-7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>',
  home: '<path d="m3 11 9-7 9 7"/><path d="M5 10v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9"/>', people: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c0-3 2.7-5 6-5s6 2 6 5M16 5.2a3.2 3.2 0 0 1 0 5.6M18 14.6c1.8.8 3 2.3 3 4.4"/>',
  code: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5"/>', folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>', flask: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/>', gear: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>', phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
  video: '<rect x="3" y="6" width="12" height="12" rx="2.5"/><path d="m15 10.5 6-3v9l-6-3"/>', chat: '<path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4.5 4V16H6a2 2 0 0 1-2-2Z"/>', plug: '<path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0ZM12 17v4"/>',
  bag: '<path d="M5 8h14l1 12H4Z"/><path d="M9 10V7a3 3 0 0 1 6 0v3"/>', card: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 10h18M7 15h3"/>', server: '<rect x="4" y="4" width="16" height="7" rx="2"/><rect x="4" y="13" width="16" height="7" rx="2"/><path d="M8 7.5h.01M8 16.5h.01"/>',
  load: '<path d="M12 3a9 9 0 1 0 9 9"/>',
};
const icon = (n, cls = '') => { const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', `i ${cls}`); s.setAttribute('aria-hidden', 'true'); s.innerHTML = ICONS[n]; return s; };
const h = (tag, attrs = {}, ...kids) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) { if (v == null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'role') e[k] = v; else e.setAttribute(k, v); }
  e.append(...kids.flat().filter((x) => x != null && x !== false));
  return e;
};
let toastTimer;
const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove('on'), 3200); };

// ---------- Sprache: Docker-Status auf Deutsch ----------
const UNITS = { second: 'Sekunde', seconds: 'Sekunden', minute: 'Minute', minutes: 'Minuten', hour: 'Stunde', hours: 'Stunden', day: 'Tag', days: 'Tagen', week: 'Woche', weeks: 'Wochen', month: 'Monat', months: 'Monaten', year: 'Jahr', years: 'Jahren' };
const span = (t) => t.replace(/About an? (\w+)/i, (_, u) => `etwa einer ${UNITS[u.toLowerCase()] ?? u}`).replace(/Less than a second/i, 'gerade eben')
  .replace(/(\d+) (\w+)/, (_, n, u) => `${n} ${UNITS[u.toLowerCase()] ?? u}`).replace(/^an? (\w+)/i, (_, u) => `einer ${UNITS[u.toLowerCase()] ?? u}`);
const STATE = { running: 'Läuft', exited: 'Gestoppt', restarting: 'Startet neu', paused: 'Pausiert', created: 'Angelegt', dead: 'Ausgefallen', fehlt: 'Nicht gefunden' };
function statusText(s) {
  const up = s.status.match(/^Up (.+?)( \(.*\))?$/);
  if (up) return `Läuft seit ${span(up[1])}`;
  const ex = s.status.match(/^Exited \((\d+)\) (.+) ago$/);
  if (ex) return `Gestoppt vor ${span(ex[2])}${ex[1] !== '0' ? `, Code ${ex[1]}` : ''}`;
  return STATE[s.state] ?? s.status;
}
const mb = (b) => (b >= 1024 ** 3 ? [(b / 1024 ** 3).toFixed(2).replace('.', ','), 'GB'] : [Math.round(b / 1024 ** 2).toString(), 'MB']);
const ago = (iso) => { const m = Math.round((Date.now() - Date.parse(iso)) / 60000); return m < 1 ? 'gerade eben' : m < 60 ? `vor ${m} Min.` : m < 1440 ? `vor ${Math.round(m / 60)} Std.` : `vor ${Math.round(m / 1440)} Tagen`; };

// ---------- Server ----------
async function api(path, post) {
  const r = await fetch(path, post ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: post === true ? '{}' : JSON.stringify(post) } : { cache: 'no-store' });
  if (r.status === 401) { $('#gate').hidden = false; throw Object.assign(new Error('Nicht angemeldet.'), { auth: true }); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `Fehler ${r.status}`);
  return j;
}

const S = { list: [], sel: null, tab: 'overview', hist: {}, logTimer: null, follow: true, filter: '', page: null, doms: null, domain: '' }; // page: null = System, 'domains' = Liste, '@zugriff' = Personen, sonst Name einer Domain
const current = () => S.list.find((x) => x.container === S.sel);

// ---------- Leiste links ----------
function renderRack() {
  $('#rack').replaceChildren(...S.list.map((s, i) => h('li', {}, h('button', {
    className: 'unit', type: 'button', 'aria-current': String(!S.page && s.container === S.sel), onclick: () => { S.page = null; S.sel = s.container; history.replaceState(null, '', `#${s.container}`); render(true); },
  }, h('span', { className: `led ${s.state}`, 'aria-hidden': 'true' }),
  h('span', {}, h('span', { className: 'unit-name' }, s.label), h('span', { className: 'unit-meta' }, s.state === 'running' && s.mem != null ? `${mb(s.mem).join(' ')}, ${s.cpu.toFixed(1).replace('.', ',')} %` : STATE[s.state] ?? s.state))))));
  const admin = S.list.some((s) => s.admin);
  $('#dom-label').hidden = $('#rack-dom').hidden = !admin;
  $('#rack-dom').replaceChildren(...(admin ? [h('li', {}, h('button', { className: 'unit', type: 'button', 'aria-current': String(!!S.page && S.page !== '@zugriff'), onclick: () => openDomain('domains') }, icon('globe'), h('span', {}, h('span', { className: 'unit-name' }, 'Domains'), h('span', { className: 'unit-meta' }, S.doms ? `${S.doms.length} Adressen` : 'Jede Adresse einzeln'))))] : []), ...(S.owner ? [h('li', {}, h('button', { className: 'unit', type: 'button', 'aria-current': String(S.page === '@zugriff'), onclick: openAccess }, icon('people'), h('span', {}, h('span', { className: 'unit-name' }, 'Zugriff'), h('span', { className: 'unit-meta' }, S.acc ? (S.acc.people.length === 1 ? '1 Person' : `${S.acc.people.length} Personen`) : 'Wer darf was'))))] : []));
  const on = S.list.filter((s) => s.state === 'running').length;
  const mem = S.list.reduce((t, s) => t + (s.mem ?? 0), 0);
  $('#pulse').replaceChildren(h('span', { className: 'pulse-item' }, h('b', { className: 'mono' }, `${on}/${S.list.length}`), 'laufen'),
    h('span', { className: 'pulse-item pulse-mem' }, h('b', { className: 'mono' }, mb(mem).join(' ')), 'belegt'));
}

// ---------- Schalter ----------
async function power(btn, s, what) {
  btn.disabled = true;
  btn.prepend(icon('load', 'spin'));
  try { await api(`/api/services/${s.container}/${what}`, true); toast(`${s.label}: ${{ restart: 'neu gestartet', start: 'gestartet', stop: 'gestoppt' }[what]}`); }
  catch (e) { toast(e.message); }
  await refresh(); render(false);
}
// Neustart: zweimal klicken (der erste Klick fragt im Knopf selbst nach)
function armed(label, ask, run) {
  const b = h('button', { className: 'ctl', type: 'button' }, icon('restart'), h('span', {}, label));
  let t;
  b.addEventListener('click', () => {
    if (b.classList.contains('armed')) { clearTimeout(t); return run(b); }
    b.classList.add('armed'); b.lastChild.textContent = ask;
    t = setTimeout(() => { b.classList.remove('armed'); b.lastChild.textContent = label; }, 3000);
  });
  return b;
}
// Stopp: gedrückt halten, damit nichts aus Versehen ausgeht (Maus, Finger und Tastatur)
function holdStop(s) {
  const b = h('button', { className: 'ctl ctl-stop', type: 'button', 'aria-label': `${s.label} stoppen, Taste gedrückt halten` }, icon('stop'), h('span', {}, 'Stopp'));
  let t;
  const start = (e) => { if (b.disabled || (e.type === 'keydown' && (e.repeat || !['Enter', ' '].includes(e.key)))) return; e.preventDefault(); b.classList.add('holding'); t = setTimeout(() => { b.classList.remove('holding'); power(b, s, 'stop'); }, 900); };
  const stop = () => { clearTimeout(t); b.classList.remove('holding'); };
  b.addEventListener('pointerdown', start); b.addEventListener('keydown', start);
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel', 'keyup', 'blur']) b.addEventListener(ev, stop);
  b.addEventListener('click', (e) => e.preventDefault());
  return b;
}

// ---------- Kopf eines Systems ----------
function header(s) {
  const run = s.state === 'running';
  return h('section', { className: 'sys' },
    h('div', {}, h('div', { className: 'sys-state' }, h('span', { className: `dot ${s.state}`, 'aria-hidden': 'true' }), statusText(s)),
      h('h1', {}, s.label), h('div', { className: 'sys-id' }, s.container)),
    h('div', { className: 'ctl-wrap' },
      h('div', { className: 'controls', role: 'group', 'aria-label': 'Steuerung' },
        !run && h('button', { className: 'ctl ctl-start', type: 'button', onclick: (e) => power(e.currentTarget, s, 'start') }, icon('play'), h('span', {}, 'Start')),
        armed('Neustart', 'Wirklich?', (b) => power(b, s, 'restart')),
        run && holdStop(s)),
      h('p', { className: 'ctl-note' }, run ? 'Stopp gedrückt halten, Neustart zweimal klicken' : 'Neustart: zweimal klicken')));
}
function tabs() {
  const list = [['overview', 'Übersicht', 'overview'], ['console', 'Konsole', 'term'], ['git', 'GitHub', 'git']];
  const el = h('div', { className: 'tabs', role: 'tablist', 'aria-label': 'Ansicht' }, list.map(([k, t, ic]) =>
    h('button', { className: 'tab', type: 'button', role: 'tab', id: `tab-${k}`, 'aria-selected': String(S.tab === k), 'aria-controls': 'view', tabIndex: S.tab === k ? 0 : -1, onclick: () => { S.tab = k; render(true); } }, icon(ic), t)));
  el.addEventListener('keydown', (e) => { // Pfeiltasten zwischen den Reitern
    const i = list.findIndex(([k]) => k === S.tab);
    const n = e.key === 'ArrowRight' ? (i + 1) % list.length : e.key === 'ArrowLeft' ? (i + list.length - 1) % list.length : -1;
    if (n < 0) return;
    S.tab = list[n][0]; render(true); $(`#tab-${S.tab}`).focus();
  });
  return el;
}

// ---------- Übersicht ----------
function trace(values) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'trace'); svg.setAttribute('viewBox', '0 0 100 40'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
  const max = Math.max(...values) * 1.15 || 1, min = Math.min(...values) * 0.85;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 100, 38 - ((v - min) / (max - min || 1)) * 30]);
  const line = pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
  svg.innerHTML = `<polygon class="area" points="0,40 ${line} 100,40"/><polyline class="line" points="${line}"/>`;
  return svg;
}
function gauge(title, val, unit, sub, values) {
  return h('article', { className: `gauge${values ? '' : ' gauge-text'}` }, h('p', { className: 'eyebrow' }, title),
    h('div', { className: 'gauge-val' }, val, unit && h('small', {}, unit)), h('div', { className: 'gauge-sub' }, sub),
    values && (values.length > 2 ? trace(values) : h('div', { className: 'gauge-empty' }, 'Verlauf sammelt sich …')));
}
function overview(s) {
  const hist = S.hist[s.container] ?? { cpu: [], mem: [] };
  const run = s.state === 'running' && s.cpu != null;
  const [mv, mu] = run ? mb(s.mem) : ['–', ''];
  return h('div', {},
    h('div', { className: 'gauges' },
      gauge('Prozessor', run ? s.cpu.toFixed(1).replace('.', ',') : '–', run ? '%' : '', run ? 'Anteil aller Kerne' : 'Container läuft nicht', hist.cpu),
      gauge('Arbeitsspeicher', mv, mu, run ? 'ohne Datei-Cache' : 'Container läuft nicht', hist.mem),
      gauge('Zustand', STATE[s.state] ?? s.state, '', statusText(s), null)),
    h('dl', { className: 'facts' },
      h('div', { className: 'fact' }, h('dt', {}, 'Container'), h('dd', { className: 'mono' }, s.container)),
      h('div', { className: 'fact' }, h('dt', {}, 'Aktualisieren'), h('dd', {}, s.canUpdate ? 'Über GitHub eingerichtet' : 'Nicht eingerichtet')),
      h('div', { className: 'fact' }, h('dt', {}, 'Messung'), h('dd', {}, 'alle 8 Sekunden'))));
}

// ---------- Konsole ----------
function paintLog(pre, log) {
  const q = S.filter.toLowerCase();
  const lines = log.split('\n').filter(Boolean).filter((l) => !q || l.toLowerCase().includes(q));
  if (!lines.length) { pre.replaceChildren(h('div', { className: 'term-empty' }, q ? 'Keine Zeile passt zur Suche.' : 'Noch keine Ausgabe.')); return; }
  pre.replaceChildren(...lines.map((l) => {
    const m = l.match(/^(\d{4}-\d\d-\d\dT(\d\d:\d\d:\d\d))\S*\s(.*)$/s);
    const text = m ? m[3] : l;
    const body = h('span', { className: /error|fehler|exception|failed/i.test(text) ? 'err' : '' });
    if (q) { const i = text.toLowerCase().indexOf(q); body.append(text.slice(0, i), h('mark', {}, text.slice(i, i + q.length)), text.slice(i + q.length)); } else body.textContent = text;
    return h('div', { className: 'ln' }, h('span', { className: 'ts', title: m?.[1] ?? '' }, m ? m[2] : ''), body);
  }));
}
function consoleView(s) {
  const pre = h('div', { className: 'term', id: 'term', role: 'log', 'aria-label': `Ausgabe von ${s.label}`, tabIndex: 0 }, h('div', { className: 'term-empty' }, 'Lade …'));
  const live = h('span', { className: 'live' }, 'Live, alle 3 Sekunden');
  let last = '';
  pre.addEventListener('scroll', () => { S.follow = pre.scrollHeight - pre.scrollTop - pre.clientHeight < 40; live.classList.toggle('paused', !S.follow); live.textContent = S.follow ? 'Live, alle 3 Sekunden' : 'Angehalten, nach unten scrollen'; });
  const pull = async () => {
    try { const { log } = await api(`/api/services/${s.container}/logs`); if (log === last) return; last = log; paintLog(pre, log); if (S.follow) pre.scrollTop = pre.scrollHeight; }
    catch (e) { if (!e.auth) pre.replaceChildren(h('div', { className: 'term-empty' }, e.message)); }
  };
  const search = h('label', { className: 'search' }, icon('search'), h('span', { className: 'skip' }, 'Logs durchsuchen'),
    h('input', { type: 'search', placeholder: 'Logs durchsuchen', value: S.filter, oninput: (e) => { S.filter = e.target.value; paintLog(pre, last); } }));
  S.follow = true;
  pull();
  S.logTimer = setInterval(pull, 3000);
  return h('div', {}, h('div', { className: 'term-bar' }, live, search), pre);
}

// ---------- GitHub ----------
function copyField(text) {
  const b = h('button', { className: 'icon-btn', type: 'button', 'aria-label': 'Kopieren' }, icon('copy'));
  b.addEventListener('click', async () => { try { await navigator.clipboard.writeText(text); b.replaceChildren(icon('check')); setTimeout(() => b.replaceChildren(icon('copy')), 1400); } catch { toast('Kopieren nicht möglich.'); } });
  return h('div', { className: 'copy' }, h('code', {}, text), b);
}
/** Repository und Branch im Browser ändern (nur Leitung): stellt auch den Projektordner auf dem Server um. */
function repoCard(s, g) {
  if (!s.admin) return null;
  const repo = h('input', { type: 'text', value: g.repo ?? '', placeholder: 'Besitzer/Name oder GitHub-Adresse', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Repository' });
  const branch = h('input', { type: 'text', value: g.branch ?? 'main', placeholder: 'main', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Branch' });
  const save = h('button', { className: 'btn btn-primary', type: 'button' }, icon('check'), h('span', {}, 'Speichern'));
  save.addEventListener('click', async () => {
    if (!confirm(`Auf ${repo.value.trim()} (${branch.value.trim() || 'main'}) umstellen? ${s.site ? 'Die Domain wird neu gebaut und danach umgeschaltet.' : 'Der Projektordner auf dem Server wird auf diesen Stand gesetzt. Änderungen an versionierten Dateien dort gehen verloren.'}`)) return;
    save.disabled = true;
    try {
      const r = await api(`/api/services/${s.container}/github`, { repo: repo.value, branch: branch.value });
      $('#out-title').textContent = r.ok ? 'Repository umgestellt' : 'Umstellen fehlgeschlagen'; $('#out-text').textContent = r.output || r.error || '(keine Ausgabe)'; $('#out').showModal();
    } catch (e) { toast(e.message); }
    save.disabled = false; await refresh(); render(true);
  });
  return h('article', { className: 'card' }, h('h3', {}, 'Repository ändern'),
    h('p', {}, 'Welches GitHub-Repository und welcher Branch gelten für dieses System. Die Einstellung bleibt nach einem Neustart erhalten. Private Repositories brauchen GITHUB_TOKEN.'),
    h('label', { className: 'fld' }, h('span', {}, 'Repository'), repo), h('label', { className: 'fld' }, h('span', {}, 'Branch'), branch), save);
}
async function gitView(s, box) {
  box.append(h('p', { className: 'empty' }, 'Frage GitHub …'));
  let g;
  try { g = await api(`/api/services/${s.container}/git`); } catch (e) { if (!e.auth) box.replaceChildren(h('p', { className: 'empty' }, e.message)); return; }
  if (S.sel !== s.container || S.tab !== 'git') return;
  if (!g.connected) {
    box.replaceChildren(h('div', { className: 'cards' }, h('article', { className: 'card' }, h('h3', {}, 'Nicht mit GitHub verbunden'),
      h('p', {}, g.error ?? 'Für dieses System ist kein Repository eingetragen.'),
      h('p', {}, 'In ', h('code', {}, 'serverpanel/services.json'), ' beim Container ergänzen und die Verwaltung neu starten:'),
      s.admin ? h('p', {}, 'Oder gleich hier eintragen:') : copyField('"github": { "repo": "Besitzer/Name", "branch": "main" }')),
      repoCard(s, g)));
    return;
  }
  const b = g.behind;
  const bridge = h('div', { className: `bridge ${b === 0 ? 'ok' : b ? 'behind' : ''}` }, h('div', {}, h('b', {}, b == null ? '?' : b === 0 ? '0' : String(b)), h('span', {}, b === 0 ? 'aktuell' : b == null ? 'Stand unbekannt' : b === 1 ? 'Änderung fehlt' : 'Änderungen fehlen')));
  const upd = s.canUpdate && h('button', { className: 'btn btn-primary', type: 'button' }, icon('down'), h('span', {}, b === 0 ? 'Neu bauen' : 'Jetzt aktualisieren'));
  if (upd) {
    let t;
    upd.addEventListener('click', async () => {
      if (!upd.classList.contains('armed')) { upd.classList.add('armed'); upd.lastChild.textContent = 'Klick zum Bestätigen'; t = setTimeout(() => { upd.classList.remove('armed'); upd.lastChild.textContent = b === 0 ? 'Neu bauen' : 'Jetzt aktualisieren'; }, 3000); return; }
      clearTimeout(t); upd.disabled = true; upd.replaceChildren(icon('load', 'spin'), h('span', {}, 'Wird aktualisiert, das dauert einige Minuten …'));
      try { const r = await api(`/api/services/${s.container}/update`, true); $('#out-title').textContent = r.ok ? 'Aktualisierung fertig' : 'Aktualisierung fehlgeschlagen'; $('#out-text').textContent = r.output || '(keine Ausgabe)'; $('#out').showModal(); }
      catch (e) { toast(e.message); }
      await refresh(); render(true);
    });
  }
  const hook = `${location.origin}/hook/github`;
  box.replaceChildren(h('div', {},
    h('div', { className: 'flow' },
      h('div', { className: 'node' }, h('p', { className: 'eyebrow' }, 'Auf dem Server'), h('div', { className: 'sha' }, g.local ?? '–'), h('div', { className: 'msg' }, g.localSubject ?? 'Projektordner nicht gefunden')),
      bridge,
      h('div', { className: 'node' }, h('p', { className: 'eyebrow' }, `Auf GitHub, Branch ${g.branch}`), h('div', { className: 'sha' }, h('a', { href: g.url, target: '_blank', rel: 'noopener', title: 'Commit auf GitHub ansehen' }, g.remote)),
        h('div', { className: 'msg' }, g.remoteSubject), h('div', { className: 'meta' }, [g.remoteBy, g.remoteAt && ago(g.remoteAt)].filter(Boolean).join(', ')))),
    h('div', { className: 'cards' },
      h('article', { className: 'card' }, h('h3', {}, 'Aktualisieren'),
        h('p', {}, s.canUpdate ? 'Holt den neuesten Stand und baut das System neu. Während des Baus läuft die alte Version weiter.' : 'Für dieses System ist kein Update-Befehl eingetragen.'),
        upd, h('dl', { className: 'kv', style: 'margin-top:16px' }, h('dt', {}, 'Repository'), h('dd', {}, h('a', { href: `https://github.com/${g.repo}`, target: '_blank', rel: 'noopener' }, g.repo)))),
      repoCard(s, g),
      h('article', { className: 'card' }, h('h3', {}, 'Automatisch bei jedem Push'),
        g.webhook
          ? [h('p', {}, `Bei GitHub unter Settings › Webhooks eintragen. Danach aktualisiert sich das System nach jedem Push auf ${g.branch} selbst.`),
            copyField(hook), h('dl', { className: 'kv' }, h('dt', {}, 'Typ'), h('dd', {}, h('code', {}, 'application/json')), h('dt', {}, 'Geheimnis'), h('dd', {}, h('code', {}, 'GITHUB_WEBHOOK_SECRET')), h('dt', {}, 'Ereignis'), h('dd', {}, 'nur Push'))]
          : [h('p', {}, 'Ist aus. In serverpanel/.env einen langen Zufallswert setzen und die Verwaltung neu starten:'), copyField('GITHUB_WEBHOOK_SECRET=')]))));
}

// ---------- Domains: jede Adresse einzeln, auf Wunsch mit eigenem GitHub ----------
const DOM_ICON = { '@': 'home', team: 'people', developers: 'code', drive: 'folder', beta: 'flask', email: 'mail', verwaltung: 'gear', demo: 'phone', meet: 'video', ai: 'chat', api: 'plug', shop: 'bag', payment: 'card', server: 'server' };
const domTile = (d) => h('span', { className: `dom-ic c-${d.color}`, 'aria-hidden': 'true' }, icon(DOM_ICON[d.name] ?? 'globe'));
const domChip = (d) => (d.busy ? h('span', { className: 'chip' }, 'Wird umgestellt') : d.extra && !d.own ? h('span', { className: 'chip' }, 'Ohne Repository') : h('span', { className: `chip ${d.probe.up ? 'up' : 'down'}` }, d.probe.up ? 'Erreichbar' : 'Gestört'));
const domSource = (d) => (d.own ? `Eigenes GitHub: ${d.own.repo}` : d.shared ? `Gemeinsamer Bot${d.github ? `: ${d.github.repo}` : ''}` : d.extra ? 'Noch kein Repository verbunden' : `Eigenes System${d.github ? `: ${d.github.repo}` : ''}`);
async function loadDomains() { const r = await api('/api/domains'); S.doms = r.domains; S.domain = r.domain; }
async function openDomain(page) {
  S.page = page;
  history.replaceState(null, '', page === 'domains' ? '#domains' : `#domain-${page}`);
  render(true);
  try { await loadDomains(); } catch (e) { if (!e.auth) { toast(e.message); if (!S.doms) $('#main').replaceChildren(h('p', { className: 'empty' }, e.message)); } return; }
  if (S.page === page) render(true);
}
function showResult(ok, title, r) { $('#out-title').textContent = title; $('#out-text').textContent = (r.output || r.error || '(keine Ausgabe)').trim(); $('#out').showModal(); }

function domainList() {
  const own = S.doms.filter((d) => !d.shared && !(d.extra && !d.own)).length, live = S.doms.filter((d) => !(d.extra && !d.own));
  return [h('header', { className: 'page-h' }, h('div', {}, h('h1', {}, 'Domains'), h('p', {}, 'Jede Adresse steht für sich. Ohne eigenes Repository liefert sie der gemeinsame Bot aus.')),
    h('button', { className: 'btn btn-primary', type: 'button', onclick: openAdd }, icon('plus'), 'Subdomain')),
  h('dl', { className: 'sum' }, h('div', {}, h('dt', {}, 'Adressen'), h('dd', {}, String(S.doms.length))), h('div', {}, h('dt', {}, 'Erreichbar'), h('dd', {}, String(live.filter((d) => d.probe.up).length))), h('div', {}, h('dt', {}, 'Eigenes System'), h('dd', {}, String(own)))),
  h('ul', { className: 'doms' }, S.doms.map((d) => h('li', {}, h('button', { className: 'dom', type: 'button', onclick: () => openDomain(d.name) }, domTile(d), h('span', { style: 'min-width:0' }, h('b', {}, d.hosts[0]), h('small', {}, `${d.label}, ${domSource(d)}`)), domChip(d), icon('next')))))];
}

/** Knopf mit Rückfrage: erster Klick fragt, zweiter führt aus. */
function confirmBtn(cls, ic, label, ask, run) {
  const b = h('button', { className: `btn ${cls}`, type: 'button' }, icon(ic), h('span', {}, label));
  let t;
  b.addEventListener('click', () => {
    if (b.classList.contains('armed')) { clearTimeout(t); b.classList.remove('armed'); return run(b); }
    b.classList.add('armed'); b.lastChild.textContent = ask;
    t = setTimeout(() => { b.classList.remove('armed'); b.lastChild.textContent = label; }, 4000);
  });
  return b;
}
function domainPage(d) {
  const s = S.list.find((x) => x.container === d.container);
  const p = d.probe, old = d.own ?? (S.draft?.name === d.name ? S.draft : {}); // draft: Eingaben nach einem gescheiterten Anlegen
  const act = async (b, path, body, busyText, okText) => {
    b.disabled = true; b.replaceChildren(icon('load', 'spin'), h('span', {}, busyText));
    try { const r = await api(`/api/domains/${d.name}/${path}`, body); if (r.ok) toast(okText); else showResult(false, 'Das hat nicht geklappt', r); } catch (e) { toast(e.message); }
    await refresh(); openDomain(path === 'release' && d.extra ? 'domains' : d.name);
  };
  const field = (label, attrs) => { const i = h('input', { autocomplete: 'off', spellcheck: false, autocapitalize: 'none', ...attrs }); return [i, h('label', { className: 'fld' }, h('span', {}, label), i)]; };
  const [repo, repoF] = field('Repository', { type: 'text', value: old.repo ?? '', placeholder: 'Besitzer/Name oder GitHub-Adresse' });
  const [branch, branchF] = field('Branch', { type: 'text', value: old.branch || 'main' });
  const [port, portF] = field('Port', { type: 'text', inputMode: 'numeric', value: String(old.port || 3000) });
  const connect = confirmBtn('btn-primary', 'git', d.own ? 'Speichern und neu bauen' : 'GitHub verbinden', 'Klick zum Bestätigen', (b) => act(b, 'connect', { repo: repo.value, branch: branch.value, port: port.value }, 'Wird gebaut, das dauert einige Minuten …', `${d.hosts[0]} läuft jetzt mit eigenem Repository`));
  return [h('button', { className: 'btn back', type: 'button', onclick: () => openDomain('domains') }, icon('next'), 'Alle Domains'),
    h('header', { className: 'dom-h' }, domTile(d), h('div', { style: 'min-width:0' }, h('h1', {}, d.hosts[0]), h('p', {}, d.label, domChip(d)))),
    h('dl', { className: 'facts' },
      h('div', { className: 'fact' }, h('dt', {}, 'Von außen'), h('dd', {}, d.extra && !d.own ? 'Noch nicht eingerichtet' : p.up ? `Antwort ${p.code} in ${p.ms} ms` : `Keine gültige Antwort: ${p.error ?? p.code}`)),
      h('div', { className: 'fact' }, h('dt', {}, 'Ausgeliefert von'), h('dd', {}, d.container ?? 'niemandem')),
      h('div', { className: 'fact' }, h('dt', {}, 'Repository'), h('dd', {}, d.github ? h('a', { href: `https://github.com/${d.github.repo}`, target: '_blank', rel: 'noopener' }, `${d.github.repo} (${d.github.branch ?? 'main'})`) : 'keines'))),
    h('div', { className: 'cards' },
      d.switchable
        ? h('article', { className: 'card' }, h('h3', {}, d.own ? 'Eigenes GitHub' : 'Eigenes GitHub verbinden'),
          h('p', {}, d.own ? 'Diese Adresse läuft in einem eigenen Container. Jeder Push auf den Branch aktualisiert nur sie.' : 'Die Adresse bekommt einen eigenen Container aus diesem Repository. Alle anderen Domains bleiben, wie sie sind.'),
          repoF, h('div', { className: 'fld-2' }, branchF, portF), connect)
        : h('article', { className: 'card' }, h('h3', {}, 'Eigenes System'), h('p', {}, d.name === 'server' ? 'Das ist diese Verwaltung. Sie wird per SSH aktualisiert, damit sie sich nicht selbst abschaltet.' : s ? 'Diese Adresse hat schon einen eigenen Container. Repository, Konsole und Neustart findest du dort.' : `Der Container ${d.container} steht noch nicht in serverpanel/services.json.`)),
      h('article', { className: 'card' }, h('h3', {}, 'Steuern'),
        h('p', {}, s ? `${s.label}: ${statusText(s)}.` : 'Für diese Adresse läuft noch nichts.', d.shared ? ' Ein Neustart dort betrifft alle gemeinsamen Domains.' : ''),
        h('div', { className: 'acts' }, h('a', { className: 'btn', href: `https://${d.hosts[0]}`, target: '_blank', rel: 'noopener' }, icon('ext'), 'Öffnen'),
          s && h('button', { className: 'btn', type: 'button', onclick: () => { S.page = null; S.sel = s.container; history.replaceState(null, '', `#${s.container}`); render(true); } }, icon('server'), 'Zum System'),
          (d.own || d.extra) && confirmBtn('btn-danger', d.extra ? 'stop' : 'restart', d.extra ? 'Subdomain entfernen' : 'Zurück zum Bot', 'Klick zum Bestätigen', (b) => act(b, 'release', {}, 'Wird umgestellt …', d.extra ? 'Subdomain entfernt' : 'Der gemeinsame Bot liefert die Adresse wieder aus')))),
      d.switchable && h('article', { className: 'card' }, h('h3', {}, 'So muss das Repository aussehen'),
        h('ol', {}, h('li', {}, 'Mit Dockerfile wird es genau so gebaut. Ohne Dockerfile gehen auch ein Node-Projekt mit „npm start“ oder fertige Seiten mit index.html.'), h('li', {}, 'Die Anwendung hört auf den Port aus der Umgebungsvariable PORT.'), h('li', {}, 'Umgeschaltet wird erst, wenn die neue Version antwortet. Sonst bleibt alles beim Alten.'))),
      d.extra && h('article', { className: 'card' }, h('h3', {}, 'DNS-Eintrag'), h('p', {}, `Mit dem Eintrag *.${S.domain} bei Cloudflare ist nichts zu tun: Neue Adressen laufen automatisch über den Tunnel, HTTPS macht Cloudflare. Nur wenn ${d.hosts[0]} dort schon einen eigenen Eintrag hat, gilt der zuerst.`)))];
}
// Neue Subdomain: Adresse, Repository, Container, Proxy und HTTPS in einem Schritt. Das Repository wird nach dem Muster <Besitzer>/ayvo-<subdomain> vorgeschlagen.
const addForm = $('#add-form'), AF = addForm.elements;
let repoTyped = false, adding = false;
function owner() { const n = {}; for (const d of S.doms ?? []) if (d.own) { const o = d.own.repo.split('/')[0]; n[o] = (n[o] ?? 0) + 1; } return Object.entries(n).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'ayvohome'; }
function suggest() {
  const n = AF.name.value.trim().toLowerCase();
  $('#add-host').textContent = `${n || 'name'}.${S.domain}`;
  if (!repoTyped) AF.repo.value = n ? `${owner()}/ayvo-${n}` : '';
  const [o, r] = AF.repo.value.trim().split('/');
  $('#add-new').href = `https://github.com/new?${new URLSearchParams({ owner: o || owner(), name: r || '' })}`;
  $('#add-go').textContent = AF.repo.value.trim() ? 'Anlegen und starten' : 'Nur Adresse anlegen';
}
function openAdd() { if (!adding) { addForm.reset(); repoTyped = false; $('#add-state').textContent = ''; suggest(); } $('#add').showModal(); AF.name.focus(); }
AF.name.addEventListener('input', suggest);
AF.repo.addEventListener('input', () => { repoTyped = true; suggest(); });
addForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (adding) return;
  const b = { name: AF.name.value.trim().toLowerCase(), label: AF.label.value, repo: AF.repo.value.trim(), branch: AF.branch.value.trim(), port: AF.port.value.trim() }, go = $('#add-go');
  adding = true; go.disabled = true;
  if (b.repo) { go.textContent = 'Wird gebaut …'; $('#add-state').textContent = 'Holt das Repository, baut den Container und richtet Proxy und HTTPS ein. Das kann einige Minuten dauern, du kannst das Fenster schließen.'; }
  try {
    const r = await api('/api/domains', b);
    S.draft = r.ok ? null : b;
    $('#add').close(); await refresh(); await openDomain(b.name);
    if (!r.ok) showResult(false, 'Adresse angelegt, aber der Start hat nicht geklappt', r);
    else toast(!b.repo ? 'Adresse angelegt' : r.dns ? `${b.name}.${S.domain} läuft` : 'Läuft. Es fehlt nur noch der DNS-Eintrag.');
  } catch (err) { $('#add-state').textContent = err.message; } finally { adding = false; go.disabled = false; suggest(); }
});

// ---------- Zugriff: wer in die Verwaltung darf (nur Inhaber) ----------
const accForm = $('#acc-form'), CF = accForm.elements;
let accPerson = null;
const sysLabel = (c) => S.acc.systems.find((s) => s.container === c)?.label ?? c;
const accSystems = (p) => [...new Set([...p.fixed, ...p.containers])];
async function loadAccess() { S.acc = await api('/api/access'); }
async function openAccess() {
  S.page = '@zugriff';
  history.replaceState(null, '', '#zugriff');
  render(true);
  try { await loadAccess(); } catch (e) { if (!e.auth) { toast(e.message); if (!S.acc) $('#main').replaceChildren(h('p', { className: 'empty' }, e.message)); } return; }
  if (S.page === '@zugriff') render(true);
}
function accessPage() {
  const rank = (p) => (p.owner ? 0 : p.admin ? 1 : 2), people = [...S.acc.people].sort((a, b) => rank(a) - rank(b) || (a.name ?? a.id).localeCompare(b.name ?? b.id, 'de'));
  const row = (p) => {
    const list = accSystems(p), what = p.owner ? 'Fest eingetragen in ADMIN_IDS' : p.admin ? 'Alle Systeme und Domains' : list.length ? list.map(sysLabel).join(', ') : 'Kein System mehr ausgewählt';
    const inner = [h('span', { className: `dom-ic c-${p.owner ? 'yellow' : p.admin ? 'violet' : 'blue'}`, 'aria-hidden': 'true' }, icon('people')),
      h('span', { style: 'min-width:0' }, h('b', {}, p.name ?? (p.id === S.acc.me ? 'Du' : p.owner ? 'Inhaber' : `ID ${p.id}`)), h('small', {}, what), h('small', {}, p.owner ? p.id : p.seen ? `${p.discord ? `${p.discord}, ` : ''}zuletzt angemeldet ${ago(p.seen)}` : p.saved ? 'Noch nie angemeldet' : 'Eingetragen in services.json')),
      h('span', { className: 'chip' }, p.owner ? 'Inhaber' : p.admin ? 'Alles' : list.length === 1 ? '1 System' : `${list.length} Systeme`)];
    return h('li', {}, p.owner ? h('div', { className: 'dom dom-fix' }, inner) : h('button', { className: 'dom', type: 'button', onclick: () => editAccess(p) }, inner, icon('next')));
  };
  return [h('header', { className: 'page-h' }, h('div', {}, h('h1', {}, 'Zugriff'), h('p', {}, 'Wer sich hier mit Discord anmelden darf und was die Person dann sieht. Änderungen gelten sofort.')),
    h('button', { className: 'btn btn-primary', type: 'button', onclick: () => editAccess(null) }, icon('plus'), 'Person')),
  h('ul', { className: 'doms people' }, people.map(row))];
}
function accRole() { const all = CF.role.value === 'alles'; $('#acc-part').hidden = all; $('#acc-all').hidden = !all; }
function editAccess(p) {
  accPerson = p; accForm.reset();
  $('#acc-title').textContent = p ? 'Zugriff ändern' : 'Person hinzufügen'; $('#acc-go').textContent = p ? 'Speichern' : 'Zugriff geben'; $('#acc-state').textContent = '';
  CF.name.value = p?.name ?? ''; CF.id.value = p?.id ?? ''; CF.id.readOnly = !!p; $('#acc-id').hidden = !!p; CF.role.value = p?.admin ? 'alles' : 'teil';
  $('#acc-list').replaceChildren(...S.acc.systems.map((s) => { const fix = !!p?.fixed.includes(s.container);
    return h('li', {}, h('label', { className: 'sw' }, h('span', {}, s.label, fix && h('small', {}, 'Fest in services.json')), h('input', { type: 'checkbox', role: 'switch', name: 'sys', value: s.container, checked: fix || !!p?.containers.includes(s.container), disabled: fix }))); }));
  $('#acc-del').replaceChildren(...(p?.saved ? [confirmBtn('btn-danger', 'stop', 'Zugriff entziehen', 'Klick zum Bestätigen', async (b) => {
    b.disabled = true;
    try { await api('/api/access/remove', { id: p.id }); $('#acc').close(); toast(p.fixed.length ? `${p.name}: nur noch die Rechte aus services.json` : `${p.name} hat keinen Zugriff mehr`); openAccess(); } catch (e) { $('#acc-state').textContent = e.message; b.disabled = false; b.lastChild.textContent = 'Zugriff entziehen'; }
  })] : []));
  accRole(); $('#acc').showModal(); if (!p) CF.name.focus();
}
accForm.addEventListener('change', () => { accRole(); $('#acc-state').textContent = ''; });
accForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const go = $('#acc-go'), body = { id: CF.id.value.trim(), name: CF.name.value.trim(), admin: CF.role.value === 'alles', isNew: !accPerson, containers: [...accForm.querySelectorAll('[name=sys]:checked:not(:disabled)')].map((i) => i.value) };
  go.disabled = true;
  try { await api('/api/access', body); $('#acc').close(); toast(accPerson ? 'Gespeichert' : `${body.name} kann sich jetzt anmelden`); openAccess(); } catch (err) { $('#acc-state').textContent = err.message; } finally { go.disabled = false; }
});

// ---------- Zeichnen ----------
function render(full) {
  clearInterval(S.logTimer);
  renderRack();
  if (S.page) {
    if (!full) return; // Eingaben nicht unterbrechen
    if (S.page === '@zugriff') { $('#main').replaceChildren(...(S.acc ? accessPage() : [h('p', { className: 'empty' }, 'Lade Personen …')])); return; }
    const d = S.doms?.find((x) => x.name === S.page);
    $('#main').replaceChildren(...(!S.doms ? [h('p', { className: 'empty' }, 'Prüfe alle Adressen …')] : d ? domainPage(d) : domainList()));
    return;
  }
  const s = current();
  if (!s) { $('#main').replaceChildren(h('p', { className: 'empty' }, 'In serverpanel/services.json ist noch kein System eingetragen.')); return; }
  if (!full && S.tab !== 'overview') { $('#main').firstChild?.replaceWith(header(s)); return; } // Konsole und GitHub nicht unterbrechen
  const view = h('div', { className: 'view', id: 'view', role: 'tabpanel', 'aria-labelledby': `tab-${S.tab}` });
  $('#main').replaceChildren(header(s), tabs(), view);
  if (S.tab === 'overview') view.append(overview(s));
  else if (S.tab === 'console') view.append(consoleView(s));
  else gitView(s, view);
  if (!full) view.style.animation = 'none';
}

async function refresh() {
  try {
    const { services, owner, mail } = await api('/api/services');
    $('#gate').hidden = true;
    S.list = services; S.owner = !!owner; S.mail = !!mail;
    for (const s of services) {
      const hs = (S.hist[s.container] ??= { cpu: [], mem: [] });
      if (s.cpu != null) { hs.cpu = [...hs.cpu, s.cpu].slice(-40); hs.mem = [...hs.mem, s.mem / 1048576].slice(-40); }
    }
    const want = location.hash.slice(1);
    if (!S.list.some((s) => s.container === S.sel)) S.sel = S.list.find((s) => s.container === want)?.container ?? S.list[0]?.container ?? null;
    return true;
  } catch (e) { if (!e.auth) toast(e.message); return false; }
}

// ---------- Anmeldung mit E-Mail ----------
/** Zwei Schritte in box: E-Mail und Passwort, dann der Code. base: '/mail' (anmelden) oder '/api/mail' (für sich freischalten). */
function mailForm(box, { base, intro, button, done, back }, email = '') {
  const field = (label, attrs) => h('label', { className: 'fld' }, h('span', {}, label), h('input', { required: true, ...attrs }));
  const step = (text, fields, label, send, link) => {
    const err = h('p', { className: 'mail-err', role: 'alert' }), go = h('button', { className: 'btn btn-primary', type: 'submit' }, label);
    const form = h('form', { onsubmit: async (e) => {
      e.preventDefault(); err.textContent = ''; go.disabled = true;
      try { await send(Object.fromEntries(new FormData(form))); } catch (x) { err.textContent = x.message; } finally { go.disabled = false; }
    } }, h('p', { className: 'hint' }, ...text), ...fields, err, go, link && h('button', { className: 'btn', type: 'button', onclick: link[1] }, link[0]));
    box.replaceChildren(form); form.querySelector('input:placeholder-shown, input')?.focus();
  };
  const post = async (path, body) => {
    const r = await fetch(`${base}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null), j = await r?.json().catch(() => null);
    if (!r?.ok) throw new Error(j?.error ?? 'Der Server ist gerade nicht erreichbar.');
  };
  step(intro, [field('E-Mail', { name: 'email', type: 'email', autocomplete: 'username', maxLength: 254, value: email }), field('Passwort', { name: 'password', type: 'password', autocomplete: 'current-password', maxLength: 200 })], 'Weiter', async (f) => {
    await post('login', f);
    step(['Wir haben einen Code an ', h('strong', {}, f.email), ' geschickt. Er gilt 10 Minuten.'], [field('Code aus der Mail', { name: 'code', inputMode: 'numeric', autocomplete: 'one-time-code', pattern: '\\s*([0-9]\\s*){6}', title: '6 Ziffern', maxLength: 12, className: 'code-in' })], button, async (c) => { await post('code', c); done(); }, ['Zurück', () => mailForm(box, { base, intro, button, done, back }, f.email)]);
  }, back);
}
const kontoLink = (label) => h('a', { href: `https://${location.hostname.replace(/^[^.]+/, 'team')}/konto`, target: '_blank', rel: 'noopener' }, label);
function openMail(asked) {
  const box = $('#mail-body'), close = () => $('#mail').close();
  const allow = () => mailForm(box, { base: '/api/mail', button: 'Freischalten', back: ['Später', close],
    intro: [asked ? 'Willst du dich hier auch mit E-Mail anmelden können? ' : '', 'Es gelten E-Mail und Passwort aus dem Team-Panel. Bestätige sie einmal, dann ist der Zugang frei. ', kontoLink('Noch nichts hinterlegt?')],
    done: () => { S.mail = true; close(); toast('E-Mail-Anmeldung ist freigeschaltet'); } });
  if (S.mail) box.replaceChildren(h('div', {}, h('p', { className: 'hint' }, 'Du kannst dich hier mit E-Mail, Passwort und Code anmelden. Setzt du im Team-Panel ein neues Passwort, musst du es hier noch einmal freischalten.'),
    h('button', { className: 'btn', type: 'button', onclick: allow }, 'Neu freischalten'),
    h('button', { className: 'btn btn-danger', type: 'button', onclick: async () => { try { await api('/api/mail/remove', true); S.mail = false; close(); toast('E-Mail-Anmeldung ist abgeschaltet'); } catch (e) { toast(e.message); } } }, 'Abschalten')));
  else allow();
  $('#mail').showModal(); box.querySelector('input')?.focus();
}
for (const b of document.querySelectorAll('[data-mail-open]')) b.addEventListener('click', () => openMail());
$('#gate-mail').addEventListener('click', () => {
  const box = $('#gate-form'), show = (on) => { box.hidden = !on; for (const e of [$('#gate-mail'), $('#gate .btn-primary[href]')]) e.hidden = on; };
  show(true);
  mailForm(box, { base: '/mail', button: 'Anmelden', intro: ['Danach schicken wir dir einen Code per Mail.'], done: () => location.replace('/'), back: ['Mit Discord anmelden', () => { box.replaceChildren(); show(false); }] });
});
const askMail = new URLSearchParams(location.search).has('mail');
if (askMail) history.replaceState(null, '', `/${location.hash}`);

if (await refresh()) {
  const m = location.hash.match(/^#domain(?:s|-(.+))$/);
  if (location.hash === '#zugriff' && S.owner) openAccess();
  else if (m && S.list.some((s) => s.admin)) openDomain(m[1] ? decodeURIComponent(m[1]) : 'domains'); else render(true);
  if (askMail && !S.mail) openMail(true);
}
setInterval(async () => { if (document.hidden || $('#out').open || $('#add').open || $('#acc').open || !(await refresh())) return; render(false); }, 8000);
