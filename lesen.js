// Zählerstände von Fotos ablesen, vollständig auf dem Gerät. Das Foto wird weder gespeichert noch gesendet.
// Zwei kleine Modelle von PaddleOCR: finden.onnx sucht Schrift im Bild, ziffern.onnx liest sie. Lizenzen stehen in lesen/LIZENZEN.txt.
// Ein Rahmen ist { x, y, b, h, w }: Mitte, Breite, Höhe in Bildpunkten und Drehung im Bogenmaß.
export const DATEIEN = ['lesen/ort.js', 'lesen/ort-wasm-simd-threaded.wasm', 'lesen/finden.onnx', 'lesen/ziffern.onnx'];
const LAGER = 'meterizer-lesen-1';                   // eigener Vorrat, damit ein neuer Build die großen Dateien nicht noch einmal lädt
const ZIFFERN = [26, 93, 25, 94, 632, 631, 933, 29, 27, 1109], PUNKT = [466, 34], HOEHE = 48;

/** Die Modelle vorab ablegen, damit das Ablesen auch im Keller ohne Empfang geht */
export async function vorhalten() {
  const c = await caches.open(LAGER);
  for (const d of DATEIEN) if (!await c.match(d)) await c.add(d);
}

let bereit;
const laden = () => bereit ??= (async () => {
  const ort = await import('./lesen/ort.js');
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = { wasm: new URL('lesen/ort-wasm-simd-threaded.wasm', import.meta.url).href };
  const modell = async d => { const r = await fetch(new URL(d, import.meta.url)); if (!r.ok) throw new Error(d); return ort.InferenceSession.create(new Uint8Array(await r.arrayBuffer())); };
  return { ort, finden: await modell('lesen/finden.onnx'), ziffern: await modell('lesen/ziffern.onnx') };
})().catch(e => { bereit = null; console.warn(e); throw new Error('Die Texterkennung ist noch nicht geladen. Öffne die App einmal mit Internetverbindung oder trage den Stand selbst ein.'); });

const leinwand = (b, h) => Object.assign(document.createElement('canvas'), { width: b, height: h });

/** Foto einlesen, aufrecht und verkleinert */
export async function foto(datei, kante = 1600) {
  let b;
  try { b = await createImageBitmap(datei, { imageOrientation: 'from-image' }); } catch { throw new Error('Dieses Bild lässt sich nicht öffnen.'); }
  const f = Math.min(1, kante / Math.max(b.width, b.height)), c = leinwand(Math.round(b.width * f), Math.round(b.height * f));
  c.getContext('2d').drawImage(b, 0, 0, c.width, c.height);
  b.close();
  return c;
}

/** Ausschnitt gerade gerückt und 48 Punkte hoch. von und bis sind Anteile der Rahmenbreite. */
function ausschnitt(bild, r, von = 0, bis = 1) {
  const f = HOEHE / r.h, c = leinwand(Math.max(8, Math.round(r.b * (bis - von) * f)), HOEHE), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  x.translate(-r.b * von * f, 0); x.scale(f, f); x.translate(r.b / 2, r.h / 2); x.rotate(-r.w); x.translate(-r.x, -r.y);
  x.drawImage(bild, 0, 0);
  return c;
}

/** Bildpunkte als Zahlen für das Lesemodell. kontrast: in Grau und auf den vollen Umfang gespreizt */
function zahlen(c, kontrast) {
  const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height).data, n = c.width * c.height, breite = Math.max(c.width, 64), t = new Float32Array(3 * HOEHE * breite);
  let grau, unten = 0, oben = 255;
  if (kontrast) {
    grau = Float32Array.from({ length: n }, (_, i) => .299 * d[i * 4] + .587 * d[i * 4 + 1] + .114 * d[i * 4 + 2]);
    const s = Float32Array.from(grau).sort();
    [unten, oben] = [s[n * .01 | 0], s[n * .99 | 0]];
    if (oben - unten < 1) oben = unten + 1;
  }
  for (let y = 0; y < HOEHE; y++) for (let x = 0; x < c.width; x++) for (let k = 0; k < 3; k++) {
    const i = y * c.width + x, w = kontrast ? Math.min(1, Math.max(0, (grau[i] - unten) / (oben - unten))) * 255 : d[i * 4 + 2 - k];
    t[k * HOEHE * breite + y * breite + x] = w / 127.5 - 1;
  }
  return [t, breite];
}
async function modellLauf(c, kontrast) {
  const { ort, ziffern } = await laden(), [t, breite] = zahlen(c, kontrast), a = await ziffern.run({ [ziffern.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, HOEHE, breite]) }), o = a[ziffern.outputNames[0]];
  return { p: o.data, zeit: o.dims[1], n: o.dims[2] };
}

/** Eine Textzeile lesen. Liefert nur etwas, wenn sie fast nur aus Ziffern besteht. */
async function zeile(bild, r) {
  const { p, zeit, n } = await modellLauf(ausschnitt(bild, r));
  let text = '', fremd = 0, davor = 0;
  const sicher = [];
  for (let t = 0; t < zeit; t++) {
    let k = 0;
    for (let i = 1; i < n; i++) if (p[t * n + i] > p[t * n + k]) k = i;
    if (k && k !== davor) { const z = ZIFFERN.indexOf(k); if (z >= 0) { text += z; sicher.push(p[t * n + k]); } else if (!PUNKT.includes(k) && k !== n - 1) fremd++; }
    else if (k) sicher[sicher.length - 1] = Math.max(sicher.at(-1), ZIFFERN.includes(k) ? p[t * n + k] : 0);
    davor = k;
  }
  return { text: fremd > 1 ? '' : text, sicher };
}

/** Jede Stelle einzeln lesen: [[Wahrscheinlichkeit je Ziffer 0 bis 9]] */
async function stellenLesen(bild, r, anzahl, gruendlich) {
  const erg = [];
  for (let i = 0; i < anzahl; i++) {
    const summe = new Array(10).fill(0);
    for (const rand of gruendlich ? [0, .06, .12] : [.06]) {
      const { p, zeit, n } = await modellLauf(ausschnitt(bild, r, (i + rand) / anzahl, (i + 1 - rand) / anzahl), true);
      ZIFFERN.forEach((z, j) => { let m = 0; for (let t = 0; t < zeit; t++) m = Math.max(m, p[t * n + z]); summe[j] += m; });
    }
    const alle = summe.reduce((a, b) => a + b, 0) + 1e-3;
    erg.push(summe.map(s => (s + 1e-4) / alle));
  }
  return erg;
}

/** Wahrscheinlichste Ziffernfolge, deren Wert zwischen unten und oben liegt. Ohne passende Folge die wahrscheinlichste überhaupt. */
export function folge(stellen, unten = 0, oben = Infinity) {
  const suche = pruefen => {
    let l = [{ t: '', p: 0 }];
    stellen.forEach((s, i) => {
      const rest = 10 ** (stellen.length - i - 1);
      l = l.flatMap(a => s.map((p, z) => ({ t: a.t + z, p: a.p + Math.log(p) }))).filter(a => !pruefen || (+a.t + 1) * rest > unten && +a.t * rest <= oben).sort((a, b) => b.p - a.p).slice(0, 60);
    });
    return l[0];
  };
  const frei = suche(false), eng = suche(true), e = eng && eng.p > frei.p - 7 ? eng : frei;
  return { text: e.t, sicher: [...e.t].map((z, i) => stellen[i][z]), guete: e.p / stellen.length };
}

/** Stand im Rahmen lesen. grenzen: [kleinster, größter] Wert als ganze Zahl über alle Stellen */
export async function lesen(bild, rahmen, anzahl, grenzen = []) {
  const z = await zeile(bild, rahmen);               // Digitalanzeigen gelingen als ganze Zeile besser, Ziffernrollen einzeln
  if (z.text.length === anzahl && Math.min(...z.sicher) >= .8 && !(+z.text < grenzen[0] || +z.text > grenzen[1])) return z;
  return folge(await stellenLesen(bild, rahmen, anzahl, true), ...grenzen);
}

// ---------------------------------------------------------------- Zählwerk im Foto suchen

/** Alle Schriftstellen als gedrehte Rahmen */
async function schriftstellen(bild) {
  const { ort, finden } = await laden(), f = 960 / Math.max(bild.width, bild.height), b = Math.round(bild.width * f / 32) * 32, h = Math.round(bild.height * f / 32) * 32, c = leinwand(b, h), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high';
  x.drawImage(bild, 0, 0, b, h);
  const d = x.getImageData(0, 0, b, h).data, n = b * h, t = new Float32Array(3 * n), mitte = [.485, .456, .406], streuung = [.229, .224, .225];
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) t[k * n + i] = (d[i * 4 + 2 - k] / 255 - mitte[k]) / streuung[k];
  const a = await finden.run({ [finden.inputNames[0]]: new ort.Tensor('float32', t, [1, 3, h, b]) }), p = a[finden.outputNames[0]].data, gesehen = new Uint8Array(n), erg = [];
  for (let s = 0; s < n; s++) {
    if (gesehen[s] || p[s] < .3) continue;
    const stapel = [s], punkte = [];
    gesehen[s] = 1;
    while (stapel.length) {
      const i = stapel.pop(), px = i % b;
      punkte.push(i);
      for (const j of [px && i - 1, px < b - 1 && i + 1, i - b, i + b]) if (j > 0 && j < n && !gesehen[j] && p[j] >= .3) { gesehen[j] = 1; stapel.push(j); }
    }
    if (punkte.length < 30) continue;
    let sx = 0, sy = 0, xx = 0, yy = 0, xy = 0;
    for (const i of punkte) { sx += i % b; sy += i / b | 0; }
    const mx = sx / punkte.length, my = sy / punkte.length;
    for (const i of punkte) { const u = i % b - mx, v = (i / b | 0) - my; xx += u * u; yy += v * v; xy += u * v; }
    const w = .5 * Math.atan2(2 * xy, xx - yy), cos = Math.cos(w), sin = Math.sin(w);
    let l = 0, r = 0, o = 0, u = 0;
    for (const i of punkte) { const q = i % b - mx, v = (i / b | 0) - my, e = q * cos + v * sin, g = v * cos - q * sin; l = Math.min(l, e); r = Math.max(r, e); o = Math.min(o, g); u = Math.max(u, g); }
    const br = r - l + 1, ho = u - o + 1, mehr = br * ho * 1.6 / (2 * (br + ho)), e = (l + r) / 2, g = (o + u) / 2;      // das Modell zeichnet die Schrift schmaler, als sie ist
    if (Math.abs(w) < .6) erg.push({ x: (mx + e * cos - g * sin) * bild.width / b, y: (my + e * sin + g * cos) * bild.height / h, b: (br + 2 * mehr) * bild.width / b, h: (ho + 2 * mehr) * bild.height / h, w });
  }
  return erg;
}

/** Das Zählwerk suchen. moeglich: [{ anzahl, grenzen, kennzahl?, ... }], je Eintrag ein denkbares Zählwerk. Klappt bei Digitalanzeigen gut, bei Ziffernrollen selten, dort legt der Mensch den Rahmen.
 *  Liefert nur sichere Funde: { rahmen, wahl, text, sicher } oder null. */
export async function suchen(bild, moeglich) {
  const stellen = (await schriftstellen(bild)).filter(r => r.h > bild.height * .012 && r.b > r.h * .8).sort((a, b) => b.h - a.h).slice(0, 24), zeilen = [];
  for (const r of stellen) { const e = await zeile(bild, r); if (e.text) zeilen.push({ r, ...e }); }
  for (const z of [...zeilen]) {
    const n = z.text.length - 3;                     // Kennzahl und Stand in einer Zeile: auftrennen
    if (/^[12]8[0-2]/.test(z.text) && moeglich.some(m => m.kennzahl === z.text[0] && m.anzahl === n)) {
      const b = z.r.b * n / (n + 3.2), weg = (z.r.b - b) / 2;
      zeilen.push({ r: { ...z.r, b, x: z.r.x + Math.cos(z.r.w) * weg, y: z.r.y + Math.sin(z.r.w) * weg }, text: z.text.slice(3), sicher: z.sicher.slice(3), vorn: z.text[0] });
    }
  }
  for (const { r, text, sicher, vorn } of zeilen) {
    if (Math.min(...sicher) < .6) continue;
    const links = vorn ?? zeilen.find(z => /^[12]8[0-2]$/.test(z.text) && z.r.x < r.x && r.x - z.r.x < r.b * 1.2 && Math.abs(z.r.y - r.y - (z.r.x - r.x) * Math.tan(r.w)) < r.h)?.text[0];
    const passend = moeglich.filter(m => m.anzahl === text.length && (!links || !m.kennzahl || m.kennzahl === links)), imRahmen = passend.filter(m => m.grenzen.length && +text >= m.grenzen[0] && +text <= m.grenzen[1]);
    const wahl = imRahmen.length === 1 ? imRahmen[0] : links && passend.length === 1 && !passend[0].grenzen.length ? passend[0] : null;
    if (wahl) return { rahmen: r, wahl, text, sicher };
  }
  return null;
}
