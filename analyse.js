// Regelmäßige Analyse: Feststellungen aus den Daten berechnen und anzeigen. Das Modell am PC schreibt nur den Text dazu. Für PC und iPhone.
import { el, zahl, menge, datum, heute, MONATE } from './grund.js';
import * as R from './rechnen.js';
import * as K from './kosten.js';
import { euro } from './ansichten.js';
import { anstehend, mitSalz, wann, tageBis } from './fristen.js';
import { symbol } from './symbole.js';

export const ABSTAENDE = [['7', 'Wöchentlich'], ['30', 'Monatlich'], ['90', 'Vierteljährlich'], ['0', 'Aus']];
const RANG = ['achtung', 'hinweis', 'gut', 'info'];
const tagwert = w => zahl(w, w < 10 ? 2 : 1), prozent = (a, b) => Math.round((a / b - 1) * 100), monatsname = m => `${MONATE[m.monat]} ${m.jahr}`;

/** [{ art, zaehler (Nummer oder null), name, titel, text }], Wichtiges zuerst. achtung: kümmern, hinweis: Daten ergänzen oder ansehen, gut: erfreulich, info: Einordnung */
export function befunde({ zaehler, fristen = [] }, jetzt = heute()) {
  const erg = [], tag = R.tagNr(jetzt), aktiv = zaehler.filter(z => z.aktiv);
  for (const f of anstehend(mitSalz(fristen, zaehler, jetzt), jetzt)) erg.push({ art: 'achtung', zaehler: f.zaehler_id, name: 'Erinnerung', titel: f.titel, text: `Fällig am ${datum(f.faellig)}, ${wann(tageBis(f, jetzt))}.` });
  for (const z of aktiv) {
    const dazu = (art, titel, text) => erg.push({ art, zaehler: z.id, name: z.voll ?? z.name, titel, text }), e = z.einheit, haupt = zaehler.find(h => h.id === z.haupt_id), nurEin = !z.zaehlwerke.some(w => w.richtung === 'bezug');
    const staende = z.zaehlwerke.flatMap(w => w.staende.map(s => s.datum)).sort(), liste = K.verbrauchVon(z, nurEin ? 'einspeisung' : 'bezug');
    if (!staende.length) { dazu('hinweis', 'Noch keine Ablesung', 'Ohne Stände lässt sich nichts auswerten.'); continue; }
    datenluecken(z, staende.at(-1), tag, dazu);
    if (!liste.length) { dazu('hinweis', 'Erst eine Ablesung', 'Ab der zweiten Ablesung gibt es einen Verbrauch.'); continue; }
    verlauf(z, liste, { haupt, nurEin, e }, dazu);
    if (haupt) abwasser(z, haupt, jetzt, dazu); else if (!nurEin) kosten(z, jetzt, dazu);
  }
  return erg.map((b, i) => ({ b, i })).sort((x, y) => RANG.indexOf(x.b.art) - RANG.indexOf(y.b.art) || x.i - y.i).map(x => x.b);
}

function datenluecken(z, letzter, tag, dazu) {
  const alt = tag - R.tagNr(letzter);
  if (alt > 45) dazu('hinweis', 'Länger nicht abgelesen', `Die letzte Ablesung war am ${datum(letzter)}, vor ${alt} Tagen.`);
  const leer = z.zaehlwerke.filter(w => !w.staende.length);
  if (leer.length && leer.length < z.zaehlwerke.length) dazu('hinweis', 'Zählwerk ohne Stand', `Für ${leer.map(w => w.name).join(' und ')} gibt es noch keinen Stand.`);
  const luecken = z.zaehlwerke.flatMap(w => R.abschnitte(w)).filter(s => s.bis > tag - 730 && s.bis - s.von > 92).sort((a, b) => b.bis - b.von - (a.bis - a.von)), g = luecken[0];
  if (g) dazu('hinweis', 'Lange Lücke', `Zwischen ${datum(R.alsDatum(g.von))} und ${datum(R.alsDatum(g.bis))} gibt es keine Ablesung, das sind ${g.bis - g.von} Tage. Die Monate dazwischen sind nur gleichmäßig verteilt. Ein Stand aus einer alten Rechnung macht sie genauer.`);
  if (z.art === 'gas' && z.einheit === 'm³' && !z.faktoren.length) dazu('hinweis', 'Umrechnung in kWh fehlt', z.umrechnung?.length ? 'Der Brennwert fehlt noch. Trage ihn ein oder lies ihn aus der Datei des Netzbetreibers ein.' : 'Trage Brennwert und Zustandszahl von der Gasrechnung ein.');
}

function verlauf(z, liste, { haupt, nurEin, e }, dazu) {
  const a = R.zuletzt(liste), was = nurEin ? 'Einspeisung' : 'Verbrauch', spanne = `vom ${datum(a.von)} bis ${datum(a.bis)}`, monat = +a.bis.slice(5, 7), dauer = R.tagNr(a.bis) - R.tagNr(a.von), gleichmaessig = !haupt && !nurEin && z.art !== 'gas';
  if (a.proTag === 0 && a.davor > 0 && dauer >= 7 && (gleichmaessig || z.art === 'gas' && !nurEin && (monat >= 11 || monat <= 3))) dazu('achtung', 'Kein Verbrauch', `${spanne[0].toUpperCase()}${spanne.slice(1)} hat sich der Stand nicht verändert. Prüfe, ob der Stand stimmt und der Zähler läuft.`);
  else if (a.vorjahr > 0) {
    const p = prozent(a.proTag, a.vorjahr);
    if (Math.abs(p) >= 20) dazu(nurEin ? 'info' : p > 0 ? 'achtung' : 'gut', `${zahl(Math.abs(p))} % ${p > 0 ? 'mehr' : 'weniger'} als im Vorjahr`, `${was} ${spanne}: ${tagwert(a.proTag)} ${e} pro Tag. In denselben Tagen des Vorjahrs waren es ${tagwert(a.vorjahr)} ${e}.`);
  } else if (gleichmaessig && a.davor > 0 && Math.abs(prozent(a.proTag, a.davor)) >= 50) {
    const p = prozent(a.proTag, a.davor);
    dazu(p > 0 ? 'achtung' : 'info', `${zahl(Math.abs(p))} % ${p > 0 ? 'mehr' : 'weniger'} als zuvor`, `${was} ${spanne}: ${tagwert(a.proTag)} ${e} pro Tag. Im Abschnitt davor waren es ${tagwert(a.davor)} ${e}.`);
  }
  const ende = liste.at(-1).bis;
  // einzelne Monate nur, wenn oft genug abgelesen wurde, sonst sind sie bloß verteilt
  const genau = m => m.tage === m.ganz && liste.every(s => s.bis <= R.erster(m.jahr, m.monat) || s.von >= R.erster(m.jahr, m.monat + 1) || s.bis - s.von <= 45), monate = R.letzteMonate(liste, R.alsDatum(ende - 1), 24), mx = Math.max(...monate.map(m => m.menge));
  const sprung = monate.slice(12).map((m, i) => ({ m, v: monate[i] })).filter(x => genau(x.m) && genau(x.v) && x.v.menge > 0 && x.m.menge > .15 * mx && x.m.menge > 1.5 * x.v.menge).sort((x, y) => y.m.menge / y.v.menge - x.m.menge / x.v.menge)[0];
  if (sprung && !nurEin) dazu('hinweis', `Auffälliger Monat: ${monatsname(sprung.m)}`, `${menge(sprung.m.menge)} ${e}, im ${monatsname(sprung.v)} waren es ${menge(sprung.v.menge)} ${e}.`);
}

function kosten(z, jetzt, dazu) {
  const t = z.tarife.filter(x => x.richtung === 'bezug').sort((a, b) => a.ab < b.ab ? -1 : 1), h = K.hindernis(z);
  if (!t.length) return dazu('hinweis', 'Preise fehlen', 'Mit Arbeitspreis und Grundpreis berechnet Meterizer auch die Kosten.');
  if (h) return dazu('hinweis', 'Noch keine Kosten', { stand: 'Es fehlt noch eine zweite Ablesung.', datum: `Der Preis gilt erst ab ${datum(t[0].ab)}, seitdem ist noch kein Verbrauch bekannt.`, faktor: `Der Preis gilt je kWh, ${z.umrechnung?.length ? 'der Brennwert fehlt' : 'Brennwert und Zustandszahl fehlen'} noch.` }[h]);
  const alter = R.tagNr(jetzt) - R.tagNr(t.at(-1).ab);
  if (alter > 548) dazu('hinweis', 'Preis prüfen', `Der letzte Preis gilt seit ${datum(t.at(-1).ab)}. Sieh nach, ob er noch stimmt.`);
  const r = K.abrechnung(z, jetzt);
  if (!r) return;
  const zeit = `Abrechnung ${datum(r.von)} bis ${datum(r.bis)}`;
  if (r.fehlt > 14) return dazu('hinweis', 'Kosten unvollständig', `${zeit}: Für ${r.fehlt} Tage fehlen Ablesungen oder Preise.`);
  const grob = r.grob && r.prognose > 0 ? ' Die Prognose ist noch grob.' : '';
  if (!r.termine) return;
  if (r.ergebnis < -30) dazu('achtung', 'Nachzahlung zu erwarten', `${zeit}: etwa ${euro(-r.ergebnis)}, bei Kosten von ${euro(r.erwartet)}.${r.vorschlag !== null ? ` Mit ${euro(r.vorschlag)} je offenem Abschlag ginge die Rechnung auf.` : ''}${grob}`);
  else dazu(r.ergebnis > 30 ? 'gut' : 'info', r.ergebnis > 30 ? 'Guthaben zu erwarten' : 'Abschläge passen', `${zeit}: Kosten von ${euro(r.erwartet)}, Abschläge von ${euro(r.abschlaege)}.${grob}`);
}

function abwasser(z, haupt, jetzt, dazu) {
  if (z.art !== 'wasser') return;
  for (const r of K.erstattungen(z, haupt)) {
    const jahr = `${datum(r.von)} bis ${datum(r.bis)}`;
    if (!r.ein && (r.fertig || jetzt > r.bis) && r.betrag > 0) dazu('achtung', 'Erstattung noch nicht eingereicht', `Für ${jahr} sind das ${euro(r.betrag)} bei ${menge(r.menge)} ${z.einheit}.`);
    else if (r.ein && !r.ein.erstattet && R.tagNr(jetzt) - R.tagNr(r.ein.am) > 90) dazu('hinweis', 'Erstattung steht aus', `Für ${jahr} eingereicht am ${datum(r.ein.am)}, das Geld ist noch nicht eingetragen.`);
  }
}

/** Gesamtbild: [{ zaehler, name, text }], zuerst alle Kosten zusammen, dann jeder Zähler mit Jahresverbrauch, Entwicklung, Kosten und Ausblick */
export function gesamtbild({ zaehler, immobilien = [] }, jetzt = heute()) {
  const aktiv = zaehler.filter(z => z.aktiv), erg = [], kosten = [];
  for (const z of aktiv) {
    const nurEin = !z.zaehlwerke.some(w => w.richtung === 'bezug'), liste = K.verbrauchVon(z, nurEin ? 'einspeisung' : 'bezug'), ein = nurEin ? [] : K.verbrauchVon(z, 'einspeisung'), haupt = zaehler.find(h => h.id === z.haupt_id), e = z.einheit, t = [];
    if (!liste.length) continue;
    t.push(jahrestext(liste, nurEin ? 'Eingespeist' : 'Verbrauch', e));
    if (ein.length) t.push(jahrestext(ein, 'Eingespeist', e));
    const a = R.durchschnitt(liste, 30), p = a.gegen?.art === 'vorjahr' ? prozent(a.proTag, a.gegen.proTag) : null;
    if (a.tage > 1) t.push(`In den ${a.tage} Tagen bis ${datum(a.bis)} waren es ${tagwert(a.proTag)} ${e} pro Tag${p === null ? '' : p ? `, ${zahl(Math.abs(p))} % ${p > 0 ? 'mehr' : 'weniger'} als in denselben Tagen des Vorjahrs` : ', so viel wie in denselben Tagen des Vorjahrs'}.`);
    const m = R.letzteMonate(liste, R.alsDatum(liste.at(-1).bis - 1)).filter(x => x.tage === x.ganz).sort((x, y) => y.menge - x.menge);
    if (m.length >= 6 && m[0].menge > 1.2 * m.at(-1).menge) t.push(`Am meisten im ${monatsname(m[0])} mit ${menge(m[0].menge)} ${e}, am wenigsten im ${monatsname(m.at(-1))} mit ${menge(m.at(-1).menge)} ${e}.`);
    const v = R.prognose(liste, 12, R.pause(z), z.heizzeiten);
    if (v && !v.grob) t.push(`In den nächsten 12 Monaten sind etwa ${menge(R.zeitraum(v.liste, v.liste[0].von, v.liste[0].von + 365).menge)} ${e} zu erwarten.`);
    if (haupt) t.push(`Ist in ${haupt.voll ?? haupt.name} schon enthalten.`);
    else if (!nurEin && z.tarife.length && !K.hindernis(z)) {
      const r = K.abrechnung(z, jetzt);
      if (r && r.fehlt <= 14) { kosten.push({ z, wert: r.erwartet }); t.push(`Kosten vom ${datum(r.von)} bis ${datum(r.bis)}: ${r.prognose > 0 ? 'voraussichtlich ' : ''}${euro(r.erwartet)}.`); }
    }
    erg.push({ zaehler: z.id, name: z.voll ?? z.name, text: t.join(' ') });
  }
  if (kosten.length > 1) {
    const summe = l => l.reduce((s, k) => s + k.wert, 0), alle = summe(kosten), max = [...kosten].sort((a, b) => b.wert - a.wert)[0], ohne = K.selbststaendig(aktiv).filter(z => z.zaehlwerke.some(w => w.richtung === 'bezug') && !kosten.some(k => k.z === z));
    const je = immobilien.map(i => [i.name, kosten.filter(k => k.z.immobilie_id === i.id)]).filter(x => x[1].length);
    erg.unshift({ zaehler: null, name: 'Alles zusammen', text: [`Die Kosten der aktuellen Abrechnungsjahre liegen zusammen bei ${euro(alle)}.`, alle > 0 && `Den größten Anteil hat ${max.z.voll ?? max.z.name} mit ${zahl(Math.round(max.wert / alle * 100))} %.`, je.length > 1 && `${je.map(([n, l]) => `${n}: ${euro(summe(l))}`).join(', ')}.`, ohne.length && `Nicht enthalten: ${ohne.map(z => z.voll ?? z.name).join(', ')}.`].filter(Boolean).join(' ') });
  }
  return erg;
}
function jahrestext(liste, was, e) {
  const ende = liste.at(-1).bis, bis = datum(R.alsDatum(ende)), jahr = R.zeitraum(liste, ende - 365, ende), vor = R.zeitraum(liste, ende - 730, ende - 365), ganz = jahr.tage === 365;
  const p = ganz && vor.tage === 365 && vor.menge > 0 ? prozent(jahr.menge, vor.menge) : null;
  return `${was} in ${ganz ? 'den 365' : zahl(jahr.tage)} ${!ganz && jahr.tage === 1 ? 'Tag' : 'Tagen'} bis ${bis}: ${menge(jahr.menge)} ${e}${p === null ? '' : `, ${p ? `${zahl(Math.abs(p))} % ${p > 0 ? 'mehr' : 'weniger'} als` : 'so viel wie'} in den 365 Tagen davor`}.`;
}

/** Was das Modell zu lesen bekommt: das Gesamtbild, die Feststellungen und je Zähler die vollständig bekannten Monate */
export function fakten(liste, bild, zaehler) {
  const ART = { achtung: 'Wichtig', hinweis: 'Hinweis', gut: 'Erfreulich', info: 'Info' };
  const monate = zaehler.filter(z => z.aktiv).flatMap(z => { const v = K.verbrauchVon(z, z.zaehlwerke.some(w => w.richtung === 'bezug') ? 'bezug' : 'einspeisung'), m = v.length ? R.letzteMonate(v, R.alsDatum(v.at(-1).bis - 1), 13).filter(x => x.tage === x.ganz) : []; return m.length > 1 ? [`${z.voll ?? z.name} (${z.einheit}): ${m.map(x => `${monatsname(x)}: ${menge(x.menge)}`).join('; ')}`] : []; });
  return ['Gesamtbild:', ...bild.length ? bild.map(b => `- ${b.name}: ${b.text}`) : ['- Es ist noch kein Verbrauch bekannt.'], '', 'Feststellungen:', ...liste.length ? liste.map(b => `- ${ART[b.art]}, ${b.name}: ${b.titel}. ${b.text}`) : ['- Es gibt nichts Auffälliges.'], ...monate.length ? ['', 'Verbrauch in ganzen Monaten:', ...monate.map(m => '- ' + m)] : []].join('\n');
}

/** Ist die nächste Analyse fällig? Nach einem Fehler des Modells schon am nächsten Tag. */
export const faellig = (letzte, tage, jetzt = Date.now()) => tage > 0 && (!letzte || jetzt - Date.parse(letzte.zeit) >= (letzte.fehler ? 1 : tage) * 864e5);

const ZEICHEN = { achtung: 'warnung', hinweis: 'info', gut: 'haken', info: 'linie' }, NAME = { achtung: 'Wichtig', hinweis: 'Hinweis', gut: 'Erfreulich', info: 'Info' };
/** Eine gespeicherte Analyse. da: Nummern der Zähler, die es noch gibt */
export function analyseZeigen(a, da) {
  const d = new Date(a.zeit);
  return [el('section', { className: 'karte analyse' }, el('div', { className: 'kopf' }, symbol('analyse'), el('h2', { textContent: 'Zusammenfassung' })), a.text ? a.text.split(/\n+/).map(t => el('p', { textContent: t })) : el('p', { className: 'leise', textContent: a.fehler }),
    a.tipps.length > 0 && [el('b', { textContent: 'Vorschläge' }), el('ul', {}, a.tipps.map(t => el('li', { textContent: t })))], el('p', { className: 'klein leise', textContent: `Stand ${d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}, ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr.${a.text ? ` Geschrieben von ${a.modell} auf deinem PC. Alles darunter hat Meterizer berechnet, im Zweifel gilt das.` : ''}` })),
    a.bild.length > 0 && el('section', { className: 'karte analyse' }, el('h2', { textContent: 'Gesamtbild' }), a.bild.map(b => el('div', { className: 'befund info' }, symbol(ZEICHEN.info), el('div', {}, el('b', {}, da.includes(b.zaehler) ? el('a', { href: `#zaehler/${b.zaehler}`, textContent: b.name }) : b.name), el('div', { textContent: b.text }))))),
    el('section', { className: 'karte analyse' }, el('h2', { textContent: 'Feststellungen' }), !a.befunde.length ? el('p', { textContent: 'Es gibt nichts Auffälliges.' }) : a.befunde.map(b => el('div', { className: `befund ${b.art}` }, symbol(ZEICHEN[b.art]), el('div', {}, el('b', { textContent: b.titel }), el('span', { className: 'nurvorlesen', textContent: ` (${NAME[b.art]})` }), el('div', { textContent: b.text }), el('div', { className: 'klein leise' }, da.includes(b.zaehler) ? el('a', { href: `#zaehler/${b.zaehler}`, textContent: b.name }) : b.name)))))];
}
