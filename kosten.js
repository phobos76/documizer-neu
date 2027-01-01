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
        const arbeit = a.menge * (x.preis + (x.abwasser || 0)), grund = x.grund * (x.grund_je === 'monat' ? 12 : 1) * (a.bis - a.von) / (neujahr(j + 1) - neujahr(j));
        return { von: a.von, bis: a.bis, menge: arbeit + grund, arbeit, grund };
      }));
      return erg;
    });
  }).sort((a, b) => a.von - b.von);
}

/** Alle Zählwerke einer Richtung zusammen, in der Einheit des Zählers */
export const verbrauchVon = (z, richtung) => summe(z.zaehlwerke.filter(w => w.richtung === richtung).map(abschnitte));

/** Warum es trotz eingetragener Preise keine Kosten gibt: 'stand', 'datum', 'faktor' oder '' */
export function hindernis(z) {
  const t = z.tarife.filter(x => x.richtung === 'bezug'), v = verbrauchVon(z, 'bezug');
  if (!t.length || inEuro(v, z).length) return '';
  if (!v.length) return 'stand';
  return Math.max(...v.map(s => s.bis)) <= Math.min(...t.map(x => tagNr(x.ab))) ? 'datum' : 'faktor';
}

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

/** Zähler, die hinter diesem sitzen und deren Verbrauch er mitzählt */
export const dahinter = (z, alle) => alle.filter(x => x.haupt_id === z.id);
/** Zähler, deren Verbrauch in keinem anderen steckt. Nur sie dürfen zusammengezählt werden. */
export const selbststaendig = alle => alle.filter(z => !alle.some(h => h.id === z.haupt_id));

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

/** Abwassergebühr für Wasser, das nicht ins Abwasser fließt, in einem Abrechnungsjahr des Hauptzählers. prognose: was nach der letzten Ablesung noch zu erwarten ist. */
export function erstattung(z, haupt, jahr) {
  const liste = verbrauchVon(z, 'bezug'), von = beginn(haupt, jahr), bis = beginn(haupt, jahr + 1), ein = z.einreichungen?.find(x => x.jahr === jahr) ?? null;
  const ende = liste.length ? Math.max(...liste.map(s => s.bis)) : 0, p = liste.length && bis > ende ? prognose(liste, Math.ceil((bis - ende) / 28) + 1)?.liste ?? [] : [];
  const gebuehr = { ...haupt, tarife: haupt.tarife.filter(t => t.richtung === 'bezug').map(t => ({ ...t, preis: t.abwasser || 0, abwasser: 0, grund: 0 })) }, wert = l => zeitraum(inEuro(l, gebuehr), von, bis).menge;
  const m = zeitraum(liste, von, bis), betrag = wert(liste);
  return { jahr, von: alsDatum(von), bis: alsDatum(bis - 1), menge: m.menge, tage: m.tage, betrag, erwartet: betrag + wert(p), fertig: ende >= bis, gebuehr: gebuehr.tarife.some(t => t.preis > 0), ein };
}
/** Alle Abrechnungsjahre mit Verbrauch oder Einreichung, neuestes zuerst */
export function erstattungen(z, haupt) {
  const liste = verbrauchVon(z, 'bezug'), jahre = new Set((z.einreichungen ?? []).map(x => x.jahr));
  if (liste.length) for (let j = abrechnungsjahr(haupt, Math.min(...liste.map(s => s.von))); j <= abrechnungsjahr(haupt, Math.max(...liste.map(s => s.bis)) - 1); j++) jahre.add(j);
  return [...jahre].sort((a, b) => b - a).map(j => erstattung(z, haupt, j));
}

/** Abrechnungsjahre zur Auswahl, neuestes zuerst: ab dem ersten Preis bis zum nächsten Jahr */
export function abrechnungsjahre(z) {
  const a = abrechnung(z, '2000-01-01');
  if (!a) return [];
  const erstes = Math.max(abrechnungsjahr(z, tagNr(z.tarife.find(t => t.richtung === 'bezug').ab)), abrechnungsjahr(z, Math.min(...verbrauchVon(z, 'bezug').map(s => s.von))));
  return Array.from({ length: a.jetzt + 2 - erstes }, (_, i) => a.jetzt + 1 - i);
}
