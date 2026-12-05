'use strict';

/* =========================================================
   Originalgetreue QR-Codes
   Beim Scan wird das gelesene Punktraster des QR-Codes festgehalten und daraus
   Version, Fehlerkorrektur, Maske und Daten bestimmt. Der Code wird dann
   genau so wieder gezeichnet wie auf der Originalkarte (und von Lesefehlern bereinigt).
   ========================================================= */

let qrCapture = null;

/** Hängt sich an den QR-Decoder von ZXing, um das gelesene Raster zu erhalten */
function hookQRDecoder(multiReader) {
  const q = (multiReader.readers || []).find((r) => r instanceof ZXing.QRCodeReader);
  const dec = q && q.decoder;
  if (!dec || dec.__hooked || typeof dec.decodeBitMatrix !== 'function') return;
  const orig = dec.decodeBitMatrix.bind(dec);
  dec.decodeBitMatrix = (bits, hints) => {
    // Raster vorher kopieren: ZXing verändert es beim Entschlüsseln
    const n = bits.getWidth(), rows = [];
    for (let y = 0; y < n; y++) { let r = ''; for (let x = 0; x < n; x++) r += bits.get(x, y) ? '1' : '0'; rows.push(r); }
    const res = orig(bits, hints);
    qrCapture = { rows, raw: Array.from(res.getRawBytes() || []), ec: String(res.getECLevel() || 'M') };
    return res;
  };
  dec.__hooked = true;
}

/** QR-Raster aus den (vom Scanner korrigierten) Datenwörtern mit vorgegebener Maske aufbauen */
function qrRowsFrom(version, ec, raw, mask) {
  try {
    const q = qrcode(version, ec);
    q.makeRaw(raw, mask);
    const n = q.getModuleCount(), rows = [];
    for (let y = 0; y < n; y++) { let r = ''; for (let x = 0; x < n; x++) r += q.isDark(y, x) ? '1' : '0'; rows.push(r); }
    return rows;
  } catch (e) { return null; }
}

const qrDistance = (a, b) => { let d = 0; for (let y = 0; y < a.length; y++) for (let x = 0; x < a.length; x++) if (a[y][x] !== b[y][x]) d++; return d; };
const qrTranspose = (rows) => rows.map((_, y) => rows.map((r) => r[y]).join(''));

/** Raster als Bild (Graustufen) zeichnen, um es mit dem Scanner gegenzuprüfen */
function qrLuma(rows, scale = 4, quiet = 4) {
  const n = rows.length, size = (n + 2 * quiet) * scale, data = new Uint8ClampedArray(size * size).fill(255);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    if (rows[y][x] !== '1') continue;
    for (let dy = 0; dy < scale; dy++) data.fill(0, (((y + quiet) * scale + dy) * size) + (x + quiet) * scale, (((y + quiet) * scale + dy) * size) + (x + quiet + 1) * scale);
  }
  return { data, w: size, h: size };
}
function verifyQRRows(rows, text) {
  try {
    const { data, w, h } = qrLuma(rows);
    const rd = new ZXing.MultiFormatReader();
    rd.setHints(new Map([[ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.QR_CODE]]]));
    return rd.decodeWithState(new ZXing.BinaryBitmap(new ZXing.HybridBinarizer(new ZXing.RGBLuminanceSource(data, w, h)))).getText() === text;
  } catch (e) { return false; }
}

/**
 * Aus dem beim Scan gelesenen Raster den originalgetreuen Code bestimmen.
 * Liefert { n, rows, clean } oder null (dann wird wie bisher ein neuer Code berechnet).
 *  clean = true: aus den korrigierten Daten sauber neu aufgebaut (frei von Lesefehlern)
 */
function buildExactQR(cap, text) {
  if (!cap || !cap.rows) return null;
  const n = cap.rows.length, version = (n - 17) / 4;
  if (!Number.isInteger(version) || version < 1 || version > 40) return null;
  let best = null;
  const seen = [cap.rows, qrTranspose(cap.rows)];
  for (let mask = 0; mask < 8; mask++) {
    const g = qrRowsFrom(version, cap.ec, cap.raw, mask);
    if (!g || g.length !== n) continue;
    for (const s of seen) { const d = qrDistance(g, s); if (!best || d < best.d) best = { d, rows: g }; }
  }
  if (best && best.d <= n * n * 0.06 && verifyQRRows(best.rows, text)) return { n, rows: best.rows, clean: true };
  if (verifyQRRows(cap.rows, text)) return { n, rows: cap.rows, clean: false };
  return null;
}

/** Gespeichertes Raster als SVG (4 Module Ruhezone, zusammenhängende Module als ein Balken) */
function matrixCodeSVG(m, quiet = 4) {
  if (!m || !Array.isArray(m.rows) || !m.rows.length) return '';
  const n = m.rows.length;
  let d = '';
  for (let y = 0; y < n; y++) {
    const re = /1+/g; let r;
    while ((r = re.exec(m.rows[y]))) d += `M${r.index + quiet} ${y + quiet}h${r[0].length}v1h-${r[0].length}z`;
  }
  const s = n + 2 * quiet;
  return `<svg viewBox="0 0 ${s} ${s}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

/** Code einer Karte: stammt er aus einem Scan, wird das gelesene Raster verwendet, sonst neu berechnet */
function cardCode(c) {
  const value = c.barcodeValue || c.number, format = c.barcodeFormat, m = c.codeMatrix;
  if (m && m.format === format && m.value === value) {
    const svg = matrixCodeSVG(m);
    if (svg) return { svg, qr: true, exact: true };
  }
  return codeSVG(value, format);
}
