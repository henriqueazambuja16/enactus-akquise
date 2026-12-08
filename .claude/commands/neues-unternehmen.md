---
description: Recherchiert ein Unternehmen und legt seine Datei in der Pipeline an
argument-hint: <Name des Unternehmens oder Website>
---

Unternehmen: $ARGUMENTS

1. Lies `kontext/enactus.md`, `kontext/pakete.md` und `unternehmen/_vorlage.md`.
2. Prüfe, ob es für dieses Unternehmen schon eine Datei in `unternehmen/` gibt. Wenn ja, hör auf und frag mich, ob ich die Recherche aktualisieren möchte.
3. Recherchiere das Unternehmen im Web (offizielle Website, Nachhaltigkeits-/ESG-Bericht, Karriereseite, aktuelle Nachrichten, Partnerschaften mit Hochschulen oder studentischen Initiativen). Fokus auf die Präsenz in Frankfurt.
4. Lege `unternehmen/<slug>.md` auf Basis der Vorlage an:
   - Fülle die Frontmatter-Felder aus, die die Recherche hergibt. Was du nicht findest, bleibt leer oder `unbekannt`.
   - `phase: neu` (die Recherche selbst steht unter `## Recherche`), `erstellt_am` und `aktualisiert_am` mit dem heutigen Datum.
   - Schreib unter `## Recherche`, was du gefunden hast, jeden Punkt mit Quelle (URL).
   - Schlag unter `## Aufhänger` den stärksten Grund vor, warum dieses Unternehmen Enactus unterstützen sollte, verknüpft mit etwas Konkretem aus der Recherche (z. B. Stellen für Wirtschaftsstudierende, ESG-Ziel, Corporate-Volunteering-Programm).
   - Schlag `paket` und `fit` (1 bis 5) vor, mit der Begründung in einer Zeile direkt unter dem Aufhänger.
   - Wenn du einen Kontakt in einer relevanten Position (CSR, Employer Branding, HR, Marketing) in einer öffentlichen, beruflichen Quelle findest, fülle die Kontaktfelder und `kontakt_quelle` aus.
5. Antworte mir in höchstens 6 Zeilen: Fit, Aufhänger, vorgeschlagenes Paket, gefundener Kontakt (oder nicht) und bester Kanal für die Ansprache.
