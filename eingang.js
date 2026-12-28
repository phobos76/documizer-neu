// Dokumente an Documizer am PC schicken: Fotos zu einem PDF zusammensetzen und verschlüsselt verpacken.
const text = new TextEncoder();
const LANG = 3000;                       // längere Seite in Punkten, reicht der Texterkennung für A4

/** Bild gedreht (0 bis 3 Vierteldrehungen) und verkleinert als JPEG. */
export async function seiteAusBild(datei, dreh = 0) {
  const url = URL.createObjectURL(datei), img = new Image();
  try {
    img.src = url;
    await img.decode();                  // beachtet auch die Lage, in der das iPhone gehalten wurde
  } catch {
    throw new Error('Dieses Bild lässt sich nicht lesen.');
  } finally {
    URL.revokeObjectURL(url);
  }
  const f = Math.min(1, LANG / Math.max(img.naturalWidth, img.naturalHeight)), b = Math.round(img.naturalWidth * f), h = Math.round(img.naturalHeight * f), quer = dreh % 2 === 1;
  const c = Object.assign(document.createElement('canvas'), { width: quer ? h : b, height: quer ? b : h }), z = c.getContext('2d');
  z.fillStyle = '#fff';
  z.fillRect(0, 0, c.width, c.height);
  z.translate(c.width / 2, c.height / 2);
  z.rotate(dreh * Math.PI / 2);
  z.drawImage(img, -b / 2, -h / 2, b, h);
  const jpeg = await new Promise(gut => c.toBlob(gut, 'image/jpeg', .82));
  const seite = { jpeg, b: c.width, h: c.height };
  c.width = c.height = 0;                // Safari gibt den Speicher sonst erst spät frei
  if (!jpeg) throw new Error('Das Bild ist zu groß für dieses Gerät.');
  return seite;
}

/** PDF mit einem JPEG je Seite. */
export async function pdf(seiten) {
  const teile = [], stellen = [];
  let laenge = 0;
  const dazu = t => { const b = typeof t === 'string' ? text.encode(t) : t; teile.push(b); laenge += b.length; };
  const objekt = async (nr, ...inhalt) => { stellen[nr] = laenge; dazu(`${nr} 0 obj\n`); inhalt.forEach(dazu); dazu('\nendobj\n'); };
  dazu('%PDF-1.4\n');
  dazu(new Uint8Array([37, 226, 227, 207, 211, 10]));
  await objekt(1, '<< /Type /Catalog /Pages 2 0 R >>');
  await objekt(2, `<< /Type /Pages /Count ${seiten.length} /Kids [${seiten.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  for (const [i, s] of seiten.entries()) {
    const nr = 3 + i * 3, f = 841.89 / Math.max(s.b, s.h), b = (s.b * f).toFixed(2), h = (s.h * f).toFixed(2), bild = new Uint8Array(await s.jpeg.arrayBuffer()), malen = `q ${b} 0 0 ${h} 0 0 cm /B Do Q`;
    await objekt(nr, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${b} ${h}] /Contents ${nr + 1} 0 R /Resources << /XObject << /B ${nr + 2} 0 R >> >> >>`);
    await objekt(nr + 1, `<< /Length ${malen.length} >>\nstream\n${malen}\nendstream`);
    await objekt(nr + 2, `<< /Type /XObject /Subtype /Image /Width ${s.b} /Height ${s.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bild.length} >>\nstream\n`, bild, '\nendstream');
  }
  const anfang = laenge, n = stellen.length;
  dazu(`xref\n0 ${n}\n0000000000 65535 f \n` + stellen.slice(1).map(x => String(x).padStart(10, '0') + ' 00000 n \n').join(''));
  dazu(`trailer\n<< /Size ${n} /Root 1 0 R >>\nstartxref\n${anfang}\n%%EOF\n`);
  return new Uint8Array(await new Blob(teile).arrayBuffer());
}

/** Angaben und Datei in einem Stück: 4 Byte Länge der Angaben (JSON), Angaben, Datei. */
export function paket(angaben, daten) {
  const kopf = text.encode(JSON.stringify(angaben)), erg = new Uint8Array(4 + kopf.length + daten.length);
  new DataView(erg.buffer).setUint32(0, kopf.length, true);
  erg.set(kopf, 4);
  erg.set(daten, 4 + kopf.length);
  return erg;
}

/** Gegenstück zu paket(): { angaben, daten } */
export function auspacken(roh) {
  const b = new Uint8Array(roh), n = new DataView(b.buffer, b.byteOffset).getUint32(0, true);
  return { angaben: JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))), daten: b.slice(4 + n) };
}

export const neueKennung = () => [...crypto.getRandomValues(new Uint8Array(16))].map(x => x.toString(16).padStart(2, '0')).join('');
