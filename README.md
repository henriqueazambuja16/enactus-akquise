# Enactus Frankfurt Sponsoring-Akquise – Solo-Version

Persönliches Werkzeug für die Sponsoring-Akquise, das direkt in Claude Code läuft. Kein API-Schlüssel, keine Datenbank, kein Hosting nötig: nur Claude Code, angemeldet mit deinem Konto (Pro oder Max).

## Loslegen (5 Minuten)

1. Entpacke diesen Ordner an einem beliebigen Ort auf deinem Computer.
2. Fülle die `TODO`s in `kontext/enactus.md` aus und prüfe `kontext/pakete.md`. Je besser dieser Kontext, desto besser die Anschreiben.
3. Öffne den Ordner in Claude Code (Desktop-App, Tab „Code“, oder `claude` im Terminal innerhalb des Ordners).
4. Stelle sicher, dass auf deinem System **keine** Variable `ANTHROPIC_API_KEY` gesetzt ist; sonst nutzt Claude Code die (kostenpflichtige) API statt deines Abos.

## Frontend (Pipeline im Browser)

Eine lokale Oberfläche, die direkt die Dateien in `unternehmen/` liest und schreibt – ohne Datenbank, ohne Login, ohne Installation von Paketen. Du brauchst nur [Node.js](https://nodejs.org) (ab Version 18).

```
npm start
```

Dann im Browser **http://localhost:4173** öffnen. (Alternativ `node app/server.js`; beenden mit Strg+C.)

- **Pipeline:** vier aktive Spalten (Neu, Kontaktiert, Im Gespräch, Angebot); Karten per Drag & Drop verschieben. Gewonnene und verlorene Unternehmen liegen im zugeklappten Bereich „Abgeschlossen“ – Karten auf „Gewonnen“ oder „Verloren“ ziehen, um sie abzuschließen. Das Abzeichen „recherchiert“ zeigt, dass eine Recherche mit Quellen gespeichert ist.
- **Heute:** fällige und überfällige Follow-ups, Unternehmen ohne nächsten Schritt, die nächsten 7 Tage.
- **Liste:** sortierbare Tabelle mit Filter (Aktiv, Abgeschlossen, Gewonnen, Verloren, Alle).
- **Detailansicht:** Phase, Paket, Beträge, nächster Schritt und Kontakt bearbeiten; Verlauf eintragen; Entwürfe mit einem Klick kopieren.
- **Recherche und Entwürfe per Knopfdruck:** „+ Unternehmen“ → Name eingeben → **Recherche starten**. In der Detailansicht schreiben die Buttons **Entwurf: LinkedIn / E-Mail / Follow-up / One-Pager** den Entwurf direkt in die Datei. Unten rechts siehst du den Fortschritt; das Ergebnis erscheint automatisch. Dafür startet der Server die lokal installierte Claude-Code-CLI (`claude -p`) mit deinem Abo – kein API-Schlüssel nötig. Claude darf dabei nur im Web recherchieren, Projektdateien lesen und in `unternehmen/` schreiben (kein Terminal). Voraussetzung: Im Codespace bzw. Terminal einmal `claude` starten und anmelden. Aufträge laufen nacheinander und verbrauchen dein normales Claude-Kontingent.
- **Befehle kopieren:** Die schwarzen Buttons kopieren fertige Befehle (`/eintragen …` usw.) zum Einfügen in Claude Code. Sobald Claude eine Datei ändert, aktualisiert sich die Seite von selbst.

Recherche und Anschreiben macht weiterhin Claude Code; das Frontend ist zum Überblicken und schnellen Pflegen da. Der Server ist nur auf deinem eigenen Rechner erreichbar (localhost).

### Auf dem Tablet (GitHub Codespaces)

Auf Android/iPad lässt sich Node.js nicht installieren. Stattdessen läuft alles in einem Codespace im Browser:

1. Repository auf github.com öffnen → **Code** → Tab **Codespaces** → **Create codespace on main**.
2. Warten, bis der Codespace startet (beim ersten Mal 1–2 Minuten). Das Frontend startet automatisch; den Link findest du unten im Tab **Ports** (Port 4173, Globus-Symbol).
3. Claude Code im Terminal des Codespace starten: `claude` (einmalig mit deinem Claude-Konto anmelden).
4. Änderungen sichern: im Terminal `git add -A && git commit -m "Update" && git push`.
5. Codespace danach stoppen (github.com/codespaces → … → **Stop**), damit das kostenlose Kontingent reicht.

Der weitergeleitete Port ist standardmäßig privat: Nur du kommst mit deinem GitHub-Login hinein.

## Im Alltag

```
/neues-unternehmen Deutsche Börse
/entwurf deutsche-boerse linkedin Silber
/eintragen deutsche-boerse LinkedIn-Einladung an die Leiterin Employer Branding geschickt
/heute
/pipeline
```

Du kannst auch einfach chatten: „Welche Beratungsunternehmen habe ich noch nicht kontaktiert?“, „Vergleiche den Aufhänger der Deutschen Bank mit dem der Commerzbank.“

## Tipps

- Nutze Git im Ordner (`git init`), um die komplette Historie zu haben und Fehler rückgängig machen zu können.
- Starte mit 15–20 Unternehmen und schau, welche Aufhänger und Kanäle Antworten bringen, bevor du skalierst.
- Die Dateien in `unternehmen/` sind normales Markdown: Du kannst sie in jedem Editor öffnen und bearbeiten, auch auf dem Tablet.

## Später zur Team-Version ausbauen

Die Frontmatter-Felder jedes Unternehmens entsprechen den Tabellen in `zukunft/schema.sql` (Supabase). Wenn es so weit ist:

1. Lass Claude Code aus `zukunft/schema.sql` die gemeinsame Web-App bauen (Next.js + Supabase, Login nur per Einladung).
2. Lass dir ein Skript schreiben, das alle Dateien aus `unternehmen/` in die Datenbank importiert (Zuordnung der Felder siehe Kommentare in `zukunft/schema.sql`).
3. Für alle ohne Claude Code bekommt die App einen Button „Prompt kopieren“, der die Anfrage zum Einfügen in Claude im Browser zusammenstellt.
