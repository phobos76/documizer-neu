// Ansichten, die PC und iPhone gemeinsam haben
import { $, el, zahl, menge, datum, heute, melden, MONATE } from './grund.js';
import * as R from './rechnen.js';
import * as K from './kosten.js';
import { diagramm, erklaerung } from './diagramm.js';
import { symbol, symbolknopf } from './symbole.js';

export const ARTEN = { gas: 'Gas', wasser: 'Wasser', strom: 'Strom', sonstige: 'Sonstiges' };
export const knopf = (text, tun, klasse = '') => el('button', { type: 'button', className: klasse, textContent: text, onclick: tun });
/** Knopf mit Symbol und Text */
export const bildknopf = (name, text, tun, klasse = '') => el('button', { type: 'button', className: 'mitbild ' + klasse, onclick: tun }, symbol(name), text);
export const euro = w => `${zahl(w, 2)} €`;
export const werkname = (z, w) => z.zaehlwerke.length > 1 ? `${z.name}, ${w.name}` : z.name;
const letzter = w => w.staende.at(-1);

/** Auswählbare Reihen eines Zählers: gesamter Bezug und jedes Zählwerk */
function reihen(z) {
  const einzeln = z.zaehlwerke.map(w => ({ name: w.name, richtung: w.richtung, liste: R.abschnitte(w) })), bezug = einzeln.filter(r => r.richtung === 'bezug');
  return bezug.length > 1 ? [{ name: 'Bezug gesamt', richtung: 'bezug', liste: R.summe(bezug.map(r => r.liste)) }, ...einzeln] : einzeln;
}

/** Eingabe für alle aktiven Zähler. sichern({ werk, zaehlwerk_id, datum, wert, trotzdem?, ueberlauf? }) antwortet mit { ok }, { fehler } oder { frage }. fertig(gut, alle) folgt am Ende. */
export function ablesen(zaehler, sichern, fertig) {
  const tag = el('input', { type: 'date', value: heute(), max: heute() }), zeilen = [], los = knopf('Speichern', () => speichern(), 'haupt');
  const liste = zaehler.filter(z => z.aktiv).flatMap(z => z.zaehlwerke.map(w => {
    const l = letzter(w), feld = el('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', placeholder: l ? zahl(l.wert, w.nachkomma) : '0', ariaLabel: `Stand ${werkname(z, w)}` });
    const hinweis = el('div', { className: 'hinweis', role: 'status' }), zeile = { w, feld, hinweis, mehr: {} };
    feld.addEventListener('input', () => { zeile.mehr = {}; hinweis.replaceChildren(); });
    feld.addEventListener('keydown', e => { if (e.key === 'Enter') { const n = zeilen[zeilen.indexOf(zeile) + 1]; n ? n.feld.focus() : speichern(); } });
    zeilen.push(zeile);
    return el('div', { className: 'ablesung' }, el('div', {}, el('b', {}, el('span', { className: 'punkt', farbe: z.art }), werkname(z, w)), el('div', { className: 'klein leise', textContent: l ? `Letzter Stand ${zahl(l.wert, w.nachkomma)} ${z.einheit} am ${datum(l.datum)}` : `Noch keine Ablesung, Einheit ${z.einheit}` })), feld, hinweis);
  }));
  async function speichern() {
    const voll = zeilen.filter(z => z.feld.value.trim());
    if (!voll.length) return melden('Trage mindestens einen Stand ein.');
    if (los.disabled) return;
    los.disabled = true;
    let gut = 0;
    for (const z of voll) {
      const r = await sichern({ werk: z.w, zaehlwerk_id: z.w.id, datum: tag.value, wert: z.feld.value, ...z.mehr });
      if ('ok' in r) { gut++; z.feld.value = ''; z.hinweis.replaceChildren(); continue; }
      const l = [...z.w.staende].reverse().find(s => s.datum < tag.value), kasten = el('div', { className: r.frage ? 'warnung' : 'fehler' }, (r.frage || r.fehler) + ' ');
      if (r.frage) kasten.append(knopf('Ja, speichern', () => { z.mehr.trotzdem = true; speichern(); }));
      else if (l && l.wert > .9 * 10 ** z.w.vorkomma && r.fehler.startsWith('Der Stand ist kleiner')) kasten.append(knopf('Der Zähler ist über null gelaufen', () => { z.mehr.ueberlauf = true; speichern(); }));
      z.hinweis.replaceChildren(kasten);
    }
    los.disabled = false;
    if (gut) melden(gut === 1 ? 'Ein Stand gespeichert.' : `${gut} Stände gespeichert.`);
    await fertig(gut, voll.length);
  }
  return el('div', { className: 'karte' }, el('label', { style: 'max-width:220px' }, 'Abgelesen am', tag), liste, el('div', { className: 'unten' }, los));
}

/** moeglich: [[dunkel oder hell, Bilddatei]] */
export const symbolwahl = (moeglich, jetzt, tun) => el('div', { className: 'symbolwahl', role: 'group', ariaLabel: 'Symbol' }, moeglich.map(([art, bild]) =>
  el('button', { type: 'button', ariaPressed: String(art === jetzt), onclick: () => tun(art) }, el('img', { src: bild, alt: '', width: 64, height: 64 }), art === 'hell' ? 'Hell' : 'Dunkel')));

export function wahl(name, moeglich, jetzt, tun) {
  return el('div', { className: 'wahl', role: 'group', ariaLabel: name }, moeglich.map(([wert, text]) => el('button', { type: 'button', textContent: text, ariaPressed: String(wert === jetzt), onclick: () => tun(wert) })));
}

// ---------------------------------------------------------------- Zeiträume für Diagramme

const jahrVon = n => new Date(n * 864e5).getUTCFullYear();
/** Punkte für ein Diagramm. quellen: [{ name, farbe, ist, soll }], soll ist die Prognose dazu. Mehrere Quellen werden gestapelt. */
function punkte(quellen, a) {
  const ist = quellen.flatMap(q => q.ist), alle = [...ist, ...quellen.flatMap(q => q.soll)];
  const roh = a.art === 'jahre' ? R.jahre(alle).map(j => ({ von: R.erster(j.jahr, 0), bis: R.erster(j.jahr + 1, 0), name: String(j.jahr), kurz: String(j.jahr) }))
    : (a.jahr === 'alle' ? R.alleMonate(alle) : R.monate([], a.jahr)).map(m => ({ von: R.erster(m.jahr, m.monat), bis: R.erster(m.jahr, m.monat + 1), jahr: m.jahr, monat: m.monat, name: `${MONATE[m.monat]} ${m.jahr}`, kurz: MONATE[m.monat].slice(0, 3) }));
  if (roh.length > 14 && a.art !== 'jahre') roh.forEach((m, i) => { m.kurz = m.monat === 0 || i === 0 && m.monat < 9 ? String(m.jahr) : ''; });
  return roh.map(p => {
    const teile = quellen.map(q => { const t = R.zeitraum(q.ist, p.von, p.bis), s = R.zeitraum(q.soll, p.von, p.bis); return { name: q.name, farbe: q.farbe, menge: t.menge, tage: t.tage, genau: t.genau, prog: s.menge, progTage: s.tage }; });
    const mit = teile.filter(t => t.tage + t.progTage), s = f => teile.reduce((x, t) => x + t[f], 0), e = { ...p, ganz: p.bis - p.von, menge: s('menge'), prog: s('prog'), tage: Math.min(...mit.map(t => t.tage + t.progTage), mit.length ? Infinity : 0), progTage: Math.max(...teile.map(t => t.progTage)), genau: mit.every(t => t.genau) };
    e.tage = Math.max(0, e.tage - e.progTage);
    return quellen.length > 1 ? { ...e, teile } : e;
  }).filter(p => a.art !== 'jahre' || p.tage || p.progTage >= p.ganz);          // ein angebrochenes künftiges Jahr sähe zu niedrig aus
}

/** Auswahl über dem Diagramm. Liefert die Bedienelemente und stellt a auf gültige Werte. */
function zeitwahl(quellen, a, setzen, linieGeht = true) {
  const jahre = R.jahre(quellen.flatMap(q => [...q.ist, ...q.soll])).map(j => j.jahr), letztes = jahrVon(Math.max(...quellen.flatMap(q => q.ist.map(s => s.bis))) - 1);
  if (a.jahr !== 'alle' && !jahre.includes(a.jahr)) a.jahr = letztes;
  return [a.art === 'monate' && jahre.length > 1 && el('select', { ariaLabel: 'Jahr', onchange: e => setzen({ jahr: e.target.value === 'alle' ? 'alle' : +e.target.value }) }, el('option', { value: 'alle', textContent: 'Alle', selected: a.jahr === 'alle' }), [...jahre].reverse().map(j => el('option', { value: j, textContent: j, selected: j === a.jahr }))),
    wahl('Zeitraum', [['monate', 'Monate'], ['jahre', 'Jahre']], a.art, art => setzen({ art })),
    linieGeht && el('div', { className: 'wahl', role: 'group', ariaLabel: 'Diagramm' }, [['saeulen', 'Säulen'], ['linie', 'Linie']].map(([w, t]) => { const k = symbolknopf(w, t, () => setzen({ form: w })); k.ariaPressed = String((a.form ?? 'saeulen') === w); return k; }))];
}
const prognoseknopf = (a, setzen) => { const k = bildknopf('prognose', 'Prognose', () => setzen(a.prognose ? { prognose: false } : { prognose: true, jahr: 'alle' }), 'schalter'); k.ariaPressed = String(!!a.prognose); k.dataset.tipp = 'Erwartete Werte für die nächsten 12 Monate'; return k; };

function legende(liste, a, prog) {
  const eintraege = prog ? [el('span', {}, el('i', { className: 'muster' + (a.form === 'linie' ? ' linie' : '') }), 'Prognose')] : [];
  return [liste.some(p => p.tage && p.tage + p.progTage < p.ganz) && el('p', { className: 'klein leise', textContent: `${a.form === 'linie' ? 'Gestrichelt und offen' : 'Blasse Säulen'}: Für diesen Zeitraum sind noch nicht alle Tage bekannt.` }), eintraege.length > 0 && el('p', { className: 'klein leise legende' }, eintraege)];
}
const GROB = 'Für mindestens einen Monat fehlen Werte aus Vorjahren. Dort rechnet die Prognose mit dem Durchschnitt und kennt Sommer und Winter nicht.';
const breite = () => Math.min(1100, Math.max(300, ($('seite')?.clientWidth ?? innerWidth) - (innerWidth < 700 ? 72 : 96)));

function tabelle(liste, einheit) {
  return el('details', {}, el('summary', { textContent: 'Als Tabelle' }), el('table', {}, el('thead', {}, el('tr', {}, el('th', { textContent: 'Zeitraum' }), el('th', { className: 'zahl', textContent: einheit }), el('th', { className: 'zahl', textContent: 'pro Tag' }), el('th', { textContent: 'Hinweis' }))),
    el('tbody', {}, liste.map(p => el('tr', {}, el('td', { textContent: p.name }), el('td', { className: 'zahl', textContent: einheit === '€' ? zahl(p.menge + p.prog, 2) : menge(p.menge + p.prog) }), el('td', { className: 'zahl', textContent: zahl((p.menge + p.prog) / (p.tage + p.progTage), 2) }), el('td', { className: 'klein leise', textContent: erklaerung(p, einheit).slice(2) }))))));
}

/** Diagramm und Tabelle. a merkt sich die gewählte Ansicht, neu() zeichnet danach neu. */
export function verbrauch(z, a, neu) {
  const setzen = w => { Object.assign(a, w); neu(); }, teil = el('section', { className: 'karte' }), masse = [['menge', z.einheit]];
  a.art ??= 'monate';
  if (z.art === 'gas' && z.faktoren.length) masse.push(['kwh', 'kWh']);
  const geld = ['bezug', 'einspeisung'].map(r => ({ name: r === 'bezug' ? 'Kosten' : 'Vergütung', richtung: r, roh: K.verbrauchVon(z, r) })).filter(r => K.inEuro(r.roh, z, r.richtung).length);
  if (geld.length) masse.push(['euro', '€']);
  const mass = masse.some(m => m[0] === a.mass) ? a.mass : 'menge', alle = mass === 'euro' ? geld : reihen(z).map(r => ({ ...r, roh: r.liste })), r = alle[a.reihe] ?? alle[0], einheit = masse.find(m => m[0] === mass)[1];
  const um = l => mass === 'euro' ? K.inEuro(l, z, r.richtung) : mass === 'kwh' ? R.inKwh(l, z.faktoren) : l, ist = um(r.roh), p = a.prognose ? R.prognose(r.roh) : null, quellen = [{ farbe: z.art, ist, soll: p ? um(p.liste) : [] }];
  if (!ist.length) teil.append(el('h2', { textContent: 'Verbrauch' }), el('p', { className: 'leise', textContent: 'Für die Auswertung braucht es mindestens zwei Ablesungen.' }));
  else {
    const bedienung = zeitwahl(quellen, a, setzen), liste = punkte(quellen, a), titel = (mass === 'euro' ? r.name : r.richtung === 'einspeisung' ? 'Einspeisung' : 'Verbrauch') + (a.art === 'jahre' ? ' pro Jahr' : a.jahr === 'alle' ? ' pro Monat' : ` ${a.jahr}`);
    teil.append(...[el('div', { className: 'kopf' }, el('h2', { textContent: `${titel} in ${einheit === '€' ? 'Euro' : einheit}` }),
      alle.length > 1 && el('select', { ariaLabel: 'Zählwerk', onchange: e => setzen({ reihe: +e.target.value }) }, alle.map((x, i) => el('option', { value: i, textContent: x.name, selected: x === r }))),
      bedienung, masse.length > 1 && wahl('Einheit', masse, mass, w => setzen({ mass: w, reihe: 0 })), prognoseknopf(a, setzen)),
    diagramm(liste, { einheit, farbe: z.art, titel: `${z.name}: ${titel}`, breite: breite(), linie: a.form === 'linie' }),
    ...legende(liste, a, p), a.prognose && (p ? p.grob && el('p', { className: 'klein leise', textContent: GROB }) : el('p', { className: 'klein leise', textContent: 'Für eine Prognose braucht es Ablesungen über mindestens vier Wochen.' })),
    tabelle(liste.filter(x => x.tage + x.progTage), einheit)].filter(Boolean));
  }
  return teil;
}

// ---------------------------------------------------------------- Kosten

const kachel = (titel, wert, dazu, klasse = '') => el('div', { className: 'kachel ' + klasse }, el('div', { className: 'klein leise', textContent: titel }), el('b', { textContent: wert }), dazu && el('div', { className: 'klein leise', textContent: dazu }));
const ergebnisname = a => `${a.prognose ? 'Voraussichtl. ' : ''}${a.ergebnis < 0 ? 'Nachzahlung' : 'Guthaben'}`;
const lueckig = a => a.fehlt > 31;

/** Ein Abrechnungsjahr: Kosten, Prognose und Abschläge. tun() öffnet die Wahl des Beginns, am iPhone fehlt es. */
export function abrechnung(z, a, neu, tun) {
  const jahre = K.abrechnungsjahre(z);
  if (!jahre.length) return null;
  if (!jahre.includes(a.abrechnung)) a.abrechnung = jahre[Math.min(1, jahre.length - 1)];
  const r = K.abrechnung(z, heute(), a.abrechnung), jahresname = j => { const von = `${j}-${z.abrechnung || '01-01'}`; return von.endsWith('01-01') ? String(j) : `${j}/${String(j + 1).slice(2)}`; };
  return el('section', { className: 'karte' }, el('div', { className: 'kopf' }, el('h2', { textContent: 'Abrechnung' }), el('select', { ariaLabel: 'Abrechnungsjahr', onchange: e => { a.abrechnung = +e.target.value; neu(); } }, jahre.map(j => el('option', { value: j, textContent: jahresname(j), selected: j === a.abrechnung }))), tun && symbolknopf('stift', 'Beginn des Abrechnungsjahrs ändern', tun)),
    el('p', { className: 'klein leise', textContent: `${datum(r.von)} bis ${datum(r.bis)}` }),
    el('div', { className: 'kacheln' }, r.bekanntBis && r.prognose > 0 && kachel(`Kosten bis ${datum(r.bekanntBis)}`, euro(r.bisher)), kachel(r.prognose ? 'Erwartete Kosten im ganzen Jahr' : 'Kosten', euro(r.erwartet), `Verbrauch ${euro(r.arbeit)}, Grundpreis ${euro(r.grund)}`),
      r.termine > 0 && kachel('Abschläge und Zahlungen', euro(r.abschlaege), r.offen ? `davon ${euro(r.bezahlt)} bis heute fällig` : ''),
      r.termine > 0 && !lueckig(r) && kachel(ergebnisname(r), euro(Math.abs(r.ergebnis)), '', r.ergebnis < 0 ? 'minus' : 'plus'), r.verguetung !== null && kachel('Vergütung für Einspeisung', euro(r.verguetung), 'bisher, nicht eingerechnet')),
    r.vorschlag !== null && r.termine > 0 && Math.abs(r.ergebnis) >= 12 && el('p', { textContent: `Mit ${euro(r.vorschlag)} je noch offenem Abschlag ginge die Rechnung auf.` }),
    r.fehlt > 0 && el('p', { className: lueckig(r) ? 'warnung' : 'klein leise', textContent: `Für ${r.fehlt === 1 ? 'einen Tag' : `${r.fehlt} Tage`} fehlen Ablesungen oder Preise.${lueckig(r) ? ' Die Kosten sind deshalb zu niedrig, Nachzahlung oder Guthaben lassen sich noch nicht berechnen.' : ''}` }),
    r.prognose > 0 && r.grob && el('p', { className: 'klein leise', textContent: GROB }));
}

const jeEinheit = t => t.je === 'kWh' ? `${zahl(t.preis * 100, 4, 2)} ct/kWh` : `${zahl(t.preis, 4, 2)} €/${t.je}`;
/** Preise und Abschläge. tun = { tarif(t?), zahlung(x?), loeschen(tabelle, eintrag) }, am iPhone fehlt es. */
export function preise(z, tun) {
  const ein = z.zaehlwerke.some(w => w.richtung === 'einspeisung'), tat = (tabelle, oeffnen, x) => tun && el('td', { className: 'tun' }, symbolknopf('stift', 'Ändern', () => oeffnen(x)), symbolknopf('tonne', 'Löschen', () => tun.loeschen(tabelle, x), 'gefahr')), kopf = (...t) => el('thead', {}, el('tr', {}, t.map(([x, k]) => el('th', { textContent: x, className: k ?? '' })), tun && el('th', { ariaLabel: 'Ändern' })));
  const kwhFehlt = z.einheit !== 'kWh' && !z.faktoren.length && z.tarife.some(t => t.je === 'kWh');
  return [el('section', { className: 'karte' }, el('div', { className: 'kopf' }, el('h2', { textContent: 'Preise' }), tun && bildknopf('plus', 'Preis eintragen', () => tun.tarif())),
    kwhFehlt && el('p', { className: 'warnung', textContent: 'Der Preis gilt je kWh. Trage noch Brennwert und Zustandszahl ein, dann kann Meterizer die Kosten berechnen.' }),
    !z.tarife.length ? el('p', { className: 'leise', textContent: tun ? 'Mit Arbeitspreis und Grundpreis von deiner Rechnung berechnet Meterizer die Kosten.' : 'Preise trägst du am PC ein.' })
      : el('table', {}, kopf(['Gültig ab'], ...ein ? [['Für']] : [], ['Anbieter'], ['Arbeitspreis', 'zahl'], ['Grundpreis', 'zahl']), el('tbody', {}, [...z.tarife].reverse().map(t => el('tr', {}, el('td', { textContent: datum(t.ab) }), ein && el('td', { textContent: t.richtung === 'bezug' ? 'Bezug' : 'Einspeisung' }), el('td', { textContent: t.anbieter }), el('td', { className: 'zahl', textContent: jeEinheit(t) }), el('td', { className: 'zahl', textContent: t.grund ? `${euro(t.grund)} im ${t.grund_je === 'monat' ? 'Monat' : 'Jahr'}` : '' }), tat('tarif', tun?.tarif, t)))))),
  (tun || z.zahlungen.length > 0) && el('section', { className: 'karte' }, el('div', { className: 'kopf' }, el('h2', { textContent: 'Abschläge und Zahlungen' }), tun && bildknopf('plus', 'Zahlung eintragen', () => tun.zahlung())),
    !z.zahlungen.length ? el('p', { className: 'leise', textContent: 'Mit deinen Abschlägen zeigt Meterizer, ob eine Nachzahlung oder ein Guthaben zu erwarten ist.' })
      : el('table', {}, kopf(['Zeitraum'], ['Betrag', 'zahl'], ['Notiz']), el('tbody', {}, [...z.zahlungen].reverse().map(x => el('tr', {}, el('td', { textContent: x.art === 'einmalig' ? datum(x.ab) : `monatlich ab ${datum(x.ab)}${x.bis ? ` bis ${datum(x.bis)}` : ''}` }), el('td', { className: 'zahl', textContent: euro(x.betrag) }), el('td', { className: 'klein leise', textContent: x.notiz }), tat('zahlung', tun?.zahlung, x))))))].filter(Boolean);
}

/** Alle Zähler mit Preisen zusammen */
export function kostenseite(zaehler, a, neu) {
  const mit = zaehler.map(z => ({ z, ist: K.inEuro(K.verbrauchVon(z, 'bezug'), z) })).filter(x => x.ist.length), setzen = w => { Object.assign(a, w); neu(); };
  if (!mit.length) return [el('section', { className: 'karte' }, el('h2', { textContent: 'Noch keine Kosten' }), el('p', { textContent: 'Öffne am PC einen Zähler in der Übersicht und trage unter „Preise“ Arbeitspreis und Grundpreis ein. Danach siehst du hier die Kosten aller Zähler zusammen.' }))];
  a.art ??= 'monate';
  const quellen = mit.map(({ z, ist }) => { const p = a.prognose ? R.prognose(K.verbrauchVon(z, 'bezug')) : null; return { name: z.name, farbe: z.art, ist, soll: p ? K.inEuro(p.liste, z) : [] }; }), bedienung = zeitwahl(quellen, a, setzen), liste = punkte(quellen, a), titel = `Kosten${a.art === 'jahre' ? ' pro Jahr' : a.jahr === 'alle' ? ' pro Monat' : ` ${a.jahr}`}`;
  const zeilen = mit.map(({ z }) => ({ z, r: K.abrechnung(z, heute()) }));
  return [el('section', { className: 'karte' }, el('div', { className: 'kopf' }, el('h2', { textContent: `${titel} in Euro` }), bedienung, prognoseknopf(a, setzen)), diagramm(liste, { einheit: '€', farbe: mit[0].z.art, titel, breite: breite(), linie: a.form === 'linie' }),
      a.form !== 'linie' && mit.length > 1 && el('p', { className: 'klein legende' }, mit.map(({ z }) => el('span', {}, el('span', { className: 'punkt', farbe: z.art }), z.name))), ...legende(liste, a, a.prognose), tabelle(liste.filter(x => x.tage + x.progTage), '€')),
    el('section', { className: 'karte' }, el('h2', { textContent: 'Laufende Abrechnungsjahre' }), el('table', {}, el('thead', {}, el('tr', {}, el('th', { textContent: 'Zähler' }), el('th', { className: 'zahl', textContent: 'Erwartete Kosten' }), el('th', { className: 'zahl', textContent: 'Abschläge' }), el('th', { textContent: 'Ergebnis' }))),
      el('tbody', {}, zeilen.map(({ z, r }) => el('tr', {}, el('td', {}, el('span', { className: 'punkt', farbe: z.art }), el('a', { href: `#zaehler/${z.id}`, textContent: z.name }), el('div', { className: 'klein leise', textContent: `${datum(r.von)} bis ${datum(r.bis)}` })), el('td', { className: 'zahl', textContent: euro(r.erwartet) }), el('td', { className: 'zahl', textContent: r.termine ? euro(r.abschlaege) : '' }),
        el('td', { className: !r.termine || lueckig(r) ? 'leise' : r.ergebnis < 0 ? 'minus' : 'plus', textContent: lueckig(r) ? 'Es fehlen Ablesungen oder Preise' : !r.termine ? 'Keine Abschläge eingetragen' : `${euro(Math.abs(r.ergebnis))} ${r.ergebnis < 0 ? 'Nachzahlung' : 'Guthaben'}` }))))))];
}

/** tun(zählwerk, stand) liefert Knöpfe für die Zeile. Ohne tun lässt sich hier nichts ändern. */
export function staendeliste(z, tun) {
  const geraet = Object.fromEntries(z.geraete.map(g => [g.id, g.nummer])), mehrere = z.zaehlwerke.length > 1, zeilen = z.zaehlwerke.flatMap(w => w.staende.map((s, i) => ({ s, w, vor: w.staende[i - 1] })));
  zeilen.sort((a, b) => a.s.datum < b.s.datum ? 1 : a.s.datum > b.s.datum ? -1 : b.s.geraet_id - a.s.geraet_id || a.w.id - b.w.id);
  return el('section', { className: 'karte' }, el('h2', { textContent: 'Zählerstände' }), !zeilen.length ? el('p', { className: 'leise', textContent: 'Noch keine Ablesung.' }) : el('table', {},
    el('thead', {}, el('tr', {}, el('th', { textContent: 'Datum' }), mehrere && el('th', { textContent: 'Zählwerk' }), el('th', { className: 'zahl', textContent: `Stand in ${z.einheit}` }), el('th', { className: 'zahl', textContent: 'Verbrauch' }), el('th', { textContent: 'Notiz' }), tun && el('th', { ariaLabel: 'Ändern' }))),
    el('tbody', {}, zeilen.map(({ s, w, vor }) => {
      const gleich = vor && vor.geraet_id === s.geraet_id, v = gleich && s.wert - vor.wert + (s.ueberlauf ? 10 ** w.vorkomma : 0);
      return el('tr', {}, el('td', { textContent: datum(s.datum) }), mehrere && el('td', { textContent: w.name }), el('td', { className: 'zahl', textContent: zahl(s.wert, w.nachkomma) }), el('td', { className: 'zahl', textContent: gleich ? zahl(v, w.nachkomma) : '' }),
        el('td', { className: 'klein leise', textContent: [s.wartet && 'wartet auf den PC', s.notiz, z.geraete.length > 1 && geraet[s.geraet_id] && `Zähler ${geraet[s.geraet_id]}`].filter(Boolean).join(', ') }),
        tun && el('td', { className: 'tun' }, tun(w, s)));
    }))));
}
