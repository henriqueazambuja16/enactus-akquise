// Claude-Code-Aufträge aus dem Frontend starten (Recherche, Entwürfe).
// Ruft die lokal installierte Claude-Code-CLI im Nicht-interaktiv-Modus auf (`claude -p`),
// mit derselben Anmeldung/demselben Abo wie im Terminal – kein API-Schlüssel nötig.
// Claude darf nur im Web recherchieren, Projektdateien lesen und in unternehmen/ schreiben.

'use strict';

const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const CLAUDE_BIN = process.env.CLAUDE_BIN || 'claude';
const MAX_DAUER_MS = 15 * 60 * 1000;
const MAX_AUFTRAEGE = 20;

const ERLAUBTE_TOOLS = [
  'WebSearch', 'WebFetch', 'Read', 'Glob', 'Grep',
  'Edit(unternehmen/**)', 'Write(unternehmen/**)',
];
const VERBOTENE_TOOLS = ['Bash', 'NotebookEdit', 'Task'];

const KANAELE = ['email', 'linkedin', 'onepager', 'followup'];
const PAKETE = ['Bronze', 'Silber', 'Gold', 'nicht-finanziell'];

function fehler(status, nachricht) {
  const e = new Error(nachricht);
  e.status = status;
  return e;
}

function claudeVerfuegbar() {
  try {
    const r = spawnSync(CLAUDE_BIN, ['--version'], { encoding: 'utf8', timeout: 15000 });
    return r.status === 0;
  } catch {
    return false;
  }
}

function befehlsPrompt(root, befehl, argumente) {
  const datei = path.join(root, '.claude', 'commands', `${befehl}.md`);
  const text = fs.readFileSync(datei, 'utf8').replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---\n/, '');
  return [
    'Dieser Auftrag kommt aus dem Frontend der Sponsoring-Akquise und läuft ohne Rückfragen:',
    'Du kannst mir keine Fragen stellen. Wo der Befehl sagt „frag mich“ oder „hör auf“, hör auf und erkläre in einem Satz, warum.',
    'Halte dich an CLAUDE.md, besonders an das Dateiformat. Schreibe nur in unternehmen/.',
    '',
    text.replace(/\$ARGUMENTS/g, argumente).trim(),
  ].join('\n');
}

function beschreibeTool(name, input = {}) {
  const kurz = (s, n = 90) => { s = String(s || ''); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
  switch (name) {
    case 'WebSearch': return `Websuche: ${kurz(input.query)}`;
    case 'WebFetch': return `Liest Seite: ${kurz((input.url || '').replace(/^https?:\/\//, ''))}`;
    case 'Read': return `Liest Datei: ${kurz(path.basename(input.file_path || ''))}`;
    case 'Write': return `Schreibt: ${kurz(path.basename(input.file_path || ''))}`;
    case 'Edit': return `Bearbeitet: ${kurz(path.basename(input.file_path || ''))}`;
    case 'Glob': case 'Grep': return 'Sucht im Projekt';
    default: return name;
  }
}

function erstelle({ root, dir, onUpdate }) {
  const auftraege = [];
  const warteschlange = [];
  let laeuft = null;
  let verfuegbar = null;
  let naechsteId = 1;

  const verfuegbarkeit = () => {
    if (verfuegbar === null) verfuegbar = claudeVerfuegbar();
    return verfuegbar;
  };

  const dateien = () => {
    try { return new Set(fs.readdirSync(dir).filter((f) => f.endsWith('.md') && !f.startsWith('_'))); } catch { return new Set(); }
  };

  const oeffentlich = (a) => ({
    id: a.id, befehl: a.befehl, titel: a.titel, status: a.status, schritte: a.schritte.slice(-8),
    ergebnis: a.ergebnis, fehler: a.fehler, slugs: a.slugs, start: a.start, ende: a.ende,
  });

  function aktualisiert() { onUpdate(); }

  function starteNaechsten() {
    if (laeuft || !warteschlange.length) return;
    const a = warteschlange.shift();
    laeuft = a;
    a.status = 'laeuft';
    a.start = Date.now();
    const vorher = dateien();
    const mtimes = new Map([...vorher].map((f) => [f, fs.statSync(path.join(dir, f)).mtimeMs]));
    aktualisiert();

    const args = [
      '-p', a.prompt,
      '--output-format', 'stream-json', '--verbose',
      '--allowedTools', ...ERLAUBTE_TOOLS,
      '--disallowedTools', ...VERBOTENE_TOOLS,
    ];
    let kind;
    try {
      kind = spawn(CLAUDE_BIN, args, { cwd: root, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (e) {
      return beende(a, 'fehler', `Claude Code konnte nicht gestartet werden: ${e.message}`);
    }
    const timer = setTimeout(() => { kind.kill('SIGTERM'); }, MAX_DAUER_MS);
    let puffer = '';
    let stderr = '';

    kind.stdout.on('data', (chunk) => {
      puffer += chunk;
      let i;
      while ((i = puffer.indexOf('\n')) !== -1) {
        const zeile = puffer.slice(0, i).trim();
        puffer = puffer.slice(i + 1);
        if (!zeile) continue;
        let ev;
        try { ev = JSON.parse(zeile); } catch { continue; }
        if (ev.type === 'assistant' && Array.isArray(ev.message?.content)) {
          for (const c of ev.message.content) {
            if (c.type === 'tool_use') { a.schritte.push(beschreibeTool(c.name, c.input)); aktualisiert(); }
          }
        } else if (ev.type === 'result') {
          a.ergebnis = String(ev.result || '').trim();
          if (ev.is_error) a.fehler = a.ergebnis || 'Claude Code meldet einen Fehler.';
        }
      }
    });
    kind.stderr.on('data', (c) => { stderr += c; if (stderr.length > 20000) stderr = stderr.slice(-20000); });
    kind.on('error', (e) => {
      clearTimeout(timer);
      const msg = e.code === 'ENOENT'
        ? 'Claude Code ist hier nicht installiert. Im Terminal: npm install -g @anthropic-ai/claude-code'
        : `Claude Code konnte nicht gestartet werden: ${e.message}`;
      if (e.code === 'ENOENT') verfuegbar = false;
      beende(a, 'fehler', msg);
    });
    kind.on('close', (code, signal) => {
      clearTimeout(timer);
      if (a.status !== 'laeuft') return;
      const jetzt = dateien();
      a.slugs = [...jetzt].filter((f) => !vorher.has(f) || fs.statSync(path.join(dir, f)).mtimeMs !== mtimes.get(f))
        .map((f) => f.slice(0, -3));
      if (signal) return beende(a, 'fehler', 'Abgebrochen (Zeitlimit von 15 Minuten erreicht).');
      if (code !== 0 || a.fehler) {
        let msg = a.fehler || stderr.trim().split('\n').slice(-3).join(' ') || `Claude Code beendet mit Code ${code}.`;
        if (/log ?in|auth|credential|unauthori/i.test(msg)) {
          msg = 'Claude Code ist nicht angemeldet. Einmal im Terminal `claude` starten und mit deinem Konto anmelden, dann erneut versuchen.';
        }
        return beende(a, 'fehler', msg);
      }
      beende(a, 'fertig');
    });
  }

  function beende(a, status, msg) {
    a.status = status;
    if (msg) a.fehler = msg;
    a.ende = Date.now();
    laeuft = null;
    aktualisiert();
    starteNaechsten();
  }

  function neu(befehl, argumente, titel) {
    if (!verfuegbarkeit()) {
      throw fehler(503, 'Claude Code ist hier nicht verfügbar. Im Codespace bzw. Terminal installieren und anmelden (`claude`).');
    }
    const a = {
      id: naechsteId++, befehl, titel, status: 'wartet', schritte: [], ergebnis: '', fehler: '',
      slugs: [], start: null, ende: null, prompt: befehlsPrompt(root, befehl, argumente),
    };
    auftraege.unshift(a);
    if (auftraege.length > MAX_AUFTRAEGE) {
      const weg = auftraege.findLastIndex((x) => x.status === 'fertig' || x.status === 'fehler');
      if (weg !== -1) auftraege.splice(weg, 1);
    }
    warteschlange.push(a);
    aktualisiert();
    starteNaechsten();
    return oeffentlich(a);
  }

  return {
    verfuegbar: verfuegbarkeit,
    liste: () => auftraege.map(oeffentlich),

    recherche(eingabe) {
      const name = String(eingabe ?? '').replace(/[\r\n\t]+/g, ' ').trim();
      if (name.length < 2 || name.length > 120) throw fehler(400, 'Bitte Name oder Website (2–120 Zeichen) angeben.');
      return neu('neues-unternehmen', name, `Recherche: ${name}`);
    },

    entwurf(slug, kanal, paket) {
      if (!/^[a-z0-9][a-z0-9-]*$/.test(slug || '') || !fs.existsSync(path.join(dir, `${slug}.md`))) {
        throw fehler(404, 'Unternehmen nicht gefunden');
      }
      if (!KANAELE.includes(kanal)) throw fehler(400, 'Ungültiger Kanal');
      if (paket && !PAKETE.includes(paket)) throw fehler(400, 'Ungültiges Paket');
      return neu('entwurf', [slug, kanal, paket].filter(Boolean).join(' '), `Entwurf ${kanal}: ${slug}`);
    },
  };
}

module.exports = { erstelle };
