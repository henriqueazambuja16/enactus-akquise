---
description: Erstellt die Pipeline-Übersicht und die Kennzahlen des Semesters
---

1. Lies das Frontmatter aller Dateien in `unternehmen/` (ignoriere `_vorlage.md`).
2. Schreib `pipeline.md` neu mit:
   - Aktualisierungsdatum ganz oben.
   - **Kennzahlen:** Gesamtzahl der Unternehmen; Anzahl pro Phase; Summe von `erwarteter_betrag` der offenen Chancen (Phasen `kontaktiert`, `im_gespraech`, `angebot`); Summe von `abgeschlossener_betrag`; Antwortquote = (`im_gespraech` + `angebot` + `gewonnen` + `verloren` mit `phase_vor_verlust` `im_gespraech`/`angebot`) ÷ (diese + `kontaktiert` + `verloren` mit `phase_vor_verlust` `kontaktiert`); verlorene ohne `phase_vor_verlust` nicht mitzählen und ihre Anzahl nennen.
   - **Tabelle pro aktiver Phase** (`neu`, `kontaktiert`, `im_gespraech`, `angebot`): Unternehmen (Link zur Datei), Fit, Paket, erwarteter Betrag, nächster Schritt, Datum, und ob eine Recherche gespeichert ist.
   - **Gewonnen:** Unternehmen, Paket, abgeschlossener Betrag.
   - **Verloren:** Unternehmen, Phase vor dem Verlust und Grund, damit wir daraus lernen.
3. Zeig im Chat nur die Kennzahlen und höchstens drei nützliche Beobachtungen (z. B. „4 recherchierte Unternehmen seit über 2 Wochen in `neu` ohne Kontakt“).
