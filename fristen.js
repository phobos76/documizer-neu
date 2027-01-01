// Fristen: wann sie anstehen, der Streifen in der Übersicht, die Liste und der Export in den Kalender. Für PC und iPhone.
import { el, zahl, datum, heute } from './grund.js';
import { tagNr, alsDatum } from './rechnen.js';
import { knopf, bildknopf } from './ansichten.js';
import { symbol, symbolknopf } from './symbole.js';

export const WIEDER = [[0, 'Einmalig'], [1, 'Jeden Monat'], [3, 'Jedes Vierteljahr'], [6, 'Jedes halbe Jahr'], [12, 'Jedes Jahr']];
/** Tage bis zur Frist, nach dem Termin negativ */
export const tageBis = (f, jetzt) => tagNr(f.faellig) - tagNr(jetzt);
export const wann = n => n === 0 ? 'heute' : n === 1 ? 'morgen' : n > 1 ? `in ${n} Tagen` : n === -1 ? 'seit gestern überfällig' : `seit ${-n} Tagen überfällig`;
/** Was jetzt ansteht: überfällig oder innerhalb der gewünschten Tage vorher */
export const anstehend = (fristen = [], jetzt = heute()) => fristen.filter(f => !f.fertig && tageBis(f, jetzt) <= f.vorlauf).sort((a, b) => a.faellig < b.faellig ? -1 : 1);

/** Der letzte Stand des Zählers, damit man ihn beim Melden gleich zur Hand hat */
const standText = z => z.zaehlwerke.map(w => { const s = w.staende.at(-1); return s && `${z.zaehlwerke.length > 1 ? `${w.name} ` : ''}${zahl(s.wert, w.nachkomma)} ${z.einheit} am ${datum(s.datum)}`; }).filter(Boolean).join(', ');
const dazu = (f, zaehler) => { const z = zaehler.find(z => z.id === f.zaehler_id), s = z && standText(z); return [z && el('div', { className: 'klein' }, el('a', { href: `#zaehler/${z.id}`, textContent: z.voll ?? z.name }), s ? `: ${s}` : ': noch kein Stand'), f.notiz && el('div', { className: 'klein leise', textContent: f.notiz })]; };
const lage = (f, jetzt) => { const n = tageBis(f, jetzt); return el('span', { className: n < 0 ? 'fehler' : n <= f.vorlauf ? 'offen-geld' : 'leise', textContent: `${datum(f.faellig)}, ${wann(n)}` }); };

/** Karte in der Übersicht, nur wenn etwas ansteht */
export function fristenstreifen(fristen, zaehler, erledigen) {
  const jetzt = heute(), l = anstehend(fristen, jetzt);
  return l.length > 0 && el('section', { className: 'karte fristen' }, el('div', { className: 'kopf' }, symbol('fristen'), el('h2', { textContent: l.length === 1 ? 'Eine Frist steht an' : `${l.length} Fristen stehen an` })),
    l.map(f => el('div', { className: 'frist' }, el('div', {}, el('b', { textContent: f.titel }), el('div', { className: 'klein' }, lage(f, jetzt)), dazu(f, zaehler)), erledigen && knopf('Erledigt', () => erledigen(f)))));
}

/** Alle Fristen. tun = { erledigen(f), aendern(f)?, loeschen(f)?, oeffnen(f)? }, am iPhone gibt es nur erledigen, bei einem älteren PC auch das nicht. */
export function fristenliste(fristen, zaehler, tun) {
  const jetzt = heute(), offen = fristen.filter(f => !f.fertig), fertig = fristen.filter(f => f.fertig), zeile = f => el('div', { className: 'frist' },
    el('div', {}, el('b', { textContent: f.titel }), el('div', { className: 'klein' }, f.fertig ? el('span', { className: 'leise', textContent: datum(f.faellig) }) : lage(f, jetzt), f.monate > 0 && el('span', { className: 'leise', textContent: `, ${WIEDER.find(w => w[0] === f.monate)[1].toLowerCase()}` })), dazu(f, zaehler),
      f.erledigt[0] && el('div', { className: 'klein plus', textContent: `${datum(f.erledigt[0].faellig)} erledigt am ${datum(f.erledigt[0].am)}` })),
    el('div', { className: 'tun' }, !f.fertig && tun.erledigen && knopf('Erledigt', () => tun.erledigen(f)), tun.oeffnen && f.erledigt.length > 0 && symbolknopf('linksdrehen', 'Letztes Erledigt zurücknehmen', () => tun.oeffnen(f)), tun.aendern && symbolknopf('stift', 'Ändern', () => tun.aendern(f)), tun.loeschen && symbolknopf('tonne', 'Löschen', () => tun.loeschen(f), 'gefahr')));
  return [offen.length > 0 && el('section', { className: 'karte fristen' }, offen.map(zeile)), fertig.length > 0 && el('section', { className: 'karte fristen' }, el('h2', { textContent: 'Erledigt' }), fertig.map(zeile))].filter(Boolean);
}

/** Typische Fristen zu den vorhandenen Zählern, für die es noch keine gibt */
export function vorschlaege(fristen, zaehler, jetzt = heute()) {
  const naechster = (mt) => { const d = `${jetzt.slice(0, 4)}-${mt}`; return d >= jetzt ? d : `${+jetzt.slice(0, 4) + 1}-${mt}`; }, frei = z => z.aktiv && !fristen.some(f => f.zaehler_id === z.id);
  return zaehler.filter(frei).flatMap(z => z.zaehlwerke.some(w => w.richtung === 'einspeisung') ? [{ titel: 'Einspeisung an den Netzbetreiber melden', zaehler_id: z.id, faellig: naechster('12-31'), monate: 12, vorlauf: 14, notiz: '' }]
    : z.art === 'wasser' && z.haupt_id ? [{ titel: 'Gießwasser zur Erstattung einreichen', zaehler_id: z.id, faellig: naechster('10-15'), monate: 12, vorlauf: 14, notiz: '' }] : []);
}

// ---------------------------------------------------------------- Kalender

const esc = t => String(t).replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
/** Zeilen dürfen höchstens 75 Byte lang sein */
function falten(zeile) {
  const b = new TextEncoder(), teile = [''];
  for (const c of zeile) { if (b.encode(teile.at(-1) + c).length > 73) teile.push(''); teile[teile.length - 1] += c; }
  return teile.join('\r\n ');
}
/** Alle offenen Fristen als Kalenderdatei, mit Erinnerung zum Vorlauf und am Tag selbst um 9 Uhr */
export function kalenderdatei(fristen, zaehler, jetzt = new Date()) {
  const tag = d => d.replaceAll('-', ''), stempel = jetzt.toISOString().replace(/[-:]|\.\d+/g, '');
  const regel = f => {
    if (!f.monate) return [];
    const ende = f.tag > 28 ? Array.from({ length: f.tag - 27 }, (_, i) => 28 + i).join(',') + ';BYSETPOS=-1' : f.tag;      // der 31. gibt es nicht in jedem Monat
    return [f.monate === 12 ? `RRULE:FREQ=YEARLY;BYMONTH=${+f.faellig.slice(5, 7)};BYMONTHDAY=${ende}` : `RRULE:FREQ=MONTHLY;INTERVAL=${f.monate};BYMONTHDAY=${ende}`];
  };
  const alarm = (f, tage) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(f.titel)}`, `TRIGGER:${tage ? `-P${tage - 1}DT15H` : 'PT9H'}`, 'END:VALARM'];      // 15 Stunden vor Mitternacht ist 9 Uhr am Tag davor
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Meterizer//Fristen//DE', ...fristen.filter(f => !f.fertig).flatMap(f => {
    const z = zaehler.find(z => z.id === f.zaehler_id), text = [z && `Zähler: ${z.voll ?? z.name}`, f.notiz].filter(Boolean).join('\n');
    return ['BEGIN:VEVENT', `UID:frist-${f.id}@meterizer`, `DTSTAMP:${stempel}`, `DTSTART;VALUE=DATE:${tag(f.faellig)}`, `DTEND;VALUE=DATE:${tag(alsDatum(tagNr(f.faellig) + 1))}`, `SUMMARY:${esc(f.titel)}`, ...text ? [`DESCRIPTION:${esc(text)}`] : [], 'TRANSP:TRANSPARENT', ...regel(f), ...f.vorlauf ? alarm(f, f.vorlauf) : [], ...alarm(f, 0), 'END:VEVENT'];
  }), 'END:VCALENDAR', ''].map(falten).join('\r\n');
}
export const kalenderknopf = tun => bildknopf('kalender', 'In den Kalender', tun);
