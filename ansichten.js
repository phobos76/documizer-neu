// Ansichten, die PC und iPhone gemeinsam haben
import { $, el, zahl, menge, datum, heute, melden, dialog, MONATE } from './grund.js';
import * as R from './rechnen.js';
import * as K from './kosten.js';
import { diagramm, erklaerung, verlauf } from './diagramm.js';
import { symbol, symbolknopf } from './symbole.js';
import { wettertext, wettersatz } from './uebersichten.js';

export const ARTEN = { gas: 'Gas', wasser: 'Wasser', strom: 'Strom', sonstige: 'Sonstiges' };
export const BAUTEN = { haus: 'Haus', wohnung: 'Wohnung', garten: 'Garten' };
/** Zähler der gewählten Immobilie. Unter „Alle“ stehen sie nach Immobilien geordnet, und wo nennt den Namen dazu. */
export function auswahl(immobilien = [], zaehler, gewaehlt) {
  const mehrere = immobilien.length > 1, ist = mehrere && immobilien.some(i => i.id === gewaehlt) ? gewaehlt : 'alle';
  return { ist, liste: !mehrere ? zaehler : immobilien.filter(i => ist === 'alle' || i.id === ist).flatMap(i => zaehler.filter(z => z.immobilie_id === i.id).map(z => ({ ...z, wo: ist === 'alle' ? i.name : '' }))) };
}
export const immobilienwahl = (immobilien = [], ist, tun) => immobilien.length > 1 && el('div', { className: 'reiter' }, wahl('Immobilie', [['alle', 'Alle'], ...immobilien.map(i => [i.id, i.name])], ist, tun));
/** Stehen unter „Ablesen“ noch ungespeicherte Stände? Dann darf der Wechsel sie nicht verwerfen. */
export function offeneEingabe() {
  const offen = [...document.querySelectorAll('.ablesung input:not([type=file])')].some(f => f.value.trim());
  if (offen) melden('Speichere zuerst die eingetragenen Stände oder leere die Felder.');
  return offen;
}
export const knopf = (text, tun, klasse = '') => el('button', { type: 'button', className: klasse, textContent: text, onclick: tun });
/** Knopf mit Symbol und Text */
export const bildknopf = (name, text, tun, klasse = '') => el('button', { type: 'button', className: 'mitbild ' + klasse, onclick: tun }, symbol(name), text);
export const euro = w => `${zahl(w, 2)} €`;
/** Name des Zählers, mit Immobilie, falls er mehrfach vorkommt. Ältere Daten vom PC kennen voll nicht. */
export const voll = z => z.voll ?? z.name;
export const werkname = (z, w) => z.zaehlwerke.length > 1 ? `${voll(z)}, ${w.name}` : voll(z);
const letzter = w => w.staende.at(-1);

/** Auswählbare Reihen eines Zählers: gesamter Bezug und jedes Zählwerk */
function reihen(z) {
  const einzeln = z.zaehlwerke.map(w => ({ name: w.name, richtung: w.richtung, liste: R.abschnitte(w) })), bezug = einzeln.filter(r => r.richtung === 'bezug');
  return bezug.length > 1 ? [{ name: 'Bezug gesamt', richtung: 'bezug', liste: R.summe(bezug.map(r => r.liste)) }, ...einzeln] : einzeln;
}

/** Tag aus „1.2.2027“ oder „01.02.27“ als JJJJ-MM-TT, sonst leer */
export function tagLesen(text) {
  const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4}|\d\d)$/.exec(text.trim());
  if (!m) return '';
  const t = `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`, d = new Date(t + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === t ? t : '';
}
/** Punkte beim Tippen ergänzen: 01022027 wird zu 01.02.2027, auch „1.2.“ geht */
export const punkteSetzen = text => {
  const z = text.replace(/[^\d.]/g, '').replace(/^(\d)\./, '0$1.').replace(/^(\d\d)\.?(\d)\./, '$1.0$2.').replaceAll('.', '').slice(0, 8);
  return z.slice(0, 2) + (z.length >= 2 ? '.' : '') + z.slice(2, 4) + (z.length >= 4 ? '.' : '') + z.slice(4);
};
/** Datum über den Kalender wählen oder nach Tippen auf den Stift eintippen. value ist immer JJJJ-MM-TT oder leer. */
export function datumsfeld({ value = '', max } = {}) {
  const anzeige = el('span', { className: 'tagtext', ariaHidden: 'true' }), kalender = el('input', { type: 'date', value, max }), fach = el('span', { className: 'kalender' }, kalender, anzeige), text = el('input', { type: 'text', inputMode: 'numeric', autocomplete: 'off', placeholder: 'TT.MM.JJJJ', ariaLabel: 'Datum, Tag Monat Jahr', maxLength: 10, hidden: true });
  const nennen = () => { anzeige.textContent = kalender.value ? datum(kalender.value) : 'TT.MM.JJJJ'; };      // am iPhone zeigt die App das Datum selbst
  for (const art of ['input', 'change']) kalender.addEventListener(art, nennen);
  nennen();
  const feld = el('div', { className: 'datum' }, fach, text), stellen = tippen => {
    if (tippen) text.value = kalender.value ? datum(kalender.value) : ''; else kalender.value = tagLesen(text.value) || kalender.value;
    nennen();
    fach.hidden = tippen; text.hidden = !tippen;
    feld.lastChild.remove();
    feld.append(umschalter(tippen));
    if (tippen) { text.focus(); text.select(); }
  }, umschalter = tippen => symbolknopf(tippen ? 'kalender' : 'stift', tippen ? 'Kalender benutzen' : 'Datum eintippen', () => stellen(!tippen));
  text.addEventListener('input', e => { if (!e.inputType?.startsWith('delete') && text.selectionStart === text.value.length) text.value = punkteSetzen(text.value); });
  feld.append(umschalter(false));
  Object.defineProperty(feld, 'value', { get: () => text.hidden ? kalender.value : tagLesen(text.value), set: v => { kalender.value = v; nennen(); text.value = v ? datum(v) : ''; } });
  return feld;
}

/** Eingabe für alle aktiven Zähler. foto(z, w) liefert am iPhone einen Knopf zum Fotografieren. sichern({ werk, zaehlwerk_id, datum, wert, trotzdem?, ueberlauf? }) antwortet mit { ok }, { fehler } oder { frage }. fertig(gut, alle) folgt am Ende. */
export function ablesen(zaehler, sichern, fertig, foto) {
  const tag = datumsfeld({ value: heute(), max: heute() }), zeilen = [], los = knopf('Speichern', () => speichern(), 'haupt');
  let wo = '';
  const liste = zaehler.filter(z => z.aktiv).flatMap(z => [z.wo && z.wo !== wo && el('h3', { className: 'wo', textContent: wo = z.wo }), ...z.zaehlwerke.map(w => {
    const l = letzter(w), feld = el('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', placeholder: l ? zahl(l.wert, w.nachkomma) : '0', ariaLabel: `Stand ${werkname(z, w)}` });
    const hinweis = el('div', { className: 'hinweis', role: 'status' }), zeile = { w, feld, hinweis, mehr: {} };
    feld.addEventListener('input', () => { zeile.mehr = {}; hinweis.replaceChildren(); });
    feld.addEventListener('keydown', e => { if (e.key === 'Enter') { const n = zeilen[zeilen.indexOf(zeile) + 1]; n ? n.feld.focus() : speichern(); } });
    zeilen.push(zeile);
    return el('div', { className: 'ablesung' }, el('div', {}, el('b', {}, el('span', { className: 'punkt', farbe: z.art }), werkname(z, w)), el('div', { className: 'klein leise', textContent: l ? `Letzter Stand ${zahl(l.wert, w.nachkomma)} ${z.einheit} am ${datum(l.datum)}` : `Noch keine Ablesung, Einheit ${z.einheit}` })), foto ? el('div', { className: 'mitfoto' }, feld, foto(z, w)) : feld, hinweis);
  })]);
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
  return el('div', { className: 'karte' }, el('label', { style: 'max-width:260px' }, 'Abgelesen am', tag), liste, el('div', { className: 'unten' }, los));
}

/** Stand eintragen oder ändern. sichern wie bei ablesen(), dazu id und notiz. */
export function standDialog(z, w, s, sichern) {
  const werk = el('select', { disabled: !!s }, z.zaehlwerke.map(x => el('option', { value: x.id, textContent: x.name, selected: x.id === w.id }))), tag = datumsfeld({ value: s?.datum ?? heute(), max: heute() });
  const wert = el('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', value: s ? s.wert.toLocaleString('de-DE', { minimumFractionDigits: w.nachkomma, useGrouping: false }) : '' }), notiz = el('input', { value: s?.notiz ?? '', maxLength: 200 });
  const null_ = el('input', { type: 'checkbox', checked: !!s?.ueberlauf }), doch = el('input', { type: 'checkbox' }), dochZeile = el('label', { className: 'zeile', hidden: true }, doch, 'Ja, der Stand stimmt');
  dialog(s ? 'Stand ändern' : 'Stand eintragen', [z.zaehlwerke.length > 1 && el('label', {}, 'Zählwerk', werk), el('div', { className: 'felder' }, el('label', {}, 'Abgelesen am', tag), el('label', {}, `Stand in ${z.einheit}`, wert)), el('label', {}, 'Notiz', notiz), el('label', { className: 'zeile' }, null_, 'Der Zähler ist seit der letzten Ablesung über null gelaufen'), dochZeile].filter(Boolean), 'Speichern', async () => {
    const r = await sichern({ id: s?.id, werk: z.zaehlwerke.find(x => x.id === +werk.value), zaehlwerk_id: +werk.value, datum: tag.value, wert: wert.value, notiz: notiz.value, ueberlauf: null_.checked, trotzdem: doch.checked });
    dochZeile.hidden = !r.frage;
    return r.frage || r.fehler;
  });
}

/** Fußzeile: Copyright, Baudatum und Entstehung. gebaut: „01.02.2027, 12:30“, leer im Quellcode */
export const urheber = gebaut => el('p', { className: 'klein leise urheber' }, `© ${/\d{4}/.exec(gebaut)?.[0] ?? new Date().getFullYear()} Marc Hohmann, Karlsruhe`, el('br'), gebaut ? `Fassung vom ${gebaut} Uhr` : 'Entwurf, noch kein Build', el('br'), 'Erstellt mit Claude von Anthropic');

/** moeglich: [[dunkel oder hell, Bilddatei]] */
export const symbolwahl = (moeglich, jetzt, tun) => el('div', { className: 'symbolwahl', role: 'group', ariaLabel: 'Symbol' }, moeglich.map(([art, bild]) =>
  el('button', { type: 'button', ariaPressed: String(art === jetzt), onclick: () => tun(art) }, el('img', { src: bild, alt: '', width: 64, height: 64 }), art === 'hell' ? 'Hell' : 'Dunkel')));

export function wahl(name, moeglich, jetzt, tun) {
  return el('div', { className: 'wahl', role: 'group', ariaLabel: name }, moeglich.map(([wert, text]) => el('button', { type: 'button', textContent: text, ariaPressed: String(wert === jetzt), onclick: () => tun(wert) })));
}

// ---------------------------------------------------------------- Zeiträume für Diagramme

const jahrVon = n => new Date(n * 864e5).getUTCFullYear();
/** Punkte für ein Diagramm. quellen: [{ name, farbe, ist, soll }], soll ist die Prognose dazu. Mehrere Quellen werden gestapelt. z: Zähler, dessen Abrechnungen sich wählen lassen */
export function punkte(quellen, a, z) {
  const ist = quellen.flatMap(q => q.ist), alle = [...ist, ...quellen.flatMap(q => q.soll)];
  const roh = a.art === 'abrechnung' && z ? (alle.length ? K.perioden(z, K.abrechnungsjahr(z, Math.min(...alle.map(s => s.von))), K.abrechnungsjahr(z, Math.max(...alle.map(s => s.bis)) - 1)) : []).map(x => ({ von: x.von, bis: x.bis, name: `Abrechnung ${periodenname(z, x)}`, kurz: x.teil ? `${MONATE[+x.schluessel.slice(5, 7) - 1].slice(0, 3)} ${x.schluessel.slice(2, 4)}` : jahresname(z, x.jahr) }))
    : a.art === 'jahre' ? R.jahre(alle).map(j => ({ von: R.erster(j.jahr, 0), bis: R.erster(j.jahr + 1, 0), name: String(j.jahr), kurz: String(j.jahr) }))
    : (a.jahr === 'alle' ? R.alleMonate(alle) : R.monate([], a.jahr)).map(m => ({ von: R.erster(m.jahr, m.monat), bis: R.erster(m.jahr, m.monat + 1), jahr: m.jahr, monat: m.monat, name: `${MONATE[m.monat]} ${m.jahr}`, kurz: MONATE[m.monat].slice(0, 3) }));
  if (roh.length > 14 && a.art === 'monate') roh.forEach((m, i) => { m.kurz = m.monat === 0 || i === 0 && m.monat < 9 ? String(m.jahr) : ''; });
  return roh.map(p => {
    const teile = quellen.map(q => { const t = R.zeitraum(q.ist, p.von, p.bis), s = R.zeitraum(q.soll, p.von, p.bis); return { name: q.name, farbe: q.farbe, menge: t.menge, tage: t.tage, genau: t.genau, prog: s.menge, progTage: s.tage }; });
    const mit = teile.filter(t => t.tage + t.progTage), s = f => teile.reduce((x, t) => x + t[f], 0), e = { ...p, ganz: p.bis - p.von, menge: s('menge'), prog: s('prog'), tage: Math.min(...mit.map(t => t.tage + t.progTage), mit.length ? Infinity : 0), progTage: Math.max(...teile.map(t => t.progTage)), genau: mit.every(t => t.genau) };
    e.tage = Math.max(0, e.tage - e.progTage);
    return quellen.length > 1 ? { ...e, teile } : e;
  }).filter(p => a.art === 'monate' || p.tage || p.progTage >= p.ganz);          // ein angebrochenes künftiges Jahr sähe zu niedrig aus
}

/** Auswahl über dem Diagramm. Liefert die Bedienelemente und stellt a auf gültige Werte. */
function zeitwahl(quellen, a, setzen, mitAbrechnung) {
  const jahre = R.jahre(quellen.flatMap(q => [...q.ist, ...q.soll])).map(j => j.jahr), letztes = jahrVon(Math.max(...quellen.flatMap(q => q.ist.map(s => s.bis))) - 1);
  if (a.jahr !== 'alle' && !jahre.includes(a.jahr)) a.jahr = letztes;
  return [a.art === 'monate' && jahre.length > 1 && el('select', { ariaLabel: 'Jahr', onchange: e => setzen({ jahr: e.target.value === 'alle' ? 'alle' : +e.target.value }) }, el('option', { value: 'alle', textContent: 'Alle', selected: a.jahr === 'alle' }), [...jahre].reverse().map(j => el('option', { value: j, textContent: j, selected: j === a.jahr }))),
    wahl('Zeitraum', [['monate', 'Monate'], ['jahre', 'Jahre'], ...mitAbrechnung ? [['abrechnung', 'Abrechnung']] : []], a.art, art => setzen({ art })),
    el('div', { className: 'wahl', role: 'group', ariaLabel: 'Diagramm' }, [['saeulen', 'Säulen'], ['linie', 'Linie']].map(([w, t]) => { const k = symbolknopf(w, t, () => setzen({ form: w })); k.ariaPressed = String((a.form ?? 'saeulen') === w); return k; }))];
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

/** Entwicklung des Zählerstands, Punkt für Punkt wie abgelesen */
function standverlauf(z, a, setzen, schalter) {
  const w = z.zaehlwerke[a.standwerk] ?? z.zaehlwerke[0], jahre = [...new Set(w.staende.map(s => +s.datum.slice(0, 4)))], jahr = jahre.includes(a.standjahr) ? a.standjahr : 'alle';
  const von = jahr === 'alle' ? -Infinity : R.erster(jahr, 0), bis = jahr === 'alle' ? Infinity : R.erster(jahr + 1, 0);
  const bild = w.staende.length > 1 && verlauf(R.standreihen(w), { von, bis, einheit: z.einheit, stellen: w.nachkomma, farbe: w.richtung === 'einspeisung' ? 'einspeisung' : z.art, titel: `${werkname(z, w)}: Entwicklung des Zählerstands`, breite: breite() });
  return [el('div', { className: 'kopf' }, el('h2', { textContent: `Zählerstand${jahr === 'alle' ? '' : ` ${jahr}`} in ${z.einheit}` }), schalter(w.richtung === 'einspeisung', { reihe: z.zaehlwerke.indexOf(w) + reihen(z).length - z.zaehlwerke.length, ...a.mass === 'euro' ? { mass: 'menge' } : {} }), z.zaehlwerke.length > 1 && el('select', { ariaLabel: 'Zählwerk', onchange: e => setzen({ standwerk: +e.target.value }) }, z.zaehlwerke.map((x, i) => el('option', { value: i, textContent: x.name, selected: x === w }))),
      jahre.length > 1 && el('select', { ariaLabel: 'Jahr', onchange: e => setzen({ standjahr: e.target.value === 'alle' ? 'alle' : +e.target.value }) }, el('option', { value: 'alle', textContent: 'Alle', selected: jahr === 'alle' }), [...jahre].reverse().map(j => el('option', { value: j, textContent: j, selected: j === jahr })))),
    bild || el('p', { className: 'leise', textContent: 'Für den Verlauf braucht es mindestens zwei Ablesungen.' }),
    bild && el('p', { className: 'klein leise', textContent: `${bild.classList.contains('dicht') ? 'Einzelne Ablesungen siehst du, wenn du auf die Linie zeigst oder tippst.' : 'Jeder Punkt ist eine Ablesung.'}${R.standreihen(w).length > 1 ? ' Die Linie ist unterbrochen, wo der Zähler gewechselt wurde oder über null gelaufen ist.' : ''}` })];
}

/** Diagramm und Tabelle. a merkt sich die gewählte Ansicht, neu() zeichnet danach neu. */
export function verbrauch(z, a, neu, haupt) {
  const setzen = w => { Object.assign(a, w); neu(); }, teil = el('section', { className: 'karte' }), masse = [['menge', z.einheit]], schalter = (ein, mehr) => wahl('Darstellung', [['verbrauch', ein ? 'Einspeisung' : 'Verbrauch'], ['stand', 'Zählerstand']], a.was ?? 'verbrauch', was => setzen({ was, ...mehr }));      // mehr: dasselbe Zählwerk in der anderen Darstellung
  a.art ??= 'monate';
  if (a.was === 'stand') { teil.append(...standverlauf(z, a, setzen, schalter).filter(Boolean)); return teil; }
  if (z.art === 'gas' && z.faktoren.length) masse.push(['kwh', 'kWh']);
  const geld = ['bezug', 'einspeisung'].map(r => ({ name: r === 'bezug' ? 'Kosten' : 'Vergütung', richtung: r, roh: K.verbrauchVon(z, r) })).filter(r => K.inEuro(r.roh, z, r.richtung).length);
  if (geld.length) masse.push(['euro', '€']);
  const mass = masse.some(m => m[0] === a.mass) ? a.mass : 'menge', alle = mass === 'euro' ? geld : reihen(z).map(r => ({ ...r, roh: r.liste })), r = alle[a.reihe] ?? alle[0], einheit = masse.find(m => m[0] === mass)[1];
  const um = l => mass === 'euro' ? K.inEuro(l, z, r.richtung) : mass === 'kwh' ? R.inKwh(l, z.faktoren) : l, ist = um(r.roh), p = a.prognose ? R.prognose(r.roh, 12, R.pause(z), z.heizzeiten) : null, farbe = r.richtung === 'einspeisung' ? 'einspeisung' : z.art, quellen = [{ farbe, ist, soll: p ? um(p.liste) : [] }];
  if (!ist.length) teil.append(el('div', { className: 'kopf' }, el('h2', { textContent: r.richtung === 'einspeisung' ? 'Einspeisung' : 'Verbrauch' }), schalter(r.richtung === 'einspeisung')), el('p', { className: 'leise', textContent: 'Für die Auswertung braucht es mindestens zwei Ablesungen.' }));
  else {
    const bedienung = zeitwahl(quellen, a, setzen, true), liste = punkte(quellen, a, haupt ?? z), titel = (mass === 'euro' ? r.name : r.richtung === 'einspeisung' ? 'Einspeisung' : 'Verbrauch') + (a.art === 'jahre' ? ' pro Jahr' : a.art === 'abrechnung' ? ' pro Abrechnung' : a.jahr === 'alle' ? ' pro Monat' : ` ${a.jahr}`);
    teil.append(...[el('div', { className: 'kopf' }, el('h2', { textContent: `${titel} in ${einheit === '€' ? 'Euro' : einheit}` }), schalter(r.richtung === 'einspeisung', { standwerk: mass === 'euro' ? Math.max(0, z.zaehlwerke.findIndex(w => w.richtung === r.richtung)) : Math.max(0, alle.indexOf(r) - alle.length + z.zaehlwerke.length) }),
      alle.length > 1 && el('select', { ariaLabel: 'Zählwerk', onchange: e => setzen({ reihe: +e.target.value }) }, alle.map((x, i) => el('option', { value: i, textContent: x.name, selected: x === r }))),
      bedienung, masse.length > 1 && wahl('Einheit', masse, mass, w => setzen({ mass: w, reihe: w !== 'euro' && mass !== 'euro' ? a.reihe : Math.max(0, (w === 'euro' ? geld : reihen(z)).findIndex(x => x.richtung === r.richtung)) })), prognoseknopf(a, setzen)),
    diagramm(liste, { einheit, farbe, titel: `${voll(z)}: ${titel}`, breite: breite(), linie: a.form === 'linie', heizzeiten: a.art === 'monate' ? z.heizzeiten : [] }),
    a.art === 'monate' && z.heizzeiten?.length > 0 && el('p', { className: 'klein legende' }, el('span', {}, el('span', { className: 'punkt heizung' }), 'Heizung eingeschaltet')), ...legende(liste, a, p), a.prognose && (p ? p.grob && el('p', { className: 'klein leise', textContent: GROB }) : el('p', { className: 'klein leise', textContent: 'Für eine Prognose braucht es Ablesungen über mindestens vier Wochen.' })),
    tabelle(liste.filter(x => x.tage + x.progTage), einheit)].filter(Boolean));
  }
  return teil;
}

/** Warmwasser und Heizung als geteilter Balken, geschätzt */
export function aufteilungsbalken(t, einheit, titel) {
  const ganz = t.warmwasser + t.heizung, b = el('div', { className: 'aufteilung', role: 'img', ariaLabel: `Warmwasser ${menge(t.warmwasser)}, Heizung ${menge(t.heizung)} ${einheit}` }, el('i'), el('i'));
  b.firstChild.style.width = `${ganz ? t.warmwasser / ganz * 100 : 0}%`;
  const wert = (name, w, klasse) => el('span', {}, el('span', { className: 'punkt ' + klasse }), `${name} `, el('b', { textContent: `${menge(w)} ${einheit}` }), ganz ? ` (${zahl(Math.round(w / ganz * 100))} %)` : '');
  return el('div', { className: 'vblock' }, el('div', { className: 'klein leise', textContent: `${titel}, geschätzt aus der Zeit ohne Heizung` }), b, el('p', { className: 'klein legende' }, wert('Warmwasser', t.warmwasser, 'warmwasser'), wert('Heizung', t.heizung, 'gasheizung')));
}
/** Wann die Heizung an war. tun: { schalten(an), eintragen(heizzeit?), loeschen(heizzeit) }, was fehlt, geht hier nicht. */
export function heizkarte(z, tun = {}, wartet) {
  const l = [...z.heizzeiten ?? []].reverse(), an = l.some(h => !h.bis), raten = R.heizraten(K.verbrauchVon(z, 'bezug'), l);
  const je = w => `${zahl(w, 2)} ${z.einheit} pro Tag`, liste = K.verbrauchVon(z, 'bezug'), ende = Math.max(...liste.map(s => s.bis)), teil = liste.length ? R.aufteilung(liste, l, ende - 365, ende) : null;
  return el('section', { className: 'karte' }, el('div', { className: 'kopf' }, el('h2', { textContent: 'Heizzeiten' }), tun.schalten && !wartet && bildknopf('gas', an ? 'Ausgeschaltet …' : 'Eingeschaltet …', () => tun.schalten(!an)), tun.eintragen && bildknopf('plus', 'Nachtragen', () => tun.eintragen())),
    wartet && el('p', { className: 'klein leise', textContent: 'Dein Eintrag wartet auf den PC.' }),
    !l.length ? el('p', { className: 'leise', textContent: 'Trage ein, wann du die Heizung ein- und ausschaltest, auch für frühere Jahre. Meterizer berücksichtigt das beim Vergleich nach Wetter und in der Prognose.' })
      : [el('p', { textContent: an ? `Eingeschaltet seit ${datum(l[0].ab)}.` : `Ausgeschaltet seit ${datum(l[0].bis)}.` }), (raten.an !== null || raten.aus !== null) && el('p', { className: 'klein leise', textContent: ['Durchschnitt:', [raten.an !== null && `eingeschaltet ${je(raten.an)}`, raten.aus !== null && `ausgeschaltet ${je(raten.aus)}`].filter(Boolean).join(', ')].join(' ') }),
        teil && aufteilungsbalken(teil, z.einheit, teil.tage >= 365 ? 'Letzte 12 Monate' : `Letzte ${teil.tage} Tage`),
        el('table', {}, el('thead', {}, el('tr', {}, el('th', { textContent: 'Ein' }), el('th', { textContent: 'Aus' }), el('th', { className: 'zahl', textContent: 'Tage' }), (tun.eintragen || tun.loeschen) && el('th', { ariaLabel: 'Ändern' }))),
          el('tbody', {}, l.map(h => el('tr', {}, el('td', { textContent: datum(h.ab) }), el('td', { textContent: h.bis ? datum(h.bis) : 'läuft' }), el('td', { className: 'zahl', textContent: R.tagNr(h.bis ?? heute()) - R.tagNr(h.ab) }), tun.eintragen && el('td', { className: 'tun' }, symbolknopf('stift', 'Ändern', () => tun.eintragen(h)), symbolknopf('tonne', 'Löschen', () => tun.loeschen(h), 'gefahr'))))))]);
}
/** Datum des Schaltens abfragen. sichern(datum) liefert einen Fehlertext oder nichts. */
export function heizDialog(an, sichern) {
  const am = datumsfeld({ value: heute(), max: heute() });
  dialog(an ? 'Heizung eingeschaltet' : 'Heizung ausgeschaltet', el('label', {}, an ? 'Eingeschaltet am' : 'Ausgeschaltet am', am), 'Speichern', () => am.value ? sichern(am.value) : 'Bitte ein gültiges Datum eingeben.');
}

/** Salz für die Enthärtungsanlage: Auswertung und jedes Nachfüllen mit Menge und Preis. alle: alle Zähler. tun: { eintragen(eintrag?), loeschen(eintrag) } */
export function salzkarte(z, alle, tun = {}, unterwegs = 0) {
  const l = [...z.salz ?? []].reverse(), kg = w => `${zahl(w, 2, 0)} kg`, summe = f => l.reduce((s, x) => s + (f(x) ?? 0), 0), ohne = l.filter(x => x.preis === null).length, r = l.length > 0 && R.salzlage(l, K.enthaertet(z, alle)), garten = K.dahinter(z, alle).some(K.hart);
  const mehr = r && r.zuletzt && r.proM3 && r.zuletzt > r.proM3 * 1.3;
  return el('section', { className: 'karte' }, el('div', { className: 'kopf' }, el('h2', { textContent: 'Salz' }), tun.eintragen && bildknopf('salz', 'Salz nachgefüllt …', () => tun.eintragen())),
    unterwegs > 0 && el('p', { className: 'klein leise', textContent: unterwegs === 1 ? 'Ein Eintrag wartet auf den PC.' : `${unterwegs} Einträge warten auf den PC.` }),
    !l.length ? el('p', { className: 'leise', textContent: 'Hast du eine Enthärtungsanlage? Dann halte hier fest, wann du wie viel Salz nachfüllst. Ab dem zweiten Nachfüllen schätzt Meterizer, wann es wieder so weit ist.' })
      : [el('p', {}, 'Insgesamt nachgefüllt: ', el('b', { textContent: kg(summe(x => x.kg)) }), ohne < l.length && ` für ${euro(summe(x => x.preis))}`, ` seit ${datum(l.at(-1).datum)}`, ohne > 0 && ohne < l.length && ` (${ohne === 1 ? 'ein Eintrag' : `${ohne} Einträge`} ohne Preis)`),
        r.naechstes && el('p', {}, 'Nächstes Nachfüllen: ', el('b', { textContent: `etwa ${datum(r.naechstes)}` }), el('span', { className: 'klein leise', textContent: `, geschätzt ${r.genau ? 'aus deinem Wasserverbrauch' : 'aus den bisherigen Abständen'}` })),
        r.proM3 && el('p', {}, 'Salz je m³ Wasser: ', el('b', { textContent: `${zahl(r.proM3, 2)} kg` }), r.zuletzt && `, zuletzt ${zahl(r.zuletzt, 2)} kg`, garten && el('span', { className: 'klein leise', textContent: ', ohne Gießwasser' })),
        mehr && el('p', { className: 'warnung', textContent: 'Zuletzt hat die Anlage deutlich mehr Salz je m³ gebraucht als im Schnitt. Prüfe die Einstellung der Anlage und die eingetragenen Mengen.' }),
        el('table', {}, el('thead', {}, el('tr', {}, el('th', { textContent: 'Jahr' }), el('th', { className: 'zahl', textContent: 'Menge' }), el('th', { className: 'zahl', textContent: 'Kosten' }))),
          el('tbody', {}, r.jahre.map(j => el('tr', {}, el('td', { textContent: j.jahr }), el('td', { className: 'zahl', textContent: kg(j.kg) }), el('td', { className: 'zahl' }, j.preis === null ? 'ohne Preis' : euro(j.preis), j.preis !== null && j.ohne > 0 && el('div', { className: 'klein leise', textContent: `${j.ohne === 1 ? 'ein Eintrag' : `${j.ohne} Einträge`} ohne Preis` })))))),
        el('details', {}, el('summary', { textContent: `Alle Einträge (${l.length})` }), el('table', {}, el('thead', {}, el('tr', {}, el('th', { textContent: 'Datum' }), el('th', { className: 'zahl', textContent: 'Menge' }), el('th', { className: 'zahl', textContent: 'Preis' }), tun.loeschen && el('th', { ariaLabel: 'Ändern' }))),
          el('tbody', {}, l.map(x => el('tr', {}, el('td', {}, datum(x.datum), x.notiz && el('div', { className: 'klein leise', textContent: x.notiz })), el('td', { className: 'zahl', textContent: kg(x.kg) }), el('td', { className: 'zahl', textContent: x.preis === null ? '' : euro(x.preis) }), tun.loeschen && el('td', { className: 'tun' }, symbolknopf('stift', 'Ändern', () => tun.eintragen(x)), symbolknopf('tonne', 'Löschen', () => tun.loeschen(x), 'gefahr')))))))]);
}
/** Ein Nachfüllen abfragen. sichern({ datum, kg, preis, notiz }) liefert einen Fehlertext oder nichts. Ohne x ist die letzte Menge vorbelegt. */
export function salzDialog(z, x, sichern) {
  const am = datumsfeld({ value: x?.datum ?? heute(), max: heute() }), text = w => w == null ? '' : String(w).replace('.', ','), feld = (w, p) => el('input', { inputMode: 'decimal', autocomplete: 'off', value: text(w), placeholder: p }), kg = feld(x?.kg ?? z.salz?.at(-1)?.kg, 'zum Beispiel 25'), preis = feld(x?.preis, 'freiwillig'), notiz = el('input', { maxLength: 200, value: x?.notiz ?? '', placeholder: 'freiwillig' });
  dialog(x ? 'Nachfüllen ändern' : 'Salz nachgefüllt', [el('label', {}, 'Datum', am), el('div', { className: 'felder' }, el('label', {}, 'Menge in kg', kg), el('label', {}, 'Preis dafür in €', preis)), el('label', {}, 'Notiz', notiz)], 'Speichern', () => sichern({ datum: am.value, kg: kg.value, preis: preis.value, notiz: notiz.value }));
}

/** Warum der Vergleich bei gleichem Wetter nicht geht, und was hilft */
function wetterhindernis({ grund, seite }, zeiten) {
  const wo = zeiten[seite].map(datum).join(' bis ');
  return { ablesung: `Für ${wo} gibt es keine Ablesungen. Hast du ältere Stände, trage sie nach oder lies sie am PC als CSV ein.`,
    abstand: `Rund um ${wo} liegen die Ablesungen mehr als 70 Tage auseinander. Wie viel Gas davon in diesen Zeitraum fällt, lässt sich nicht sagen. Ein Stand nahe am Anfang und am Ende des Zeitraums hilft.`,
    temperatur: `Für ${wo} fehlen noch Temperaturen. Meterizer holt sie am PC, sobald er mit dem Internet verbunden ist.`,
    kurz: `Für ${wo} gibt es erst für weniger als 14 Tage Ablesungen. Das ist zu wenig für einen Vergleich.`,
    warm: `Vom Zeitraum ${wo} gibt es kaum Tage mit Heizwetter. Dann sagt das Wetter nichts über den Verbrauch.`, nichts: `Im Zeitraum ${wo} wurde kein Gas verbraucht.` }[grund];
}
/** Gas: derselbe Vergleich, als wäre es in beiden Zeiträumen gleich kalt gewesen */
function wetterblock(z, ...zeiten) {
  if (!z.temperaturen) return el('p', { className: 'klein leise', textContent: 'Tipp: Trägst du am PC unter „Konfiguration“, „Wetterdaten“ einen Ort ein, rechnet Meterizer das Wetter heraus.' });
  const x = R.wetterlage(K.verbrauchVon(z, 'bezug'), z.temperaturen, ...zeiten.map(([von, bis]) => [R.tagNr(von), R.tagNr(bis) + 1]), z.heizzeiten), w = !x.grund && x;
  return el('div', { className: 'vblock wetter' }, el('div', { className: 'vkopf' }, el('h3', { textContent: 'Bei gleichem Wetter' }), w && el('b', { textContent: wettertext(w) })), el('p', { className: 'klein leise', textContent: w ? `${wettersatz(w).split(' Bei gleichem')[0]}${w.sockel > 0 ? ' Gas, das auch ohne Heizen anfällt, zum Beispiel für Warmwasser, ist berücksichtigt.' : ''} Temperaturen: Open-Meteo.com` : wetterhindernis(x, zeiten) }));
}

/** Zwei frei wählbare Zeiträume vergleichen. a merkt sich nur, was von Hand gewählt wurde, sonst wandert die Vorbelegung mit. */
export function zeitvergleich(z, a) {
  const quellen = reihen(z).map(r => ({ name: r.name, liste: r.liste, einheit: z.einheit, richtung: r.richtung }));
  if (quellen.length === 1) quellen[0].name = quellen[0].richtung === 'einspeisung' ? 'Einspeisung' : 'Verbrauch';
  const enden = quellen.flatMap(q => q.liste.map(s => s.bis));
  if (!enden.length) return null;
  if (z.art === 'gas' && z.faktoren.length) quellen.push({ name: 'Energie', liste: R.inKwh(quellen[0].liste, z.faktoren), einheit: 'kWh', richtung: 'bezug' });
  for (const [richtung, name] of [['bezug', 'Kosten'], ['einspeisung', 'Vergütung']]) { const liste = K.inEuro(K.verbrauchVon(z, richtung), z, richtung); if (liste.length) quellen.push({ name, liste, einheit: '€', richtung }); }
  const ende = R.alsDatum(Math.max(...enden)), jahr = +heute().slice(0, 4), frisch = Math.max(...enden) - R.erster(jahr, 0), vorgabe = frisch < 7 ? 'letztes' : 'jahr', v = a.vergleich ??= {};
  const zeiten = () => { if (v.a) return [v.a, v.b ?? R.jahrFrueher(v.a)]; const [x, y] = R.zeitvorlage(v.art ?? vorgabe, ende, heute()); return [x, v.b ?? y]; };
  const oben = el('div'), unten = el('div'), felder = zeiten().map(t => t.map(d => datumsfeld({ value: d })));
  const wert = (q, w) => q.einheit === '€' ? euro(w) : `${menge(w)} ${q.einheit}`, spanneText = ([x, y]) => `${datum(x)} bis ${datum(y)}`;
  const block = (q, [za, zb]) => {
    const g = R.gegenueber(q.liste, za, zb), mass = t => g.gleichLang ? t.menge : t.proTag ?? 0, groesste = Math.max(mass(g.a), mass(g.b)) || 1, p = Math.round(g.prozent), farbe = q.richtung === 'einspeisung' ? 'einspeisung' : z.art;
    const balken = (t, zeit, klasse) => el('div', { className: 'vbalken' }, el('div', { className: 'klein leise', textContent: spanneText(zeit) }), el('div', { className: 'vspur' }, (() => { const b = el('i', { className: klasse }); b.style.width = `${Math.max(0, mass(t)) / groesste * 100}%`; b.style.setProperty('--f', `var(--${farbe})`); return b; })()),
      el('div', {}, t.tage ? [el('b', { textContent: wert(q, t.menge) }), el('span', { className: 'klein leise', textContent: ` ${q.einheit === '€' ? euro(t.proTag) : `${zahl(t.proTag, t.proTag < 10 ? 2 : 1)} ${q.einheit}`} pro Tag${t.tage < t.ganz ? `, Werte für ${t.tage} von ${t.ganz} Tagen` : ''}` })] : el('span', { className: 'leise', textContent: 'Keine Werte' })));
    return el('div', { className: 'vblock' }, el('div', { className: 'vkopf' }, el('h3', { textContent: q.name }), g.prozent !== undefined && el('b', { textContent: p ? `${zahl(Math.abs(p))} % ${p > 0 ? 'mehr' : 'weniger'}` : 'gleich viel' })), balken(g.a, za, 'eins'), balken(g.b, zb, 'zwei'));
  };
  const stellen = () => {
    const [za, zb] = zeiten(), art = v.a || v.b ? 'eigen' : v.art ?? vorgabe, heil = t => t.every(d => d && d >= '1990') && t[0] <= t[1];
    oben.replaceChildren(wahl('Vorbelegung', [['jahr', String(jahr)], ['letztes', String(jahr - 1)], ['zwoelf', '12 Monate'], ...art === 'eigen' ? [['eigen', 'Eigene']] : []], art, x => { if (x === 'eigen') return; for (const k of ['a', 'b', 'art']) delete v[k]; v.art = x; fuellen(); stellen(); }));
    if (!heil(za) || !heil(zb)) { unten.replaceChildren(el('p', { className: 'leise', textContent: 'Gib bei beiden Zeiträumen ein gültiges Datum für „von“ und „bis“ ein. „Von“ darf nicht nach „bis“ liegen.' })); return; }
    const alle = quellen.map(q => R.gegenueber(q.liste, za, zb));
    unten.replaceChildren(...[art === 'letztes' && !v.art && el('p', { className: 'klein leise', textContent: `Für ${jahr} gibt es noch zu wenige Werte, deshalb ist ${jahr - 1} vorbelegt.` }), ...quellen.map(q => block(q, [za, zb])),
      z.art === 'gas' && wetterblock(z, za, zb),
      alle.some(g => g.a.tage && g.b.tage && !g.gleichLang) && el('p', { className: 'klein leise', textContent: 'Die Zeiträume haben verschieden viele Tage mit Werten. Balken und Prozent vergleichen deshalb den Durchschnitt pro Tag.' }),
      alle.some(g => [g.a, g.b].some(t => t.tage && !t.genau)) && el('p', { className: 'klein leise', textContent: 'Wurde an den Grenzen nicht abgelesen, ist der Verbrauch zwischen den Ablesungen gleichmäßig verteilt.' })].filter(Boolean));
  };
  const fuellen = () => zeiten().forEach((t, i) => t.forEach((d, k) => { felder[i][k].value = d; }));
  felder.forEach((paar, i) => paar.forEach(f => { for (const e of ['input', 'change']) f.addEventListener(e, () => {
    const neu = paar.map(x => x.value), alt = zeiten()[i];
    if (neu.join() === alt.join()) return;
    v[i ? 'b' : 'a'] = neu;
    if (!i && !v.b && neu.every(Boolean)) R.jahrFrueher(neu).forEach((d, k) => { felder[1][k].value = d; });      // der zweite Zeitraum folgt, bis er selbst geändert wird
    stellen();
  }); }));
  stellen();
  const gruppe = (titel, paar) => el('div', { className: 'vzeit', role: 'group', ariaLabel: titel }, el('b', { className: 'klein', textContent: titel }), ...['von', 'bis'].map((n, k) => el('div', { className: 'vfeld' }, el('span', { className: 'klein leise', textContent: n }), paar[k])));
  return el('section', { className: 'karte zeitvergleich' }, el('div', { className: 'kopf' }, el('h2', { textContent: 'Zeiträume vergleichen' }), oben), el('div', { className: 'vzeiten' }, gruppe('Zeitraum 1', felder[0]), gruppe('Zeitraum 2', felder[1])), unten);
}

// ---------------------------------------------------------------- Kosten

const kachel = (titel, wert, dazu, klasse = '') => el('div', { className: 'kachel ' + klasse }, el('div', { className: 'klein leise', textContent: titel }), el('b', { textContent: wert }), dazu && el('div', { className: 'klein leise', textContent: dazu }));
const ergebnisname = a => `${a.prognose ? 'Voraussichtl. ' : ''}${a.ergebnis < 0 ? 'Nachzahlung' : 'Guthaben'}`;
const lueckig = a => a.fehlt > 31;

const jahresname = (z, j) => (z.abrechnung || '01-01') === '01-01' ? String(j) : `${j}/${String(j + 1).slice(2)}`;
/** Kurzer Name einer Abrechnung, bei einem Anbieterwechsel mit dem Anbieter */
export const periodenname = (z, x) => jahresname(z, x.jahr) + (x.teil ? ` ${x.anbieter || `ab ${datum(x.schluessel)}`}` : '');
/** Woraus sich eine Erstattung ergibt: gezählte Menge, Gebühr und Zeitraum */
function gezaehlt(e, einheit) {
  const n = e.filter(x => x.tage > 0), gleich = f => n.every(x => x[f] === n[0][f]), m = n.reduce((s, x) => s + x.menge, 0);
  if (!n.length) return '';
  if (n.some(x => x.preisFehlt)) return `Für ${menge(m)} ${einheit} fehlt noch die damals gültige Abwassergebühr`;
  return `${menge(m)} ${einheit}${n[0].satz && gleich('satz') ? ` mal ${zahl(n[0].satz, 4, 2)} €` : ''}${gleich('gezaehltVon') && gleich('gezaehltBis') ? `, gezählt vom ${datum(n[0].gezaehltVon)} bis ${datum(n[0].gezaehltBis)}` : ''}`;
}

/** Ein Abrechnungsjahr: Kosten, Prognose und Abschläge. tun() öffnet die Wahl des Beginns, am iPhone fehlt es. */
export function abrechnung(z, a, neu, tun, alle = []) {
  const liste = K.abrechnungen(z);
  if (!liste.length) return null;
  if (!liste.some(x => x.schluessel === a.abrechnung)) a.abrechnung = K.abrechnung(z, heute())?.schluessel ?? liste[0].schluessel;
  const r = K.abrechnung(z, heute(), a.abrechnung), e = K.dahinter(z, alle).map(u => K.erstattung(u, z, r.jahr)).filter(x => x?.gebuehr), zurueck = e.reduce((s, x) => s + (x.ein?.betrag ?? x.betrag), 0), da = e.length > 0 && e.every(x => x.ein?.betrag != null), mitErstattung = e.some(x => x.tage > 0 || x.ein?.betrag != null);
  return el('section', { className: 'karte' }, el('div', { className: 'kopf' }, el('h2', { textContent: 'Abrechnung' }), el('select', { ariaLabel: 'Abrechnung', onchange: e => { a.abrechnung = e.target.value; neu(); } }, liste.map(x => el('option', { value: x.schluessel, textContent: periodenname(z, x), selected: x.schluessel === a.abrechnung }))), tun && symbolknopf('stift', 'Beginn des Abrechnungsjahrs ändern', tun)),
    el('p', { className: 'klein leise', textContent: `${datum(r.von)} bis ${datum(r.bis)}${r.geteilt ? `. In diesem Abrechnungsjahr hat der Anbieter gewechselt, deshalb gibt es zwei Abrechnungen.` : ''}` }),
    el('div', { className: 'kacheln' }, r.bekanntBis && r.prognose > 0 && kachel(`Kosten bis ${datum(r.bekanntBis)}`, euro(r.bisher)), kachel(r.prognose ? r.geteilt ? 'Erwartete Kosten in dieser Zeit' : 'Erwartete Kosten im ganzen Jahr' : 'Kosten', euro(r.erwartet), `Verbrauch ${euro(r.arbeit)}, Grundpreis ${euro(r.grund)}`),
      r.termine > 0 && kachel('Abschläge und Zahlungen', euro(r.abschlaege), r.offen ? `davon ${euro(r.bezahlt)} bis heute fällig` : ''),
      r.termine > 0 && !lueckig(r) && kachel(ergebnisname(r), euro(Math.abs(r.ergebnis)), '', r.ergebnis < 0 ? 'minus' : 'plus'), r.verguetung !== null && kachel('Vergütung für Einspeisung', euro(r.verguetung), 'bisher, nicht eingerechnet'),
      mitErstattung && [kachel(da || e.every(x => x.fertig) ? 'Erstattung Abwasser' : 'Erstattung Abwasser bisher', euro(zurueck), da ? 'erhalten' : gezaehlt(e, z.einheit)), !lueckig(r) && !r.prognose && e.every(x => x.fertig || x.ein?.betrag != null) && kachel('Kosten nach Erstattung', euro(r.erwartet - zurueck))]),
    mitErstattung && el('p', { className: 'klein leise', textContent: 'Die Erstattung kommt direkt auf dein Konto. Auf Nachzahlung oder Guthaben der Wasserrechnung wirkt sie sich nicht aus.' }),
    r.vorschlag !== null && r.termine > 0 && Math.abs(r.ergebnis) >= 12 && el('p', { textContent: `Mit ${euro(r.vorschlag)} je noch offenem Abschlag ginge die Rechnung auf.` }),
    r.fehlt > 0 && el('p', { className: lueckig(r) ? 'warnung' : 'klein leise', textContent: `Für ${r.fehlt === 1 ? 'einen Tag' : `${r.fehlt} Tage`} fehlen Ablesungen oder Preise.${lueckig(r) ? ' Die Kosten sind deshalb zu niedrig, Nachzahlung oder Guthaben lassen sich noch nicht berechnen.' : ''}` }),
    r.prognose > 0 && r.grob && el('p', { className: 'klein leise', textContent: GROB }));
}

const einreichstand = r => r.ein?.erstattet ? el('span', { className: 'plus', textContent: `Erstattet am ${datum(r.ein.erstattet)}` }) : r.ein ? el('span', { className: 'offen-geld', textContent: `Eingereicht am ${datum(r.ein.am)}` }) : r.fertig || heute() > r.bis ? el('b', { className: 'fehler', textContent: 'Noch nicht eingereicht' }) : el('span', { className: 'leise', textContent: 'Jahr läuft noch' });
/** Für einen Zähler hinter einem anderen: wozu er gehört und beim Wasser die jährliche Erstattung. tun = { melden(r, zeile), loeschen(eintrag) }, am iPhone fehlt es. */
export function nachgelagert(z, haupt, tun) {
  const dazu = el('p', {}, 'Dieser Zähler sitzt hinter ', el('a', { href: `#zaehler/${haupt.id}`, textContent: haupt.name }), '. Sein Verbrauch ist dort schon enthalten und zählt in Summen und Kosten nicht noch einmal.');
  if (z.art !== 'wasser') return [el('section', { className: 'karte' }, el('h2', { textContent: 'Teil eines anderen Zählers' }), dazu)];
  const liste = K.erstattungen(z, haupt), gebuehr = haupt.tarife.some(t => t.richtung === 'bezug' && t.abwasser > 0);
  return [el('section', { className: 'karte' }, el('h2', { textContent: 'Erstattung der Abwassergebühr' }), dazu,
    !gebuehr && el('p', { className: 'warnung' }, 'Trage bei ', el('a', { href: `#zaehler/${haupt.id}`, textContent: haupt.name }), ' unter „Preise“ noch die Abwassergebühr ein, dann berechnet Meterizer die Erstattung.'),
    !liste.length ? el('p', { className: 'leise', textContent: 'Ab der zweiten Ablesung siehst du hier die Menge und die Erstattung je Jahr.' }) : el('table', {}, el('thead', {}, el('tr', {}, el('th', { textContent: 'Jahr' }), el('th', { className: 'zahl', textContent: `Menge in ${z.einheit}` }), el('th', { className: 'zahl', textContent: 'Berechnet' }), tun && el('th', { className: 'zahl', textContent: 'Erhalten' }), el('th', { textContent: 'Einreichung' }), tun && el('th', { ariaLabel: 'Ändern' }))),
      el('tbody', {}, liste.map(r => el('tr', {}, el('td', { textContent: jahresname(haupt, r.jahr) }), el('td', { className: 'zahl', textContent: r.tage ? menge(r.menge) : '' }), el('td', { className: 'zahl', textContent: r.gebuehr && r.tage && !r.preisFehlt ? euro(r.betrag) : '' }), tun && el('td', { className: 'zahl', textContent: r.ein?.betrag != null ? euro(r.ein.betrag) : '' }),
        el('td', {}, einreichstand(r), r.ein && el('div', { className: 'klein leise', textContent: [!tun && r.ein.betrag != null && `${euro(r.ein.betrag)} erhalten`, `Stand ${zahl(r.ein.stand, z.zaehlwerke[0].nachkomma)} ${z.einheit}`, r.ein.notiz].filter(Boolean).join(', ') })),
        tun && el('td', { className: 'tun' }, r.ein ? [symbolknopf('stift', 'Ändern', () => tun.melden(r)), symbolknopf('tonne', 'Löschen', () => tun.loeschen(r.ein), 'gefahr')] : knopf('Einreichung eintragen', () => tun.melden(r))))))),
    gebuehr && liste.some(r => r.preisFehlt) && el('p', { className: 'warnung' }, `Für ${liste.filter(r => r.preisFehlt).map(r => jahresname(haupt, r.jahr)).join(', ')} fehlt noch die Abwassergebühr. Trage bei `, el('a', { href: `#zaehler/${haupt.id}`, textContent: haupt.name }), ' den Preis ein, der damals galt.'),
    liste.some(r => r.gebuehr && !r.fertig) && el('p', { className: 'klein leise', textContent: `Für ${jahresname(haupt, liste.find(r => !r.fertig).jahr)} zählt das Wasser bis zur letzten Ablesung. Mit jeder weiteren wächst der Betrag.` }))];
}

const jeEinheit = t => t.je === 'kWh' ? `${zahl(t.preis * 100, 4, 2)} ct/kWh` : `${zahl(t.preis, 4, 2)} €/${t.je}`;
const JE = { tage: ['Tag', 'Tage'], wochen: ['Woche', 'Wochen'], monate: ['Monat', 'Monate'] };
const vertragstext = t => [t.garantie && `Preisgarantie bis ${datum(t.garantie)}`, t.ende && `Läuft bis ${datum(t.ende)}`, t.kuendigung > 0 && `Kündigungsfrist ${t.kuendigung} ${JE[t.kuendigung_je][+(t.kuendigung > 1)]}`].filter(Boolean);
/** Preise und Abschläge. tun = { tarif(t?), zahlung(x?), loeschen(tabelle, eintrag) }, am iPhone fehlt es. */
export function preise(z, tun) {
  const ein = z.zaehlwerke.some(w => w.richtung === 'einspeisung'), tat = (tabelle, oeffnen, x) => tun && el('td', { className: 'tun' }, symbolknopf('stift', 'Ändern', () => oeffnen(x)), symbolknopf('tonne', 'Löschen', () => tun.loeschen(tabelle, x), 'gefahr')), kopf = (...t) => el('thead', {}, el('tr', {}, t.map(([x, k]) => el('th', { textContent: x, className: k ?? '' })), tun && el('th', { ariaLabel: 'Ändern' })));
  const wasser = z.art === 'wasser', kwhFehlt = z.einheit !== 'kWh' && !z.faktoren.length && z.tarife.some(t => t.je === 'kWh');
  return [el('section', { className: 'karte' }, el('div', { className: 'kopf' }, el('h2', { textContent: 'Preise' }), tun && bildknopf('plus', 'Preis eintragen', () => tun.tarif())),
    kwhFehlt && el('p', { className: 'warnung', textContent: `Der Preis gilt je kWh. Trage noch ${z.umrechnung?.length ? 'den Brennwert' : 'Brennwert und Zustandszahl'} ein, dann kann Meterizer die Kosten berechnen.` }),
    !z.tarife.length ? el('p', { className: 'leise', textContent: tun ? `Mit ${wasser ? 'den Preisen für Frischwasser und Abwasser' : 'Arbeitspreis und Grundpreis'} von deiner Rechnung berechnet Meterizer die Kosten.` : z.fremd ? 'Dort sind noch keine Preise eingetragen.' : 'Preise trägst du am PC ein.' })
      : el('table', {}, kopf(['Gültig ab'], ...ein ? [['Für']] : [], ...z.tarife.some(t => t.anbieter) ? [['Anbieter']] : [], ...z.tarife.some(t => t.garantie || t.ende) ? [['Vertrag']] : [], [wasser ? 'Frischwasser' : 'Arbeitspreis', 'zahl'], ...wasser ? [['Abwasser', 'zahl']] : [], ['Grundpreis', 'zahl']), el('tbody', {}, [...z.tarife].reverse().map(t => el('tr', {}, el('td', { textContent: datum(t.ab) }), ein && el('td', { textContent: t.richtung === 'bezug' ? 'Bezug' : 'Einspeisung' }), z.tarife.some(x => x.anbieter) && el('td', { textContent: t.anbieter }), z.tarife.some(x => x.garantie || x.ende) && el('td', { className: 'klein' }, vertragstext(t).map(s => el('div', { textContent: s }))), el('td', { className: 'zahl', textContent: jeEinheit(t) }), wasser && el('td', { className: 'zahl', textContent: t.abwasser ? jeEinheit({ je: t.je, preis: t.abwasser }) : '' }), el('td', { className: 'zahl', textContent: t.grund ? `${euro(t.grund)} im ${t.grund_je === 'monat' ? 'Monat' : 'Jahr'}` : '' }), tat('tarif', tun?.tarif, t)))))),
  (tun || z.zahlungen.length > 0) && el('section', { className: 'karte' }, el('div', { className: 'kopf' }, el('h2', { textContent: 'Abschläge und Zahlungen' }), tun && bildknopf('plus', 'Zahlung eintragen', () => tun.zahlung())),
    !z.zahlungen.length ? el('p', { className: 'leise', textContent: 'Mit deinen Abschlägen zeigt Meterizer, ob eine Nachzahlung oder ein Guthaben zu erwarten ist.' })
      : el('table', {}, kopf(['Zeitraum'], ['Betrag', 'zahl'], ['Notiz']), el('tbody', {}, [...z.zahlungen].reverse().map(x => el('tr', {}, el('td', { textContent: x.art === 'einmalig' ? datum(x.ab) : `monatlich ab ${datum(x.ab)}${x.bis ? ` bis ${datum(x.bis)}` : ''}` }), el('td', { className: 'zahl', textContent: euro(x.betrag) }), el('td', { className: 'klein leise', textContent: x.notiz }), tat('zahlung', tun?.zahlung, x))))))].filter(Boolean);
}

/** Alle Zähler mit Preisen zusammen */
/** Hinweis, was für die Kosten eines Zählers noch fehlt, oder '' */
const fehltZuKosten = z => ({ stand: 'Die Preise sind eingetragen. Für die Kosten fehlt noch eine zweite Ablesung, erst daraus ergibt sich ein Verbrauch. Du kannst auch einen älteren Stand nachtragen.',
  datum: `Der Preis gilt erst ab ${datum(z.tarife.filter(t => t.richtung === 'bezug').map(t => t.ab).sort()[0] ?? '')}, seitdem ist noch kein Verbrauch bekannt. Galt er schon früher, ändere am PC „Gültig ab“. Sonst erscheinen die Kosten nach der nächsten Ablesung.`,
  faktor: `Der Preis gilt je kWh. Trage am PC beim Zähler noch ${z.umrechnung?.length ? 'den Brennwert' : 'Brennwert und Zustandszahl'} ein.` }[K.hindernis(z)] ?? '');

export function kostenseite(zaehler, a, neu) {
  const mit = K.selbststaendig(zaehler).map(z => ({ z, ist: K.inEuro(K.verbrauchVon(z, 'bezug'), z) })).filter(x => x.ist.length), setzen = w => { Object.assign(a, w); neu(); };
  const offenes = K.selbststaendig(zaehler).map(z => [z, fehltZuKosten(z)]).filter(x => x[1]), hinweise = offenes.length > 0 && el('section', { className: 'karte' }, el('h2', { textContent: mit.length ? 'Noch ohne Kosten' : 'Noch keine Kosten' }), offenes.map(([z, t]) => el('p', {}, el('span', { className: 'punkt', farbe: z.art }), el('a', { href: `#zaehler/${z.id}`, textContent: z.name }), `: ${t}`)));
  if (!mit.length && hinweise) return [hinweise];
  if (!mit.length) return [el('section', { className: 'karte' }, el('h2', { textContent: 'Noch keine Kosten' }), el('p', { textContent: 'Öffne am PC einen Zähler in der Übersicht und trage unter „Preise“ Arbeitspreis und Grundpreis ein. Danach siehst du hier die Kosten aller Zähler zusammen.' }))];
  a.art ??= 'monate';
  const quellen = mit.map(({ z, ist }) => { const p = a.prognose ? R.prognose(K.verbrauchVon(z, 'bezug'), 12, [], z.heizzeiten) : null; return { name: voll(z), farbe: z.art, ist, soll: p ? K.inEuro(p.liste, z) : [] }; }), bedienung = zeitwahl(quellen, a, setzen), liste = punkte(quellen, a), titel = `Kosten${a.art === 'jahre' ? ' pro Jahr' : a.jahr === 'alle' ? ' pro Monat' : ` ${a.jahr}`}`;
  const zeilen = mit.map(({ z }) => ({ z, r: K.abrechnung(z, heute()) })), offen = zaehler.flatMap(u => { const h = u.art === 'wasser' && zaehler.find(x => x.id === u.haupt_id); return h ? K.erstattungen(u, h).filter(r => r.gebuehr).map(r => ({ u, h, r })) : []; });
  return [el('section', { className: 'karte' }, el('div', { className: 'kopf' }, el('h2', { textContent: `${titel} in Euro` }), bedienung, prognoseknopf(a, setzen)), diagramm(liste, { einheit: '€', farbe: mit[0].z.art, titel, breite: breite(), linie: a.form === 'linie' }),
      a.form !== 'linie' && mit.length > 1 && el('p', { className: 'klein legende' }, mit.map(({ z }) => el('span', {}, el('span', { className: 'punkt', farbe: z.art }), voll(z)))), ...legende(liste, a, a.prognose), tabelle(liste.filter(x => x.tage + x.progTage), '€')),
    el('section', { className: 'karte' }, el('h2', { textContent: 'Laufende Abrechnungsjahre' }), el('table', {}, el('thead', {}, el('tr', {}, el('th', { textContent: 'Zähler' }), el('th', { className: 'zahl', textContent: 'Erwartete Kosten' }), el('th', { className: 'zahl', textContent: 'Abschläge' }), el('th', { textContent: 'Ergebnis' }))),
      el('tbody', {}, zeilen.map(({ z, r }) => el('tr', {}, el('td', {}, el('span', { className: 'punkt', farbe: z.art }), el('a', { href: `#zaehler/${z.id}`, textContent: z.name }), el('div', { className: 'klein leise', textContent: `${z.wo ? z.wo + ', ' : ''}${datum(r.von)} bis ${datum(r.bis)}` })), el('td', { className: 'zahl', textContent: euro(r.erwartet) }), el('td', { className: 'zahl', textContent: r.termine ? euro(r.abschlaege) : '' }),
        el('td', { className: !r.termine || lueckig(r) ? 'leise' : r.ergebnis < 0 ? 'minus' : 'plus', textContent: lueckig(r) ? 'Es fehlen Ablesungen oder Preise' : !r.termine ? 'Keine Abschläge eingetragen' : `${euro(Math.abs(r.ergebnis))} ${r.ergebnis < 0 ? 'Nachzahlung' : 'Guthaben'}` })))))),
    hinweise, offen.length > 0 && el('section', { className: 'karte' }, el('h2', { textContent: 'Erstattung der Abwassergebühr' }), el('p', { className: 'klein leise', textContent: 'Sie kommt direkt auf dein Konto und ist oben nicht abgezogen.' }), el('table', {}, el('thead', {}, el('tr', {}, el('th', { textContent: 'Zähler' }), el('th', { textContent: 'Jahr' }), el('th', { className: 'zahl', textContent: 'Betrag' }), el('th', { textContent: 'Stand der Dinge' }))),
      el('tbody', {}, offen.map(({ u, h, r }) => el('tr', {}, el('td', {}, el('span', { className: 'punkt', farbe: u.art }), el('a', { href: `#zaehler/${u.id}`, textContent: u.name })), el('td', { textContent: jahresname(h, r.jahr) }), el('td', { className: 'zahl', textContent: r.ein?.betrag == null && r.preisFehlt ? 'Gebühr fehlt' : euro(r.ein?.betrag ?? r.betrag) }), el('td', {}, einreichstand(r)))))))].filter(Boolean);
}

/** tun(zählwerk, stand) liefert Knöpfe für die Zeile. Ohne tun lässt sich hier nichts ändern. */
const ZEILEN = 40;
export const HERKUNFT = { pc: 'Manuell, PC', iphone: 'Manuell, iOS', ecotracker: 'EcoTracker', csv: 'CSV-Import', gast: 'Geteilt eingetragen' };
/** klapp = { zu, stellen(zu) }: Zugeklappt bleiben der letzte Stand und die Zahl der Einträge stehen. Die Seite wird dabei nicht neu aufgebaut. */
export function staendeliste(z, tun, klapp) {
  const geraet = Object.fromEntries(z.geraete.map(g => [g.id, g.nummer])), mehrere = z.zaehlwerke.length > 1, zeilen = z.zaehlwerke.flatMap(w => w.staende.map((s, i) => ({ s, w, vor: w.staende[i - 1] }))), notiz = s => [s.wartet && 'wartet auf den PC', s.notiz, z.geraete.length > 1 && geraet[s.geraet_id] && `Zähler ${geraet[s.geraet_id]}`].filter(Boolean).join(', '), notizen = zeilen.some(x => notiz(x.s));
  zeilen.sort((a, b) => a.s.datum < b.s.datum ? 1 : a.s.datum > b.s.datum ? -1 : b.s.geraet_id - a.s.geraet_id || a.w.id - b.w.id);
  if (!zeilen.length) return el('section', { className: 'karte' }, el('h2', { textContent: 'Zählerstände' }), el('p', { className: 'leise', textContent: 'Noch keine Ablesung.' }));
  const kurz = el('p', { className: 'leise kurzstand' }, z.zaehlwerke.filter(w => w.staende.length).map(w => { const s = w.staende.at(-1); return el('span', { textContent: `${mehrere ? w.name : 'Letzter Stand'}: ${zahl(s.wert, w.nachkomma)} ${z.einheit} am ${datum(s.datum)}` }); }), el('span', { textContent: zeilen.length === 1 ? '1 Eintrag' : `${zeilen.length} Einträge` }));
  const kopf = el('div', { className: 'kopf' }, el('h2', { textContent: 'Zählerstände' })), inhalt = el('div', {}, el('table', {},
    el('thead', {}, el('tr', {}, el('th', { textContent: 'Datum' }), mehrere && el('th', { textContent: 'Zählwerk' }), el('th', { className: 'zahl', textContent: `Stand in ${z.einheit}` }), el('th', { className: 'zahl', textContent: z.zaehlwerke.every(w => w.richtung === 'bezug') ? 'Verbrauch' : 'Menge' }), notizen && el('th', { textContent: 'Notiz' }), tun && el('th', { ariaLabel: 'Ändern' }))),
    el('tbody', {}, zeilen.map(({ s, w, vor }, i) => {
      const gleich = vor && vor.geraet_id === s.geraet_id, v = gleich && s.wert - vor.wert + (s.ueberlauf ? 10 ** w.vorkomma : 0);
      return el('tr', { hidden: i >= ZEILEN }, el('td', {}, datum(s.datum), el('div', { className: 'klein leise herkunft' }, symbol(s.quelle === 'ecotracker' ? 'strom' : s.quelle === 'csv' ? 'einlesen' : 'hand'), HERKUNFT[s.quelle ?? 'iphone'] ?? '')), mehrere && el('td', { textContent: w.name }), el('td', { className: 'zahl', textContent: zahl(s.wert, w.nachkomma) }), el('td', { className: 'zahl', textContent: gleich ? zahl(v, w.nachkomma) : '' }),
        notizen && el('td', { className: 'klein leise', textContent: notiz(s) }),
        tun && el('td', { className: 'tun' }, tun(w, s)));
    }))), zeilen.length > ZEILEN && knopf(`Alle ${zeilen.length} Stände zeigen`, e => { e.target.parentNode.querySelectorAll('tr[hidden]').forEach(t => { t.hidden = false; }); e.target.remove(); }));
  const stellen = zu => {
    const b = symbolknopf(zu ? 'zu' : 'auf', zu ? 'Zählerstände ausklappen' : 'Zählerstände einklappen', () => { klapp.stellen(!zu); stellen(!zu); kopf.lastChild.focus({ preventScroll: true }); }, 'klapp');
    b.ariaExpanded = String(!zu);
    kopf.querySelector('.klapp')?.remove();
    kopf.append(b);
    inhalt.hidden = zu;
    kurz.hidden = !zu;
  };
  stellen(!!klapp.zu);
  return el('section', { className: 'karte staende' }, kopf, kurz, inhalt);
}
