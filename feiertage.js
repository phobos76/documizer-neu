// Kleine Dekoration an Weihnachten, Silvester und Ostern, wie in Documizer am PC (feiertage.py). Alles gezeichnet, damit es offline geht.
export const GRUSS = { weihnachten: 'Frohe Weihnachten!', silvester: 'Guten Rutsch ins neue Jahr!', ostern: 'Frohe Ostern!' };

/** Gregorianische Osterformel. Liefert [Monat ab 1, Tag]. */
export function ostersonntag(jahr) {
  const g = Math.floor, a = jahr % 19, b = g(jahr / 100), c = jahr % 100;
  const h = (19 * a + b - g(b / 4) - g((b - g((b + 8) / 25) + 1) / 3) + 15) % 30, n = (32 + 2 * (b % 4) + 2 * g(c / 4) - h - c % 4) % 7;
  const m = g((a + 11 * h + 22 * n) / 451), s = h + n - 7 * m + 114;
  return [g(s / 31), s % 31 + 1];
}

/** 'weihnachten' (24. bis 26.12.), 'silvester' (31.12.), 'ostern' (Karfreitag bis Ostermontag) oder ''. */
export function anlass(tag = new Date()) {
  const j = tag.getFullYear(), m = tag.getMonth() + 1, t = tag.getDate();
  if (m === 12 && [24, 25, 26, 31].includes(t)) return t === 31 ? 'silvester' : 'weihnachten';
  const [om, ot] = ostersonntag(j), weg = Math.round((Date.UTC(j, m - 1, t) - Date.UTC(j, om - 1, ot)) / 864e5);
  return weg >= -2 && weg <= 1 ? 'ostern' : '';
}

const B = 390, H = 34, KETTE = ['#e2574c', '#f2b632', '#3fa66b', '#4a8fe0'], FUNKEN = ['#f2b632', '#e2574c', '#4aa3df', '#9b6be0', '#3fa66b'], EIER = ['#e88a9a', '#f2c84b', '#6fb7d6', '#a98bd6', '#f0a05a', '#7dbb72'];

/** Schmales Band als Bild. Der Text enthält nur Zahlen und Farben von hier. */
export function band(art) {
  let s = '';
  if (art === 'weihnachten') {               // Lichterkette
    const y = x => 4 + 11 * (1 - (2 * (x % 78) / 78 - 1) ** 2);
    s += `<path d="M${Array.from({ length: B / 3 + 1 }, (_, i) => `${i * 3} ${y(i * 3).toFixed(1)}`).join('L')}" fill="none" stroke="#7f8a86" stroke-width="1.5"/>`;
    for (let i = 0; i < 20; i++) {
      const x = (i + .5) * B / 20, h = y(x);
      s += `<circle cx="${x}" cy="${h + 9}" r="8" fill="${KETTE[i % 4]}" opacity=".18"/><rect x="${x - 2}" y="${h}" width="4" height="4" fill="#6b7486"/><ellipse cx="${x}" cy="${h + 9}" rx="3.8" ry="6" fill="${KETTE[i % 4]}"/>`;
    }
  } else if (art === 'silvester') {          // Feuerwerk und Konfetti
    [36, 116, 195, 274, 354].forEach((x, i) => {
      const r = i % 2 ? 11 : 15;
      for (let k = 0; k < 12; k++) { const w = k * Math.PI / 6, c = Math.cos(w), d = Math.sin(w); s += `<path d="M${x + c * r * .35} ${17 + d * r * .35}L${x + c * r} ${17 + d * r}" stroke="${FUNKEN[i]}" stroke-width="1.8" stroke-linecap="round"/>`; }
    });
    for (let i = 0; i < 26; i++) { const x = 6 + (i * 61) % 378, y = 4 + (i * 17) % 27; if ([36, 116, 195, 274, 354].every(m => Math.abs(x - m) > 19)) s += `<circle cx="${x}" cy="${y}" r="${1.1 + i % 3 * .4}" fill="${FUNKEN[i % 5]}"/>`; }
  } else {                                   // Ostereier im Gras
    for (let i = 0; i < 7; i++) {
      const x = 28 + i * 55.5, dreh = [-12, 8, -5, 14, -9, 6, -14][i];
      s += `<g transform="translate(${x} 19) rotate(${dreh})"><path d="M0 -13C6 -13 9.5 -3 9.5 2.5A9.5 9.5 0 0 1 -9.5 2.5C-9.5 -3 -6 -13 0 -13Z" fill="${EIER[i % 6]}"/>` +
        (i % 2 ? '<path d="M-8.5 -2l3.4 2.6 3.4-2.6 3.4 2.6 3.4-2.6 3.2 2.4M-8.6 5l3.4 2.4 3.4-2.4 3.4 2.4 3.4-2.4 3 2" fill="none" stroke="#fffc" stroke-width="1.6"/>' : '<g fill="#fffc"><circle cx="-4" cy="-3" r="1.6"/><circle cx="3.5" cy="-5" r="1.6"/><circle cx="0" cy="2" r="1.6"/><circle cx="-5" cy="6" r="1.6"/><circle cx="5" cy="5" r="1.6"/></g>') + '</g>';
    }
    for (let x = 2, i = 0; x < B; x += 5, i++) s += `<path d="M${x} ${H}l${(i * 7) % 6 - 3} -${5 + (i * 5) % 7}" stroke="#5b9a55" stroke-width="1.7" stroke-linecap="round"/>`;
  }
  return `<svg viewBox="0 0 ${B} ${H}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">${s}</svg>`;
}
