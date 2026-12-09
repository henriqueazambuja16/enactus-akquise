// Enactus Akquise – lokales Frontend
// Start: `node app/server.js` (oder `npm start`) im Projektordner, dann http://localhost:4173 öffnen.
// Keine Abhängigkeiten: nur Node.js (ab Version 18).
// Liest und schreibt die Markdown-Dateien in unternehmen/. Die Dateien bleiben die einzige Datenquelle.

'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { erstelle: erstelleAuftraege } = require('./auftraege');

const ROOT = path.resolve(__dirname, '..');
const DIR = path.join(ROOT, 'unternehmen');
const PUBLIC = path.join(__dirname, 'public');
const HOST = '127.0.0.1';
const PORT = Number(process.env.PORT) || 4173;

const PHASEN = ['neu', 'kontaktiert', 'im_gespraech', 'angebot', 'gewonnen', 'verloren'];
const AKTIVE_PHASEN = PHASEN.slice(0, 4);

// Reihenfolge der Felder wie in unternehmen/_vorlage.md (fehlende Felder werden an der richtigen Stelle ergänzt).
const REIHENFOLGE = [
  'name', 'website', 'branche', 'groesse', 'stadt', 'csr_programm', 'stellt_studierende_ein', 'fit', 'phase',
  'phase_vor_verlust', 'paket', 'erwarteter_betrag', 'abgeschlossener_betrag', 'kontakt_name', 'kontakt_position',
  'kontakt_email', 'kontakt_linkedin', 'kontakt_quelle', 'naechster_schritt', 'datum_naechster_schritt',
  'verlustgrund', 'erstellt_am', 'aktualisiert_am',
];

// Felder, die das Frontend ändern darf (alle anderen nur über Claude Code / Editor).
const EDITIERBAR = new Set([
  'phase', 'phase_vor_verlust', 'paket', 'fit', 'erwarteter_betrag', 'abgeschlossener_betrag',
  'naechster_schritt', 'datum_naechster_schritt', 'verlustgrund',
  'kontakt_name', 'kontakt_position', 'kontakt_email', 'kontakt_linkedin', 'kontakt_quelle',
]);

const SLUG_RE = /^[a-z0-9][a-z0-9-]*$/;
const DATUM_RE = /^\d{4}-\d{2}-\d{2}$/;

function heute() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---------- Frontmatter (einfaches YAML: `schluessel: wert   # kommentar`) ----------

const ZEILE_RE = /^([A-Za-z_][A-Za-z0-9_]*):(.*)$/;

function trenneKommentar(rest) {
  // Kommentar beginnt bei Leerzeichen + '#', aber nicht innerhalb von Anführungszeichen.
  let inQ = null;
  for (let i = 0; i < rest.length; i++) {
    const c = rest[i];
    if (inQ) {
      if (c === '\\' && inQ === '"') { i++; continue; }
      if (c === inQ) inQ = null;
    } else if (c === '"' || c === "'") {
      if (rest.slice(0, i).trim() === '') inQ = c;
    } else if (c === '#' && (i === 0 || /\s/.test(rest[i - 1]))) {
      return { wert: rest.slice(0, i), kommentar: rest.slice(i) };
    }
  }
  return { wert: rest, kommentar: '' };
}

function entquote(v) {
  v = v.trim();
  if (v.length >= 2 && v[0] === '"' && v[v.length - 1] === '"') {
    try { return JSON.parse(v); } catch { return v.slice(1, -1); }
  }
  if (v.length >= 2 && v[0] === "'" && v[v.length - 1] === "'") return v.slice(1, -1).replace(/''/g, "'");
  return v;
}

function yamlWert(v) {
  v = String(v ?? '').replace(/[\r\n]+/g, ' ').trim();
  if (v === '') return '';
  if (/^[\s"'{}[\]>|*&!%@`#,?-]/.test(v) || /: |\s#/.test(v) || /:$/.test(v)) return JSON.stringify(v);
  return v;
}

function zerlege(text) {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const t = text.replace(/\r\n/g, '\n');
  const m = t.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!m) return { eol, kopf: null, felder: {}, body: t };
  const felder = {};
  for (const zeile of m[1].split('\n')) {
    const z = zeile.match(ZEILE_RE);
    if (!z) continue;
    felder[z[1]] = entquote(trenneKommentar(z[2]).wert);
  }
  return { eol, kopf: m[1], felder, body: t.slice(m[0].length) };
}

function setzeFelder(kopf, aenderungen) {
  const offen = new Map(Object.entries(aenderungen));
  const zeilen = kopf.split('\n').map((zeile) => {
    const z = zeile.match(ZEILE_RE);
    if (!z || !offen.has(z[1])) return zeile;
    const { wert, kommentar } = trenneKommentar(z[2]);
    const neu = yamlWert(offen.get(z[1]));
    offen.delete(z[1]);
    if (!kommentar) return `${z[1]}: ${neu}`;
    // Kommentarspalte möglichst beibehalten
    const breite = z[1].length + 1 + wert.length;
    let vorne = `${z[1]}: ${neu}`;
    vorne = vorne.length < breite ? vorne.padEnd(breite) : vorne + ' ';
    return vorne + kommentar;
  });
  for (const [k, v] of offen) {
    // Fehlendes Feld hinter dem nächsten vorhandenen Vorgänger laut Vorlage einfügen, sonst ans Ende.
    const zeile = `${k}: ${yamlWert(v)}`;
    const pos = REIHENFOLGE.indexOf(k);
    let ziel = -1;
    for (let i = pos - 1; i >= 0 && ziel === -1; i--) {
      ziel = zeilen.findIndex((z) => z.startsWith(`${REIHENFOLGE[i]}:`));
    }
    if (pos > 0 && ziel !== -1) zeilen.splice(ziel + 1, 0, zeile); else zeilen.push(zeile);
  }
  return zeilen.join('\n');
}

function baue({ eol, kopf, body }) {
  const t = `---\n${kopf}\n---\n${body}`;
  return eol === '\n' ? t : t.replace(/\n/g, eol);
}

// ---------- Dateizugriff ----------

function pfad(slug) {
  if (!SLUG_RE.test(slug)) throw fehler(400, 'Ungültiger Slug');
  return path.join(DIR, `${slug}.md`);
}

function fehler(status, nachricht) {
  const e = new Error(nachricht);
  e.status = status;
  return e;
}

function lies(slug) {
  const p = pfad(slug);
  let text, stat;
  try {
    text = fs.readFileSync(p, 'utf8');
    stat = fs.statSync(p);
  } catch {
    throw fehler(404, 'Unternehmen nicht gefunden');
  }
  const d = zerlege(text);
  return { slug, ...d, version: String(stat.mtimeMs) };
}

function liste() {
  let dateien = [];
  try { dateien = fs.readdirSync(DIR); } catch { return []; }
  return dateien
    .filter((f) => f.endsWith('.md') && !f.startsWith('_'))
    .map((f) => {
      const slug = f.slice(0, -3);
      try {
        const u = lies(slug);
        return { slug, felder: u.felder, version: u.version, fehlerhaft: u.kopf === null, recherchiert: hatRecherche(u.body) };
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => (a.felder.name || a.slug).localeCompare(b.felder.name || b.slug, 'de'));
}

function schreibe(slug, d) {
  const p = pfad(slug);
  const tmp = `${p}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, baue(d), 'utf8');
  fs.renameSync(tmp, p);
}

function pruefeVersion(u, version) {
  if (version && version !== u.version) {
    throw fehler(409, 'Die Datei wurde inzwischen geändert (z. B. von Claude Code). Bitte neu laden.');
  }
}

function validiere(aenderungen) {
  const sauber = {};
  for (const [k, v0] of Object.entries(aenderungen || {})) {
    if (!EDITIERBAR.has(k)) throw fehler(400, `Feld nicht editierbar: ${k}`);
    const v = String(v0 ?? '').trim();
    if (k === 'phase' && !PHASEN.includes(v)) throw fehler(400, 'Ungültige Phase');
    if (k === 'phase_vor_verlust' && v !== '' && !AKTIVE_PHASEN.includes(v)) throw fehler(400, 'Ungültige Phase vor Verlust');
    if (k === 'fit' && v !== '' && !/^[1-5]$/.test(v)) throw fehler(400, 'Fit muss 1 bis 5 sein');
    if ((k === 'erwarteter_betrag' || k === 'abgeschlossener_betrag') && v !== '' && !/^\d+(\.\d+)?$/.test(v)) {
      throw fehler(400, 'Beträge nur als Zahl (Euro)');
    }
    if (k === 'datum_naechster_schritt' && v !== '' && !DATUM_RE.test(v)) throw fehler(400, 'Datum als JJJJ-MM-TT');
    sauber[k] = v;
  }
  return sauber;
}

// Beim Wechsel nach „verloren“ merken, aus welcher Phase (für die Antwortquote);
// beim Zurückholen aus „verloren“ wieder leeren.
function phasenLogik(alt, sauber) {
  if (!('phase' in sauber) || sauber.phase === alt) return;
  if (sauber.phase === 'verloren') {
    if (!sauber.phase_vor_verlust && AKTIVE_PHASEN.includes(alt)) sauber.phase_vor_verlust = alt;
  } else if (alt === 'verloren') {
    sauber.phase_vor_verlust = '';
  }
}

// „Recherche gespeichert“: Abschnitt „## Recherche“ enthält eine Quelle oder einen ausgefüllten Punkt.
function hatRecherche(body) {
  const m = String(body).match(/^##\s+Recherche\s*$([\s\S]*?)(?=^##\s|(?![\s\S]))/m);
  if (!m) return false;
  const text = m[1].replace(/<!--[\s\S]*?-->/g, '');
  if (/https?:\/\//.test(text)) return true;
  return text.split('\n').some((l) => {
    const t = l.replace(/^\s*[-*]\s*/, '').trim();
    if (!t) return false;
    const i = t.indexOf(':');
    return i === -1 ? true : t.slice(i + 1).trim() !== '';
  });
}

function aktualisiere(slug, aenderungen, version) {
  const u = lies(slug);
  if (u.kopf === null) throw fehler(422, 'Datei hat kein gültiges Frontmatter');
  pruefeVersion(u, version);
  const sauber = validiere(aenderungen);
  phasenLogik(u.felder.phase, sauber);
  sauber.aktualisiert_am = heute();
  u.kopf = setzeFelder(u.kopf, sauber);
  schreibe(slug, u);
  return lies(slug);
}

function verlaufHinzufuegen(slug, eintrag, version) {
  const u = lies(slug);
  if (u.kopf === null) throw fehler(422, 'Datei hat kein gültiges Frontmatter');
  pruefeVersion(u, version);
  const datum = String(eintrag.datum || heute()).trim();
  if (!DATUM_RE.test(datum)) throw fehler(400, 'Datum als JJJJ-MM-TT');
  const teile = [eintrag.kanal, eintrag.was, eintrag.ergebnis].map((s) => String(s ?? '').replace(/[\r\n]+/g, ' ').trim());
  if (!teile[0] || !teile[1]) throw fehler(400, 'Kanal und „Was ist passiert“ sind Pflicht');
  const zeile = `- ${datum} · ${teile[0]} · ${teile[1]} · ${teile[2] || '–'}`;

  // Zeile ans Ende des Abschnitts „## Verlauf“ hängen (Verlauf wächst nur).
  const lines = u.body.split('\n');
  let start = lines.findIndex((l) => /^##\s+Verlauf\s*$/.test(l));
  if (start === -1) {
    while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
    lines.push('', '## Verlauf', '', zeile, '');
  } else {
    let ende = lines.findIndex((l, i) => i > start && /^##\s/.test(l));
    if (ende === -1) ende = lines.length;
    let letzte = ende - 1;
    while (letzte > start && lines[letzte].trim() === '') letzte--;
    lines.splice(letzte + 1, 0, zeile);
    // genau eine Leerzeile vor dem nächsten Abschnitt
    let i = letzte + 2;
    while (i < lines.length && lines[i].trim() === '') lines.splice(i, 1);
    if (i < lines.length) lines.splice(i, 0, '');
  }
  u.body = lines.join('\n');
  if (!u.body.endsWith('\n')) u.body += '\n';

  const aenderungen = eintrag.aenderungen ? validiere(eintrag.aenderungen) : {};
  phasenLogik(u.felder.phase, aenderungen);
  aenderungen.aktualisiert_am = heute();
  u.kopf = setzeFelder(u.kopf, aenderungen);
  schreibe(slug, u);
  return lies(slug);
}

// ---------- Live-Updates (Server-Sent Events) ----------

const clients = new Set();
let timer = null;
function melde() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    for (const res of clients) res.write(`data: geaendert\n\n`);
  }, 150);
}
try {
  fs.watch(DIR, melde);
} catch (e) {
  console.warn('Dateiüberwachung nicht verfügbar:', e.message);
}
setInterval(() => { for (const res of clients) res.write(': ping\n\n'); }, 25000).unref();

// Claude-Code-Aufträge (Recherche/Entwurf aus dem Frontend)
const auftraege = erstelleAuftraege({
  root: ROOT,
  dir: DIR,
  onUpdate: () => { for (const res of clients) res.write('data: auftrag\n\n'); },
});

// ---------- HTTP ----------

const TYPEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };

function json(res, status, daten) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(daten));
}

function leseBody(req) {
  return new Promise((resolve, reject) => {
    let daten = '';
    req.on('data', (c) => {
      daten += c;
      if (daten.length > 1e6) { reject(fehler(413, 'Zu groß')); req.destroy(); }
    });
    req.on('end', () => {
      try { resolve(daten ? JSON.parse(daten) : {}); } catch { reject(fehler(400, 'Ungültiges JSON')); }
    });
    req.on('error', reject);
  });
}

function erlaubterHost(req) {
  // Schutz vor DNS-Rebinding: nur Aufrufe über localhost zulassen –
  // plus die private Port-Weiterleitung von GitHub Codespaces (für Tablet/Browser).
  const host = String(req.headers.host || '').replace(/:\d+$/, '').toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return true;
  return Boolean(process.env.CODESPACES) && host.endsWith('.app.github.dev');
}

function vonEigenerSeite(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return erlaubterHost({ headers: { host: new URL(origin).host } }); } catch { return false; }
}

const server = http.createServer(async (req, res) => {
  try {
    if (!erlaubterHost(req)) return json(res, 403, { fehler: 'Nur über localhost erreichbar' });
    const url = new URL(req.url, 'http://localhost');
    const teile = url.pathname.split('/').filter(Boolean);

    if (teile[0] === 'api') {
      if (req.method !== 'GET') {
        if (!vonEigenerSeite(req)) return json(res, 403, { fehler: 'Fremde Herkunft' });
        if (!String(req.headers['content-type'] || '').startsWith('application/json')) {
          return json(res, 415, { fehler: 'JSON erwartet' });
        }
      }

      if (teile[1] === 'events' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
        res.write(': verbunden\n\n');
        clients.add(res);
        req.on('close', () => clients.delete(res));
        return;
      }
      if (teile[1] === 'meta' && req.method === 'GET') {
        return json(res, 200, { heute: heute(), phasen: PHASEN, editierbar: [...EDITIERBAR], claude: auftraege.verfuegbar() });
      }
      if (teile[1] === 'auftraege' && teile.length === 2 && req.method === 'GET') {
        return json(res, 200, auftraege.liste());
      }
      if (teile[1] === 'auftraege' && teile.length === 2 && req.method === 'POST') {
        const b = await leseBody(req);
        if (b.art === 'recherche') return json(res, 202, auftraege.recherche(b.name));
        if (b.art === 'entwurf') return json(res, 202, auftraege.entwurf(b.slug, b.kanal, b.paket));
        return json(res, 400, { fehler: 'Unbekannte Auftragsart' });
      }
      if (teile[1] === 'unternehmen' && teile.length === 2 && req.method === 'GET') {
        return json(res, 200, liste());
      }
      if (teile[1] === 'unternehmen' && teile.length === 3) {
        const slug = decodeURIComponent(teile[2]);
        if (req.method === 'GET') {
          const u = lies(slug);
          return json(res, 200, { slug, felder: u.felder, body: u.body, version: u.version });
        }
        if (req.method === 'PATCH') {
          const b = await leseBody(req);
          const u = aktualisiere(slug, b.felder, b.version);
          return json(res, 200, { slug, felder: u.felder, body: u.body, version: u.version });
        }
      }
      if (teile[1] === 'unternehmen' && teile.length === 4 && teile[3] === 'verlauf' && req.method === 'POST') {
        const b = await leseBody(req);
        const u = verlaufHinzufuegen(decodeURIComponent(teile[2]), b, b.version);
        return json(res, 200, { slug: u.slug, felder: u.felder, body: u.body, version: u.version });
      }
      return json(res, 404, { fehler: 'Unbekannte Route' });
    }

    if (req.method !== 'GET') return json(res, 405, { fehler: 'Nicht erlaubt' });
    const datei = path.normalize(path.join(PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname));
    if (!datei.startsWith(PUBLIC + path.sep) || !fs.existsSync(datei) || !fs.statSync(datei).isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Nicht gefunden');
    }
    res.writeHead(200, { 'Content-Type': TYPEN[path.extname(datei)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(datei).pipe(res);
  } catch (e) {
    json(res, e.status || 500, { fehler: e.status ? e.message : 'Interner Fehler' });
    if (!e.status) console.error(e);
  }
});

server.listen(PORT, HOST, () => {
  console.log(`Enactus Akquise läuft: http://localhost:${PORT}`);
  console.log('Beenden mit Strg+C.');
});
