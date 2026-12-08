---
description: Trägt einen Kontakt mit einem Unternehmen ein und aktualisiert die Phase
argument-hint: <Unternehmen> <was passiert ist>
---

Eintrag: $ARGUMENTS

1. Finde die Datei des Unternehmens in `unternehmen/`. Wenn es mehrere Kandidaten gibt, frag nach, welcher gemeint ist.
2. Füge unter `## Verlauf` eine Zeile hinzu: `- JJJJ-MM-TT · Kanal · was passiert ist · Ergebnis` (als Listenpunkt) (heutiges Datum, außer ich nenne ein anderes).
3. Aktualisiere `phase`, wenn das Ereignis einen Fortschritt bedeutet (z. B. E-Mail/LinkedIn-Nachricht geschickt → `kontaktiert`; Antwort erhalten oder Call/Treffen vereinbart → `im_gespraech`; Angebot geschickt → `angebot`). Phasen gehen nie zurück, außer zu `verloren`.
4. Bei Abschluss: `phase: gewonnen`, `abgeschlossener_betrag` und das endgültige `paket` ausfüllen, und daran erinnern, dass der Impact-Report die Verlängerung sichert.
5. Bei Verlust: `phase: verloren`, `phase_vor_verlust` auf die bisherige Phase setzen und nach dem Grund fragen, um `verlustgrund` auszufüllen.
6. Wenn ich keinen nächsten Schritt und kein Datum genannt habe, schlage eines vor (Standard: Follow-up nach 5 Werktagen bei einem ersten Kontakt ohne Antwort; 7 Tage nach dem zweiten) und fülle `naechster_schritt` und `datum_naechster_schritt` aus.
7. Aktualisiere `aktualisiert_am`. Antworte in ein bis zwei Zeilen: neue Phase und nächster Schritt mit Datum.
