// Kosten aus Verbrauch, Preisen und Abschlägen. Ohne Oberfläche, für PC und iPhone. Alle Beträge in Euro.
import { tagNr, alsDatum, abschnitte, summe, inKwh, ausschnitt, zeitraum, prognose, pause } from './rechnen.js';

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
      erg.push({ tag, betrag: x.betrag, monatlich: true });
    }
  });
  return erg.filter(x => x.tag >= von && x.tag < bis).sort((a, b) => a.tag - b.tag);
}

/** Zähler, die hinter diesem sitzen und deren Verbrauch er mitzählt */
export const dahinter = (z, alle) => alle.filter(x => x.haupt_id === z.id);
/** Gießwasser, das vor der Enthärtungsanlage abzweigt */
export const hart = u => u.weich === 0;
/** Wasser, das durch die Enthärtungsanlage läuft: der Hauptzähler ohne das Gießwasser, das davor abzweigt */
export function enthaertet(z, alle) {
  const garten = summe(dahinter(z, alle).filter(hart).map(u => verbrauchVon(u, 'bezug')));
  return verbrauchVon(z, 'bezug').map(s => ({ ...s, menge: Math.max(0, s.menge - zeitraum(garten, s.von, s.bis).menge) }));
}
/** Zähler, deren Verbrauch in keinem anderen steckt. Nur sie dürfen zusammengezählt werden. */
export const selbststaendig = alle => alle.filter(z => !alle.some(h => h.id === z.haupt_id));

const beginn = (z, jahr) => tagNr(`${jahr}-${z.abrechnung || '01-01'}`);
/** Jahr, in dem das Abrechnungsjahr mit diesem Tag begonnen hat */
export const abrechnungsjahr = (z, tag) => { const j = jahrDavon(tag); return beginn(z, j) <= tag ? j : j - 1; };

/** Tage, an denen laut den Preisen ein anderer Anbieter begonnen hat. Dann gibt es zwei Abrechnungen in einem Jahr. */
function wechseltage(z) {
  const erg = [];
  let bisher = '';
  for (const t of z.tarife.filter(x => x.richtung === 'bezug').sort((a, b) => a.ab < b.ab ? -1 : 1)) {
    const name = (t.anbieter ?? '').trim();
    if (name && bisher && name.toLowerCase() !== bisher.toLowerCase()) erg.push(tagNr(t.ab));
    bisher = name || bisher;
  }
  return erg;
}
/** Die Abrechnungen der Abrechnungsjahre erstes bis letztes: { schluessel (erster Tag), jahr, von, bis (ausschließlich), anbieter, teil }. Ein Anbieterwechsel teilt das Jahr. */
export function perioden(z, erstes, letztes) {
  const schnitte = wechseltage(z), preise = z.tarife.filter(x => x.richtung === 'bezug').sort((a, b) => a.ab < b.ab ? -1 : 1), erg = [];
  for (let jahr = erstes; jahr <= letztes; jahr++) {
    const von = beginn(z, jahr), bis = beginn(z, jahr + 1), rand = [von, ...schnitte.filter(t => t > von && t < bis), bis];
    for (let i = 1; i < rand.length; i++) erg.push({ schluessel: alsDatum(rand[i - 1]), jahr, von: rand[i - 1], bis: rand[i], anbieter: preise.filter(t => t.anbieter && tagNr(t.ab) < rand[i]).at(-1)?.anbieter ?? '', teil: rand.length > 2 });
  }
  return erg;
}

/** Eine Abrechnung: was bekannt ist, was nach der Prognose noch kommt, und was die Abschläge decken. null ohne Preise oder Verbrauch.
    wahl: erster Tag der Abrechnung, eine Jahreszahl für das ganze Jahr oder nichts für die Abrechnung der letzten Ablesung. */
export function abrechnung(z, heute, wahl) {
  const liste = verbrauchVon(z, 'bezug');
  if (!liste.length || !z.tarife.some(t => t.richtung === 'bezug')) return null;
  const ende = Math.max(...liste.map(s => s.bis)), jetzt = abrechnungsjahr(z, ende - 1), passend = (jahr, f) => perioden(z, jahr, jahr).find(f);
  const teil = typeof wahl === 'number' ? { jahr: wahl, von: beginn(z, wahl), bis: beginn(z, wahl + 1), anbieter: '', teil: false } : wahl ? passend(abrechnungsjahr(z, tagNr(wahl)), x => x.schluessel === wahl) : passend(jetzt, x => x.von < ende && ende <= x.bis);
  if (!teil) return null;
  const { jahr, von, bis } = teil, p = bis > ende ? prognose(liste, Math.ceil((bis - ende) / 28) + 1, pause(z), z.heizzeiten) : null;
  const ist = inEuro(liste, z), soll = p ? inEuro(p.liste, z) : [];
  const k = zeitraum(ist, von, bis), v = zeitraum(soll, von, bis), anteil = f => zeitraum(nurMit(ist, f), von, bis).menge + zeitraum(nurMit(soll, f), von, bis).menge;
  const termine = zahlungen(z, von, bis), bezahlt = termine.filter(t => t.tag <= tagNr(heute)), offen = termine.length - bezahlt.length, geld = l => l.reduce((s, t) => s + t.betrag, 0);
  const erwartet = k.menge + v.menge, ein = verbrauchVon(z, 'einspeisung'), fehlt = bis - von - k.tage - v.tage;
  return { jahr, jetzt, schluessel: alsDatum(von), anbieter: teil.anbieter, geteilt: teil.teil, zahlungen: termine, tage: k.tage, von: alsDatum(von), bis: alsDatum(bis - 1), bisher: k.menge, bekanntBis: k.tage ? alsDatum(Math.min(ende, bis) - (ende < bis ? 0 : 1)) : null, prognose: v.menge, prognoseTage: v.tage, grob: !!p?.grob, erwartet, arbeit: anteil('arbeit'), grund: anteil('grund'), fehlt,
    bezahlt: geld(bezahlt), abschlaege: geld(termine), termine: termine.length, offen, ergebnis: geld(termine) - erwartet, vorschlag: offen > 0 && !fehlt ? Math.max(0, (erwartet - geld(bezahlt)) / offen) : null,
    verguetung: ein.length && z.tarife.some(t => t.richtung === 'einspeisung') ? zeitraum(inEuro(ein, z, 'einspeisung'), von, bis).menge : null };
}

/** Tag, an dem ein Zählwerk diesen Stand hatte, möglichst nah am Tag der Meldung. Liegt er über dem letzten Stand: { mehr }. undefined, wenn er nicht passt. */
function tagZuStand(werk, stand, am) {
  let bester, letzter;
  for (const g of new Set(werk.staende.map(s => s.geraet_id))) {
    const r = werk.staende.filter(s => s.geraet_id === g).sort((a, b) => a.datum < b.datum ? -1 : 1);
    if (!letzter || r.at(-1).datum > letzter.datum) letzter = r.at(-1);
    for (let i = 1; i < r.length; i++) {
      const von = tagNr(r[i - 1].datum), bis = tagNr(r[i].datum), a = r[i - 1].wert, rund = r[i].ueberlauf ? 10 ** werk.vorkomma : 0, b = r[i].wert + rund;
      for (const x of rund ? [stand, stand + rund] : [stand]) {
        if (x < a - 1e-9 || x > b + 1e-9) continue;
        const tag = b - a < 1e-9 ? Math.min(Math.max(am, von), bis) : von + (x - a) / (b - a) * (bis - von);
        if (bester === undefined || Math.abs(tag - am) < Math.abs(bester - am)) bester = tag;
      }
    }
  }
  return bester !== undefined ? { tag: bester } : letzter && stand > letzter.wert ? { mehr: stand - letzter.wert } : undefined;
}

/** So nah am Jahreswechsel gilt eine Ablesung als Stand zum Jahreswechsel */
const NAH = 45;
/** Abwassergebühr für Wasser, das nicht ins Abwasser fließt, je Abrechnungsjahr des Hauptzählers, neuestes zuerst. Es zählt nur, was abgelesen ist, von Einreichung zu Einreichung.
    Ohne Einreichung trennt die Ablesung, die dem Jahreswechsel am nächsten liegt. Gibt es keine in der Nähe, wird der Verbrauch nach Tagen geteilt.
    satz: Gebühr je Einheit, null bei einem Preiswechsel. preisFehlt: Für einen Teil der Menge ist kein Preis eingetragen. */
export function erstattungen(z, haupt) {
  const liste = [...verbrauchVon(z, 'bezug')], meldungen = z.einreichungen ?? [], werk = z.zaehlwerke.find(w => w.richtung === 'bezug'), erg = [];
  const gebuehr = { ...haupt, tarife: haupt.tarife.filter(t => t.richtung === 'bezug').map(t => ({ ...t, preis: t.abwasser || 0, abwasser: 0, grund: 0 })) }, mitGebuehr = gebuehr.tarife.some(t => t.preis > 0);
  const anfang = liste.length ? Math.min(...liste.map(s => s.von)) : null;
  let ende = liste.length ? Math.max(...liste.map(s => s.bis)) : null, ab = anfang;
  const ablesungen = [...new Set(liste.flatMap(s => [s.von, s.bis]))], jahre = [...meldungen.map(x => x.jahr), ...liste.length ? [abrechnungsjahr(haupt, anfang), abrechnungsjahr(haupt, ende - 1)] : []];
  for (let jahr = Math.min(...jahre); jahr <= Math.max(...jahre); jahr++) {
    const von = beginn(haupt, jahr), bis = beginn(haupt, jahr + 1), ein = meldungen.find(x => x.jahr === jahr) ?? null, kopf = { jahr, von: alsDatum(von), bis: alsDatum(bis - 1), gebuehr: mitGebuehr, ein };
    if (!liste.length || bis <= anfang) { if (ein) erg.push({ ...kopf, menge: 0, tage: 0, betrag: 0, satz: null, preisFehlt: false, fertig: true }); continue; }
    const t = ein && tagZuStand(werk, ein.stand, tagNr(ein.am));
    if (t?.mehr) { const neu = Math.max(tagNr(ein.am), ende + 1); liste.push({ von: ende, bis: neu, menge: t.mehr }); ende = neu; }
    const naechste = ablesungen.filter(x => x > ab && Math.abs(x - bis) <= NAH).sort((a, b) => Math.abs(a - bis) - Math.abs(b - bis))[0];
    const schnitt = Math.min(ende, Math.max(ab, t?.mehr ? ende : t?.tag ?? naechste ?? bis));
    const teil = ausschnitt(liste, ab, schnitt), tage = teil.reduce((s, x) => s + x.bis - x.von, 0), menge = teil.reduce((s, x) => s + x.menge, 0);
    // Was kurz vor oder nach dem Jahr abgelesen wurde, kostet so viel wie an dessen Rand
    const imJahr = teil.map(s => { const a = Math.min(Math.max(s.von, von), bis - 1); return { von: a, bis: Math.max(Math.min(s.bis, bis), a + 1), menge: s.menge }; });
    const betrag = imJahr.reduce((s, x) => s + inEuro([x], gebuehr).reduce((e, k) => e + k.menge, 0), 0), preisFehlt = imJahr.some(x => x.menge > 0 && inEuro([x], gebuehr).reduce((n, k) => n + (k.menge > 0 ? k.bis - k.von : 0), 0) < x.bis - x.von - .01);
    if (tage || ein) erg.push({ ...kopf, menge, tage, betrag, preisFehlt, satz: gebuehr.tarife.filter(x => tagNr(x.ab) < bis).reverse().find(x => x.preis > 0 && Math.abs(x.preis * menge - betrag) < .005)?.preis ?? null,
      gezaehltVon: alsDatum(ab), gezaehltBis: alsDatum(schnitt === bis ? bis - 1 : schnitt), stichtag: alsDatum(schnitt), fertig: !!ein || ende >= bis });
    ab = schnitt;
  }
  return erg.reverse();
}
/** Ein einzelnes Abrechnungsjahr daraus, sonst undefined */
export const erstattung = (z, haupt, jahr) => erstattungen(z, haupt).find(x => x.jahr === jahr);

/** Abrechnungen zur Auswahl, neuestes zuerst: ab dem ersten Preis bis zum nächsten Jahr */
export function abrechnungen(z) {
  const a = abrechnung(z, '2000-01-01');
  if (!a) return [];
  const erstes = Math.max(abrechnungsjahr(z, tagNr(z.tarife.find(t => t.richtung === 'bezug').ab)), abrechnungsjahr(z, Math.min(...verbrauchVon(z, 'bezug').map(s => s.von))));
  return perioden(z, erstes, a.jetzt + 1).reverse();
}
