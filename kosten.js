// Kosten aus Verbrauch, Preisen und Abschlägen. Ohne Oberfläche, für PC und iPhone. Alle Beträge in Euro.
import { tagNr, alsDatum, abschnitte, summe, inKwh, ausschnitt, zeitraum, prognose } from './rechnen.js';

const jahrDavon = n => new Date(n * 864e5).getUTCFullYear(), neujahr = j => Date.UTC(j, 0, 1) / 864e5;
const nurMit = (liste, feld) => liste.map(s => ({ ...s, menge: s[feld] }));

/** Verbrauch in Abschnitte mit Kosten verwandeln: { von, bis, menge (Kosten), arbeit, grund }. Zeiten ohne Preis fehlen danach. */
export function inEuro(liste, z, richtung = 'bezug') {
  const t = z.tarife.filter(x => x.richtung === richtung).sort((a, b) => a.ab < b.ab ? -1 : 1);
  return t.flatMap((x, i) => {
    let teil = ausschnitt(liste, tagNr(x.ab), t[i + 1] ? tagNr(t[i + 1].ab) : Infinity);
    if (x.je === 'kWh' && z.einheit !== 'kWh') teil = inKwh(teil, z.faktoren);
    return teil.flatMap(s => {
      const erg = [];
      for (let j = jahrDavon(s.von); neujahr(j) < s.bis; j++) erg.push(...ausschnitt([s], neujahr(j), neujahr(j + 1)).map(a => {
        const arbeit = a.menge * x.preis, grund = x.grund * (x.grund_je === 'monat' ? 12 : 1) * (a.bis - a.von) / (neujahr(j + 1) - neujahr(j));
        return { von: a.von, bis: a.bis, menge: arbeit + grund, arbeit, grund };
      }));
      return erg;
    });
  }).sort((a, b) => a.von - b.von);
}

/** Alle Zählwerke einer Richtung zusammen, in der Einheit des Zählers */
export const verbrauchVon = (z, richtung) => summe(z.zaehlwerke.filter(w => w.richtung === richtung).map(abschnitte));

/** Abschläge und einmalige Zahlungen zwischen zwei Tagen, bis ausschließlich: [{ tag, betrag }] */
export function zahlungen(z, von, bis) {
  const monatlich = z.zahlungen.filter(x => x.art === 'monatlich').sort((a, b) => a.ab < b.ab ? -1 : 1), erg = z.zahlungen.filter(x => x.art === 'einmalig').map(x => ({ tag: tagNr(x.ab), betrag: x.betrag }));
  monatlich.forEach((x, i) => {
    const ende = Math.min(bis, x.bis ? tagNr(x.bis) + 1 : Infinity, monatlich[i + 1] ? tagNr(monatlich[i + 1].ab) : Infinity), [j, m, t] = x.ab.split('-').map(Number);
    for (let n = 0; ; n++) {
      const tag = Date.UTC(j, m - 1 + n, Math.min(t, new Date(Date.UTC(j, m + n, 0)).getUTCDate())) / 864e5;      // den 31. gibt es nicht in jedem Monat
      if (tag >= ende) break;
      erg.push({ tag, betrag: x.betrag });
    }
  });
  return erg.filter(x => x.tag >= von && x.tag < bis).sort((a, b) => a.tag - b.tag);
}

const beginn = (z, jahr) => tagNr(`${jahr}-${z.abrechnung || '01-01'}`);
/** Jahr, in dem das Abrechnungsjahr mit diesem Tag begonnen hat */
export const abrechnungsjahr = (z, tag) => { const j = jahrDavon(tag); return beginn(z, j) <= tag ? j : j - 1; };

/** Ein Abrechnungsjahr: was bekannt ist, was nach der Prognose noch kommt, und was die Abschläge decken. null ohne Preise oder Verbrauch. */
export function abrechnung(z, heute, jahr) {
  const liste = verbrauchVon(z, 'bezug');
  if (!liste.length || !z.tarife.some(t => t.richtung === 'bezug')) return null;
  const ende = Math.max(...liste.map(s => s.bis)), jetzt = abrechnungsjahr(z, ende - 1);
  jahr ??= jetzt;
  const von = beginn(z, jahr), bis = beginn(z, jahr + 1), p = bis > ende ? prognose(liste, Math.ceil((bis - ende) / 28) + 1) : null;
  const ist = inEuro(liste, z), soll = p ? inEuro(p.liste, z) : [];
  const k = zeitraum(ist, von, bis), v = zeitraum(soll, von, bis), teil = f => zeitraum(nurMit(ist, f), von, bis).menge + zeitraum(nurMit(soll, f), von, bis).menge;
  const termine = zahlungen(z, von, bis), bezahlt = termine.filter(t => t.tag <= tagNr(heute)), offen = termine.length - bezahlt.length, geld = l => l.reduce((s, t) => s + t.betrag, 0);
  const erwartet = k.menge + v.menge, ein = verbrauchVon(z, 'einspeisung'), fehlt = bis - von - k.tage - v.tage;
  return { jahr, jetzt, von: alsDatum(von), bis: alsDatum(bis - 1), bisher: k.menge, bekanntBis: k.tage ? alsDatum(Math.min(ende, bis) - (ende < bis ? 0 : 1)) : null, prognose: v.menge, prognoseTage: v.tage, grob: !!p?.grob, erwartet, arbeit: teil('arbeit'), grund: teil('grund'), fehlt,
    bezahlt: geld(bezahlt), abschlaege: geld(termine), termine: termine.length, offen, ergebnis: geld(termine) - erwartet, vorschlag: offen > 0 && !fehlt ? Math.max(0, (erwartet - geld(bezahlt)) / offen) : null,
    verguetung: ein.length && z.tarife.some(t => t.richtung === 'einspeisung') ? zeitraum(inEuro(ein, z, 'einspeisung'), von, bis).menge : null };
}

/** Abrechnungsjahre zur Auswahl, neuestes zuerst: ab dem ersten Preis bis zum nächsten Jahr */
export function abrechnungsjahre(z) {
  const a = abrechnung(z, '2000-01-01');
  if (!a) return [];
  const erstes = Math.max(abrechnungsjahr(z, tagNr(z.tarife.find(t => t.richtung === 'bezug').ab)), abrechnungsjahr(z, Math.min(...verbrauchVon(z, 'bezug').map(s => s.von))));
  return Array.from({ length: a.jetzt + 2 - erstes }, (_, i) => a.jetzt + 1 - i);
}
