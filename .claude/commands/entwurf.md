---
description: Schreibt ein Anschreiben auf Deutsch an ein Unternehmen
argument-hint: <Unternehmen> <email|linkedin|onepager|followup> [Paket]
---

Anfrage: $ARGUMENTS

1. Finde die Datei des Unternehmens in `unternehmen/`. Wenn es keine gibt, schlag vor, zuerst `/neues-unternehmen` auszuführen, und hör auf.
2. Lies diese Datei, `kontext/enactus.md` und `kontext/pakete.md`.
3. Wenn kein Paket angegeben wurde, nutze das Feld `paket` aus der Datei.
4. Schreib den Entwurf auf Deutsch (Sie-Form) für den gewünschten Kanal:
   - **email:** Betreff + Text mit bis zu ca. 150 Wörtern. Der erste Satz handelt vom Unternehmen (der Aufhänger), nicht von uns. Ein Impact-Beleg (z. B. Sortly). Eine kleine, klare Bitte: ein 15-minütiges Gespräch, nicht „Sponsern Sie uns“.
   - **linkedin:** Kontaktanfrage mit bis zu ca. 300 Zeichen + kurze Folgenachricht für nach der Annahme.
   - **onepager:** eine Seite in Markdown: wer wir sind, warum dieses Unternehmen, das Paket und was das Unternehmen davon hat, Impact, Kontakt.
   - **followup:** Lies `## Verlauf` und schreib ein kurzes Follow-up, das etwas Neues bringt (eine Zahl, ein Event, ein Projekt), niemals nur „Ich wollte nur nachfragen, ob Sie meine E-Mail gesehen haben“.
5. Erfinde keine Fakten über das Unternehmen und keine Zahlen von Enactus. Nutze nur, was in den Dateien steht; wo Daten fehlen, setze `[TODO: ...]`.
6. Füge den Entwurf unter `## Entwürfe` mit der Überschrift `### JJJJ-MM-TT · Kanal · Paket` ein und aktualisiere `aktualisiert_am`.
7. Zeig den Entwurf im Chat. Bei einer kalten E-Mail (ohne Empfehlung) weise in einer Zeile auf UWG §7 hin und schlag einen alternativen Kanal vor.
