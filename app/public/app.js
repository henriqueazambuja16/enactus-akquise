'use strict';

// ---------- Konstanten ----------
const PHASEN = ['neu', 'kontaktiert', 'im_gespraech', 'angebot', 'gewonnen', 'verloren'];
const AKTIVE = PHASEN.slice(0, 4);
const FINAL = ['gewonnen', 'verloren'];
const PHASE_LABEL = {
  neu: 'Neu', kontaktiert: 'Kontaktiert', im_gespraech: 'Im Gespräch', angebot: 'Angebot', gewonnen: 'Gewonnen', verloren: 'Verloren',
};
// Alte Phasennamen (vor der Umstellung auf 6 Phasen) nur für die Anzeige zuordnen.
const ALTE_PHASEN = { identifiziert: 'neu', recherchiert: 'neu', geantwortet: 'im_gespraech', termin: 'im_gespraech' };
const OFFEN = ['kontaktiert', 'im_gespraech', 'angebot'];
const LISTE_FILTER = { aktiv: 'Aktiv', abgeschlossen: 'Abgeschlossen', gewonnen: 'Gewonnen', verloren: 'Verloren', alle: 'Alle' };
const PAKETE = ['', 'Bronze', 'Silber', 'Gold', 'nicht-finanziell'];
const QUELLEN = ['', 'empfehlung', 'linkedin', 'website', 'event', 'alumni', 'professor', 'sonstiges'];
const KANAELE = ['LinkedIn', 'E-Mail', 'Telefon', 'Treffen', 'Event', 'Kontaktformular', 'Sonstiges'];

const state = {
  view: 'pipeline',
  heute: '',
  liste: [],
  suche: '',
  offen: null,        // geöffnetes Unternehmen {slug, felder, body, version}
  dirty: false,       // ungespeicherte Änderungen im Formular
  extern: false,      // Datei wurde von außen geändert, während dirty
  sort: { key: 'name', dir: 1 },
  listeFilter: 'aktiv',
  finalsOffen: false, // Bereich „Abgeschlossen“ im Board aufgeklappt
  claude: false,      // Claude Code auf diesem Rechner/Codespace verfügbar
  auftraege: [],      // laufende/fertige Claude-Aufträge
  ausgeblendet: new Set(),
};

// ---------- Hilfen ----------
const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = (v) => (v === '' || v == null || isNaN(Number(v)) ? '' : Number(v).toLocaleString('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }));
const num = (v) => (v === '' || v == null || isNaN(Number(v)) ? 0 : Number(v));
const datumDE = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : '');
function tageDiff(a, b) { return Math.round((Date.parse(a) - Date.parse(b)) / 86400000); }
function aktiv(f) { return !FINAL.includes(f.phase); }
function phaseIndex(p) { const i = PHASEN.indexOf(p); return i === -1 ? 0 : i; }

async function api(pfad, opts = {}) {
  const res = await fetch(`/api/${pfad}`, {
    ...opts,
    headers: opts.body ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const daten = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(daten.fehler || `Fehler ${res.status}`);
    e.status = res.status;
    throw e;
  }
  return daten;
}

let toastTimer;
function toast(text, fehler = false) {
  const t = $('#toast');
  t.textContent = text;
  t.classList.toggle('err', fehler);
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, fehler ? 5000 : 2200);
}

async function kopiere(text, hinweis = 'Kopiert – in Claude Code einfügen') {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    document.execCommand('copy'); ta.remove();
  }
  toast(hinweis);
}

function treffer(u) {
  if (!state.suche) return true;
  const f = u.felder;
  const hay = [f.name, f.branche, f.kontakt_name, f.paket, f.phase, u.slug].join(' ').toLowerCase();
  return hay.includes(state.suche.toLowerCase());
}

function faellig(f) {
  const d = f.datum_naechster_schritt;
  if (!aktiv(f) || !/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return null;
  return tageDiff(state.heute, d); // >0 überfällig, 0 heute, <0 zukünftig
}

// ---------- Mini-Markdown ----------
function inline(s) {
  let t = esc(s);
  t = t.replace(/`([^`]+)`/g, '<code>$1</code>');
  t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  t = t.replace(/(^|[\s(])(https?:\/\/[^\s<)]+)/g, '$1<a href="$2" target="_blank" rel="noopener noreferrer">$2</a>');
  t = t.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  t = t.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
  return t;
}

function markdown(src) {
  const lines = String(src || '').replace(/<!--[\s\S]*?-->/g, '').split('\n');
  let html = '', liste = false, para = [], code = null;
  const flushP = () => { if (para.length) { html += `<p>${inline(para.join(' '))}</p>`; para = []; } };
  const flushL = () => { if (liste) { html += '</ul>'; liste = false; } };
  for (const line of lines) {
    if (code !== null) {
      if (/^```/.test(line)) { html += `<pre>${esc(code.join('\n'))}</pre>`; code = null; } else code.push(line);
      continue;
    }
    if (/^```/.test(line)) { flushP(); flushL(); code = []; continue; }
    if (/^\s*$/.test(line)) { flushP(); flushL(); continue; }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h) { flushP(); flushL(); html += `<h4>${inline(h[2])}</h4>`; continue; }
    const li = line.match(/^\s*[-*]\s+(.*)$/) || line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (li) { flushP(); if (!liste) { html += '<ul>'; liste = true; } html += `<li>${inline(li[1])}</li>`; continue; }
    if (/^---+\s*$/.test(line)) { flushP(); flushL(); html += '<hr>'; continue; }
    flushL(); para.push(line.trim());
  }
  if (code !== null) html += `<pre>${esc(code.join('\n'))}</pre>`;
  flushP(); flushL();
  return html;
}

// Gleiche Regel wie im Server: Quelle (URL) oder ausgefüllter Punkt unter „## Recherche“.
function hatRechercheText(text) {
  const t = String(text || '').replace(/<!--[\s\S]*?-->/g, '');
  if (/https?:\/\//.test(t)) return true;
  return t.split('\n').some((l) => {
    const x = l.replace(/^\s*[-*]\s*/, '').trim();
    if (!x) return false;
    const i = x.indexOf(':');
    return i === -1 ? true : x.slice(i + 1).trim() !== '';
  });
}

function abschnitte(body) {
  const out = {};
  let name = '_', buf = [];
  for (const line of String(body || '').split('\n')) {
    const m = line.match(/^##\s+(.+?)\s*$/);
    if (m) { out[name] = buf.join('\n'); name = m[1]; buf = []; } else buf.push(line);
  }
  out[name] = buf.join('\n');
  return out;
}

// ---------- Kennzahlen ----------
function renderKpis() {
  const alle = state.liste.map((u) => u.felder);
  // Antwortquote = geantwortet ÷ kontaktiert.
  // Geantwortet: im_gespraech, angebot, gewonnen + verloren nach einer Antwort (phase_vor_verlust im_gespraech/angebot).
  // Kontaktiert: kontaktiert + alle oben + verloren nach dem Kontakt (phase_vor_verlust kontaktiert).
  // Verlorene ohne phase_vor_verlust zählen nicht mit (unbekannt, wie weit sie kamen).
  const vor = (f) => f.phase_vor_verlust || '';
  const geantwortet = alle.filter((f) => ['im_gespraech', 'angebot', 'gewonnen'].includes(f.phase)
    || (f.phase === 'verloren' && ['im_gespraech', 'angebot'].includes(vor(f)))).length;
  const kontaktiert = geantwortet + alle.filter((f) => f.phase === 'kontaktiert'
    || (f.phase === 'verloren' && vor(f) === 'kontaktiert')).length;
  const quote = kontaktiert ? Math.round((geantwortet / kontaktiert) * 100) : null;
  const ohneAngabe = alle.filter((f) => f.phase === 'verloren' && !vor(f)).length;
  const offenSumme = alle.filter((f) => OFFEN.includes(f.phase)).reduce((s, f) => s + num(f.erwarteter_betrag), 0);
  const gewonnen = alle.filter((f) => f.phase === 'gewonnen');
  const geschlossen = alle.reduce((s, f) => s + num(f.abgeschlossener_betrag), 0);
  const ueberfaellig = alle.filter((f) => (faellig(f) ?? -1) >= 0).length;
  const kpi = (label, value, hint = '') => `<div class="kpi"><div class="label">${label}</div><div class="value">${value}</div><div class="hint">${hint}</div></div>`;
  $('#kpis').innerHTML =
    kpi('Unternehmen', alle.length, `${alle.filter(aktiv).length} aktiv`) +
    kpi('Offene Chancen', eur(offenSumme) || '0 €', 'erwartet, Kontaktiert bis Angebot') +
    kpi('Abgeschlossen', eur(geschlossen) || '0 €', `${gewonnen.length} gewonnen`) +
    kpi('Antwortquote', quote == null ? '–' : `${quote} %`, `${geantwortet} von ${kontaktiert} kontaktierten${ohneAngabe ? ` · ${ohneAngabe} verloren ohne Phase nicht gezählt` : ''}`) +
    kpi('Heute fällig', ueberfaellig, 'heute oder überfällig');
  const c = $('#heute-count');
  c.textContent = ueberfaellig; c.hidden = ueberfaellig === 0;
}

// ---------- Pipeline ----------
function cardHtml(u) {
  const f = u.felder;
  const d = faellig(f);
  const fit = Number(f.fit) || 0;
  let next = '';
  if (aktiv(f) && (f.naechster_schritt || f.datum_naechster_schritt)) {
    const cls = d == null ? '' : d > 0 ? 'late' : d === 0 ? 'today' : '';
    const wann = d == null ? '' : d > 0 ? `${d} T. überfällig` : d === 0 ? 'heute' : datumDE(f.datum_naechster_schritt);
    next = `<div class="next ${cls}">${wann ? `<strong>${esc(wann)}</strong> · ` : ''}${esc(f.naechster_schritt || 'Nächster Schritt fehlt')}</div>`;
  } else if (aktiv(f)) {
    next = `<div class="next late">Kein nächster Schritt</div>`;
  } else if (f.phase === 'verloren' && f.verlustgrund) {
    next = `<div class="next">${esc(f.verlustgrund)}</div>`;
  }
  const betrag = f.phase === 'gewonnen' ? f.abgeschlossener_betrag || f.erwarteter_betrag : f.erwarteter_betrag;
  return `<button class="card" draggable="true" data-slug="${esc(u.slug)}">
    <div class="name">${esc(f.name || u.slug)}</div>
    <div class="branche">${esc(f.branche || '')}</div>
    <div class="meta">
      ${fit ? `<span class="fit" title="Fit ${fit}/5">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= fit ? 'on' : ''}"></i>`).join('')}</span>` : ''}
      ${f.paket ? `<span class="badge ${esc(f.paket)}">${esc(f.paket)}</span>` : ''}
      ${u.recherchiert ? '<span class="badge research" title="Recherche mit Quellen gespeichert">recherchiert</span>' : ''}
      ${u.fehlerhaft ? '<span class="badge late">Frontmatter fehlt</span>' : ''}
      <span class="euro">${eur(betrag)}</span>
    </div>
    ${next}
  </button>`;
}

function spalte(p) {
  const items = state.liste.filter((u) => u.felder.phase === p && treffer(u));
  const summe = items.reduce((s, u) => s + num(p === 'gewonnen' ? u.felder.abgeschlossener_betrag : u.felder.erwarteter_betrag), 0);
  return `<div class="column" data-phase="${p}">
    <header><h2>${PHASE_LABEL[p]}</h2><span class="n">${items.length}</span></header>
    ${summe ? `<div class="sum">${eur(summe)}</div>` : ''}
    <div class="cards">${items.length ? items.map(cardHtml).join('') : '<div class="empty-col">–</div>'}</div>
  </div>`;
}

function renderPipeline() {
  const el = $('#view-pipeline');
  const zahl = (p) => state.liste.filter((u) => u.felder.phase === p && treffer(u)).length;
  const gewonnenSumme = state.liste.filter((u) => u.felder.phase === 'gewonnen' && treffer(u)).reduce((s, u) => s + num(u.felder.abgeschlossener_betrag), 0);
  el.innerHTML = `
    <div class="board">${AKTIVE.map(spalte).join('')}</div>
    <details class="finals" id="finals" ${state.finalsOffen ? 'open' : ''}>
      <summary>
        <span class="finals-title">Abgeschlossen</span>
        <span class="drop-chip won" data-phase="gewonnen" title="Karte hierher ziehen">Gewonnen · ${zahl('gewonnen')}${gewonnenSumme ? ` · ${eur(gewonnenSumme)}` : ''}</span>
        <span class="drop-chip lost" data-phase="verloren" title="Karte hierher ziehen">Verloren · ${zahl('verloren')}</span>
        <span class="finals-hint">${state.finalsOffen ? 'zuklappen' : 'aufklappen'}</span>
      </summary>
      <div class="board finals-board">${FINAL.map(spalte).join('')}</div>
    </details>`;
  $('#finals').addEventListener('toggle', (e) => {
    state.finalsOffen = e.target.open;
    e.target.querySelector('.finals-hint').textContent = state.finalsOffen ? 'zuklappen' : 'aufklappen';
  });
}

// Drag & Drop zwischen Spalten
let dragSlug = null;
document.addEventListener('dragstart', (e) => {
  const card = e.target.closest?.('.card');
  if (!card) return;
  dragSlug = card.dataset.slug;
  card.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', dragSlug);
});
const ZIEL = '.column[data-phase], .drop-chip[data-phase]';
document.addEventListener('dragend', (e) => { e.target.closest?.('.card')?.classList.remove('dragging'); document.querySelectorAll('.drop').forEach((c) => c.classList.remove('drop')); });
document.addEventListener('dragover', (e) => {
  const col = e.target.closest?.(ZIEL);
  if (!col || !dragSlug) return;
  e.preventDefault();
  document.querySelectorAll('.drop').forEach((c) => c !== col && c.classList.remove('drop'));
  col.classList.add('drop');
});
document.addEventListener('drop', async (e) => {
  const col = e.target.closest?.(ZIEL);
  if (!col || !dragSlug) return;
  e.preventDefault();
  col.classList.remove('drop');
  const slug = dragSlug; dragSlug = null;
  const u = state.liste.find((x) => x.slug === slug);
  if (u) await phaseWechseln(u, col.dataset.phase);
});

async function phaseWechseln(u, neu) {
  const alt = u.felder.phase;
  if (neu === alt) return;
  const felder = { phase: neu };
  if (neu !== 'verloren' && phaseIndex(neu) < phaseIndex(alt) && alt !== 'verloren') {
    const ok = await frage('Phase zurücksetzen?', `Phasen gehen normalerweise nicht zurück. „${PHASE_LABEL[alt]}“ → „${PHASE_LABEL[neu]}“ trotzdem setzen?`);
    if (!ok) return;
  }
  if (neu === 'verloren') {
    const grund = await eingabe('Warum verloren?', 'Der Grund hilft, aus Absagen zu lernen.', u.felder.verlustgrund || '');
    if (grund === null) return;
    felder.verlustgrund = grund;
  }
  if (neu === 'gewonnen') {
    const betrag = await eingabe('Abgeschlossener Betrag (€)', 'Nur Zahl, z. B. 1500. Denk an den Impact-Report – er sichert die Verlängerung.', u.felder.abgeschlossener_betrag || u.felder.erwarteter_betrag || '', 'number');
    if (betrag === null) return;
    felder.abgeschlossener_betrag = betrag;
  }
  try {
    await api(`unternehmen/${encodeURIComponent(u.slug)}`, { method: 'PATCH', body: { felder, version: u.version } });
    toast(`${u.felder.name || u.slug}: ${PHASE_LABEL[neu]}`);
    await ladeListe();
    if (state.offen?.slug === u.slug) await oeffne(u.slug, true);
  } catch (err) {
    toast(err.message, true);
    await ladeListe();
  }
}

// ---------- Heute ----------
function renderHeute() {
  const aktive = state.liste.filter((u) => aktiv(u.felder) && treffer(u));
  const faelligeU = aktive.filter((u) => (faellig(u.felder) ?? -1) >= 0).sort((a, b) => faellig(b.felder) - faellig(a.felder));
  const ohne = aktive.filter((u) => !/^\d{4}-\d{2}-\d{2}$/.test(u.felder.datum_naechster_schritt || ''));
  const bald = aktive.filter((u) => { const d = faellig(u.felder); return d != null && d < 0 && d >= -7; })
    .sort((a, b) => faellig(b.felder) - faellig(a.felder));
  const row = (u, rechts) => `<div class="row" data-slug="${esc(u.slug)}">
      <div><strong>${esc(u.felder.name || u.slug)}</strong><div class="muted">${esc(u.felder.kontakt_name || '')}</div></div>
      <div><span class="badge">${esc(PHASE_LABEL[u.felder.phase] || u.felder.phase || '')}</span></div>
      <div>${esc(u.felder.naechster_schritt || '–')}</div>
      <div>${rechts}</div>
    </div>`;
  let html = '<div class="heute">';
  html += `<h2>Fällig &amp; überfällig <span class="badge ${faelligeU.length ? 'late' : 'won'}">${faelligeU.length}</span></h2>`;
  html += faelligeU.length
    ? faelligeU.map((u) => { const d = faellig(u.felder); return row(u, d === 0 ? '<span class="badge">heute</span>' : `<span class="badge late">${d} Tage überfällig</span>`); }).join('')
    : '<div class="ok-box">Alles erledigt – heute ist nichts fällig. 🎉</div>';
  html += `<h2>Ohne nächsten Schritt <span class="badge">${ohne.length}</span></h2>`;
  html += ohne.length ? ohne.map((u) => row(u, '<span class="badge late">kein Datum</span>')).join('') : '<p class="muted">Jedes aktive Unternehmen hat einen nächsten Schritt.</p>';
  html += `<h2>Nächste 7 Tage <span class="badge">${bald.length}</span></h2>`;
  html += bald.length ? bald.map((u) => row(u, `<span class="muted">${datumDE(u.felder.datum_naechster_schritt)}</span>`)).join('') : '<p class="muted">Nichts geplant.</p>';
  html += `<h2>Mit Claude Code</h2><p class="muted">Für Vorschläge und Follow-up-Entwürfe: <button class="cmd" data-copy="/heute">/heute</button></p>`;
  html += '</div>';
  $('#view-heute').innerHTML = html;
}

// ---------- Liste ----------
function renderListe() {
  const cols = [
    ['name', 'Unternehmen'], ['phase', 'Phase'], ['fit', 'Fit'], ['paket', 'Paket'],
    ['erwarteter_betrag', 'Erwartet', 'num'], ['abgeschlossener_betrag', 'Abgeschl.', 'num'],
    ['datum_naechster_schritt', 'Nächster Schritt'], ['aktualisiert_am', 'Aktualisiert'],
  ];
  const { key, dir } = state.sort;
  const passt = {
    aktiv: (f) => aktiv(f), abgeschlossen: (f) => !aktiv(f),
    gewonnen: (f) => f.phase === 'gewonnen', verloren: (f) => f.phase === 'verloren', alle: () => true,
  }[state.listeFilter];
  const items = state.liste.filter((u) => treffer(u) && passt(u.felder)).slice().sort((a, b) => {
    let x = a.felder[key] ?? '', y = b.felder[key] ?? '';
    if (key === 'phase') { x = phaseIndex(x); y = phaseIndex(y); }
    else if (['fit', 'erwarteter_betrag', 'abgeschlossener_betrag'].includes(key)) { x = num(x); y = num(y); }
    else { x = String(x).toLowerCase(); y = String(y).toLowerCase(); }
    return (x > y ? 1 : x < y ? -1 : 0) * dir;
  });
  const zaehle = (k) => state.liste.filter((u) => treffer(u) && ({
    aktiv: aktiv(u.felder), abgeschlossen: !aktiv(u.felder), gewonnen: u.felder.phase === 'gewonnen',
    verloren: u.felder.phase === 'verloren', alle: true,
  })[k]).length;
  $('#view-liste').innerHTML = `<div class="filterbar" role="group" aria-label="Filter">
    ${Object.entries(LISTE_FILTER).map(([k, l]) => `<button class="chip" data-filter="${k}" aria-pressed="${state.listeFilter === k}">${l} <span>${zaehle(k)}</span></button>`).join('')}
  </div>
  <table>
    <thead><tr>${cols.map(([k, l, c]) => `<th class="${c || ''}" data-sort="${k}">${l}${key === k ? (dir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead>
    <tbody>${items.map((u) => { const f = u.felder; return `<tr data-slug="${esc(u.slug)}">
      <td><strong>${esc(f.name || u.slug)}</strong></td>
      <td>${esc(PHASE_LABEL[f.phase] || f.phase || '')}${f.phase === 'verloren' && f.phase_vor_verlust ? ` <span class="muted">(nach ${esc(PHASE_LABEL[f.phase_vor_verlust] || f.phase_vor_verlust)})</span>` : ''}${u.recherchiert ? ' <span class="badge research">recherchiert</span>' : ''}</td>
      <td>${esc(f.fit || '')}</td>
      <td>${f.paket ? `<span class="badge ${esc(f.paket)}">${esc(f.paket)}</span>` : ''}</td>
      <td class="num">${eur(f.erwarteter_betrag)}</td>
      <td class="num">${eur(f.abgeschlossener_betrag)}</td>
      <td>${datumDE(f.datum_naechster_schritt)} ${esc(f.naechster_schritt || '')}</td>
      <td>${datumDE(f.aktualisiert_am)}</td>
    </tr>`; }).join('') || `<tr><td colspan="${cols.length}" style="color:var(--muted)">Keine Unternehmen.</td></tr>`}</tbody>
  </table>`;
}

// ---------- Detail ----------
function feld(name, label, typ = 'text', opts = {}) {
  const v = state.offen.felder[name] ?? '';
  const cls = opts.full ? 'field full' : 'field';
  if (typ === 'select') {
    return `<div class="${cls}"><label for="f-${name}">${label}</label><select id="f-${name}" name="${name}">
      ${opts.werte.map((w) => `<option value="${esc(w)}" ${w === v ? 'selected' : ''}>${esc(opts.labels?.[w] ?? (w || '–'))}</option>`).join('')}
      ${v && !opts.werte.includes(v) ? `<option value="${esc(v)}" selected>${esc(v)}</option>` : ''}
    </select></div>`;
  }
  if (typ === 'textarea') {
    return `<div class="${cls}"><label for="f-${name}">${label}</label><textarea id="f-${name}" name="${name}" rows="2">${esc(v)}</textarea></div>`;
  }
  const extra = typ === 'number' ? 'min="0" step="1" inputmode="numeric"' : '';
  return `<div class="${cls}"><label for="f-${name}">${label}</label><input id="f-${name}" name="${name}" type="${typ}" value="${esc(v)}" ${extra}></div>`;
}

function renderDrawer() {
  const u = state.offen;
  if (!u) return;
  const f = u.felder;
  const s = abschnitte(u.body);
  const slug = u.slug;

  const verlaufLines = (s['Verlauf'] || '').replace(/<!--[\s\S]*?-->/g, '').split('\n').map((l) => l.replace(/^\s*[-*]\s+/, '').trim()).filter(Boolean);
  const verlaufHtml = verlaufLines.length
    ? `<ul class="timeline">${verlaufLines.map((l) => {
      const t = l.split(/\s+·\s+/);
      if (t.length >= 3 && /^\d{4}-\d{2}-\d{2}$/.test(t[0])) {
        return `<li><span class="date">${datumDE(t[0])}</span><span><span class="kanal">${esc(t[1])}</span> · ${inline(t[2])}${t[3] && t[3] !== '–' ? ` <span class="erg">→ ${inline(t.slice(3).join(' · '))}</span>` : ''}</span></li>`;
      }
      return `<li><span class="date"></span><span>${inline(l)}</span></li>`;
    }).join('')}</ul>`
    : '<p style="color:var(--muted)">Noch keine Einträge.</p>';

  // Entwürfe: je „### …“ ein Block
  const entwuerfe = [];
  let cur = null;
  for (const line of (s['Entwürfe'] || '').split('\n')) {
    const m = line.match(/^###\s+(.*)$/);
    if (m) { cur = { titel: m[1], text: [] }; entwuerfe.push(cur); } else if (cur) cur.text.push(line);
  }
  const entwurfHtml = entwuerfe.length
    ? entwuerfe.slice().reverse().map((d, i) => `<div class="draft"><header><strong>${esc(d.titel)}</strong>
        <button class="ghost small" data-copy-draft="${entwuerfe.length - 1 - i}">Text kopieren</button></header>
        <div class="md">${markdown(d.text.join('\n'))}</div></div>`).join('')
    : '<p style="color:var(--muted)">Noch keine Entwürfe. Lass Claude Code einen schreiben:</p>';
  state.entwuerfe = entwuerfe;

  const andere = Object.keys(s).filter((k) => !['_', 'Aufhänger', 'Recherche', 'Verlauf', 'Entwürfe'].includes(k) && s[k].trim());

  $('#drawer-inner').innerHTML = `
    <div class="d-head">
      <div>
        <h2>${esc(f.name || slug)} ${hatRechercheText(s['Recherche']) ? '<span class="badge research">recherchiert</span>' : ''}</h2>
        <div class="d-sub">${esc(f.branche || '')}${f.website ? ` · <a href="${esc(f.website)}" target="_blank" rel="noopener noreferrer">${esc(f.website.replace(/^https?:\/\//, ''))}</a>` : ''}${f.stadt ? ` · ${esc(f.stadt)}` : ''}</div>
        <div class="d-sub" style="font-size:12px">unternehmen/${esc(slug)}.md · aktualisiert ${datumDE(f.aktualisiert_am) || '–'}</div>
      </div>
      <button class="ghost close" id="d-close" aria-label="Schließen">✕</button>
    </div>
    ${state.extern ? `<div class="banner">Die Datei wurde gerade außerhalb geändert (z. B. von Claude Code). <button class="ghost small" id="d-reload">Neu laden</button></div>` : ''}

    <form id="d-form" autocomplete="off">
      <div class="grid">
        ${feld('phase', 'Phase', 'select', { werte: PHASEN, labels: PHASE_LABEL })}
        ${feld('paket', 'Paket', 'select', { werte: PAKETE })}
        ${feld('fit', 'Fit (1–5)', 'select', { werte: ['', '1', '2', '3', '4', '5'] })}
        ${feld('erwarteter_betrag', 'Erwarteter Betrag (€)', 'number')}
        ${feld('naechster_schritt', 'Nächster Schritt', 'text', { full: false })}
        ${feld('datum_naechster_schritt', 'Datum nächster Schritt', 'date')}
        ${f.phase === 'gewonnen' || f.abgeschlossener_betrag ? feld('abgeschlossener_betrag', 'Abgeschlossener Betrag (€)', 'number') : ''}
        ${f.phase === 'verloren' ? feld('phase_vor_verlust', 'Verloren nach Phase', 'select', { werte: ['', ...AKTIVE], labels: { '': 'unbekannt', ...PHASE_LABEL } }) : ''}
        ${f.phase === 'verloren' || f.verlustgrund ? feld('verlustgrund', 'Verlustgrund', 'text', { full: !(f.phase === 'gewonnen' || f.abgeschlossener_betrag) }) : ''}
      </div>
      <details style="margin-top:12px" ${f.kontakt_name ? 'open' : ''}>
        <summary style="cursor:pointer;color:var(--muted)">Kontakt ${f.kontakt_name ? `· ${esc(f.kontakt_name)}` : '(noch keiner)'}</summary>
        <div class="grid">
          ${feld('kontakt_name', 'Name')}
          ${feld('kontakt_position', 'Position')}
          ${feld('kontakt_email', 'Geschäftliche E-Mail', 'email')}
          ${feld('kontakt_linkedin', 'LinkedIn-URL', 'url')}
          ${feld('kontakt_quelle', 'Quelle (DSGVO)', 'select', { werte: QUELLEN })}
        </div>
      </details>
      <div class="savebar">
        <button class="primary" type="submit" id="d-save" disabled>Speichern</button>
        <span class="hint" id="d-hint">Änderungen werden direkt in die Markdown-Datei geschrieben.</span>
      </div>
    </form>

    <div class="d-section">
      <h3>Aufhänger</h3>
      ${s['Aufhänger']?.trim() ? `<div class="hook md">${markdown(s['Aufhänger'])}</div>` : '<p style="color:var(--muted)">Noch keiner – <code>/neues-unternehmen</code> recherchiert ihn.</p>'}
    </div>

    <div class="d-section">
      <h3>Mit Claude Code</h3>
      ${state.claude ? `<div class="cmds">
        ${[['linkedin', 'LinkedIn'], ['email', 'E-Mail'], ['followup', 'Follow-up'], ['onepager', 'One-Pager']].map(([k, l]) => `<button class="primary small" data-entwurf="${k}">Entwurf: ${l}</button>`).join('')}
      </div>
      <p style="color:var(--muted);font-size:12px;margin:6px 0 8px">Claude schreibt den Entwurf${f.paket && f.paket !== 'nicht-finanziell' ? ` (Paket ${esc(f.paket)})` : ''} direkt in diese Datei – er erscheint unten unter „Entwürfe“.</p>` : ''}
      <div class="cmds">
        ${state.claude ? '' : ['linkedin', 'email', 'followup', 'onepager'].map((k) => `<button class="cmd" data-copy="/entwurf ${esc(slug)} ${k}${f.paket && f.paket !== 'nicht-finanziell' ? ' ' + esc(f.paket) : ''}">/entwurf … ${k}</button>`).join('')}
        <button class="cmd" data-copy="/eintragen ${esc(slug)} ">/eintragen …</button>
        <button class="cmd" data-copy="/neues-unternehmen ${esc(f.name || slug)}">Recherche erneuern</button>
      </div>
      <p style="color:var(--muted);font-size:12px;margin:6px 0 0">Schwarze Buttons kopieren einen Befehl für Claude Code. Die Seite aktualisiert sich automatisch, wenn Claude die Datei ändert.</p>
    </div>

    <div class="d-section">
      <h3>Verlauf</h3>
      ${verlaufHtml}
      <form id="v-form" class="verlauf-form" autocomplete="off">
        <input type="date" name="datum" value="${esc(state.heute)}" required aria-label="Datum">
        <select name="kanal" aria-label="Kanal">${KANAELE.map((k) => `<option>${k}</option>`).join('')}</select>
        <input name="was" placeholder="Was ist passiert? (z. B. Kontaktanfrage an HR geschickt)" required aria-label="Was ist passiert">
        <input name="ergebnis" placeholder="Ergebnis (optional)" aria-label="Ergebnis">
        <select name="phase" aria-label="Phase danach">
          ${PHASEN.map((p) => `<option value="${p}" ${p === f.phase ? 'selected' : ''}>Phase → ${PHASE_LABEL[p]}</option>`).join('')}
        </select>
        <button class="ghost" type="submit">Eintragen</button>
      </form>
    </div>

    <div class="d-section">
      <h3>Entwürfe</h3>
      ${entwurfHtml}
    </div>

    <div class="d-section">
      <h3>Recherche</h3>
      <div class="md">${s['Recherche']?.trim() ? markdown(s['Recherche']) : '<p style="color:var(--muted)">Noch keine Recherche.</p>'}</div>
    </div>
    ${andere.map((k) => `<div class="d-section"><h3>${esc(k)}</h3><div class="md">${markdown(s[k])}</div></div>`).join('')}
  `;

  // Vorschlag für Phase nach Kanal: beim ersten Kontakt automatisch „kontaktiert“
  const vf = $('#v-form');
  if (f.phase === 'neu' || !PHASEN.includes(f.phase)) vf.phase.value = 'kontaktiert';

  const form = $('#d-form');
  form.addEventListener('input', () => { state.dirty = true; $('#d-save').disabled = false; $('#d-hint').textContent = 'Ungespeicherte Änderungen'; });
  form.addEventListener('submit', speichern);
  vf.addEventListener('submit', verlaufEintragen);
  $('#d-close').addEventListener('click', schliesse);
  $('#d-reload')?.addEventListener('click', () => { state.dirty = false; state.extern = false; oeffne(slug, true); });
}

async function oeffne(slug, behalteScroll = false) {
  try {
    const u = await api(`unternehmen/${encodeURIComponent(slug)}`);
    const scroll = $('#drawer').scrollTop;
    state.offen = u; state.dirty = false; state.extern = false;
    $('#drawer').hidden = false; $('#scrim').hidden = false;
    renderDrawer();
    $('#drawer').scrollTop = behalteScroll ? scroll : 0;
    if (location.hash !== `#${slug}`) history.replaceState(null, '', `#${slug}`);
  } catch (err) {
    toast(err.message, true);
  }
}

async function schliesse() {
  if (state.dirty && !(await frage('Änderungen verwerfen?', 'Du hast ungespeicherte Änderungen.'))) return;
  state.offen = null; state.dirty = false; state.extern = false;
  $('#drawer').hidden = true; $('#scrim').hidden = true;
  history.replaceState(null, '', location.pathname);
}

async function speichern(e) {
  e.preventDefault();
  const u = state.offen;
  const form = e.target;
  const felder = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    const alt = u.felder[el.name] ?? '';
    if (el.value.trim() !== String(alt)) felder[el.name] = el.value.trim();
  }
  if (!Object.keys(felder).length) { state.dirty = false; $('#d-save').disabled = true; return; }
  if (felder.phase && felder.phase !== 'verloren' && u.felder.phase !== 'verloren' && phaseIndex(felder.phase) < phaseIndex(u.felder.phase)) {
    if (!(await frage('Phase zurücksetzen?', 'Phasen gehen normalerweise nicht zurück. Trotzdem speichern?'))) return;
  }
  try {
    const neu = await api(`unternehmen/${encodeURIComponent(u.slug)}`, { method: 'PATCH', body: { felder, version: u.version } });
    state.offen = neu; state.dirty = false; state.extern = false;
    renderDrawer();
    toast('Gespeichert');
    await ladeListe();
  } catch (err) {
    toast(err.message, true);
    if (err.status === 409) { state.extern = true; renderDrawerBanner(); }
  }
}

function renderDrawerBanner() {
  if (!state.offen || $('#drawer-inner .banner')) return;
  const b = document.createElement('div');
  b.className = 'banner';
  b.innerHTML = 'Die Datei wurde außerhalb geändert (z. B. von Claude Code). <button class="ghost small">Neu laden (Änderungen verwerfen)</button>';
  b.querySelector('button').addEventListener('click', () => { state.dirty = false; state.extern = false; oeffne(state.offen.slug, true); });
  $('.d-head').after(b);
}

async function verlaufEintragen(e) {
  e.preventDefault();
  if (state.dirty) { toast('Bitte zuerst die Felder oben speichern.', true); return; }
  const fd = new FormData(e.target);
  const u = state.offen;
  const aenderungen = {};
  if (fd.get('phase') !== u.felder.phase) aenderungen.phase = fd.get('phase');
  try {
    const neu = await api(`unternehmen/${encodeURIComponent(u.slug)}/verlauf`, {
      method: 'POST',
      body: { datum: fd.get('datum'), kanal: fd.get('kanal'), was: fd.get('was'), ergebnis: fd.get('ergebnis'), aenderungen, version: u.version },
    });
    state.offen = neu;
    renderDrawer();
    toast('Eingetragen. Nächsten Schritt und Datum oben anpassen.');
    $('#f-naechster_schritt')?.focus();
    await ladeListe();
  } catch (err) {
    toast(err.message, true);
    if (err.status === 409) { state.extern = true; renderDrawerBanner(); }
  }
}

// ---------- Dialoge ----------
function frage(titel, text) {
  return new Promise((resolve) => {
    const d = $('#dialog');
    d.innerHTML = `<h3>${esc(titel)}</h3><p>${esc(text)}</p><div class="btns"><button class="ghost" value="nein">Abbrechen</button><button class="primary" value="ja">OK</button></div>`;
    d.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { d.close(); resolve(b.value === 'ja'); }));
    d.onclose = () => resolve(false);
    d.showModal();
  });
}

function eingabe(titel, text, wert = '', typ = 'text') {
  return new Promise((resolve) => {
    const d = $('#dialog');
    d.innerHTML = `<form method="dialog"><h3>${esc(titel)}</h3><p>${esc(text)}</p>
      <input name="v" type="${typ}" value="${esc(wert)}" ${typ === 'number' ? 'min="0" step="1"' : ''}>
      <div class="btns"><button class="ghost" type="button" value="abbruch">Abbrechen</button><button class="primary" type="submit">OK</button></div></form>`;
    let fertig = false;
    const ende = (v) => { if (!fertig) { fertig = true; resolve(v); } };
    d.querySelector('[value=abbruch]').addEventListener('click', () => { d.close(); ende(null); });
    d.querySelector('form').addEventListener('submit', () => ende(d.querySelector('input').value.trim()));
    d.onclose = () => ende(null);
    d.showModal();
    d.querySelector('input').select();
  });
}

function neuesUnternehmen() {
  const d = $('#dialog');
  d.innerHTML = `<h3>Neues Unternehmen</h3>
    <p>${state.claude
      ? 'Claude Code recherchiert das Unternehmen im Web (mit Quellen, nichts erfunden) und legt die Datei an. Das dauert meist 1–3 Minuten; du kannst währenddessen weiterarbeiten.'
      : 'Claude Code ist hier nicht verfügbar. Befehl kopieren und in Claude Code einfügen – das Unternehmen erscheint hier automatisch.'}</p>
    <input id="neu-name" placeholder="z. B. Commerzbank oder commerzbank.de" maxlength="120">
    ${state.claude ? '' : '<div class="cmdbox"><code id="neu-cmd">/neues-unternehmen …</code></div>'}
    <div class="btns">
      <button class="ghost" id="neu-close">Abbrechen</button>
      ${state.claude ? '<button class="ghost" id="neu-copy">Befehl kopieren</button><button class="primary" id="neu-start">Recherche starten</button>' : '<button class="primary" id="neu-copy">Befehl kopieren</button>'}
    </div>`;
  const inp = d.querySelector('#neu-name');
  const name = () => inp.value.trim();
  const cmd = () => `/neues-unternehmen ${name()}`;
  inp.addEventListener('input', () => { const c = d.querySelector('#neu-cmd'); if (c) c.textContent = name() ? cmd() : '/neues-unternehmen …'; });
  const kopieren = () => { if (name()) { kopiere(cmd()); d.close(); } else inp.focus(); };
  const starten = async () => {
    if (!name()) { inp.focus(); return; }
    const ok = await auftragStarten({ art: 'recherche', name: name() });
    if (ok) d.close();
  };
  d.querySelector('#neu-copy').addEventListener('click', kopieren);
  d.querySelector('#neu-start')?.addEventListener('click', starten);
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); state.claude ? starten() : kopieren(); } });
  d.querySelector('#neu-close').addEventListener('click', () => d.close());
  d.onclose = null;
  d.showModal();
  inp.focus();
}

// ---------- Claude-Aufträge ----------
async function auftragStarten(body) {
  try {
    await api('auftraege', { method: 'POST', body });
    toast(body.art === 'recherche' ? 'Recherche gestartet – Fortschritt unten rechts' : 'Entwurf wird geschrieben – Fortschritt unten rechts');
    await ladeAuftraege();
    return true;
  } catch (err) {
    toast(err.message, true);
    return false;
  }
}

async function ladeAuftraege() {
  try { state.auftraege = await api('auftraege'); } catch { return; }
  renderAuftraege();
}

function dauer(a) {
  if (!a.start) return '';
  const sek = Math.round(((a.ende || Date.now()) - a.start) / 1000);
  return sek < 60 ? `${sek} s` : `${Math.floor(sek / 60)} min ${sek % 60} s`;
}

function renderAuftraege() {
  const el = $('#auftraege');
  const sichtbar = state.auftraege.filter((a) => !state.ausgeblendet.has(a.id)).slice(0, 4);
  el.hidden = !sichtbar.length;
  el.innerHTML = sichtbar.map((a) => {
    const icon = a.status === 'laeuft' ? '<span class="spinner" aria-hidden="true"></span>'
      : a.status === 'wartet' ? '⏳' : a.status === 'fertig' ? '✓' : '⚠';
    const statusText = { laeuft: `läuft · ${dauer(a)}`, wartet: 'wartet', fertig: `fertig · ${dauer(a)}`, fehler: 'Fehler' }[a.status];
    const letzter = a.schritte[a.schritte.length - 1];
    const links = (a.slugs || []).map((sl) => `<button class="ghost small" data-oeffne="${esc(sl)}">${esc(state.liste.find((u) => u.slug === sl)?.felder.name || sl)} öffnen</button>`).join('');
    return `<div class="job ${a.status}">
      <div class="job-head">${icon}<strong>${esc(a.titel)}</strong><span class="job-status">${statusText}</span>
        ${a.status === 'fertig' || a.status === 'fehler' ? `<button class="job-x" data-ausblenden="${a.id}" aria-label="Ausblenden">✕</button>` : ''}</div>
      ${a.status === 'laeuft' && letzter ? `<div class="job-step">${esc(letzter)} <span class="muted">(${a.schritte.length} Schritte)</span></div>` : ''}
      ${a.status === 'fehler' ? `<div class="job-err">${esc(a.fehler)}</div>` : ''}
      ${a.status === 'fertig' && a.ergebnis ? `<details class="job-res"><summary>Antwort von Claude</summary><div class="md">${markdown(a.ergebnis)}</div></details>` : ''}
      ${links ? `<div class="job-links">${links}</div>` : ''}
    </div>`;
  }).join('');
}
setInterval(() => { if (state.auftraege.some((a) => a.status === 'laeuft')) renderAuftraege(); }, 1000);

// ---------- Laden & Rendern ----------
function render() {
  renderKpis();
  renderAuftraege(); // Namen in den „öffnen“-Buttons aktuell halten
  if (state.view === 'pipeline') renderPipeline();
  if (state.view === 'heute') renderHeute();
  if (state.view === 'liste') renderListe();
}

async function ladeListe() {
  state.liste = await api('unternehmen');
  for (const u of state.liste) {
    const p = u.felder.phase || 'neu';
    u.felder.phase = ALTE_PHASEN[p] || (PHASEN.includes(p) ? p : 'neu');
  }
  render();
}

function zeige(view) {
  state.view = view;
  document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === view)));
  for (const v of ['pipeline', 'heute', 'liste']) $(`#view-${v}`).hidden = v !== view;
  render();
}

// ---------- Ereignisse ----------
document.addEventListener('click', (e) => {
  const ent = e.target.closest('[data-entwurf]');
  if (ent && state.offen) {
    const p = state.offen.felder.paket;
    auftragStarten({ art: 'entwurf', slug: state.offen.slug, kanal: ent.dataset.entwurf, paket: p && p !== 'nicht-finanziell' ? p : '' });
    return;
  }
  const oe = e.target.closest('[data-oeffne]');
  if (oe) { oeffne(oe.dataset.oeffne); return; }
  const aus = e.target.closest('[data-ausblenden]');
  if (aus) { state.ausgeblendet.add(Number(aus.dataset.ausblenden)); renderAuftraege(); return; }
  const copy = e.target.closest('[data-copy]');
  if (copy) { kopiere(copy.dataset.copy); return; }
  const cd = e.target.closest('[data-copy-draft]');
  if (cd) {
    const d = state.entwuerfe?.[Number(cd.dataset.copyDraft)];
    if (d) kopiere(d.text.join('\n').trim(), 'Entwurf kopiert');
    return;
  }
  const chip = e.target.closest('[data-filter]');
  if (chip) { state.listeFilter = chip.dataset.filter; renderListe(); return; }
  const th = e.target.closest('th[data-sort]');
  if (th) {
    const k = th.dataset.sort;
    state.sort = { key: k, dir: state.sort.key === k ? -state.sort.dir : 1 };
    renderListe();
    return;
  }
  const item = e.target.closest('.card, .row, tbody tr[data-slug]');
  if (item?.dataset.slug) oeffne(item.dataset.slug);
});
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => zeige(b.dataset.view)));
$('#suche').addEventListener('input', (e) => { state.suche = e.target.value.trim(); render(); });
$('#neu-btn').addEventListener('click', neuesUnternehmen);
$('#scrim').addEventListener('click', schliesse);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && state.offen && !$('#dialog').open) schliesse(); });
window.addEventListener('beforeunload', (e) => { if (state.dirty) e.preventDefault(); });

// Live-Updates: Dateien in unternehmen/ geändert (z. B. durch Claude Code)
function verbindeLive() {
  const es = new EventSource('/api/events');
  es.onmessage = async (ev) => {
    if (ev.data === 'auftrag') { ladeAuftraege(); return; }
    await ladeListe().catch(() => {});
    if (!state.offen) return;
    const u = state.liste.find((x) => x.slug === state.offen.slug);
    if (!u || u.version === state.offen.version) return;
    if (state.dirty) { state.extern = true; renderDrawerBanner(); } else oeffne(state.offen.slug, true);
  };
}

(async function start() {
  try {
    const meta = await api('meta');
    state.heute = meta.heute;
    state.claude = Boolean(meta.claude);
    await ladeListe();
    await ladeAuftraege();
    verbindeLive();
    const slug = decodeURIComponent(location.hash.slice(1));
    if (slug) oeffne(slug);
  } catch (err) {
    document.body.insertAdjacentHTML('afterbegin', `<div class="banner" style="margin:12px">Server nicht erreichbar: ${esc(err.message)}. Läuft <code>npm start</code>?</div>`);
  }
})();
