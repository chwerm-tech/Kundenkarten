# Kundenkarten – Offline-App fürs iPhone

Eine Web-App (PWA), die nach der Installation komplett offline läuft.
Alle Karten und Bilder bleiben lokal auf dem iPhone (IndexedDB). Es gibt keinen Server und kein Konto.

## Installation (einmalig)
1. Den Ordner auf einen beliebigen HTTPS-Webspace laden, zum Beispiel:
   - **Netlify Drop**: https://app.netlify.com/drop öffnen und den Ordner `kundenkarten` hineinziehen
   - oder **GitHub Pages** bzw. einen eigenen Webspace
2. Die Adresse auf dem iPhone in **Safari** öffnen.
3. Teilen → **Zum Home-Bildschirm**.
4. Die App einmal mit Internet öffnen und ca. 10 Sekunden warten. Danach ist sie auch offline bereit
   (das Menü ☰ oben links zeigt «Offline: bereit ✓»).

## Funktionen
- Startseite «Karten-Verwaltung»: alle Kartenvorderseiten als Raster (iPhone: 2 Spalten), Antippen zeigt Barcode und Details
- Menü ☰ oben links: Neue Karte, Karten bearbeiten (Tabelle mit Suche), Reihenfolge, Katalog & Sujets, Backup
- Scannen wie ein Dokumentenscanner: Die Karte wird im Foto automatisch gefunden, entzerrt und exakt ins Kartenformat gebracht (Farben, Schrift und Logo bleiben original). Ecken bei Bedarf mit Lupe nachziehen, eine Karte auf dem Kopf wird automatisch gedreht
- Barcode und QR-Code werden erkannt und im selben Format originalgetreu dargestellt (EAN, UPC, Code 128/39/93, ITF, Codabar, GS1 DataBar, QR, Aztec, Data Matrix, PDF417 …)
- Die Texterkennung erfasst alle Angaben der Karte (Vorder- und Rückseite): Vorname, Nachname, Kartennummer, Gültig bis/ab, Mitglied seit, Kunden- und Mitgliedsnummer, Kartenstufe, Geburtsdatum, Adresse, PLZ/Ort, Telefon, E-Mail, Website, beschriftete Felder («Filiale: …») und weitere Zeilen. Sie erkennt auch die Vorlage (zum Beispiel Cumulus oder Supercard)
- 33 Schweizer Vorlagen, eigene Karten, alles auch manuell erfassbar
- Katalog-Sujets: Jede Karte wird als Kartenbild mit deinen persönlichen Angaben (Nummer, Name, Gültigkeit, Barcode) dargestellt.
  Pro Anbieter lässt sich ein echtes Kartenbild hinterlegen (Menü ☰ oben links → Katalog & Sujets). Alternativ zeigt die App deine eigenen Fotos.
- Bewertung mit 1–5 Sternen: Favoriten stehen oben
- «Oben fixieren»: Karten an fester Position, Reihenfolge über ⇅ anpassen
- Zusatzfelder (PIN, Kundennummer …) und Notizen
- Detailansicht: Karte durch Wischen oder Tippen umdrehen, Code antippen für das Vollbild an der Kasse
- Backup als JSON-Datei exportieren und importieren (Menü ☰ oben links)

## Hinweis
Die Daten der Home-Bildschirm-App sind von Safari getrennt. Wer die App löscht, löscht auch die Karten.
Deshalb gelegentlich ein Backup in «Dateien» oder in iCloud Drive sichern.

## Originalgetreue QR-Codes

Beim Scannen einer Karte wird ein QR-Code nicht nur gelesen, sondern sein Punktmuster
(Version, Fehlerkorrektur, Maske) exakt übernommen und so gespeichert. In der Karte,
im Vollbild und auf der Rückseite sieht der QR-Code dadurch identisch zum Original aus.
Ältere Karten erhalten das Muster, sobald das Kartenbild erneut gescannt wird.
Andere Codes (Strichcodes, Aztec, Data Matrix, PDF417) werden weiterhin neu gezeichnet,
inhaltlich aber identisch.
