// Eingaben schon auf dem iPhone prüfen, nach denselben Regeln wie am PC (datenbank.py). Endgültig entscheidet der PC.
import { tagNr } from './rechnen.js';
import { datum as schoen, zahl as zeige, heute } from './grund.js';

class Nein extends Error {}

export function zahl(text) {
  let t = String(text ?? '').trim().replace(/[ \u00a0']/g, '');
  if (!t) throw new Nein('Bitte einen Zählerstand eingeben.');
  const falsch = new Nein(`„${text}“ ist keine gültige Zahl.`), gruppen = g => /^\d{1,3}(\.\d{3})+$/.test(g);
  if (t.includes(',')) {
    const [ganz, rest, ...mehr] = t.split(',');
    if (mehr.length || !/^\d*$/.test(rest) || !(ganz || rest) || !(/^\d*$/.test(ganz) || gruppen(ganz))) throw falsch;
    t = (ganz.replaceAll('.', '') || '0') + '.' + (rest || '0');
  } else if (/^\d+\.\d*$|^\.\d+$/.test(t)) {
    if (/^(?!0\.)\d{1,3}\.\d{3}$/.test(t)) throw new Nein(`„${text}“ ist nicht eindeutig. Bitte schreibe Nachkommastellen mit Komma.`);
  } else if (gruppen(t)) t = t.replaceAll('.', '');
  else if (!/^\d+$/.test(t)) throw falsch;
  return Number(t);
}

/** Das Gerät, das an diesem Tag eingebaut war. Am Tag des Wechsels gilt das neue. */
export const geraet = (z, am) => z.geraete.filter(g => !g.ab || g.ab <= am).sort((a, b) => (a.ab ?? '') < (b.ab ?? '') ? -1 : 1).at(-1);

const mitte = l => { const s = [...l].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

/** { ok: Stand als Zahl, ueberlauf }, { fehler } oder { frage }. bisher: der Stand, der geändert wird */
export function pruefen(z, w, { datum: am, wert: text, trotzdem, ueberlauf }, bisher) {
  try {
    if (!/^\d{4}-\d\d-\d\d$/.test(am || '')) throw new Nein('Bitte ein Datum eingeben.');
    if (am > heute()) throw new Nein('Das Datum liegt in der Zukunft.');
    const wert = Math.round(zahl(text) * 1e4) / 1e4, voll = 10 ** w.vorkomma;
    if (wert >= voll) throw new Nein(`Der Zähler hat nur ${w.vorkomma} Stellen vor dem Komma.`);
    if (Math.abs(wert - Number(wert.toFixed(w.nachkomma))) > 1e-9) throw new Nein(w.nachkomma ? `Der Zähler hat nur ${w.nachkomma} Stellen nach dem Komma.` : 'Der Zähler hat keine Stellen nach dem Komma.');
    const g = bisher?.datum === am ? bisher.geraet_id : geraet(z, am).id, reihe = w.staende.filter(s => s.geraet_id === g && s.id !== bisher?.id).sort((a, b) => a.datum < b.datum ? -1 : 1);
    if (reihe.some(s => s.datum === am)) throw new Nein(`Für den ${schoen(am)} gibt es schon einen Stand.`);
    const vor = reihe.filter(s => s.datum < am).at(-1), nach = reihe.find(s => s.datum > am);
    ueberlauf = !!ueberlauf && !!vor && wert < vor.wert;
    if (vor && wert < vor.wert && !ueberlauf) throw new Nein(`Der Stand ist kleiner als der vom ${schoen(vor.datum)} (${zeige(vor.wert, w.nachkomma)}).`);
    if (nach && wert > nach.wert && !nach.ueberlauf) throw new Nein(`Der Stand ist größer als der spätere vom ${schoen(nach.datum)} (${zeige(nach.wert, w.nachkomma)}).`);
    const raten = reihe.slice(1).map((b, i) => (b.wert + (b.ueberlauf ? voll : 0) - reihe[i].wert) / (tagNr(b.datum) - tagNr(reihe[i].datum)));
    if (vor && !trotzdem && raten.length >= 3) {
      const ueblich = mitte(raten), jetzt = (wert + (ueberlauf ? voll : 0) - vor.wert) / (tagNr(am) - tagNr(vor.datum));
      if (ueblich > 0 && jetzt > 3 * ueblich && jetzt > 1.5 * Math.max(...raten)) return { frage: `Das wären ${zeige(jetzt, 2)} ${z.einheit} pro Tag, üblich sind etwa ${zeige(ueblich, 2)} ${z.einheit}. Stimmt der Stand?` };
    }
    return { ok: wert, ueberlauf };
  } catch (e) {
    if (e instanceof Nein) return { fehler: e.message };
    throw e;
  }
}
