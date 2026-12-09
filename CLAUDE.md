# Enactus Frankfurt Sponsoring-Akquise – Solo-Version

Dieser Ordner ist Henriques Werkzeug für die Sponsoring-Akquise von Enactus Frankfurt. Er läuft in Claude Code: Die Daten liegen in Markdown-Dateien, die Arbeit erledigen die Befehle in `.claude/commands/`.

**Warum es das gibt:** Im letzten Semester hat das Team kein einziges Sponsoring abgeschlossen, weil generische E-Mails mit der Bitte um Geld verschickt wurden, ohne etwas im Gegenzug anzubieten. Jedes Anschreiben hier braucht einen konkreten Grund, warum *genau dieses* Unternehmen Ja sagen sollte.

## Wo was liegt

- `kontext/enactus.md` – wer wir sind, was wir bieten, Impact-Beispiele. **Vor jeder Recherche und jedem Anschreiben lesen.**
- `kontext/pakete.md` – Sponsoring-Pakete (Bronze/Silber/Gold) und Gegenleistungen.
- `unternehmen/<slug>.md` – eine Datei pro Unternehmen, im Format von `unternehmen/_vorlage.md`.
- `pipeline.md` – Übersicht, erzeugt von `/pipeline`. Nicht von Hand bearbeiten.
- `zukunft/schema.sql` – Datenbank für die spätere Team-Version. Jetzt nicht verwenden.
- `app/` – lokales Frontend (`npm start`, http://localhost:4173). Es liest und schreibt dieselben Dateien; deshalb muss das Format unten exakt eingehalten werden.

## Befehle

- `/neues-unternehmen <Name oder Website>` – recherchiert das Unternehmen und legt seine Datei an
- `/entwurf <Unternehmen> <Kanal> [Paket]` – schreibt ein Anschreiben auf Deutsch
- `/eintragen <Unternehmen> <was passiert ist>` – trägt einen Kontakt ein und aktualisiert die Phase
- `/heute` – heutige und überfällige Follow-ups
- `/pipeline` – Übersicht und Kennzahlen

## Format der Unternehmensdateien

- Dateiname (Slug): Name in Kleinbuchstaben, ohne Umlaute/Akzente (ä→ae, ö→oe, ü→ue, ß→ss), mit Bindestrichen (`deutsche-boerse.md`).
- Das YAML-Frontmatter ist die verbindliche Quelle für Phase, Daten und Beträge. Behalte genau die Felder aus `_vorlage.md` bei, denn sie werden in der Team-Version zu Datenbankspalten.
- Datumsangaben immer als `JJJJ-MM-TT`. Beträge in Euro, nur Zahlen.
- Werte, die mit `>`, `<`, `*`, `&`, `!`, `|`, `#` oder Anführungszeichen beginnen oder `: ` enthalten, in doppelte Anführungszeichen setzen (z. B. `groesse: ">1000"`), sonst ist das YAML ungültig.
- Phasen: vier aktive, in dieser Reihenfolge – `neu` (identifiziert, ggf. schon recherchiert), `kontaktiert` (erste Ansprache raus, noch keine Antwort), `im_gespraech` (Antwort erhalten, Call oder Treffen), `angebot` (Angebot/Paket geschickt) – und zwei Endphasen: `gewonnen`, `verloren`.
- Ob ein Unternehmen recherchiert ist, ist keine Phase: Es ergibt sich aus dem Abschnitt `## Recherche` (mit Quellen).
- Beim Wechsel nach `verloren` immer `phase_vor_verlust` auf die Phase davor setzen (`neu`, `kontaktiert`, `im_gespraech` oder `angebot`); sie wird für die Antwortquote gebraucht. Wird ein Unternehmen aus `verloren` zurückgeholt, `phase_vor_verlust` leeren.
- Antwortquote = (`im_gespraech` + `angebot` + `gewonnen` + `verloren` mit `phase_vor_verlust` `im_gespraech`/`angebot`) ÷ (alle diese + `kontaktiert` + `verloren` mit `phase_vor_verlust` `kontaktiert`).
- Jede Änderung aktualisiert `aktualisiert_am`.
- Der Verlauf wächst nur: Zeilen unter `## Verlauf` niemals löschen. Jede Zeile ist ein Listenpunkt: `- JJJJ-MM-TT · Kanal · was passiert ist · Ergebnis`.
- Entwürfe unter `## Entwürfe` beginnen jeweils mit `### JJJJ-MM-TT · Kanal · Paket`.

## Regeln

1. **Niemals etwas versenden.** Du schreibst Entwürfe; Henrique prüft sie und verschickt sie über seine eigene E-Mail oder LinkedIn.
2. **Sprache:** Sprich mit mir auf Deutsch; Anschreiben an Unternehmen immer auf Deutsch (Sie-Form), außer ich bitte um Englisch.
3. **Nichts erfinden.** Jede Aussage über ein Unternehmen muss aus der Recherche stammen und mit Quelle (URL) unter `## Recherche` stehen. Wenn du etwas nicht findest, schreib „nicht gefunden“.
4. **Personenbezogene Daten (DSGVO):** Speichere nur berufliche Kontaktdaten (Name, Position, geschäftliche E-Mail oder Telefonnummer, LinkedIn) und immer die `kontakt_quelle`. Nichts aus dem Privatleben.
5. **„Warme“ Kanäle zuerst:** Kalte E-Mails an Unternehmen sind in Deutschland rechtlich heikel (UWG §7). Bevorzuge Empfehlung, LinkedIn, Telefon und Kontaktformular. Wenn du eine kalte E-Mail schreibst, weise in einer Zeile darauf hin.
6. **Zuwendungsbestätigung:** Nur erwähnen, wenn `kontext/enactus.md` den Status der Gemeinnützigkeit bestätigt.
7. Kurze Anschreiben: E-Mail bis ca. 150 Wörter, LinkedIn-Kontaktanfrage bis ca. 300 Zeichen.
