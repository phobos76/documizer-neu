// Fotografierte Dokumente zuschneiden, geraderichten und aufhellen. Alles geschieht auf dem Gerät.

const flaeche = (b, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(b)), height: Math.max(1, Math.round(h)) });

/** Bild als Zeichenfläche, die längere Seite höchstens so lang. Beachtet die Lage, in der das iPhone gehalten wurde. */
export async function laden(datei, lang) {
  const url = URL.createObjectURL(datei), img = new Image();
  try {
    img.src = url;
    await img.decode();
  } catch {
    throw new Error('Dieses Bild lässt sich nicht lesen.');
  } finally {
    URL.revokeObjectURL(url);
  }
  const f = Math.min(1, lang / Math.max(img.naturalWidth, img.naturalHeight)), c = flaeche(img.naturalWidth * f, img.naturalHeight * f), z = c.getContext('2d', { willReadFrequently: true });
  z.fillStyle = '#fff';
  z.fillRect(0, 0, c.width, c.height);
  z.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

export const GANZ = [[0, 0], [1, 0], [1, 1], [0, 1]];

/** Größte zusammenhängende Fläche mit hohem Wert als Viereck in Bildpunkten, oder null, wenn sie keinem Viereck gleicht. wert: 0 bis 255 je Bildpunkt */
function viereck(wert, b, h) {
  // Weichzeichnen, damit Schrift und Linien das Blatt nicht zerteilen
  const R = 2, hist = new Uint32Array(256), glatt = new Uint8Array(b * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) {
    let s = 0, n = 0;
    for (let v = Math.max(0, y - R); v <= Math.min(h - 1, y + R); v++) for (let u = Math.max(0, x - R); u <= Math.min(b - 1, x + R); u++) { s += wert[v * b + u]; n++; }
    hist[glatt[y * b + x] = Math.min(255, s / n | 0)]++;
  }
  // Schwelle nach Otsu: trennt dort, wo sich beide Seiten am deutlichsten unterscheiden
  let summe = 0, unten = 0, davor = 0, best = -1, grenze = 128;
  for (let i = 0; i < 256; i++) summe += i * hist[i];
  for (let i = 0; i < 256; i++) {
    unten += hist[i];
    davor += i * hist[i];
    const oben = glatt.length - unten;
    if (!unten || !oben) continue;
    const w = unten * oben * (davor / unten - (summe - davor) / oben) ** 2;
    if (w > best) { best = w; grenze = i; }
  }
  // Größte Fläche und ihre äußersten Punkte in den vier Diagonalen
  const war = new Uint8Array(b * h), stapel = [];
  let gross = null;
  for (let s = 0; s < war.length; s++) {
    if (war[s] || glatt[s] <= grenze) continue;
    const g = { n: 0, e: [[Infinity], [-Infinity], [-Infinity], [Infinity]] };
    war[s] = 1;
    stapel.push(s);
    while (stapel.length) {
      const i = stapel.pop(), x = i % b, y = (i - x) / b, p = x + y, m = x - y;
      g.n++;
      if (p < g.e[0][0]) g.e[0] = [p, x, y];
      if (m > g.e[1][0]) g.e[1] = [m, x, y];
      if (p > g.e[2][0]) g.e[2] = [p, x, y];
      if (m < g.e[3][0]) g.e[3] = [m, x, y];
      for (const [u, v] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        const j = v * b + u;
        if (u >= 0 && v >= 0 && u < b && v < h && !war[j] && glatt[j] > grenze) { war[j] = 1; stapel.push(j); }
      }
    }
    if (!gross || g.n > gross.n) gross = g;
  }
  if (!gross || gross.n < .12 * b * h) return null;
  const e = gross.e.map(([, x, y]) => [x, y]), inhalt = Math.abs(e.reduce((s, [x, y], i) => { const [u, v] = e[(i + 1) % 4]; return s + x * v - u * y; }, 0)) / 2;
  if (inhalt < .12 * b * h || gross.n / inhalt < .75 || gross.n / inhalt > 1.12) return null;
  return { e, inhalt };
}

/** Ecken des Blattes, links oben beginnend im Uhrzeigersinn, als Anteile von Breite und Höhe. null: nicht sicher zu erkennen oder das Blatt füllt das Bild schon.
 *  Zwei Wege: was sich in der Farbe vom Rand des Bildes abhebt, also vom Tisch, und was hell und wenig farbig ist. Findet beides ein Blatt, gilt das größere, sonst fehlte ein farbiger Briefkopf. */
export function ecken(quelle) {
  const f = 260 / Math.max(quelle.width, quelle.height), c = flaeche(quelle.width * f, quelle.height * f), b = c.width, h = c.height, z = c.getContext('2d', { willReadFrequently: true });
  z.imageSmoothingQuality = 'high';
  z.drawImage(quelle, 0, 0, b, h);
  const d = z.getImageData(0, 0, b, h).data, hell = new Float32Array(b * h), anders = new Float32Array(b * h), rand = Math.max(3, Math.round(Math.min(b, h) * .035));
  // Mittlere Farbe des Randes und wie stark sie schwankt
  const m = [0, 0, 0], q = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < b; x++) if (x < rand || y < rand || x >= b - rand || y >= h - rand) {
    const i = (y * b + x) * 4;
    for (let k = 0; k < 3; k++) { m[k] += d[i + k]; for (let l = 0; l < 3; l++) q[k][l] += d[i + k] * d[i + l]; }
    n++;
  }
  for (let k = 0; k < 3; k++) m[k] /= n;
  const [[A, B, C], [, E, F], [, , I]] = q.map((r, k) => r.map((x, l) => x / n - m[k] * m[l] + (k === l ? 30 : 0))), det = A * (E * I - F * F) - B * (B * I - F * C) + C * (B * F - E * C);
  const u = [(E * I - F * F) / det, (C * F - B * I) / det, (B * F - C * E) / det, (A * I - C * C) / det, (B * C - A * F) / det, (A * E - B * B) / det];
  for (let i = 0; i < hell.length; i++) {
    const [r, g, t] = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]], x = r - m[0], y = g - m[1], w = t - m[2];
    hell[i] = Math.min(r, g, t);
    anders[i] = Math.min(255, 32 * Math.sqrt(Math.max(0, u[0] * x * x + u[3] * y * y + u[5] * w * w + 2 * (u[1] * x * y + u[2] * x * w + u[4] * y * w))));
  }
  const funde = [viereck(anders, b, h), viereck(hell, b, h)].filter(Boolean).sort((x, y) => y.inhalt - x.inhalt);
  if (!funde.length) return null;
  const e = funde[0].e.map(([x, y]) => [x / (b - 1), y / (h - 1)]);
  const mitte = [0, 1].map(k => e.reduce((n, q) => n + q[k], 0) / 4), innen = q => q.map((w, k) => w + (mitte[k] - w) * .012);      // ein Hauch nach innen, damit vom Tisch nichts stehen bleibt
  if (e.every(([x, y], i) => Math.abs(x - GANZ[i][0]) < .03 && Math.abs(y - GANZ[i][1]) < .03)) return null;
  return gueltig(e.map(innen));
}

/** Nur ein Viereck, dessen Ecken alle nach außen zeigen, lässt sich geraderichten. */
export function gueltig(e) {
  const zeichen = e.map(([x, y], i) => { const [u, v] = e[(i + 1) % 4], [p, q] = e[(i + 2) % 4]; return (u - x) * (q - v) - (v - y) * (p - u); });
  return zeichen.every(z => z > 1e-4) ? e : null;
}

/** Das Viereck geradeziehen. Fast wie DIN A4 geformt, wird es genau A4. */
export function entzerren(quelle, e, lang) {
  const B = quelle.width - 1, H = quelle.height - 1, p = e.map(([x, y]) => [x * B, y * H]), weit = (i, j) => Math.hypot(p[i][0] - p[j][0], p[i][1] - p[j][1]);
  let b = Math.max(weit(0, 1), weit(3, 2)), h = Math.max(weit(0, 3), weit(1, 2));
  const form = Math.max(b, h) / Math.min(b, h);
  if (Math.abs(form - Math.SQRT2) < .12) { if (h > b) h = b * Math.SQRT2; else b = h * Math.SQRT2; }
  const f = Math.min(1, lang / Math.max(b, h));
  b = Math.max(1, Math.round(b * f));
  h = Math.max(1, Math.round(h * f));
  // Abbildung vom Einheitsquadrat auf das Viereck
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det, k = (dx1 * sy - sx * dy1) / det, a = x1 - x0 + g * x1, c = x3 - x0 + k * x3, d = y1 - y0 + g * y1, m = y3 - y0 + k * y3;
  const von = quelle.getContext('2d').getImageData(0, 0, quelle.width, quelle.height).data, breit = quelle.width, ziel = flaeche(b, h), zz = ziel.getContext('2d', { willReadFrequently: true }), bild = zz.createImageData(b, h), nach = bild.data;
  for (let y = 0, i = 0; y < h; y++) {
    const v = (y + .5) / h;
    for (let x = 0; x < b; x++, i += 4) {
      const u = (x + .5) / b, w = g * u + k * v + 1;
      const qx = Math.min(B, Math.max(0, (a * u + c * v + x0) / w)), qy = Math.min(H, Math.max(0, (d * u + m * v + y0) / w));
      const xi = Math.min(B - 1, qx | 0), yi = Math.min(H - 1, qy | 0), fx = qx - xi, fy = qy - yi, o = (yi * breit + xi) * 4, r = o + breit * 4;
      for (let n = 0; n < 3; n++) nach[i + n] = (von[o + n] * (1 - fx) + von[o + 4 + n] * fx) * (1 - fy) + (von[r + n] * (1 - fx) + von[r + 4 + n] * fx) * fy;
      nach[i + 3] = 255;
    }
  }
  zz.putImageData(bild, 0, 0);
  return ziel;
}

/** Wie gescannt: Schatten und Farbstich des Papiers ausgleichen, Papier weiß, Schrift kräftig. Farben bleiben. */
export function aufhellen(c) {
  const z = c.getContext('2d', { willReadFrequently: true }), bild = z.getImageData(0, 0, c.width, c.height), d = bild.data, b = c.width, h = c.height, K = Math.max(8, Math.round(Math.max(b, h) / 60)), sp = Math.ceil(b / K), ze = Math.ceil(h / K);
  // Wie hell das Papier in jedem Feld ist: der helle Rand der Helligkeiten, einmal je Farbe
  let papier = [0, 1, 2].map(() => new Float32Array(sp * ze));
  const hist = [new Uint16Array(256), new Uint16Array(256), new Uint16Array(256)];
  for (let v = 0; v < ze; v++) for (let u = 0; u < sp; u++) {
    hist.forEach(x => x.fill(0));
    let n = 0;
    for (let y = v * K; y < Math.min(h, (v + 1) * K); y += 2) for (let x = u * K; x < Math.min(b, (u + 1) * K); x += 2) { const i = (y * b + x) * 4; hist[0][d[i]]++; hist[1][d[i + 1]]++; hist[2][d[i + 2]]++; n++; }
    for (let f = 0; f < 3; f++) { let s = 0, w = 255; while (w > 0 && (s += hist[f][w]) < n * .15) w--; papier[f][v * sp + u] = w; }
  }
  // Dunkle Felder (Bilder, Balken) nehmen die Helligkeit ihrer Umgebung an, danach glätten
  const rund = (feld, r, art) => {
    const erg = new Float32Array(feld.length);
    for (let v = 0; v < ze; v++) for (let u = 0; u < sp; u++) {
      let s = 0, n = 0, m = 0;
      for (let y = Math.max(0, v - r); y <= Math.min(ze - 1, v + r); y++) for (let x = Math.max(0, u - r); x <= Math.min(sp - 1, u + r); x++) { const w = feld[y * sp + x]; s += w; n++; if (w > m) m = w; }
      erg[v * sp + u] = art ? m : s / n;
    }
    return erg;
  };
  papier = papier.map(f => rund(rund(f, 3, true), 3, false));
  for (let y = 0; y < h; y++) {
    const v = Math.min(ze - 1, Math.max(0, (y + .5) / K - .5)), v0 = v | 0, v1 = Math.min(ze - 1, v0 + 1), fv = v - v0;
    for (let x = 0; x < b; x++) {
      const u = Math.min(sp - 1, Math.max(0, (x + .5) / K - .5)), u0 = u | 0, u1 = Math.min(sp - 1, u0 + 1), fu = u - u0, i = (y * b + x) * 4;
      for (let f = 0; f < 3; f++) {
        const p = papier[f], w = (p[v0 * sp + u0] * (1 - fu) + p[v0 * sp + u1] * fu) * (1 - fv) + (p[v1 * sp + u0] * (1 - fu) + p[v1 * sp + u1] * fu) * fv;
        d[i + f] = 255 * (d[i + f] / Math.max(40, w) - .14) / .76;      // läuft an beiden Enden von selbst in Schwarz und Weiß
      }
    }
  }
  z.putImageData(bild, 0, 0);
  return c;
}

/** Zuschnitt anwenden: { ecken, scan }. Liefert eine neue Zeichenfläche. */
export function anwenden(quelle, schnitt, lang) {
  const ganz = schnitt.ecken.every(([x, y], i) => x === GANZ[i][0] && y === GANZ[i][1]);
  let c;
  if (!ganz) c = entzerren(quelle, schnitt.ecken, lang);
  else {                                   // nur aufhellen, die Form bleibt
    const f = Math.min(1, lang / Math.max(quelle.width, quelle.height));
    c = flaeche(quelle.width * f, quelle.height * f);
    c.getContext('2d', { willReadFrequently: true }).drawImage(quelle, 0, 0, c.width, c.height);
  }
  return schnitt.scan ? aufhellen(c) : c;
}
