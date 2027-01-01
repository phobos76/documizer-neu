// Erinnerungen: wann sie anstehen, der Streifen in der Übersicht, die Liste und der Export in den Kalender. Für PC und iPhone.
import { el, zahl, datum, heute } from './grund.js';
import { tagNr, alsDatum, salzlage } from './rechnen.js';
import { enthaertet } from './kosten.js';
import { knopf, bildknopf } from './ansichten.js';
import { symbol, symbolknopf } from './symbole.js';

export const WIEDER = [[0, 'Einmalig'], [1, 'Jeden Monat'], [3, 'Jedes Vierteljahr'], [6, 'Jedes halbe Jahr'], [12, 'Jedes Jahr']];
/** „jedes Jahr“, mitten im Satz */
export const rhythmus = monate => WIEDER.find(w => w[0] === monate)[1].replace(/^./, c => c.toLowerCase());
/** Tage bis zur Erinnerung, nach dem Termin negativ */
export const tageBis = (f, jetzt) => tagNr(f.faellig) - tagNr(jetzt);
export const wann = n => n === 0 ? 'heute' : n === 1 ? 'morgen' : n > 1 ? `in ${n} Tagen` : n === -1 ? 'seit gestern überfällig' : `seit ${-n} Tagen überfällig`;
/** Was jetzt ansteht: überfällig oder innerhalb der gewünschten Tage vorher */
export const anstehend = (fristen = [], jetzt = heute(), ab = f => f.vorlauf) => fristen.filter(f => !f.fertig && tageBis(f, jetzt) <= ab(f)).sort((a, b) => a.faellig < b.faellig ? -1 : 1);

/** So viele Tage vorher steht jede Erinnerung in der Übersicht, auch wenn sie erst später erinnern soll */
export const VORSCHAU = 30;
export const demnaechst = (fristen, jetzt) => anstehend(fristen, jetzt, f => Math.max(VORSCHAU, f.vorlauf));

/** Der letzte Stand des Zählers, damit man ihn beim Melden gleich zur Hand hat */
const standText = z => z.zaehlwerke.map(w => { const s = w.staende.at(-1); return s && `${z.zaehlwerke.length > 1 ? `${w.name} ` : ''}${zahl(s.wert, w.nachkomma)} ${z.einheit} am ${datum(s.datum)}`; }).filter(Boolean).join(', ');
const dazu = (f, zaehler) => { const z = zaehler.find(z => z.id === f.zaehler_id), s = z && standText(z); return [z && el('div', { className: 'klein' }, el('a', { href: `#zaehler/${z.id}`, textContent: z.voll ?? z.name }), s ? `: ${s}` : ': noch kein Stand'), f.notiz && el('div', { className: 'klein leise', textContent: f.notiz }), /^https?:\/\//.test(f.link ?? '') && el('div', { className: 'klein' }, el('a', { href: f.link, target: '_blank', rel: 'noreferrer', textContent: `${new URL(f.link).hostname} öffnen` }))]; };
const lage = (f, jetzt) => { const n = tageBis(f, jetzt); return el('span', { className: n < 0 ? 'fehler' : n <= f.vorlauf ? 'offen-geld' : 'leise', textContent: `${datum(f.faellig)}, ${wann(n)}` }); };

/** Dazu die Erinnerungen, die Meterizer selbst berechnet: Salz nachfüllen, sobald es zweimal eingetragen ist. Wer es ein Vierteljahr lang nicht tut, hat die Anlage wohl nicht mehr. */
export const mitSalz = (fristen = [], zaehler, jetzt = heute()) => [...fristen, ...zaehler.filter(z => z.aktiv && z.salz?.length > 1).flatMap(z => {
  const { naechstes } = salzlage(z.salz, enthaertet(z, zaehler));
  return naechstes && tagNr(jetzt) - tagNr(naechstes) <= 90 ? [{ id: `salz-${z.id}`, salz: z.id, titel: 'Salz nachfüllen', zaehler_id: z.id, faellig: naechstes, monate: 0, vorlauf: 14, notiz: 'Geschätzt, der Termin passt sich an', fertig: 0, erledigt: [] }] : [];
})].sort((a, b) => a.faellig < b.faellig ? -1 : 1);
const abhakknopf = (f, tun) => f.salz ? knopf('Nachgefüllt …', () => tun(f)) : knopf('Erledigt', () => tun(f));

/** Karte in der Übersicht, nur wenn in nächster Zeit etwas fällig ist */
export function fristenstreifen(fristen, zaehler, erledigen) {
  const jetzt = heute(), l = demnaechst(fristen, jetzt);
  return l.length > 0 && el('section', { className: 'karte fristen' }, el('div', { className: 'kopf' }, symbol('fristen'), el('h2', { textContent: l.length === 1 ? 'Nächste Erinnerung' : 'Nächste Erinnerungen' })),
    l.map(f => el('div', { className: 'frist' }, el('div', {}, el('b', { textContent: f.titel }), el('div', { className: 'klein' }, lage(f, jetzt)), dazu(f, zaehler)), erledigen && abhakknopf(f, erledigen))));
}

/** Alle Erinnerungen. tun = { erledigen(f), aendern(f)?, loeschen(f)?, oeffnen(f)? }, am iPhone gibt es nur erledigen, bei einem älteren PC auch das nicht. */
export function fristenliste(fristen, zaehler, tun) {
  const jetzt = heute(), offen = fristen.filter(f => !f.fertig), fertig = fristen.filter(f => f.fertig), zeile = f => el('div', { className: 'frist' },
    el('div', {}, el('b', { textContent: f.titel }), el('div', { className: 'klein' }, f.fertig ? el('span', { className: 'leise', textContent: datum(f.faellig) }) : lage(f, jetzt), f.monate > 0 && el('span', { className: 'leise', textContent: `, ${rhythmus(f.monate)}` })), dazu(f, zaehler),
      f.erledigt[0] && el('div', { className: 'klein plus', textContent: `${datum(f.erledigt[0].faellig)} erledigt am ${datum(f.erledigt[0].am)}` })),
    el('div', { className: 'tun' }, !f.fertig && tun.erledigen && abhakknopf(f, tun.erledigen), tun.oeffnen && f.erledigt.length > 0 && symbolknopf('linksdrehen', 'Letztes Erledigt zurücknehmen', () => tun.oeffnen(f)), tun.aendern && !f.salz && symbolknopf('stift', 'Ändern', () => tun.aendern(f)), tun.loeschen && !f.salz && symbolknopf('tonne', 'Löschen', () => tun.loeschen(f), 'gefahr')));
  return [offen.length > 0 && el('section', { className: 'karte fristen' }, offen.map(zeile)), fertig.length > 0 && el('section', { className: 'karte fristen' }, el('h2', { textContent: 'Erledigt' }), fertig.map(zeile))].filter(Boolean);
}

/** Was regelmäßig zu tun ist, passend zu den vorhandenen Zählern. schluessel: Art und Zähler, daran erkennt Meterizer, was es schon gibt oder ausgeblendet ist. */
export function vorschlaege(fristen, zaehler, jetzt = heute(), aus = []) {
  const jahr = +jetzt.slice(0, 4), naechster = (...tage) => [0, 1].flatMap(n => tage.map(t => `${jahr + n}-${t}`)).filter(d => d >= jetzt).sort()[0], da = zaehler.filter(z => z.aktiv), letzter = (z, was) => z.heizzeiten?.map(h => h[was]).filter(Boolean).sort().at(-1)?.slice(5);
  const tag = t => t === '02-29' ? '02-28' : t, neu = (vorlage, titel, z, faellig, monate, vorlauf, notiz = '') => ({ vorlage, titel, zaehler_id: z?.id ?? null, faellig, monate, vorlauf, notiz, schluessel: `${vorlage}-${z?.id ?? ''}` });
  const monatlich = Array.from({ length: 12 }, (_, i) => `${String(i + 1).padStart(2, '0')}-01`);
  return [...da.flatMap(z => z.zaehlwerke.some(w => w.richtung === 'einspeisung') ? [neu('einspeisung', 'Einspeisung an den Netzbetreiber melden', z, naechster('12-31'), 12, 14)]
      : z.art === 'wasser' && z.haupt_id ? [neu('giesswasser', 'Gießwasser zur Erstattung einreichen', z, naechster('10-15'), 12, 14)]
      : z.art === 'gas' ? [z.einheit === 'm³' && neu('brennwerte', 'Neue Brennwerte einlesen', z, naechster('01-15', '04-15', '07-15', '10-15'), 3, 0, 'Datei herunterladen, dann beim Gaszähler „Brennwerte einlesen …“'),
        z.einheit === 'm³' && neu('zustandszahl', 'Zustandszahl mit der Gasrechnung vergleichen', z, naechster('02-15'), 12, 0),
        neu('heizung-an', 'Heizung eingeschaltet? Datum eintragen', z, naechster(tag(letzter(z, 'ab') ?? '10-01')), 12, 0), neu('heizung-aus', 'Heizung ausgeschaltet? Datum eintragen', z, naechster(tag(letzter(z, 'bis') ?? '05-01')), 12, 0)] : []),
    da.some(z => !z.tracker) && neu('ablesen', 'Zähler ablesen', null, naechster(...monatlich), 1, 0, 'Alle Zähler, die Meterizer nicht selbst abruft'),
    da.length > 0 && neu('preise', 'Preise und Abschläge prüfen', null, naechster('01-15'), 12, 7, 'Neue Preise mit „Gültig ab“ eintragen, alte bleiben stehen')]
    .filter(v => v && !aus.includes(v.schluessel) && !fristen.some(f => f.zaehler_id === v.zaehler_id && (f.vorlage === v.vorlage || f.titel === v.titel || !f.vorlage && ['einspeisung', 'giesswasser'].includes(v.vorlage))));
}

// ---------------------------------------------------------------- Kalender

const esc = t => String(t).replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
/** Zeilen dürfen höchstens 75 Byte lang sein */
function falten(zeile) {
  const b = new TextEncoder(), teile = [''];
  for (const c of zeile) { if (b.encode(teile.at(-1) + c).length > 73) teile.push(''); teile[teile.length - 1] += c; }
  return teile.join('\r\n ');
}
/** Alle offenen Erinnerungen als Kalenderdatei, mit Erinnerung zum Vorlauf und am Tag selbst um 9 Uhr */
export function kalenderdatei(fristen, zaehler, jetzt = new Date()) {
  const tag = d => d.replaceAll('-', ''), stempel = jetzt.toISOString().replace(/[-:]|\.\d+/g, '');
  const regel = f => {
    if (!f.monate) return [];
    const ende = f.tag > 28 ? Array.from({ length: f.tag - 27 }, (_, i) => 28 + i).join(',') + ';BYSETPOS=-1' : f.tag;      // der 31. gibt es nicht in jedem Monat
    return [f.monate === 12 ? `RRULE:FREQ=YEARLY;BYMONTH=${+f.faellig.slice(5, 7)};BYMONTHDAY=${ende}` : `RRULE:FREQ=MONTHLY;INTERVAL=${f.monate};BYMONTHDAY=${ende}`];
  };
  const alarm = (f, tage) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(f.titel)}`, `TRIGGER:${tage ? `-P${tage - 1}DT15H` : 'PT9H'}`, 'END:VALARM'];      // 15 Stunden vor Mitternacht ist 9 Uhr am Tag davor
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Meterizer//Fristen//DE', ...fristen.filter(f => !f.fertig).flatMap(f => {
    const z = zaehler.find(z => z.id === f.zaehler_id), text = [z && `Zähler: ${z.voll ?? z.name}`, f.notiz, f.link].filter(Boolean).join('\n');
    return ['BEGIN:VEVENT', `UID:frist-${f.id}@meterizer`, `DTSTAMP:${stempel}`, `DTSTART;VALUE=DATE:${tag(f.faellig)}`, `DTEND;VALUE=DATE:${tag(alsDatum(tagNr(f.faellig) + 1))}`, `SUMMARY:${esc(f.titel)}`, ...text ? [`DESCRIPTION:${esc(text)}`] : [], 'TRANSP:TRANSPARENT', ...regel(f), ...f.vorlauf ? alarm(f, f.vorlauf) : [], ...alarm(f, 0), 'END:VEVENT'];
  }), 'END:VCALENDAR', ''].map(falten).join('\r\n');
}
export const kalenderknopf = tun => bildknopf('kalender', 'In den Kalender', tun);
