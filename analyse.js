// Analyse: Verbrauchsentwicklung, Abschläge, Rückfragen und Empfehlungen aus den Daten berechnen und anzeigen. Das Modell am PC schreibt nur zwei kurze Texte dazu. Für PC und iPhone.
import { el, zahl, menge, datum, heute, MONATE } from './grund.js';
import * as R from './rechnen.js';
import * as K from './kosten.js';
import { euro, knopf, periodenname } from './ansichten.js';
import { anstehend, mitSalz, wann, tageBis } from './fristen.js';
import { symbol } from './symbole.js';

export const ABSTAENDE = [['7', 'Wöchentlich'], ['30', 'Monatlich'], ['90', 'Vierteljährlich'], ['0', 'Aus']];
const tagwert = w => zahl(w, w < 10 ? 2 : 1), prozent = (a, b) => Math.round((a / b - 1) * 100), monatsname = m => `${MONATE[m.monat]} ${m.jahr}`, name = z => z.voll ?? z.name, nurEin = z => !z.zaehlwerke.some(w => w.richtung === 'bezug');
const geldsumme = l => l.reduce((s, t) => s + t.betrag, 0);

/** Alles, was die Seite zeigt: { verbrauch, abschlag, pruefen, tun, kosten, akzeptiert }.
    Ein Hinweis ist { schluessel, wert, tage?, zaehler, name, titel, text, ziel? }. schluessel: Sache und Zeitraum, daran hängt „Akzeptieren“. wert: wie schwer er wiegt.
    tage: So lange gilt das Akzeptieren, wenn der Hinweis keinen festen Zeitraum hat. ziel: wo sich die Sache beheben lässt. */
export function auswerten({ zaehler, fristen = [], akzeptiert = [] }, jetzt = heute()) {
  const aktiv = zaehler.filter(z => z.aktiv), weg = new Map(akzeptiert.map(a => [a.schluessel, a])), tag = R.tagNr(jetzt), versteckt = [];
  // Akzeptiertes kommt wieder, wenn es deutlich schlimmer wird
  const gilt = b => { const a = weg.get(b.schluessel), ja = !!a && !(b.tage && tag - R.tagNr(a.am) > b.tage) && b.wert <= a.wert * 1.25 + 10; if (ja && !versteckt.some(v => v.schluessel === b.schluessel)) versteckt.push({ schluessel: b.schluessel, titel: a.titel, am: a.am }); return ja; };
  const erg = { verbrauch: [], abschlag: [], pruefen: [], tun: [], kosten: '' }, laufend = [];
  for (const f of anstehend(mitSalz(fristen, zaehler, jetzt), jetzt)) erg.tun.push({ zaehler: f.zaehler_id, name: f.zaehler_id ? name(zaehler.find(z => z.id === f.zaehler_id) ?? { name: '' }) : '', titel: f.titel, text: `Fällig am ${datum(f.faellig)}, ${wann(tageBis(f, jetzt))}.${f.notiz ? ` ${f.notiz}` : ''}`, ziel: 'erinnerung' });
  for (const z of aktiv) {
    const haupt = zaehler.find(h => h.id === z.haupt_id), liste = K.verbrauchVon(z, nurEin(z) ? 'einspeisung' : 'bezug');
    const ein = liste2 => ({ dazu: (schluessel, wert, titel, text, mehr) => { const b = { schluessel: `${schluessel}|${z.id}${mehr?.zeit ? `|${mehr.zeit}` : ''}`, wert: Math.round(wert * 100) / 100, zaehler: z.id, name: name(z), titel, text, ...mehr?.ziel && { ziel: mehr.ziel }, ...mehr?.tage && { tage: mehr.tage } }; const neu = !gilt(b); if (neu && !liste2.some(x => x.schluessel === b.schluessel)) liste2.push(b); return neu; } });
    const pruefen = ein(erg.pruefen).dazu, tun = ein(erg.tun).dazu, merk = [];
    datenluecken(z, tag, pruefen, tun);
    if (liste.length) {
      for (const richtung of ['bezug', 'einspeisung']) if (z.zaehlwerke.some(w => w.richtung === richtung)) { const x = entwicklung(z, richtung, haupt); if (x) erg.verbrauch.push(x); }
      auffaelliges(z, liste, haupt, ein(merk).dazu, pruefen);
      erg.verbrauch.findLast(x => x.zaehler === z.id)?.merk.push(...merk);
    }
    if (haupt) abwasser(z, haupt, jetzt, tun);
    else if (!nurEin(z) && liste.length) { const l = abschlaege(z, jetzt, pruefen); laufend.push(...l.filter(x => x.laeuft)); erg.abschlag.push(...l.filter(x => !x.schluessel || !gilt(x))); }
  }
  const mitKosten = laufend.filter(x => !x.luecke), summe = geldsumme(mitKosten.map(x => ({ betrag: x.erwartet }))), max = [...mitKosten].sort((a, b) => b.erwartet - a.erwartet)[0];
  if (mitKosten.length > 1 && summe > 0) erg.kosten = `Laufende Abrechnungen zusammen: ${euro(summe)}. Den größten Anteil hat ${max.name} mit ${zahl(Math.round(max.erwartet / summe * 100))} %.`;
  return { ...erg, akzeptiert: versteckt };
}

// ---------------------------------------------------------------- Verbrauch

/** Eine Zeile der Tabelle: das letzte Jahr und die letzten 30 Tage, jeweils gegen das Vorjahr */
function entwicklung(z, richtung, haupt) {
  const liste = K.verbrauchVon(z, richtung);
  if (!liste.length) return null;
  const ende = liste.at(-1).bis, jahr = R.zeitraum(liste, ende - 365, ende), vor = R.zeitraum(liste, ende - 730, ende - 365), a = R.durchschnitt(liste, 30);
  return { zaehler: z.id, name: name(z), art: z.art, einheit: z.einheit, richtung, bis: R.alsDatum(ende), menge: jahr.menge, tage: jahr.tage, zumVorjahr: jahr.tage === 365 && vor.tage === 365 && vor.menge > 0 ? prozent(jahr.menge, vor.menge) : null,
    proTag: a.tage > 1 ? a.proTag : null, proTagTage: a.tage, proTagVorjahr: a.tage > 1 && a.gegen?.art === 'vorjahr' && a.gegen.proTag > 0 ? prozent(a.proTag, a.gegen.proTag) : null, enthalten: haupt ? name(haupt) : '', merk: [] };
}

function auffaelliges(z, liste, haupt, merken, pruefen) {
  if (nurEin(z)) return;
  const e = z.einheit, a = R.zuletzt(liste), d = R.durchschnitt(liste, 30), monat = +a.bis.slice(5, 7), dauer = R.tagNr(a.bis) - R.tagNr(a.von), gleichmaessig = !haupt && z.art !== 'gas', seit = { tage: 180 };
  if (a.proTag === 0 && a.davor > 0 && dauer >= 7 && (gleichmaessig || z.art === 'gas' && (monat >= 11 || monat <= 3))) pruefen('kein-verbrauch', dauer, 'Kein Verbrauch', `Vom ${datum(a.von)} bis ${datum(a.bis)} hat sich der Stand nicht verändert. Stimmt der Stand, und läuft der Zähler?`, { ...seit, ziel: 'zaehler' });
  else if (d.tage >= 14 && d.gegen?.art === 'vorjahr' && d.gegen.proTag > 0) {
    const p = prozent(d.proTag, d.gegen.proTag);
    if (p >= 20) merken('mehr', p, `${name(z)}: zuletzt ${zahl(p)} % mehr als im Vorjahr`, `In den ${d.tage} Tagen bis ${datum(d.bis)} waren es ${tagwert(d.proTag)} ${e} pro Tag, in denselben Tagen des Vorjahrs ${tagwert(d.gegen.proTag)} ${e}.`, seit);
  } else if (gleichmaessig && a.davor > 0 && prozent(a.proTag, a.davor) >= 50) merken('mehr', prozent(a.proTag, a.davor), `${name(z)}: ${zahl(prozent(a.proTag, a.davor))} % mehr als zuvor`, `Vom ${datum(a.von)} bis ${datum(a.bis)} waren es ${tagwert(a.proTag)} ${e} pro Tag, im Abschnitt davor ${tagwert(a.davor)} ${e}.`, seit);
  // einzelne Monate nur, wenn oft genug abgelesen wurde, sonst sind sie bloß verteilt
  const genau = m => m.tage === m.ganz && liste.every(s => s.bis <= R.erster(m.jahr, m.monat) || s.von >= R.erster(m.jahr, m.monat + 1) || s.bis - s.von <= 45), monate = R.letzteMonate(liste, R.alsDatum(liste.at(-1).bis - 1), 24), mx = Math.max(...monate.map(m => m.menge));
  const sprung = monate.slice(12).map((m, i) => ({ m, v: monate[i] })).filter(x => genau(x.m) && genau(x.v) && x.v.menge > 0 && x.m.menge > .15 * mx && x.m.menge > 1.5 * x.v.menge).sort((x, y) => y.m.menge / y.v.menge - x.m.menge / x.v.menge)[0];
  if (sprung) merken('monat', prozent(sprung.m.menge, sprung.v.menge), `${name(z)}: auffälliger ${monatsname(sprung.m)}`, `${menge(sprung.m.menge)} ${e}, im ${monatsname(sprung.v)} waren es ${menge(sprung.v.menge)} ${e}.`, { zeit: `${sprung.m.jahr}-${sprung.m.monat + 1}` });
}

// ---------------------------------------------------------------- Fehlendes und Auffälliges in der Erfassung

/** Ein Stand, bis zu dem der Verbrauch weit über dem Üblichen lag und nach dem er fast ausblieb, ist oft ein Zahlendreher */
function ausreisser(werk, tag) {
  const l = R.abschnitte(werk).filter(s => s.bis > tag - 730), rate = s => s.menge / (s.bis - s.von);
  if (l.length < 4) return [];
  const mitte = [...l].map(rate).sort((a, b) => a - b)[l.length >> 1];
  return mitte > 0 ? l.slice(0, -1).filter((s, i) => l[i + 1].von === s.bis && rate(s) > 5 * mitte && rate(l[i + 1]) < .2 * mitte && s.menge - mitte * (s.bis - s.von) > 14 * mitte).map(s => ({ s, nach: l[l.indexOf(s) + 1] })) : [];
}

function datenluecken(z, tag, pruefen, tun) {
  const daten = z.zaehlwerke.flatMap(w => w.staende.map(s => s.datum)).sort(), ziel = 'stand';
  if (!daten.length) return pruefen('leer', 0, 'Noch keine Ablesung', 'Ohne Stände lässt sich nichts auswerten. Wird der Zähler noch gebraucht?', { ziel });
  const alt = tag - R.tagNr(daten.at(-1)), leer = z.zaehlwerke.filter(w => !w.staende.length);
  if (alt > 45) tun('ablesen', alt, 'Zähler ablesen', `Die letzte Ablesung war am ${datum(daten.at(-1))}, vor ${alt} Tagen.`, { ziel, zeit: daten.at(-1) });
  else if (z.zaehlwerke.every(w => w.staende.length < 2)) tun('zweite', 0, 'Noch einmal ablesen', 'Ab der zweiten Ablesung gibt es einen Verbrauch.', { ziel });
  if (leer.length && leer.length < z.zaehlwerke.length) pruefen('werk', 0, 'Zählwerk ohne Stand', `Für ${leer.map(w => w.name).join(' und ')} gibt es noch keinen Stand.`, { ziel });
  const g = z.zaehlwerke.flatMap(w => R.abschnitte(w)).filter(s => s.bis > tag - 730 && s.bis - s.von > 92).sort((a, b) => b.bis - b.von - (a.bis - a.von))[0];
  if (g) pruefen('luecke', g.bis - g.von, 'Hast du noch einen Stand dazwischen?', `Zwischen ${datum(R.alsDatum(g.von))} und ${datum(R.alsDatum(g.bis))} ist ${g.bis - g.von} Tage lang keiner eingetragen. Der Verbrauch ist dort nur gleichmäßig verteilt. Ein Stand von einer alten Rechnung oder einem Foto hilft.`, { ziel, zeit: R.alsDatum(g.von) });
  for (const w of z.zaehlwerke.filter(w => w.richtung === 'bezug')) for (const { s, nach } of ausreisser(w, tag).slice(0, 2)) { const am = R.alsDatum(s.bis); pruefen('sprung', 0, `Stimmt der Stand vom ${datum(am)}?`, `Bis dahin waren es ${tagwert(s.menge / (s.bis - s.von))} ${z.einheit} pro Tag, danach nur ${tagwert(nach.menge / (nach.bis - nach.von))} ${z.einheit}. Vielleicht ist es ein Zahlendreher.`, { ziel: 'zaehler', zeit: am }); }
  if (z.art === 'gas' && z.einheit === 'm³' && !z.faktoren.length) pruefen('faktor', 0, 'Umrechnung in kWh fehlt', z.umrechnung?.length ? 'Der Brennwert fehlt noch. Trage ihn ein oder lies ihn aus der Datei des Netzbetreibers ein.' : 'Trage Brennwert und Zustandszahl von der Gasrechnung ein.', { ziel: 'zaehler' });
}

/** Ganze Monate zwischen zwei Tagen ohne Abschlag: [{ jahr, monat }]. Ein einzelner ist normal, viele Anbieter buchen nur elfmal im Jahr ab. */
function monateOhne(z, von, bis) {
  const gezahlt = K.zahlungen(z, von, bis), erg = [], d = new Date(von * 864e5);
  for (let j = d.getUTCFullYear(), m = d.getUTCMonth(); R.erster(j, m + 1) <= bis; m++) {
    const a = Math.max(von, R.erster(j, m)), b = R.erster(j, m + 1), x = new Date(R.erster(j, m) * 864e5);
    if (b - a >= 20 && !gezahlt.some(t => t.tag >= a && t.tag < b)) erg.push({ jahr: x.getUTCFullYear(), monat: x.getUTCMonth() });
  }
  return erg;
}
function monatsspannen(l) {
  const nr = m => m.jahr * 12 + m.monat, gruppen = [];
  for (const m of l) gruppen.length && nr(gruppen.at(-1).at(-1)) + 1 === nr(m) ? gruppen.at(-1).push(m) : gruppen.push([m]);
  return gruppen.map(g => g.length === 1 ? monatsname(g[0]) : `${g[0].jahr === g.at(-1).jahr ? MONATE[g[0].monat] : monatsname(g[0])} bis ${monatsname(g.at(-1))}`).join(', ');
}

// ---------------------------------------------------------------- Abschläge

/** Die laufende Abrechnung und was vor höchstens 90 Tagen endete, jeweils mit Rechenweg und Empfehlung. Was an Angaben fehlt, geht an pruefen. */
function abschlaege(z, jetzt, pruefen) {
  const tag = R.tagNr(jetzt), t = z.tarife.filter(x => x.richtung === 'bezug').sort((a, b) => a.ab < b.ab ? -1 : 1), h = K.hindernis(z), liste = K.verbrauchVon(z, 'bezug');
  if (!t.length) { pruefen('preis', 0, 'Preise fehlen', 'Mit Arbeitspreis und Grundpreis berechnet Meterizer auch die Kosten.', { ziel: 'preis' }); return []; }
  if (h) { if (h !== 'stand') pruefen('kosten', 0, 'Noch keine Kosten', { datum: `Der Preis gilt erst ab ${datum(t[0].ab)}, seitdem ist noch kein Verbrauch bekannt. Galt er schon früher?`, faktor: `Der Preis gilt je kWh, ${z.umrechnung?.length ? 'der Brennwert fehlt' : 'Brennwert und Zustandszahl fehlen'} noch.` }[h], { ziel: 'zaehler' }); return []; }
  const alter = tag - R.tagNr(t.at(-1).ab), anfang = Math.min(...liste.map(s => s.von)), ersterPreis = R.tagNr(t[0].ab), heuteJahr = K.abrechnungsjahr(z, tag), erg = [];
  if (alter > 548 && !(t.at(-1).garantie >= jetzt)) pruefen('preis-alt', alter, 'Gilt dein Preis noch?', `Der letzte Preis gilt seit ${datum(t.at(-1).ab)}.`, { ziel: 'preis', zeit: t.at(-1).ab });
  for (const p of K.perioden(z, heuteJahr - 2, heuteJahr).filter(p => p.von <= tag && p.bis > tag - 400 && p.bis > anfang)) {
    const ab = Math.max(p.von, anfang), bis = Math.min(p.bis, tag), zeit = p.schluessel, wer = p.teil && p.anbieter ? ` bei ${p.anbieter}` : '', spanne = `${datum(R.alsDatum(p.von))} bis ${datum(R.alsDatum(p.bis - 1))}`;
    if (Math.min(ersterPreis, p.bis) - ab > 14) pruefen('preisluecke', 0, 'Welcher Preis galt davor?', `Vom ${datum(R.alsDatum(ab))} bis ${datum(R.alsDatum(Math.min(ersterPreis, p.bis) - 1))} ist Verbrauch bekannt, aber kein Preis. Hattest du einen anderen Anbieter? Dann trage seine Preise mit „Gültig ab“ nach.`, { ziel: 'preis', zeit });
    const r = ersterPreis < p.bis && K.abrechnung(z, jetzt, zeit);
    if (!r) continue;
    const frage = fehlendes(z, r, Math.max(ab, ersterPreis), bis, wer, spanne);
    const offen = frage && pruefen(frage.was, frage.wert, frage.titel, frage.text, { ziel: 'abschlag', zeit: frage.was === 'ohne-abschlag' ? undefined : zeit });
    if (p.bis > tag - 90) { const x = lage(z, p, r, tag, offen); if (x) erg.push(x); }
  }
  return erg;
}

/** Fehlen Abschläge? Dann eine Rückfrage, sonst undefined */
function fehlendes(z, r, ab, bis, wer, spanne) {
  const monatlich = z.zahlungen.some(x => x.art === 'monatlich'), ohne = monatlich ? monateOhne(z, ab, bis) : [], faellig = r.zahlungen.filter(x => x.tag < bis);
  if (bis - ab < 60) return undefined;
  if (!z.zahlungen.length) return { was: 'ohne-abschlag', wert: 0, titel: 'Zahlst du Abschläge?', text: 'Es ist noch keiner eingetragen. Mit deinen Abschlägen sagt dir Meterizer, ob eine Nachzahlung kommt und ob sich der Abschlag ändern sollte.' };
  if (ohne.length > 1) return { was: 'abschlag-fehlt', wert: ohne.length * 10, titel: `Fehlen Abschläge${wer}?`, text: `Für ${monatsspannen(ohne)} ist keiner eingetragen.${wer || K.perioden(z, r.jahr, r.jahr).length > 1 ? '' : ' Hattest du da einen anderen Anbieter? Dann trage auch seine Abschläge ein.'}` };
  const kosten = r.bisher;
  if (kosten > 50 && geldsumme(faellig) < kosten / 2) return { was: 'abschlag-wenig', wert: Math.round((1 - geldsumme(faellig) / kosten) * 100), titel: `Sind die Abschläge${wer} vollständig?`, text: `Für ${spanne} sind bis heute ${euro(geldsumme(faellig))} eingetragen, der Verbrauch hat aber schon etwa ${euro(kosten)} gekostet.` };
  return undefined;
}

/** Gleiche Beträge zusammengefasst: [{ monatlich, betrag, anzahl, von, bis }] */
function zahlungsgruppen(l) {
  const erg = [];
  for (const t of l) { const g = erg.at(-1), am = R.alsDatum(t.tag); if (g && t.monatlich && g.monatlich && g.betrag === t.betrag) { g.anzahl++; g.bis = am; } else erg.push({ monatlich: !!t.monatlich, betrag: t.betrag, anzahl: 1, von: am, bis: am }); }
  return erg;
}

/** Eine Abrechnung mit Urteil: erhoehen, senken, passt, warten (Prognose zu grob), vorlaeufig (Abschläge scheinen zu fehlen), luecke oder fertig */
function lage(z, p, r, tag, vorlaeufig) {
  const laeuft = p.bis > tag, offen = r.zahlungen.filter(x => x.tag > tag), monatlich = offen.filter(x => x.monatlich), bisher = monatlich[0]?.betrag ?? r.zahlungen.filter(x => x.monatlich).at(-1)?.betrag ?? 0;
  const neu = monatlich.length ? Math.ceil(Math.max(0, (r.erwartet - r.bezahlt - geldsumme(offen.filter(x => !x.monatlich))) / monatlich.length)) : null, saison = z.art === 'gas' && r.grob && r.prognose > 0;
  const x = { zaehler: z.id, name: name(z), art: z.art, zeit: periodenname(z, p), von: r.von, bis: r.bis, laeuft, erwartet: r.erwartet, arbeit: r.arbeit, grund: r.grund, bisher: r.bisher, bekanntBis: r.bekanntBis, prognose: r.prognose, zahlungen: zahlungsgruppen(r.zahlungen), abschlaege: r.abschlaege, offen: geldsumme(offen), ergebnis: r.ergebnis, luecke: r.fehlt > 14, grob: r.grob && r.prognose > 0, abwasser: z.art === 'wasser' && z.tarife.some(t => t.abwasser > 0) };
  const nach = r.ergebnis < 0, was = `${nach ? 'Nachzahlung' : 'Guthaben'} von etwa ${euro(Math.abs(r.ergebnis))}`, mit = (urteil, titel, text) => ({ ...x, urteil, titel, text, ...['erhoehen', 'senken', 'fertig'].includes(urteil) && { schluessel: `${nach ? 'nachzahlung' : 'guthaben'}|${z.id}|${p.schluessel}`, wert: Math.round(Math.abs(r.ergebnis) * 100) / 100 } });
  if (x.luecke) return mit('luecke', 'Noch nicht berechenbar', `Für ${r.fehlt} Tage fehlen Ablesungen oder Preise.`);
  if (!r.zahlungen.length) return null;                            // die Kosten stehen unter Kosten, nach fehlenden Abschlägen fragt „Bitte prüfen“
  if (vorlaeufig) return mit('vorlaeufig', 'Noch keine Empfehlung', `Es scheinen Abschläge zu fehlen, siehe „Bitte prüfen“. Das Ergebnis ist deshalb vorläufig.`);
  if (!laeuft) return Math.abs(r.ergebnis) <= 30 ? mit('passt', 'Abgerechnet: Abschläge haben gepasst', `Die Abrechnung ist am ${datum(r.bis)} zu Ende gegangen.`) : mit('fertig', `${was} zu erwarten`, `Die Abrechnung ist am ${datum(r.bis)} zu Ende gegangen. ${nach ? 'Lege den Betrag für die Rechnung zurück.' : 'Vergleiche den Betrag mit der Rechnung.'}`);
  if (Math.abs(r.ergebnis) <= 30 || neu !== null && Math.abs(neu - bisher) < Math.max(3, bisher * .05)) return mit('passt', `Abschlag passt${bisher ? `: ${euro(bisher)}` : ''}`, `Am Ende bleibt ${nach ? 'eine kleine Nachzahlung' : 'ein kleines Guthaben'} von etwa ${euro(Math.abs(r.ergebnis))}.`);
  if (neu === null) return mit(nach ? 'erhoehen' : 'passt', `${was} zu erwarten`, `Bis ${datum(r.bis)} ist kein Abschlag mehr eingetragen.${nach ? ' Lege den Betrag zurück.' : ''}`);
  if (saison) return mit('warten', `Abschlag vorerst lassen: ${euro(bisher)}`, 'Für die Prognose fehlen noch Werte aus einem ganzen Jahr. Beim Gas kann sie deshalb weit danebenliegen. Entscheide nach einem Winter mit Ablesungen.');
  // kurz vor Schluss verteilt sich alles auf wenige Zahlungen, danach passt ein anderer Betrag
  const alle = r.zahlungen.filter(x => x.monatlich).length, danach = Math.ceil(r.erwartet / alle);
  return mit(nach ? 'erhoehen' : 'senken', `Abschlag ${nach ? 'erhöhen' : 'senken'}: von ${euro(bisher)} auf etwa ${zahl(neu)} €`, `Sonst ist ${nach ? 'eine' : 'ein'} ${was} zu erwarten. Der neue Betrag gilt für die ${monatlich.length === 1 ? 'eine noch offene Zahlung' : `${monatlich.length} noch offenen Zahlungen`} ab ${datum(R.alsDatum(monatlich[0].tag))}.${nach ? ' Oder lege den Betrag zurück.' : ''}${alle >= 10 && Math.abs(danach - neu) > 3 ? ` Für die nächste Abrechnung passen bei gleichem Verbrauch etwa ${zahl(danach)} € im Monat.` : ''}`);
}

function abwasser(z, haupt, jetzt, tun) {
  if (z.art !== 'wasser') return;
  for (const r of K.erstattungen(z, haupt)) {
    const jahr = `${datum(r.von)} bis ${datum(r.bis)}`;
    if (!r.ein && (r.fertig || jetzt > r.bis) && r.betrag > 0) tun('einreichen', r.betrag, 'Erstattung einreichen', `Für ${jahr} sind das ${euro(r.betrag)} bei ${menge(r.menge)} ${z.einheit}.`, { ziel: 'zaehler', zeit: String(r.jahr) });
    else if (r.ein && !r.ein.erstattet && R.tagNr(jetzt) - R.tagNr(r.ein.am) > 90) tun('erstattet', 0, 'Ist die Erstattung angekommen?', `Für ${jahr} eingereicht am ${datum(r.ein.am)}, das Geld ist noch nicht eingetragen.`, { ziel: 'zaehler', zeit: String(r.jahr) });
  }
}

// ---------------------------------------------------------------- Für das Modell

const mehrWeniger = p => p === 0 ? 'so viel wie' : `${zahl(Math.abs(p))} % ${p > 0 ? 'mehr' : 'weniger'} als`;
/** Was das Modell zu lesen bekommt. Ohne Geldbeträge, die stehen in der Tabelle. */
export function fakten(a) {
  const zeile = b => `- ${b.name}: ${b.titel}${/[.?!]$/.test(b.titel) ? '' : '.'}${b.text.includes('€') ? '' : ` ${b.text}`}`, block = (titel, l, leer) => [titel, ...l.length ? l : [`- ${leer}`], ''];
  const URTEIL = { erhoehen: 'Der Abschlag ist zu niedrig, eine Nachzahlung ist zu erwarten.', senken: 'Der Abschlag ist höher als nötig, ein Guthaben ist zu erwarten.', passt: 'Der Abschlag passt.', warten: 'Die Prognose ist noch zu grob für eine Empfehlung.', vorlaeufig: 'Es scheinen Abschläge in Meterizer zu fehlen, deshalb gibt es noch keine Empfehlung.', luecke: 'Es fehlen Ablesungen oder Preise für die Berechnung.' };
  return [...block('Verbrauchsentwicklung:', a.verbrauch.flatMap(v => [`- ${v.name}, ${v.richtung === 'bezug' ? 'Verbrauch' : 'Einspeisung'} in den ${v.tage} Tagen bis ${datum(v.bis)}: ${menge(v.menge)} ${v.einheit}${v.zumVorjahr === null ? '' : `, ${mehrWeniger(v.zumVorjahr)} im Jahr davor`}.${v.proTagVorjahr === null ? '' : ` In den letzten ${v.proTagTage} Tagen ${mehrWeniger(v.proTagVorjahr)} in denselben Tagen des Vorjahrs.`}${v.enthalten ? ` Ist in ${v.enthalten} schon enthalten.` : ''}`, ...v.merk.map(zeile)]), 'Es ist noch kein Verbrauch bekannt.'),
    ...block('Abschläge:', a.abschlag.map(x => `- ${x.name}, ${x.zeit}: ${x.urteil === 'fertig' ? `Die Abrechnung ist vorbei, ${x.ergebnis < 0 ? 'eine Nachzahlung' : 'ein Guthaben'} ist zu erwarten.` : URTEIL[x.urteil]}`), 'Dazu ist nichts bekannt.'),
    ...block('Bitte prüfen:', a.pruefen.map(zeile), 'Nichts.'), ...block('Zu tun:', a.tun.map(zeile), 'Nichts.')].join('\n').trim();
}

/** Ist die nächste Analyse fällig? Nach einem Fehler des Modells schon am nächsten Tag. */
export const faellig = (letzte, tage, jetzt = Date.now()) => tage > 0 && (!letzte || jetzt - Date.parse(letzte.zeit) >= (letzte.fehler ? 1 : tage) * 864e5);

// ---------------------------------------------------------------- Anzeige

const ZIEL = { abschlag: 'Abschlag eintragen …', preis: 'Preis eintragen …', stand: 'Stand eintragen …', zaehler: 'Zum Zähler', erinnerung: 'Zu den Erinnerungen' };
const URTEIL = { erhoehen: ['hoch', 'warnung'], senken: ['runter', 'info'], passt: ['gut', 'haken'], warten: ['neutral', 'uhr'], vorlaeufig: ['fraglich', 'info'], luecke: ['fraglich', 'info'], fertig: ['neutral', 'kosten'] };
const wer = (b, da) => da.includes(b.zaehler) ? el('a', { href: `#zaehler/${b.zaehler}`, textContent: b.name }) : b.name;
/** Woran sich erkennen lässt, ob sich seit dem Text des Modells etwas geändert hat */
const kern = a => JSON.stringify([a.abschlag.map(x => [x.name, x.zeit, x.urteil]), a.pruefen.map(b => b.schluessel), a.tun.map(b => b.titel)]);

/** Die ganze Seite. a: gespeicherte Analyse oder undefined. jetzt: auswerten() von eben, bei einer älteren Analyse null. da: Nummern der Zähler, die es noch gibt.
    tun = { oeffnen(hinweis)?, akzeptieren(hinweis)?, zurueck(schluessel)? }, was fehlt, geht hier nicht. */
export function analyseZeigen(a, jetzt, da, tun = {}) {
  const t = jetzt ?? a?.abschnitte, text = a?.text, d = a && new Date(a.zeit), stand = d && `${d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}, ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
  const annehmen = (b, name) => jetzt && tun.akzeptieren && b.schluessel && knopf(name, () => tun.akzeptieren(b), 'flach');
  const tasten = (b, ja) => el('div', { className: 'tun' }, jetzt && b.ziel && (tun.oeffnen && da.includes(b.zaehler) && b.ziel !== 'erinnerung' ? knopf(ZIEL[b.ziel], () => tun.oeffnen(b)) : b.ziel === 'erinnerung' && el('a', { href: '#fristen', textContent: ZIEL.erinnerung })), annehmen(b, ja));
  // dieselbe Sache bei mehreren Zählern steht nur einmal da
  const hinweise = (l, art, ja) => [...new Set(l.map(b => b.titel))].map(t => l.filter(b => b.titel === t)).map(g => {
    const einText = g.every(b => b.text === g[0].text), eins = g.length === 1;
    return el('div', { className: `befund ${art}` }, symbol({ hinweis: 'info', rat: 'haken', merk: 'linie' }[art]), el('div', { className: 'weiter' }, el('b', { textContent: g[0].titel }), einText && el('div', { textContent: g[0].text }), eins && art !== 'merk' && g[0].name && el('div', { className: 'klein leise' }, wer(g[0], da)),
      !eins && g.map(b => el('div', { className: einText ? 'einer' : 'einer lang' }, el('div', { className: 'weiter' }, wer(b, da), !einText && `: ${b.text}`), tasten(b, ja)))), eins && tasten(g[0], ja));
  });
  const teil = (titel, unter, ...inhalt) => el('section', { className: 'karte analyse' }, el('h2', { textContent: titel }), unter && el('p', { className: 'leise', textContent: unter }), ...inhalt), zahlwort = (n, eins, viele) => n === 1 ? eins : `${n} ${viele}`;
  const offen = t && [t.pruefen.length > 0 && zahlwort(t.pruefen.length, 'eine Rückfrage', 'Rückfragen'), t.tun.length > 0 && zahlwort(t.tun.length, 'eine Empfehlung', 'Empfehlungen'), ...['erhoehen', 'senken'].map(u => [u, t.abschlag.filter(x => x.urteil === u).length]).filter(x => x[1]).map(([u, n]) => `${zahlwort(n, 'einen Abschlag', 'Abschläge')} zum ${u === 'senken' ? 'Senken' : 'Erhöhen'}`)].filter(Boolean);
  if (t && !t.verbrauch.length && !t.pruefen.length && !t.tun.length && !a) return [];
  return [el('section', { className: 'karte analyse' }, el('div', { className: 'kopf' }, symbol('analyse'), el('h2', { textContent: 'Auf einen Blick' })),
      text ? text.split(/\n+/).map(x => el('p', { textContent: x })) : a?.fehler && el('p', { className: 'leise', textContent: a.fehler }),
      offen && el('p', {}, el('b', { textContent: offen.length ? `Darunter findest du ${offen.join(', ').replace(/, ([^,]*)$/, ' und $1')}.` : 'Es gibt gerade nichts zu tun.' })),
      a && jetzt && a.abschnitte && text && kern(a.abschnitte) !== kern(jetzt) && el('p', { className: 'klein leise', textContent: 'Seit diesem Text hat sich etwas geändert. Die Abschnitte darunter sind aktuell, den Text erneuerst du am PC mit „Jetzt analysieren“.' }),
      a && el('p', { className: 'klein leise', textContent: `Stand ${stand}.${text ? ` Geschrieben von ${a.modell} auf ${tun.ios ? 'dem' : 'deinem'} PC. Alles darunter hat Meterizer berechnet, im Zweifel gilt das.` : ''}` })),
    !t && a?.befunde?.length > 0 && teil('Feststellungen', '', ...hinweise(a.befunde, 'hinweis')),
    t?.verbrauch.length > 0 && teil('Verbrauchsentwicklung', '', a?.verbrauch && el('p', { textContent: a.verbrauch }), verbrauchstabelle(t.verbrauch, da), ...hinweise(t.verbrauch.flatMap(v => v.merk), 'merk', 'Akzeptieren')),
    t?.abschlag.length > 0 && teil('Abschläge und Abrechnung', t.kosten, ...t.abschlag.map(x => abschlagskarte(x, da, annehmen(x, 'Akzeptieren')))),
    t?.pruefen.length > 0 && teil('Bitte prüfen', 'Hier könnte in Meterizer etwas fehlen oder falsch eingetragen sein. Mit „Stimmt so“ fragt Meterizer nicht noch einmal.', ...hinweise(t.pruefen, 'hinweis', 'Stimmt so')),
    t?.tun.length > 0 && teil('Empfehlungen', '', ...hinweise(t.tun, 'rat', 'Akzeptieren')),
    jetzt?.akzeptiert.length > 0 && el('details', { className: 'akzeptiert' }, el('summary', { textContent: `Akzeptiert (${jetzt.akzeptiert.length})` }), el('p', { className: 'klein leise', textContent: 'Diese Hinweise erscheinen erst wieder, wenn sie deutlich schwerer wiegen oder einen neuen Zeitraum betreffen.' }), jetzt.akzeptiert.map(x => el('div', { className: 'frist' }, el('div', {}, x.titel, el('div', { className: 'klein leise', textContent: `am ${datum(x.am)}` })), tun.zurueck && knopf('Wieder zeigen', () => tun.zurueck(x.schluessel)))))].filter(Boolean);
}

function verbrauchstabelle(l, da) {
  const gegen = (p, richtung) => p === null ? el('span', { className: 'leise', textContent: 'kein Vergleich' }) : el('span', { className: Math.abs(p) < 5 ? '' : p > 0 === (richtung === 'bezug') ? 'minus' : 'plus', textContent: p ? `${zahl(Math.abs(p))} % ${p > 0 ? 'mehr' : 'weniger'}` : 'gleich viel' }), th = (t, k = '') => el('th', { className: k, textContent: t });
  return el('div', { className: 'tabellenrahmen' }, el('table', { className: 'entwicklung' }, el('thead', {}, el('tr', {}, th('Zähler'), th('Letzte 12 Monate', 'zahl'), th('Zum Jahr davor'), th('Zuletzt pro Tag', 'zahl'), th('Zum Vorjahr'))),
    el('tbody', {}, l.map(v => el('tr', {}, el('td', {}, el('span', { className: 'punkt', farbe: v.richtung === 'einspeisung' ? 'einspeisung' : v.art }), wer(v, da), el('div', { className: 'klein leise', textContent: [v.richtung === 'einspeisung' && 'Einspeisung', v.enthalten && `in ${v.enthalten} enthalten`, `bis ${datum(v.bis)}`].filter(Boolean).join(', ') })),
      el('td', { className: 'zahl', 'data-titel': 'Letzte 12 Monate' }, `${menge(v.menge)} ${v.einheit}`, v.tage < 365 && el('div', { className: 'klein leise', textContent: `in ${v.tage === 1 ? 'einem Tag' : `${v.tage} Tagen`}` })), el('td', { 'data-titel': 'Zum Jahr davor' }, gegen(v.zumVorjahr, v.richtung)),
      el('td', { className: 'zahl', 'data-titel': 'Zuletzt pro Tag' }, v.proTag === null ? '' : `${tagwert(v.proTag)} ${v.einheit}`, v.proTag !== null && el('div', { className: 'klein leise', textContent: `Ø ${v.proTagTage} Tage` })), el('td', { 'data-titel': 'Zum Vorjahr' }, v.proTag === null ? '' : gegen(v.proTagVorjahr, v.richtung)))))));
}

/** Urteil, und darunter aufklappbar, wie sich der Betrag zusammensetzt */
function abschlagskarte(x, da, annehmen) {
  const [klasse, bild] = URTEIL[x.urteil], zeile = (t, w, k = '') => el('tr', { className: k }, el('td', {}, t), el('td', { className: 'zahl', textContent: w })), nach = x.ergebnis < 0, minus = w => w < 0 ? `+ ${euro(-w)}` : `− ${euro(w)}`;
  const weg = el('details', { className: 'rechenweg', open: !x.luecke && nach && x.ergebnis < -30 && x.zahlungen.length > 0 }, el('summary', { textContent: x.zahlungen.length && !x.luecke ? `So kommt ${nach ? 'die Nachzahlung' : 'das Guthaben'} zustande` : 'Kosten im Einzelnen' }), el('table', {}, el('tbody', {},
    zeile(x.abwasser ? 'Verbrauch, Frischwasser und Abwasser' : 'Verbrauch mal Arbeitspreis', euro(x.arbeit)), zeile('Grundpreis', euro(x.grund)), zeile(x.prognose > 0 ? 'Erwartete Kosten' : 'Kosten', euro(x.erwartet), 'summe'),
    x.prognose > 0 && el('tr', {}, el('td', { colSpan: 2, className: 'klein leise', textContent: `Davon ${x.bekanntBis ? `${euro(x.bisher)} bis ${datum(x.bekanntBis)} nach deinen Ablesungen und ` : ''}${euro(x.prognose)} geschätzt${x.grob ? ', noch grob, weil Werte aus dem Vorjahr fehlen' : ' nach den Vorjahren'}.` })),
    x.zahlungen.map(g => zeile(g.monatlich ? `${g.anzahl} ${g.anzahl === 1 ? 'Abschlag' : 'Abschläge'} zu ${euro(g.betrag)}, ${g.anzahl === 1 ? datum(g.von) : `${datum(g.von)} bis ${datum(g.bis)}`}` : `${g.betrag < 0 ? 'Auszahlung an dich' : 'Einmalige Zahlung'} am ${datum(g.von)}`, minus(g.betrag * g.anzahl))),
    x.offen > 0 && el('tr', {}, el('td', { colSpan: 2, className: 'klein leise', textContent: `Davon sind ${euro(x.offen)} erst noch fällig.` })),
    x.zahlungen.length > 0 && !x.luecke && zeile(nach ? 'Nachzahlung' : 'Guthaben', euro(Math.abs(x.ergebnis)), `summe ${x.urteil === 'vorlaeufig' ? '' : nach ? 'minus' : 'plus'}`))));
  return el('div', { className: `abschlag ${klasse}` }, el('div', { className: 'abkopf' }, symbol(bild), el('div', { className: 'weiter' }, el('b', { textContent: x.titel }), el('div', { textContent: x.text }), el('div', { className: 'klein leise' }, wer(x, da), `, ${datum(x.von)} bis ${datum(x.bis)}`)), el('div', { className: 'tun' }, annehmen)), weg);
}
