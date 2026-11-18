'use strict';

/* =========================================================
   Auswertung des Kartentexts: alle Angaben einer Karte erfassen
   (Name, Vorname, Nummern, Daten, Adresse, Kontakt, Stufe …)
   ========================================================= */

const SALUTATION = /^(?:Herr|Frau|Hr\.|Fr\.|Mme|Mlle|M\.|Mr\.?|Mrs\.?|Ms\.?|Dr\.?)\s+/i;
const NOT_A_NAME = /karte|card|club|member|mitglied|kunden|family|bonus|punkte|points|www|http|gültig|gultig|valid|nummer|number|\bnr\b|carte|treue|vorteil|schweiz|suisse|svizzera|switzerland|sammeln|rabatt|filiale|ausweis|abo\b|persönlich|übertragbar/i;
const WORD = "[A-ZÄÖÜÉÈÀÂÇ][A-Za-zÄÖÜäöüéèêëàâçïîôûß'\\-]+";
const UPPER_WORD = "[A-ZÄÖÜÉÈÀÂÇ'\\-]{2,}";
const NAME_LINE = new RegExp(`^(?:${WORD}|${UPPER_WORD})(?:\\s+(?:von|van|de|di|du|la|le|del|der|${WORD}|${UPPER_WORD})){1,3}$`);
const DATE = '(\\d{1,2}\\s?[./\\-]\\s?\\d{1,2}\\s?[./\\-]\\s?\\d{2,4}|\\d{1,2}\\s?[./\\-]\\s?\\d{2,4}|(?:19|20)\\d{2})';
const TIERS = /\b(Gold|Silber|Silver|Platin(?:um)?|Bronze|Premium|VIP|Black|Diamond|Elite|Classic|Basic|Junior|Senior|Student|Family|Business)\b/i;

/** Ähnlichkeit zweier Texte 0..1 (Levenshtein) */
function similarity(a, b) {
  a = norm(a); b = norm(b);
  if (!a || !b) return 0;
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return 1 - prev[n] / Math.max(m, n);
}

/** Typische Lesefehler in Adressen korrigieren */
const fixStreet = (s) => s.replace(/^[A-Z](?=[A-Z][a-zäöü])/, '')
  .replace(/(\p{Ll})(?:suasse|sirasse|slrasse|strafse|strasso|strase|sttasse)\b/gu, '$1strasse');

const titleCase = (s) => s.toLowerCase().replace(/(^|[\s'\-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());

/** «Max Muster», «MUSTER Max», «Muster, Max» -> { first, last } */
function splitName(full) {
  let s = String(full || '').replace(SALUTATION, '').replace(/\s+/g, ' ').trim();
  if (!s) return { first: '', last: '' };
  if (s.includes(',')) { const [l, f] = s.split(',').map((x) => x.trim()); return { first: titleCase(f || ''), last: titleCase(l) }; }
  const w = s.split(' ');
  // Ganz in Grossbuchstaben geschriebenes Wort zuerst = Nachname (z. B. «MUSTER Max»)
  if (w.length > 1 && /^[A-ZÄÖÜ'\-]{2,}$/.test(w[0]) && !/^[A-ZÄÖÜ'\-]{2,}$/.test(w[1])) return { first: titleCase(w.slice(1).join(' ')), last: titleCase(w[0]) };
  if (s === s.toUpperCase()) s = titleCase(s);
  const parts = s.split(' ');
  // Namenszusätze (von, de …) gehören zum Nachnamen
  let i = parts.length - 1;
  while (i > 1 && /^(von|van|de|di|du|la|le|del|der)$/i.test(parts[i - 1])) i--;
  return { first: parts.slice(0, i).join(' '), last: parts.slice(i).join(' ') };
}

/**
 * text: erkannter Text, lines: Zeilen der Texterkennung (mit Sicherheit), profile: erkannte Vorlage
 * Liefert { number, valid, first, last, fields: [[Bezeichnung, Wert], …] }
 */
function extractCardInfo(text, lines = [], profile = null, exclude = []) {
  const L = [...new Set(String(text).split(/\n+/).map((s) => s.replace(/\s+/g, ' ').trim()).filter(Boolean))];
  const used = new Set();
  const fields = [];
  const add = (k, v, line) => {
    v = String(v || '').trim().replace(/[\s,;:|]+$/, '');
    if (!v || fields.some(([kk, vv]) => kk === k || vv === v)) return;
    fields.push([k, v]);
    if (line) used.add(line);
  };
  const find = (re, skip) => { for (const l of L) { if (skip && skip(l)) continue; const m = l.match(re); if (m) return { m, l }; } return null; };
  const profileWords = profile ? [profile.name, profile.mark, profile.label, ...profile.kw].filter(Boolean).map(norm) : [];
  const ex = exclude.filter(Boolean).map(norm);
  const isProfileText = (l) => profileWords.some((p) => p && norm(l).includes(p)) || ex.some((x) => x && (norm(l) === x || norm(l).includes(x)));

  // --- Name: zuerst beschriftete Felder, dann eine Zeile, die wie ein Name aussieht
  let first = '', last = '';
  const fn = find(/^(?:Vorname|Prénom|Prenom|Nome|First ?name)\s*[:.]?\s*(.+)$/i);
  const ln = find(/^(?:Nachname|Name|Nom|Cognome|Last ?name|Familienname)\s*[:.]?\s*(.+)$/i);
  if (fn) { first = titleCase(fn.m[1]); used.add(fn.l); }
  if (ln && !/vorname/i.test(ln.l)) { last = titleCase(ln.m[1]); used.add(ln.l); }
  const holderLabel = find(/^(?:Inhaber(?:in)?|Karteninhaber(?:in)?|Titulaire|Member|Mitglied)\s*[:.]\s*(.+)$/i);
  if (!first && !last && holderLabel) { ({ first, last } = splitName(holderLabel.m[1])); used.add(holderLabel.l); }
  if (!first && !last) {
    const cand = L.find((l) => {
      const s = l.replace(SALUTATION, '');
      return s.length >= 5 && s.length <= 40 && (NAME_LINE.test(s) || new RegExp(`^${WORD},\\s*${WORD}$`).test(s))
        && !NOT_A_NAME.test(s) && !isProfileText(s) && !TIERS.test(s);
    });
    if (cand) { ({ first, last } = splitName(cand)); used.add(cand); }
  }

  // --- Gültigkeit und weitere Daten
  let valid = '';
  const v1 = find(new RegExp(`(?:gültig|gultig|valable|valid|bis|exp\\w*|ablauf)\\D{0,14}${DATE}`, 'i'), (l) => /\b(?:ab|von|from|seit|since|dès|des)\b/i.test(l) && !/\bbis\b/i.test(l));
  if (v1) { valid = v1.m[1].replace(/\s/g, ''); used.add(v1.l); }
  if (!valid) {
    const v2 = find(/\b((?:0[1-9]|1[0-2])\s?\/\s?(?:\d{2}|20\d{2}))\b/);
    if (v2) { valid = v2.m[1].replace(/\s/g, ''); used.add(v2.l); }
  }
  const since = find(new RegExp(`(?:mitglied|kunde|kundin|member|client|membre)\\s*(?:seit|since|depuis)\\s*[:.]?\\s*${DATE}`, 'i'))
    || find(new RegExp(`^(?:seit|since|depuis)\\s*${DATE}`, 'i'));
  if (since) add('Mitglied seit', since.m[1].replace(/\s/g, ''), since.l);
  const from = find(new RegExp(`(?:gültig|gultig|valable|valid)\\s*(?:ab|von|from|dès|des)\\s*[:.]?\\s*${DATE}`, 'i'));
  if (from) add('Gültig ab', from.m[1].replace(/\s/g, ''), from.l);
  const birth = find(new RegExp(`(?:geb\\.?|geboren|geburtsdatum|né\\(?e?\\)? le|date de naissance|birth\\w*|dob)\\s*[:.]?\\s*${DATE}`, 'i'));
  if (birth) add('Geburtsdatum', birth.m[1].replace(/\s/g, ''), birth.l);

  // --- Beschriftete Nummern
  const labeled = [
    ['Kundennummer', /(?:kunden[\s-]?(?:nr|nummer|number)|customer\s*(?:no|id|number)|n[°o]\s*client|client\s*n[°o])\.?\s*[:.]?\s*([A-Z0-9][A-Z0-9 \-./]{3,24})/i],
    ['Mitgliedsnummer', /(?:mitglied(?:s|er)?[\s-]?(?:nr|nummer)|member(?:ship)?\s*(?:no|id|number|nr)|n[°o]\s*membre)\.?\s*[:.]?\s*([A-Z0-9][A-Z0-9 \-./]{3,24})/i],
    ['Kartennummer', /(?:karten[\s-]?(?:nr|nummer)|card\s*(?:no|number|nr)|n[°o]\s*(?:de\s*)?carte)\.?\s*[:.]?\s*([A-Z0-9][A-Z0-9 \-./]{3,24})/i],
    ['Vertragsnummer', /(?:vertrag(?:s)?[\s-]?(?:nr|nummer)|abo[\s-]?(?:nr|nummer)|police)\.?\s*[:.]?\s*([A-Z0-9][A-Z0-9 \-./]{3,24})/i],
  ];
  let labeledCard = '';
  for (const [k, re] of labeled) {
    const h = find(re);
    if (!h) continue;
    const val = h.m[1].trim();
    if (k === 'Kartennummer') { labeledCard = val.replace(/[\s.\-/]/g, ''); used.add(h.l); } else add(k, val, h.l);
  }

  // --- Kartennummer: beschriftet, sonst die passendste lange Ziffernfolge
  const nums = [];
  for (const l of L) {
    if (used.has(l) && !labeledCard) continue;
    const fixed = l.replace(/(\d[\d ]{2,})\s?[O©°Q](?=\s|$)/g, '$10').replace(/(\d[\d ]{2,})\s?[Il|](?=\s|$)/g, '$11');
    for (const m of fixed.match(/\d[\d \-]{6,32}\d/g) || []) {
      const dgt = m.replace(/\D/g, '');
      if (dgt.length >= 8 && dgt.length <= 22 && !/(?:\+41|0041|^0\d{9}$)/.test(m.replace(/\s/g, ''))) nums.push({ dgt, l });
    }
  }
  nums.sort((a, b) => (b.dgt.length === 13) - (a.dgt.length === 13) || b.dgt.length - a.dgt.length);
  const number = labeledCard || nums[0]?.dgt || '';
  if (!labeledCard && nums[0]) used.add(nums[0].l);

  // --- Kontakt
  const mail = find(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/);
  if (mail) add('E-Mail', mail.m[0].toLowerCase(), mail.l);
  const web = find(/\b(?:https?:\/\/)?(?:www\.)[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/\S*)?|\b[a-z0-9-]{3,}\.(?:ch|swiss|com|de|li|net|org|info)(?:\/\S*)?\b/i, (l) => /@/.test(l));
  if (web) add('Website', web.m[0].replace(/^https?:\/\//i, '').toLowerCase(), web.l);
  const phone = find(/(?:\+41|0041)\s?\(?0?\)?\s?\d{2}\s?\d{3}\s?\d{2}\s?\d{2}|\b0\d{2}\s?\d{3}\s?\d{2}\s?\d{2}\b|\b0(?:800|84\d|90\d)\s?\d{3}\s?\d{3}\b/);
  if (phone) add('Telefon', phone.m[0].replace(/\s+/g, ' ').trim(), phone.l);

  // --- Adresse (Strasse + PLZ/Ort)
  const streetRe = /^([\p{L} .'\-]*(?:strasse|straße|str\.|weg|gasse|platz|rain|allee|ring|matte|hof|halde|rue|route|chemin|avenue|via|piazza)\s*\d+\s?[a-z]?)\b/iu;
  const street = L.find((l) => streetRe.test(l));
  if (street) add('Adresse', fixStreet(street.match(streetRe)[1]), street);
  const plz = find(/\b(?:CH-?\s?)?([1-9]\d{3})\s+([A-ZÄÖÜ][\p{L}.'\-]+(?:\s[\p{L}.'\-]+){0,2})/u);
  if (plz && !/\d{5}/.test(plz.l)) {
    add('PLZ / Ort', `${plz.m[1]} ${plz.m[2]}`, plz.l);
    const prev = L[L.indexOf(plz.l) - 1];
    if (!street && prev && /^[\p{L}][\p{L} .'\-]{2,}\s\d{1,4}\s?[a-z]?$/u.test(prev) && !used.has(prev)) add('Adresse', fixStreet(prev.replace(/^[^\p{Lu}]*(?=\p{Lu})/u, '')), prev);
  }

  // --- Kartenstufe
  const tier = L.find((l) => TIERS.test(l) && l.length <= 30 && !isProfileText(l.replace(TIERS, '')) && !used.has(l));
  if (tier && !(profile && norm(profile.name).includes(norm(tier.match(TIERS)[1])))) add('Kartenstufe', titleCase(tier.match(TIERS)[1]), tier);

  // --- Weitere beschriftete Angaben «Bezeichnung: Wert»
  for (const l of L) {
    if (used.has(l)) continue;
    const m = l.match(/^([\p{L}][\p{L} .\-/]{1,24})\s*:\s*(.{1,40})$/u);
    if (m) add(titleCase(m[1].trim()), m[2], l);
  }

  // --- Übrige gut lesbare Zeilen (ohne Logo/Vorlagenname, Code-Reste und Kleingedrucktes)
  const conf = new Map(lines.map((x) => [String(x.text || '').replace(/\s+/g, ' ').trim(), x.confidence || 0]));
  const rest = L.filter((l) => !used.has(l) && !isProfileText(l) && l.length >= 3 && l.length <= 60 && !SALUTATION.test(l + ' ')
    && /\p{L}{3,}/u.test(l) && (l.match(/\p{L}/gu) || []).length / l.length > 0.6 && (conf.get(l) ?? 80) >= 70
    && !fields.some(([, v]) => l.includes(v)) && ![first, last].some((n) => n && l.includes(n))
    && l.split(' ').length <= 8
    && ![...used].some((u) => similarity(u, l) > 0.7) && !fields.some(([, v]) => similarity(v, l) > 0.7));
  if (rest.length) add('Weitere Angaben', [...new Set(rest)].slice(0, 6).join(' · '));

  return { number, valid, first, last, fields };
}
