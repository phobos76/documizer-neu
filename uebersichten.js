// Drei Übersichten zur Auswahl: Karten, Zählwerk und Haus. Für PC und iPhone.
import { el, zahl, menge, datum, heute, MONATE } from './grund.js';
import * as R from './rechnen.js';
import { verbrauchVon } from './kosten.js';
import { stufen } from './diagramm.js';
import { symbol, symbolknopf, PFADE } from './symbole.js';

export const UEBERSICHTEN = { farbkarten: 'Karten', zaehlwerk: 'Zählwerk', haus: 'Haus' };
const ARTNAME = { gas: 'Gas', wasser: 'Wasser', strom: 'Strom', sonstige: 'Sonstiges' };
const esc = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), ld = (hell, dunkel) => `light-dark(${hell},${dunkel})`;
const TEXT = ld('#1a2026', '#eaf0f3'), LEISE = ld('#5a6570', '#9caab4'), KARTE = ld('#fff', '#1b2126');
/** Fertiges SVG als Element. Namen von Zählern müssen vorher durch esc. */
function bild(quelle) { const h = document.createElement('div'); h.innerHTML = quelle; return h.firstElementChild; }
const vorTagen = d => { const n = R.tagNr(heute()) - R.tagNr(d); return n === 0 ? 'heute' : n === 1 ? 'gestern' : `vor ${n} Tagen`; };
const tagwert = w => zahl(w, w < 10 ? 2 : 1);

/** Zeitraum, über den die Übersicht mittelt, in Tagen. 0 steht für alles. */
export const ZEITRAEUME = [['7', '7 Tage'], ['30', '30 Tage'], ['365', '12 Monate'], ['0', 'Gesamtzeitraum']];
const dauer = a => a.wunsch === 365 && !a.kurz ? '12 Monate' : `${a.tage} Tage`;

/** „12 % weniger als im Vorjahr“, leer ohne Vergleichswerte */
function vergleichstext(a) {
  const g = a.gegen, p = g && Math.round((a.proTag / g.proTag - 1) * 100), womit = g && (g.art === 'vorjahr' ? 'im Vorjahr' : `in den ${a.tage} Tagen davor`);
  return !g ? '' : p ? `${zahl(Math.abs(p))} % ${p > 0 ? 'mehr' : 'weniger'} als ${womit}` : `so viel wie ${womit}`;
}
/** Alles, was die Karten über einen Zähler wissen müssen */
function lage(z, tage) {
  const bezug = verbrauchVon(z, 'bezug'), ein = verbrauchVon(z, 'einspeisung'), nurEin = !z.zaehlwerke.some(w => w.richtung === 'bezug'), liste = nurEin ? ein : bezug, a = R.durchschnitt(liste, tage);
  const staende = z.zaehlwerke.map(w => ({ w, s: w.staende.at(-1) })).filter(x => x.s), letzter = staende.map(x => x.s.datum).sort().at(-1), e = nurEin ? {} : R.durchschnitt(ein, tage);
  const bis = [a.bis, e.bis].filter(Boolean).sort().at(-1), ende = bis && R.alsDatum(R.tagNr(bis) - 1);
  a.gestern = R.gestern(liste, heute()); e.gestern = nurEin ? undefined : R.gestern(ein, heute());
  return { z, a, e, nurEin, staende, letzter, da: a.proTag !== undefined, m: ende ? R.letzteMonate(liste, ende) : [], x: !nurEin && ein.length ? R.letzteMonate(ein, ende) : null,
    vergleich: vergleichstext(a), wetter: z.art === 'gas' && a.gegen ? R.beiGleichemWetter(bezug, z.temperaturen, [R.tagNr(a.von), R.tagNr(a.bis)], [R.tagNr(a.gegen.von), R.tagNr(a.gegen.bis)], z.heizzeiten) : null,
    gestern: [a.gestern !== undefined && `Gestern ${tagwert(a.gestern)} ${z.einheit}`, e.gestern !== undefined && `eingespeist ${tagwert(e.gestern)} ${z.einheit}`].filter(Boolean).join(', ') };
}
/** Auf welche Tage sich ein Wert pro Tag bezieht. Liegt die letzte Ablesung zurück, steht ihr Datum dabei. */
function spanne(a, ohne = false) {
  const alt = R.tagNr(heute()) - R.tagNr(a.bis) > 1;
  if (!a.wunsch) return alt ? `Ø ${datum(a.von)} bis ${datum(a.bis)}` : `Ø seit ${datum(a.von)}`;
  return (alt ? `Ø ${a.tage === 1 ? '1 Tag' : dauer(a)} bis ${datum(a.bis)}` : a.tage === 1 ? 'Ø letzter Tag' : `Ø letzte ${dauer(a)}`) + (a.grob && !ohne ? ', geschätzt' : '');
}
const spannentipp = l => `Vom ${datum(l.a.von)} bis ${datum(l.a.bis)}${l.a.grob ? '. Zwischen den Ablesungen liegt viel Zeit, der Verbrauch ist gleichmäßig verteilt.' : ''}`;
/** „Bei gleichem Wetter 3 % weniger“ und die Erklärung dazu */
export const wettertext = w => { const p = Math.round(w.prozent); return p ? `${zahl(Math.abs(p))} % ${p > 0 ? 'mehr' : 'weniger'}` : 'gleich viel'; };
export const wettersatz = w => { const [a, b] = w.proTag, p = Math.round((a / b - 1) * 100); return `Nach den Gradtagen war es ${p ? `${zahl(Math.abs(p))} % ${p > 0 ? 'kälter' : 'milder'}` : 'gleich kalt'} (${zahl(a, 1)} statt ${zahl(b, 1)} pro Tag).${w.heiztage ? ` Die Heizung war ${w.heiztage[0]} statt ${w.heiztage[1]} Tage an.` : ''}${w.tage.some((n, i) => n < w.ganz[i]) ? ` Gezählt sind nur Tage mit Ablesungen und Temperaturen, ${w.tage.map((n, i) => `${zahl(n)} von ${zahl(w.ganz[i])}`).join(' und ')}.` : ''} Bei gleichem Wetter: ${wettertext(w)}.`; };
const wetterfeld = (l, art) => l.wetter && el(art === 'chip' ? 'span' : 'div', { className: art }, el('span', { className: 'erklaert', 'data-tipp': wettersatz(l.wetter), textContent: `Bei gleichem Wetter ${wettertext(l.wetter)}` }));
/** Was „mehr als im Vorjahr“ genau heißt: beide Zeiträume und beide Werte */
const vergleichstipp = (l, a = l.a) => { const g = a.gegen, zeile = x => `${datum(x.von)} bis ${datum(x.bis)}: ${tagwert(x.proTag)} ${l.z.einheit}`;
  return `Verglichen wird ${l.nurEin || a === l.e ? 'die Einspeisung' : 'der Verbrauch'} pro Tag im Durchschnitt.\n${zeile(a)}\n${zeile(g)}${g.art === 'vorjahr' ? '' : '\nFür dieselben Tage im Vorjahr fehlen Ablesungen, deshalb zählt der Zeitraum davor.'}${l.wetter && a === l.a ? '\n' + wettersatz(l.wetter) : ''}`; };
/** Der Vergleich mit Erklärung: am PC beim Zeigen, am iPhone beim Antippen */
const vergleichsfeld = (l, art = 'klein leise') => l.vergleich && el(art === 'chip' ? 'span' : 'div', { className: art }, el('span', { className: 'erklaert', 'data-tipp': vergleichstipp(l), textContent: l.vergleich }));
const summe = m => m.reduce((s, x) => s + x.menge, 0);
const farbe = l => l.nurEin ? 'einspeisung' : l.z.art;

// ---------------------------------------------------------------- Kleine Diagramme

const saeule = (x, y, b, h, ab) => { const r = Math.min(4, h); return ab ? `M${x} ${y}v${h - r}q0 ${r} ${r} ${r}h${b - 2 * r}q${r} 0 ${r} ${-r}v${r - h}z` : `M${x} ${y + h}v${r - h}q0 ${-r} ${r} ${-r}h${b - 2 * r}q${r} 0 ${r} ${r}v${h - r}z`; };
const monatstext = (l, i) => { const m = l.m[i], x = l.x?.[i], e = l.z.einheit; return `${MONATE[m.monat]} ${m.jahr}: ${m.tage ? `${menge(m.menge)} ${e}` : 'keine Ablesung'}${x?.tage ? `, Einspeisung ${menge(x.menge)} ${e}` : ''}${m.tage && m.tage < m.ganz ? `, erst ${m.tage} von ${m.ganz} Tagen` : ''}`; };

/** Zwölf Monate, Einspeisung nach unten. Blass, solange Tage fehlen. */
function saeulen(l, W, H) {
  const f = W / 12, b = Math.min(28, f - 6), mx = Math.max(...l.m.map(m => m.menge)), ges = mx + (l.x ? Math.max(...l.x.map(m => m.menge)) : 0) || 1, h = H - 20 - (l.x ? 2 : 0), nul = mx / ges * h;
  return `<svg class="monate" width="100%" viewBox="0 0 ${W} ${H}" role="img" aria-label="Die letzten zwölf Monate">${l.m.map((m, i) => {
    const x = f * i + (f - b) / 2, a = m.menge / ges * h, n = l.x?.[i], blass = p => p.tage < p.ganz ? ' opacity=".45"' : '';
    return `<g data-tipp="${esc(monatstext(l, i))}"><rect x="${f * i}" width="${f}" height="${H}" fill="transparent"/>${a > 0 ? `<path fill="var(--${farbe(l)})"${blass(m)} d="${saeule(x, nul - a, b, a)}"/>` : ''}${n?.menge > 0 ? `<path fill="var(--einspeisung)"${blass(n)} d="${saeule(x, nul + 2, b, n.menge / ges * h, true)}"/>` : ''}<text class="ax" text-anchor="middle" x="${x + b / 2}" y="${H - 3}">${MONATE[m.monat][0]}</text></g>`;
  }).join('')}</svg>`;
}

/** Verlauf der vollständig bekannten Monate */
function linien(l, W, H) {
  const u = 18, voll = s => s.map((m, i) => ({ ...m, i })).filter(m => m.tage === m.ganz), alle = [...voll(l.m), ...l.x ? voll(l.x) : []], mx = Math.max(...alle.map(m => m.menge), 0) || 1, px = i => 8 + (W - 16) * i / 11, py = w => 6 + (H - u - 8) * (1 - w / mx);
  const zug = (reihe, f) => {
    const p = voll(reihe), teile = [];
    for (const m of p) { const t = teile.at(-1); t && t.at(-1).i === m.i - 1 ? t.push(m) : teile.push([m]); }
    const e = p.at(-1);
    return teile.filter(t => t.length > 1).map(t => { const d = t.map((m, n) => { const x = px(m.i), y = py(m.menge); if (!n) return `M${x} ${y}`; const c = (x - px(m.i - 1)) / 2.4, v = t[n - 1]; return `C${px(v.i) + c} ${py(v.menge)} ${x - c} ${y} ${x} ${y}`; }).join(''); return `<path d="${d}L${px(t.at(-1).i)} ${H - u}L${px(t[0].i)} ${H - u}Z" fill="var(--${f})" opacity=".14"/><path d="${d}" fill="none" stroke="var(--${f})" stroke-width="2.500"/>`; }).join('') + (e ? `<circle cx="${px(e.i)}" cy="${py(e.menge)}" r="5" fill="var(--${f})" stroke="var(--karte)" stroke-width="2"/>` : '');
  };
  return `<svg class="monate" width="100%" viewBox="0 0 ${W} ${H}" role="img" aria-label="Verlauf der letzten zwölf Monate"><path d="M0 ${H - u}H${W}" stroke="var(--gitter)"/>${zug(l.m, farbe(l))}${l.x ? zug(l.x, 'einspeisung') : ''}${l.m.map((m, i) => `<g data-tipp="${esc(monatstext(l, i))}"><rect x="${px(i) - W / 24}" width="${W / 12}" height="${H}" fill="transparent"/><text class="ax" text-anchor="middle" x="${px(i)}" y="${H - 3}">${MONATE[m.monat][0]}</text></g>`).join('')}</svg>`;
}

const legende = (l, vor) => l.x ? el('div', { className: 'klein legende' }, el('span', { className: 'leg', farbe: l.z.art, textContent: `Bezug ${zahl(summe(l.m))}` }), el('span', { className: 'leg', farbe: 'einspeisung', textContent: `Einspeisung ${zahl(summe(l.x))} ${l.z.einheit}` }))
  : el('div', { className: 'klein', textContent: `${vor} ${menge(summe(l.m))} ${l.z.einheit}` });
const fusszeile = l => el('div', { className: 'klein leise letzte' }, symbol('uhr'), l.letzter ? `Zuletzt abgelesen ${vorTagen(l.letzter)}` : 'Noch keine Ablesung');
const ort = ({ z, haupt }) => [ARTNAME[z.art] !== z.name && ARTNAME[z.art], z.ort, haupt && `in ${haupt.name} enthalten`, !z.aktiv && 'stillgelegt'].filter(Boolean).join(' · ');
const kopf = (l, klasse = '') => el('div', { className: 'zkopf ' + klasse }, el('span', { className: `kreis ${l.z.art}` }, symbol(l.z.art)), el('div', {}, el('h2', { textContent: l.z.name }), el('div', { className: 'klein leise', textContent: ort(l) })));
const fehlt = l => l.letzter ? 'Ab der zweiten Ablesung siehst du hier den Verbrauch.' : 'Trage den ersten Stand unter „Ablesen“ ein.';
/** Karte eines Zählers. Am iPhone lässt sie sich auf eine Zeile mit dem Wichtigsten einklappen. */
function verweis(l, klasse, ...teile) {
  const still = l.z.aktiv ? '' : ' still', href = `#zaehler/${l.z.id}`, k = l.klappen;
  if (!k) return el('a', { className: `karte ${klasse}${still}`, href }, ...teile);
  const zu = k.zu.includes(l.z.id), b = symbolknopf(zu ? 'zu' : 'auf', `${l.z.name} ${zu ? 'ausklappen' : 'einklappen'}`, () => k.stellen(l.z.id, !zu), 'klappe');
  b.ariaExpanded = String(!zu);
  return el('div', { className: 'klappbar' + (zu ? ' eingeklappt' : '') }, el('a', { className: `karte ${zu ? 'kurzkarte' : klasse}${still}`, href }, ...zu ? [el('span', { className: `kreis ${l.z.art}` }, symbol(l.z.art)), el('div', {}, el('b', { textContent: l.z.name }),
    el('div', { className: 'klein leise', textContent: !l.da ? fehlt(l) : spanne(l.a) }), vergleichsfeld(l)), l.da && el('div', { className: 'kurzwert' }, tagwert(l.a.proTag), el('small', { textContent: `${l.z.einheit} pro Tag` }))] : teile), b);
}
/** So viele Spalten, wie gut lesbar nebeneinander passen. Liefert das Gitter und die Breite einer Karte. */
function gitter(anzahl, platz, kleinste = 300) {
  const n = Math.max(1, Math.min(anzahl, Math.floor((platz + 18) / (kleinste + 18)))), g = el('div', { className: 'gitter' });
  g.style.gridTemplateColumns = `repeat(${n},minmax(0,640px))`;
  return [g, Math.min(640, (platz - 18 * (n - 1)) / n)];
}

// ---------------------------------------------------------------- 1 Karten

function farbkarten(liste, platz, n) {
  const [g, b] = gitter(n, platz), W = b - 42;
  g.append(...liste.map(l => verweis(l, 'farbkarte', el('div', { className: `oben ${l.z.art}` }, symbol(l.z.art), kopf(l), l.da ? [el('div', { className: 'gross' }, tagwert(l.a.proTag), el('small', { textContent: ` ${l.z.einheit} pro Tag` })), el('div', { className: 'klein', 'data-tipp': spannentipp(l), textContent: spanne(l.a) }), el('div', { className: 'chips' }, vergleichsfeld(l, 'chip'), wetterfeld(l, 'chip'), l.gestern && el('span', { className: 'chip', textContent: l.gestern }), l.nurEin && el('span', { className: 'chip', textContent: 'Einspeisung' }))]
    : el('p', { textContent: fehlt(l) })), el('div', { className: 'unten12' }, l.da && [el('b', { className: 'klein', textContent: 'Letzte 12 Monate' }), legende(l, l.nurEin ? 'Einspeisung' : 'Verbrauch'), bild(saeulen(l, W, Math.max(130, Math.min(250, W * .45))))], fusszeile(l)))));
  return g;
}

// ---------------------------------------------------------------- 2 Zählwerk

function uhr(l) {
  const tage = l.m.filter(m => m.tage > 4).map(m => m.menge / m.tage), st = stufen(Math.max(l.a.proTag, l.a.gegen?.proTag ?? 0, ...tage)), max = st.at(-1), R0 = 104, X = 150, Y = 132;
  const winkel = w => -210 + 240 * Math.min(1, Math.max(0, w / max)), pt = (w, r) => { const a = winkel(w) * Math.PI / 180; return [X + r * Math.cos(a), Y + r * Math.sin(a)].map(n => +n.toFixed(2)); };
  const bogen = (b, f) => `<path d="M${pt(0, R0)}A${R0} ${R0} 0 ${winkel(b) + 210 > 180 ? 1 : 0} 1 ${pt(b, R0)}" fill="none" stroke="${f}" stroke-width="13" stroke-linecap="round"/>`, a = (winkel(l.a.proTag) + 90) * Math.PI / 180, q = [Math.cos(a) * 5, Math.sin(a) * 5];
  let t = '';
  for (let i = 0; i <= (st.length - 1) * 2; i++) {
    const w = max * i / (st.length - 1) / 2, c = pt(w, 65);
    t += `<path d="M${pt(w, 90)}L${pt(w, i % 2 ? 84 : 79)}" stroke="${ld('#7d8993', '#8695a0')}" stroke-width="${i % 2 ? 1.2 : 2}"/>${i % 2 ? '' : `<text class="ax" text-anchor="middle" x="${c[0]}" y="${c[1] + 4}">${zahl(w, 3, 0)}</text>`}`;
  }
  return `<svg class="uhr" viewBox="20 18 260 206" role="img" aria-label="${esc(`${tagwert(l.a.proTag)} ${l.z.einheit} pro Tag, Skala bis ${zahl(max, 3, 0)}`)}">${bogen(max, `color-mix(in srgb,var(--${farbe(l)}) 20%,var(--karte))`)}${l.a.proTag > 0 ? bogen(l.a.proTag, `var(--${farbe(l)})`) : ''}${t}${l.a.gegen ? `<path d="M${pt(l.a.gegen.proTag, 97)}L${pt(l.a.gegen.proTag, 113)}" stroke="${TEXT}" stroke-width="3"/>` : ''}
<path d="M${X + q[0]} ${Y + q[1]}L${pt(l.a.proTag, 82)}L${X - q[0]} ${Y - q[1]}Z" fill="${TEXT}"/><circle cx="${X}" cy="${Y}" r="9" fill="${TEXT}"/><circle cx="${X}" cy="${Y}" r="3" fill="${KARTE}"/>
<text x="${X}" y="181" text-anchor="middle" font-size="31" font-weight="700" fill="${TEXT}">${tagwert(l.a.proTag)}</text><text x="${X}" y="200" text-anchor="middle" font-size="14" fill="${LEISE}">${esc(l.z.einheit)} pro Tag</text><text x="${X}" y="219" text-anchor="middle" font-size="13" fill="${LEISE}">${spanne(l.a)}</text></svg>`;
}
function rolle({ w, s }, l) {
  const [vor, nach] = s.wert.toFixed(w.nachkomma).split('.'), name = (l.z.zaehlwerke.length > 1 ? `${w.name}, ` : '') + `Stand in ${l.z.einheit}`;
  return el('div', { className: 'werkstand' }, el('span', { className: 'klein leise', textContent: name }), el('div', { className: 'rolle', role: 'img', ariaLabel: zahl(s.wert, w.nachkomma) }, [...vor.padStart(w.vorkomma, '0')].map(c => el('b', { textContent: c })), nach && [el('i', { textContent: ',' }), [...nach].map(c => el('b', { className: 'rot', textContent: c }))].flat()));
}
function zaehlwerk(liste, platz, n) {
  const [g, b] = gitter(n, platz), W = b - 42;
  g.append(...liste.map(l => { const k = verweis(l, 'werkkarte', kopf(l), l.da ? [bild(uhr(l)), l.vergleich && el('div', { className: 'klein mitte' }, el('span', { className: 'erklaert', 'data-tipp': vergleichstipp(l), textContent: l.vergleich }), el('span', { className: 'leise', textContent: ' (Strich am Bogen)' })), wetterfeld(l, 'klein mitte'), l.gestern && el('div', { className: 'klein mitte', textContent: l.gestern })] : el('p', { className: 'leise', textContent: fehlt(l) }),
    l.staende.length > 0 && el('div', { className: 'werke' }, l.staende.map(x => rolle(x, l))), el('div', { className: 'unten12' }, l.da && [legende(l, l.nurEin ? '12 Monate Einspeisung:' : '12 Monate:'), bild(saeulen(l, W, Math.max(96, Math.min(190, W * .3))))], fusszeile(l))); (k.querySelector?.('.werkkarte') ?? k).style.setProperty('--f', `var(--${farbe(l)})`); return k; }));
  return g;
}

// ---------------------------------------------------------------- 3 Haus

const kurz = t => t.length > 20 ? t.slice(0, 19) + '…' : t;
/** Was im Kasten einer Leitung steht. Mehrere Zähler einer Art werden zusammengezählt. */
function leitung(liste, art, richtung, unter = false) {
  const ein = richtung === 'einspeisung', mit = liste.filter(l => l.z.aktiv && !l.haupt?.aktiv === !unter && l.z.art === art && l.z.zaehlwerke.some(w => w.richtung === richtung));
  if (!mit.length) return null;
  const von = l => ein && !l.nurEin ? l.e : l.a, rate = l => von(l).proTag, bekannt = mit.filter(l => rate(l) !== undefined), l = mit[0], einer = mit.length === 1, gleich = new Set(mit.map(x => x.z.einheit)).size === 1;
  const name = einer ? kurz(l.z.name) : unter ? `Gießwasser, ${mit.length} Zähler` : ARTNAME[art], zusatz = ein ? ', Einspeisung' : mit.some(x => x.x) ? ', Bezug' : '';
  return { ein, art, rate: bekannt.reduce((s, x) => s + rate(x), 0), name: name + zusatz, wert: bekannt.length && gleich ? tagwert(bekannt.reduce((s, x) => s + rate(x), 0)) : null, einheit: l.z.einheit, ziel: einer ? l.z.id : null,
    tipp: einer && !unter && von(l).gegen ? vergleichstipp(l, von(l)) : '',
    spanne: !bekannt.length || !gleich ? '' : new Set(bekannt.map(x => spanne(von(x), true))).size === 1 ? spanne(von(bekannt[0]), true) : 'Ø je bis zur letzten Ablesung',
    gestern: gleich && bekannt.length === mit.length && mit.every(x => von(x).gestern !== undefined) ? `Gestern ${tagwert(mit.reduce((s, x) => s + von(x).gestern, 0))} ${l.z.einheit}` : '',
    dazu: unter && bekannt.length ? new Set(mit.map(x => x.haupt.id)).size > 1 ? 'in den Hauptzählern enthalten' : `in ${kurz(l.haupt.name)} enthalten` : !bekannt.length ? 'Noch kein Verbrauch bekannt' : einer ? von(l).grob ? 'geschätzt, selten abgelesen' : vergleichstext(von(l)).replace(/in den (\d+) Tagen davor/, '$1 Tage davor') : bekannt.length < mit.length ? `${bekannt.length} von ${mit.length} Zählern` : `${mit.length} Zähler zusammen` };
}

function szene(liste, hoch, schmal, art) {
  const gas = leitung(liste, 'gas', 'bezug'), wasser = leitung(liste, 'wasser', 'bezug'), strom = leitung(liste, 'strom', 'bezug'), ein = leitung(liste, 'strom', 'einspeisung'), giess = art === 'haus' && wasser ? leitung(liste, 'wasser', 'bezug', true) : null, monat = +heute().slice(5, 7), zeit = ['winter', 'fruehling', 'sommer', 'herbst'][Math.floor(monat % 12 / 3)], winter = zeit === 'winter', oy = hoch ? -165 : 0, H = 420 - oy;
  const wand = ld('#8d9aa5', '#6d7c88'), weiss = ld('#fff', '#dce6ee'), dunkel = ld('#3e4a54', '#77858f'), gegenstand = ld('#fff', '#d3dce3');
  let rnd = 7, punkte = '';
  const r = () => (rnd = rnd * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) punkte += `<circle cx="${(r() * 1016).toFixed(1)}" cy="${(oy + r() * (H - 170)).toFixed(1)}" r="${(1.2 + r() * 1.8).toFixed(1)}" fill="${winter ? ld('#fff', '#dfe9f5') : ld('transparent', '#dfe9f5')}" opacity=".85"/>`;
  const baum = (x, y, g) => `<g transform="translate(${x} ${y}) scale(${g})"><rect x="-4" y="-10" width="8" height="12" fill="${ld('#6b5343', '#54433a')}"/>${[[0, 30], [-20, 25], [-40, 19]].map(([d, b]) => `<path d="M0 ${d - 48}L${b} ${d - 8}H${-b}Z" fill="${winter ? ld('#4f7c78', '#2f5552') : ld('#3f8a5a', '#2b5a40')}"/>${winter ? `<path d="M0 ${d - 48}L${b * .42} ${d - 31}Q0 ${d - 25} ${-b * .42} ${d - 31}Z" fill="${weiss}"/>` : ''}`).join('')}</g>`;
  const KRONE = { fruehling: [ld('#8cc26f', '#3c6a42'), ld('#9fd183', '#467a4c')], sommer: [ld('#4f9a55', '#2b5a3c'), ld('#62ad63', '#346a46')], herbst: [ld('#d9822b', '#8a5226'), ld('#e9a23b', '#a3672c')] }[zeit];
  const BLATT = { fruehling: [ld('#f7b7cf', '#c98aa3'), ld('#fdeef4', '#e3c3d0')], herbst: [ld('#c8501f', '#9a4424'), ld('#f0b93f', '#b98632')] }[zeit];
  /** Laubbaum: blüht im Frühling, färbt sich im Herbst */
  const laubbaum = (x, y, g) => {
    const tupfen = BLATT ? Array.from({ length: 26 }, () => { const w = r() * 6.283, d = Math.sqrt(r()) * 30; return `<circle cx="${(Math.cos(w) * d * 1.05).toFixed(1)}" cy="${(-56 + Math.sin(w) * d * .85).toFixed(1)}" r="${(1.8 + r() * 1.6).toFixed(1)}" fill="${BLATT[r() > .5 ? 1 : 0]}"/>`; }).join('') : '';
    const laub = zeit === 'herbst' ? Array.from({ length: 12 }, (_, i) => `<ellipse cx="${(-36 + r() * 78).toFixed(1)}" cy="${(i < 8 ? r() * 5 - 1 : -32 + r() * 26).toFixed(1)}" rx="2.800" ry="1.700" transform="rotate(${Math.round(r() * 60 - 30)})" fill="${BLATT[i % 2]}"/>`).join('') : '';
    return `<g transform="translate(${x} ${y}) scale(${g})"><path d="M-4 2-2.500-34h5L4 2zM0-24 12-42M0-28-11-44" fill="${ld('#6b5343', '#54433a')}" stroke="${ld('#6b5343', '#54433a')}" stroke-width="2"/><g fill="${KRONE[0]}"><circle cx="-16" cy="-50" r="17"/><circle cx="17" cy="-50" r="17"/><circle cy="-44" r="15"/></g><g fill="${KRONE[1]}"><circle cx="-7" cy="-68" r="17"/><circle cx="10" cy="-64" r="16"/><circle cy="-54" r="16"/></g>${tupfen}${laub}</g>`;
  };
  const blumen = zeit === 'fruehling' ? [30, 132, 168, 214, 246, 318, 690, 760, 905, 960].map((x, i) => `<path d="M${x} 288v-8" stroke="${ld('#4b8a45', '#3c6a42')}" stroke-width="1.800"/><circle cx="${x}" cy="${279 - i % 3}" r="3.400" fill="${[ld('#f6c945', '#c9a23a'), ld('#e8638c', '#b04d6c'), ld('#fff', '#d5dce2')][i % 3]}"/>`).join('') : '';
  const wiese = { winter: [['#cfe0ef', '#2c4560'], ['#f3f8fc', '#48627b'], ['#fff', '#9db2c5']], fruehling: [['#c5e3ae', '#24483b'], ['#abd88f', '#2f5b45'], ['#8cc76f', '#3d7350']], sommer: [['#b9d8b0', '#22423a'], ['#9ecb8f', '#2b5243'], ['#7fb86d', '#386a4c']], herbst: [['#dccf9f', '#3d4034'], ['#cdbd7e', '#4b4a36'], ['#b3a75c', '#5b5a3a']] }[zeit].map(f => ld(...f));
  const kasten = (x, y, w, k) => { if (!k || schmal) return ''; const f = k.ein ? 'einspeisung' : k.art, zeilen = [k.spanne, k.dazu, k.gestern].filter(Boolean), h = zeilen.length > 2 ? 106 : 90; if (y === 204) y += 90 - h; const inhalt = `<rect width="${w}" height="${h}" rx="14" fill="${KARTE}" stroke="${ld('#c9d6e2', '#3a464f')}"/><rect x="12" y="24" width="42" height="42" rx="12" fill="var(--${f}-hell)"/><svg x="20" y="32" width="26" height="26" viewBox="0 0 24 24"><path fill="none" stroke="var(--${f}-tief)" stroke-width="2" d="${PFADE[k.art]}"/></svg><text x="66" y="25" font-size="13" fill="${LEISE}">${esc(k.name)}</text><text x="66" y="47" font-size="21" font-weight="700" fill="${TEXT}">${k.wert ?? '–'}${k.wert === null ? '' : `<tspan font-size="13" font-weight="400" fill="${LEISE}"> ${esc(k.einheit)} pro Tag</tspan>`}</text>${zeilen.map((t, i) => { const text = `<text x="66" y="${64 + 16 * i}" font-size="12" fill="${LEISE}">${esc(t)}</text>`; return k.tipp && t === k.dazu ? `<g class="erklaert" data-tipp="${esc(k.tipp)}"><rect x="60" y="${51 + 16 * i}" width="${w - 66}" height="20" fill="transparent"/>${text}</g>` : text; }).join('')}`; return k.ziel === null ? `<g transform="translate(${x} ${y})">${inhalt}</g>` : `<a href="#zaehler/${k.ziel}" class="kasten" transform="translate(${x} ${y})">${inhalt}</a>`; };
  const rohr = (d, c) => `<path d="${d}" fill="none" stroke="${ld('#fff', '#0f1a24')}" stroke-width="10"/><path d="${d}" fill="none" stroke="var(--${c})" stroke-width="6"/>`, pfeil = (x, y, w, c) => `<g transform="translate(${x} ${y}) rotate(${w})"><circle r="10" fill="${c}" stroke="#fff" stroke-width="2"/><path d="M-3-5 3 0-3 5" fill="none" stroke="#fff" stroke-width="2.500"/></g>`;
  const gestirn = [190, hoch ? -60 : 64, hoch ? 40 : 30];
  const schnee = (d, b = 7) => winter ? `<path d="${d}" stroke="${weiss}" stroke-width="${b}" fill="none" stroke-linecap="round"/>` : '', solar = (x, y, w) => ein ? `<g transform="translate(${x} ${y}) rotate(${w})">${[0, 1, 2].map(i => `<rect x="${10 + i * 50}" y="-17" width="46" height="13" rx="2" fill="#1d4f91" stroke="#dbe8f5" stroke-width="1.500"/><path d="M${25 + i * 50}-17v13M${41 + i * 50}-17v13" stroke="#8fb4de" stroke-width="1"/>`).join('')}</g>` : '';
  const mast = strom || ein ? `<path d="M846 284V112M822 130h48M828 146h36" stroke="${ld('#6b5343', '#86705f')}" stroke-width="7"/><path d="M846 128Q930 150 1016 132M846 144Q930 166 1016 148" fill="none" stroke="${ld('#54636f', '#8b99a4')}" stroke-width="2"/>` : '';
  /** Leitungen samt Pfeilen. Je Leitung: Weg, Pfeil [x, y, Winkel], Pfeil im schmalen Bild */
  const netz = w => [['gas', gas, '#d9540f'], ['wasser', wasser, '#1a66c0'], ['strom', strom, '#9a6400'], ['einspeisung', ein, '#12875a']].map(([f, da, c]) => da ? rohr(w[f][0], f) + pfeil(...(schmal && w[f][2] || w[f][1]), c) : '').join('');
  const kanne = ld('#3f8f6b', '#2f7a5a');
  const abzweig = !giess ? '' : `${rohr('M615 297H366V246H346', 'wasser')}<circle cx="615" cy="297" r="8" fill="var(--wasser)" stroke="#fff" stroke-width="2"/>${pfeil(540, 297, 180, '#1a66c0')}
<path d="M352 246H334v9" fill="none" stroke="${dunkel}" stroke-width="7" stroke-linejoin="round"/><path d="M341 243v-8M334 234h14" stroke="#1a66c0" stroke-width="4" stroke-linecap="round"/>${giess.rate > 0 ? '<path d="M334 257v10" stroke="var(--wasser)" stroke-width="3" stroke-dasharray="4 2.500"/>' : ''}
<path d="M345 267q-4-9-13-3" fill="none" stroke="${kanne}" stroke-width="3"/><path d="M322 266h24l-2 19h-20z" fill="${kanne}"/><path d="M324 280 313 267M309 270l7-6" stroke="${kanne}" stroke-width="3.500" stroke-linecap="round"/><path d="M322 267h24" stroke="${dunkel}" stroke-width="2"/>`;
  const erde = `<rect y="291" width="1016" height="129" fill="url(#erde)"/>`, boden = `${art === 'garten' ? '' : erde}<path d="M0 278Q250 268 508 280T1016 276V${art === 'garten' ? 420 : 297}H0Z" fill="${wiese[2]}"/>${winter ? '' : (giess && !schmal ? laubbaum(84, 238, 1.3) : laubbaum(84, 284, 1.55))}`;
  const fenster = (x, y, b, h, hell) => `<rect x="${x}" y="${y}" width="${b}" height="${h}" rx="3" fill="${hell ? ld('#bcdcf3', '#ffd98a') : ld('#bcdcf3', '#1b3048')}" stroke="${wand}" stroke-width="3"/><path d="M${x + b / 2} ${y}v${h}M${x} ${y + h / 2}h${b}" stroke="${wand}"/>`;
  const zimmer = `<rect x="376" y="184" width="44" height="46" rx="3" fill="${ld('#bcdcf3', '#1b3048')}" stroke="${wand}" stroke-width="3"/><path d="M398 184v46M376 207h44" stroke="${wand}"/><path d="M460 166v16" stroke="${dunkel}"/><path d="M446 194q14-24 28 0z" fill="#f2a600"/><path d="M446 195 424 282H496L474 195Z" fill="#ffe08a" opacity=".38"/><path d="M424 252q0-10 10-10h40q10 0 10 10v22h-60z" fill="#0e7490"/><rect x="418" y="258" width="72" height="18" rx="6" fill="#11859f"/><path d="M426 276v7M482 276v7" stroke="${dunkel}" stroke-width="4"/><path d="M520 248h86v12q0 18-18 18h-50q-18 0-18-18z" fill="${gegenstand}" stroke="${wand}" stroke-width="3"/><path d="M594 248v-46q0-8-8-8h-12" fill="none" stroke="${wand}" stroke-width="4"/><path d="M563 194h22l-4 8h-14z" fill="${wand}"/><path d="M568 208l-3 30M574 208v30M580 208l3 30" stroke="var(--wasser)" stroke-width="2.500" stroke-dasharray="6 5"/>`;
  const kessel = `<rect x="404" y="304" width="62" height="74" rx="7" fill="${gegenstand}" stroke="${wand}" stroke-width="3"/><circle cx="435" cy="322" r="6" fill="${ld('#dfe4e8', '#9fb0bc')}"/><svg x="417" y="334" width="36" height="36" viewBox="0 0 24 24"><path fill="#f47230" d="${PFADE.gas}"/></svg>`;
  const BAU = {
    haus: () => `<rect x="352" y="284" width="290" height="112" fill="${ld('#e9eef2', '#2a343c')}" stroke="${wand}" stroke-width="5"/><rect x="352" y="160" width="290" height="126" fill="${ld('#fdfaf5', '#3d3a33')}"/><path d="M352 160v126M642 160v126" stroke="${wand}" stroke-width="5"/><path d="M349 285H645" stroke="${wand}" stroke-width="6"/><path d="M590 66h26v60h-26z" fill="${ld('#a9523c', '#7f402f')}"/>${winter ? `<path d="M586 62h34v9h-34z" fill="${weiss}"/>` : ''}<path d="M326 166 497 48 668 166Z" fill="${ld('#54636f', '#36424c')}"/><path d="M326 166 497 48 668 166" fill="none" stroke="${dunkel}" stroke-width="7"/>${winter ? `<path d="M497 46 668 164" stroke="${weiss}" stroke-width="7"/>` : ''}${solar(345, 145, -34.6).replace('"><rect', ' translate(0 6)"><rect')}<path d="M497 166v118" stroke="${ld('#cdd5db', '#56636d')}" stroke-width="4"/>${zimmer}${kessel}${mast}${netz({ gas: ['M0 350H404', [330, 350, 0], [340, 350, 0]], wasser: ['M1016 350H615V248', [690, 350, 180]], strom: ['M824 146Q735 206 642 200', [694, 199, 168]], einspeisung: ['M610 124Q730 150 824 128', [735, 140, 2], [690, 137, 2]] })}${abzweig}`,
    // Mehrfamilienhaus, die eigene Wohnung liegt offen im ersten Stock
    wohnung: () => { const putz = ld('#e7d9c6', '#4a433a'); return `<rect x="342" y="284" width="310" height="112" fill="${ld('#e9eef2', '#2a343c')}" stroke="${wand}" stroke-width="5"/>${[0, 1, 2, 3].map(i => `<path d="M${400 + i * 46} 304h34v76h-34zM${408.5 + i * 46} 304v76M${417 + i * 46} 304v76M${425.5 + i * 46} 304v76" fill="none" stroke="${wand}" stroke-width="2" opacity=".7"/>`).join('')}
<rect x="342" y="48" width="310" height="238" fill="${putz}"/><rect x="342" y="120" width="310" height="92" fill="${ld('#fdfaf5', '#3d3a33')}"/><path d="M342 46v240M652 46v240" stroke="${wand}" stroke-width="5"/><path d="M339 285H655" stroke="${wand}" stroke-width="6"/><path d="M342 120h310M342 213h310" stroke="${dunkel}" stroke-width="4"/>
<rect x="332" y="38" width="330" height="11" rx="2" fill="${dunkel}"/>${schnee('M336 36H658')}${solar(420, 42, 0)}${[372, 426, 480, 534, 588].map((x, i) => fenster(x, 66, 36, 38, i === 1 || i === 4)).join('')}${[382, 428, 536, 604].map((x, i) => fenster(x, 232, 34, 34, i === 2)).join('')}
<path d="M480 286v-52q0-5 5-5h26q5 0 5 5v52z" fill="#0e7490" stroke="${wand}" stroke-width="3"/><circle cx="508" cy="260" r="2.500" fill="#fff"/><path d="M472 228h52" stroke="${dunkel}" stroke-width="5"/>
<g transform="translate(497 211) scale(.77) translate(-497 -284)">${zimmer}</g><path d="M618 210v-14M632 210h-28l3-14h22z" fill="${ld('#c8703f', '#94542f')}"/><path d="M618 198q-15-8-13-28 12 6 13 20 2-20 14-26 3 22-14 34z" fill="${ld('#4f9a55', '#3b7a4c')}"/>
${gas ? `<rect x="351" y="134" width="32" height="44" rx="5" fill="${gegenstand}" stroke="${wand}" stroke-width="2.500"/><svg x="356" y="144" width="22" height="22" viewBox="0 0 24 24"><path fill="#f47230" d="${PFADE.gas}"/></svg>` : ''}${mast}${netz({ gas: ['M0 350H367V180', [300, 350, 0], [330, 350, 0]], wasser: ['M1016 350H588V184', [690, 350, 180]], strom: ['M824 146Q735 196 652 166', [694, 176, 190]], einspeisung: ['M640 36Q735 150 824 128', [734, 116, 25], [690, 86, 42]] })}`; },
    // Laube mit Hochbeeten
    garten: () => {
      const holz = ld('#b98a5e', '#6f5239'), fuge = ld('#9c7048', '#573f2b'), gruen = [ld('#4f9a55', '#3b7a4c'), ld('#7fbf5f', '#55894c')], stiel = ld('#4b8a45', '#3c6a42');
      const PFLANZE = {
        sprossen: x => `<path d="M${x} 0v-7M${x}-6q-7-1-7-7 7 0 7 7q0-7 7-7 0 6-7 7" fill="${gruen[1]}" stroke="${stiel}"/>`,
        salat: x => `<circle cx="${x - 5}" cy="-5" r="6" fill="${gruen[0]}"/><circle cx="${x + 5}" cy="-5" r="6" fill="${gruen[0]}"/><circle cx="${x}" cy="-8" r="7" fill="${gruen[1]}"/>`,
        tulpe: (x, i) => `<path d="M${x} 0v-17M${x}-3q-7-3-7-11 6 3 7 11" stroke="${stiel}" stroke-width="2" fill="${stiel}"/><path d="M${x - 5}-26l2.500 3 2.500-4 2.500 4 2.500-3v6q-5 7-10 0z" fill="${[ld('#e8638c', '#b04d6c'), ld('#f6c945', '#c9a23a'), ld('#d23a30', '#a33a32')][i % 3]}"/>`,
        tomate: x => `<path d="M${x} 0v-42" stroke="${fuge}" stroke-width="2.500"/><path d="M${x}-40q-12 4-11 16-5 12 3 22h16q8-10 3-22 1-12-11-16z" fill="${gruen[0]}"/>${[[-5, -12], [5, -18], [-3, -25], [4, -7]].map(([a, b]) => `<circle cx="${x + a}" cy="${b}" r="3.600" fill="${ld('#d9362b', '#b8453b')}"/>`).join('')}`,
        sonnenblume: x => `<path d="M${x} 0v-46M${x}-16q-11-1-13-10 11-1 13 10M${x}-24q11-1 13-10-11-1-13 10" stroke="${stiel}" stroke-width="2.500" fill="${stiel}"/><circle cx="${x}" cy="-52" r="9.500" fill="none" stroke="${ld('#f5b82e', '#cf9a2c')}" stroke-width="7" stroke-dasharray="4 1.970"/><circle cx="${x}" cy="-52" r="6.500" fill="${ld('#6b4423', '#4e331c')}"/>`,
        kuerbis: x => `<path d="M${x - 13}-3q-4-9 4-10" fill="none" stroke="${stiel}" stroke-width="2"/><ellipse cx="${x - 5}" cy="-8" rx="6.500" ry="8" fill="${ld('#d9731f', '#a85a20')}"/><ellipse cx="${x + 5}" cy="-8" rx="6.500" ry="8" fill="${ld('#d9731f', '#a85a20')}"/><ellipse cx="${x}" cy="-8" rx="5.500" ry="9" fill="${ld('#ef9136', '#c47230')}"/><path d="M${x}-16q0-5 4-6" stroke="${stiel}" stroke-width="2.500" fill="none"/>`,
        kohl: x => `<path d="M${x} 0v-10" stroke="${stiel}" stroke-width="4"/><circle cx="${x - 6}" cy="-12" r="6" fill="${ld('#3f7d5a', '#33604a')}"/><circle cx="${x + 6}" cy="-12" r="6" fill="${ld('#3f7d5a', '#33604a')}"/><circle cx="${x}" cy="-18" r="6.500" fill="${ld('#5d9c74', '#45785c')}"/>${winter ? `<path d="M${x - 6}-22q6-7 12 0z" fill="${weiss}"/>` : ''}`,
      };
      const saat = { fruehling: ['tulpe', 'sprossen', 'salat', 'tulpe', 'sprossen', 'salat'], sommer: ['tomate', 'salat', 'sonnenblume', 'salat', 'tomate', 'sonnenblume'], herbst: ['kuerbis', 'kohl', 'kuerbis', 'kohl', 'kuerbis', 'kohl'], winter: ['kohl', '', '', '', 'kohl', ''] }[zeit];
      const beet = (x, y, w, n) => { const art = saat[n], zahl = Math.floor((w - 10) / 27), ab = (w - (zahl - 1) * 27) / 2; return `<g transform="translate(${x} ${y})"><path d="M4 2Q${w / 2}-5 ${w - 4} 2V6H4z" fill="${ld('#6e4f39', '#453226')}"/>${art ? Array.from({ length: zahl }, (_, i) => PFLANZE[art](+(ab + i * 27).toFixed(1), i)).join('') : ''}${winter ? `<path d="M1 3Q${w / 2}-${art ? 3 : 9} ${w - 1} 3V5H1z" fill="${weiss}"/>` : ''}<rect y="2" width="${w}" height="22" rx="2" fill="${holz}"/><path d="M0 13H${w}" stroke="${fuge}" stroke-width="1.500"/><path d="M4 2v24M${w - 4} 2v24" stroke="${fuge}" stroke-width="5"/></g>`; };
      const zaun = (von, bis) => `<path d="M${von} 262H${bis}M${von} 276H${bis}" stroke="${ld('#e9e2d6', '#6d6558')}" stroke-width="4"/>${Array.from({ length: Math.floor((bis - von) / 14) + 1 }, (_, i) => `<path d="M${von + i * 14 - 4} 286v-30l4-5 4 5v30z" fill="${ld('#fbf7ef', '#857c6d')}"/>${winter ? `<path d="M${von + i * 14 - 4} 256l4-5 4 5z" fill="${weiss}"/>` : ''}`).join('')}`;
      const schirm = (zeit === 'sommer' || zeit === 'fruehling') && !wasser ? `<path d="M668 288v-52" stroke="${ld('#8a6b4f', '#6b543f')}" stroke-width="3.500"/><path d="M632 246q6-20 36-22 30 2 36 22-9-6-18 0-9-6-18 0-9-6-18 0-9-6-18 0z" fill="${ld('#e2573f', '#a8473a')}"/><path d="M656 246q2-16 12-22 10 6 12 22-6-5-12 0-6-5-12 0z" fill="${ld('#fff4e6', '#d8c8b4')}"/><path d="M646 270h44M652 270v18M684 270v18" stroke="${fuge}" stroke-width="3.500"/>` : '';
      return `${zaun(136, 402)}${zaun(624, 820)}<path d="M488 284h44L588 420H432Z" fill="${winter ? ld('#e3e9ee', '#7f91a2') : ld('#dccdb2', '#5e5546')}"/>
<rect x="414" y="184" width="184" height="102" fill="${holz}"/><path d="${Array.from({ length: 9 }, (_, i) => `M${432 + i * 18.4} 186v98`).join('')}" stroke="${fuge}" stroke-width="1.500"/><path d="M408 189 506 119 604 189z" fill="${holz}"/><path d="M414 286H598" stroke="${fuge}" stroke-width="5"/>
<path d="M394 194 506 116 618 194" fill="none" stroke="${ld('#8d3f33', '#64342c')}" stroke-width="13" stroke-linejoin="round"/>${schnee('M396 186 506 109 616 186', 8)}${solar(506, 112, 34.9).replaceAll('width="46"', 'width="38"').replaceAll('<rect x="110"', '<rect x="106"').replace('"><rect', ' scale(.82 1)"><rect')}<circle cx="506" cy="160" r="9" fill="${ld('#bcdcf3', '#ffd98a')}" stroke="${ld('#fbf7ef', '#a99f8f')}" stroke-width="3"/>
<rect x="488" y="212" width="42" height="74" rx="2" fill="${ld('#2f7d6b', '#25594e')}" stroke="${ld('#fbf7ef', '#a99f8f')}" stroke-width="3"/><circle cx="522" cy="250" r="2.500" fill="#fff"/>${fenster(430, 212, 42, 36, true)}${fenster(546, 212, 38, 36, true)}<path d="M427 252h48v8h-48zM543 252h44v8h-44z" fill="${fuge}"/>${winter ? '' : [434, 444, 454, 466, 550, 561, 572, 581].map((x, i) => `<circle cx="${x}" cy="${249 - i % 2 * 2}" r="4.500" fill="${[ld('#e8638c', '#b04d6c'), ld('#fff', '#d5dce2'), ld('#f6c945', '#c9a23a')][i % 3]}"/>`).join('')}
${schirm}${gas ? '' : beet(104, 322, 150, 2) + beet(150, 384, 210, 4)}${beet(288, 322, 128, 0)}${beet(604, 322, 110, 1)}${wasser ? '' : beet(750, 322, 150, 3) + beet(660, 384, 210, 5)}
${gas ? `<rect x="384" y="244" width="24" height="40" rx="7" fill="${ld('#d9540f', '#a8481a')}"/><path d="M391 244v-6h10v6" fill="none" stroke="${wand}" stroke-width="3"/>` : ''}${wasser ? `<path d="M628 300v-52h-14v8" fill="none" stroke="${wand}" stroke-width="6"/><path d="M622 240h12" stroke="#1a66c0" stroke-width="5"/>` : ''}${mast}${netz({ gas: ['M0 350H270V296H396V286', [290, 296, 0], [340, 296, 0]], wasser: ['M1016 350H730V300H628', [690, 300, 180]], strom: ['M824 146Q720 214 598 200', [692, 198, 170]], einspeisung: ['M598 172Q720 90 824 128', [713, 120, -6], [690, 124, -12]] })}`;
    },
  };
  return `<svg class="szene" viewBox="${schmal ? art === 'wohnung' ? '310 14 400 388' : giess ? '304 30 400 372' : '310 30 400 372' : `0 ${oy} 1016 ${H}`}" role="${schmal ? 'img' : 'group'}" aria-label="${{ haus: 'Haus', wohnung: 'Wohnung', garten: 'Gartenlaube' }[art]} mit den Leitungen deiner Zähler"><defs><linearGradient id="himmel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ld('#a9cdec', '#0e1b2e')}"/><stop offset=".75" stop-color="${ld('#e9f3fb', '#26405c')}"/></linearGradient><linearGradient id="erde" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ld('#c8b6a3', '#4b4037')}"/><stop offset="1" stop-color="${ld('#b39f8a', '#39302a')}"/></linearGradient></defs>
<rect y="${oy}" width="1016" height="${H}" fill="url(#himmel)"/><circle cx="${gestirn[0]}" cy="${gestirn[1]}" r="${gestirn[2] * 1.45}" fill="${ld('#fff6d8', '#e8eef5')}" opacity=".3"/><circle cx="${gestirn[0]}" cy="${gestirn[1]}" r="${gestirn[2]}" fill="${ld('#fff6d8', '#e8eef5')}"/>
<path d="M0 232Q130 170 290 226T620 205T1016 220V300H0Z" fill="${wiese[0]}"/><path d="M0 262Q200 222 420 262T1016 250V310H0Z" fill="${wiese[1]}"/>${punkte}${winter ? (giess && !schmal ? baum(84, 246, 1.35) : baum(70, 282, 1.5)) : ''}${giess ? baum(232, 240, .95) : baum(285, 284, 1.1)}
${boden}${blumen}
${BAU[art]()}
${kasten(700, 14, 272, ein)}${kasten(722, 204, 272, strom)}${giess && !schmal ? `<path d="M282 249H306" stroke="var(--wasser)" stroke-width="2.500" stroke-dasharray="2 6" stroke-linecap="round"/>` : ''}${kasten(24, 210, 258, giess)}${kasten(24, 308, 258, gas)}${kasten(722, 312, 272, wasser)}</svg>`;
}

const unterzaehler = (l, liste) => liste.filter(u => u.z.aktiv && u.haupt?.id === l.z.id && u.da && l.da && u.a.bis === l.a.bis && u.a.tage === l.a.tage);
/** Wie viel vom Wasser auf die Zähler dahinter entfällt */
function aufteilung(l, liste) {
  const u = l.z.art === 'wasser' ? unterzaehler(l, liste) : [], teil = u.reduce((s, x) => s + x.a.proTag, 0);
  // Fehlt einer, wäre der Rest zu hoch
  if (!u.length || u.length < liste.filter(x => x.z.aktiv && x.haupt?.id === l.z.id).length || !(teil > 0) || teil > l.a.proTag) return null;
  const rest = l.a.proTag - teil, stueck = (klasse, name, wert) => el('span', { className: 'klein ' + klasse }, `${name} `, el('b', { textContent: tagwert(wert) }));
  const balken = el('div', { className: 'teilbalken' }, el('i', { className: 'rest' }), el('i', { className: 'teil' }));
  balken.children[0].style.flexGrow = rest * 100; balken.children[1].style.flexGrow = teil * 100;
  return el('div', { className: 'aufteilung' }, balken, el('div', { className: 'teilnamen' }, stueck('rest', 'Im Haus', rest), stueck('teil', u.length === 1 ? kurz(u[0].z.name) : 'Gießwasser', teil)));
}
function haus(liste, platz, n, art) {
  // Im Haus steht ein nachgelagerter Wasserzähler direkt hinter seinem Hauptzähler
  const dahinter = l => art === 'haus' && l.z.art === 'wasser' && l.haupt?.aktiv && liste.some(h => h.z.id === l.haupt.id && !h.haupt), alle = liste;
  liste = alle.filter(l => !dahinter(l)).flatMap(l => [l, ...alle.filter(u => dahinter(u) && u.haupt.id === l.z.id)]);
  const hoch = platz >= 1400, schmal = platz < 640, [g, b] = hoch ? [el('div', { className: 'gitter' }), 420] : gitter(n, platz, 270), W = b - 38, H = hoch ? Math.min(300, Math.min(1500, platz - 438) * 585 / 1016 / liste.length - 165) : W * .4;
  g.append(...liste.map(l => verweis(l, 'zeile', kopf(l), schmal && l.da && el('div', { className: 'wert' }, tagwert(l.a.proTag), el('small', { textContent: ` ${l.z.einheit} pro Tag` })), schmal && l.da && el('div', { className: 'klein leise', textContent: spanne(l.a) }), schmal && vergleichsfeld(l), schmal && l.gestern && el('div', { className: 'klein leise', textContent: l.gestern }), art === 'haus' && aufteilung(l, liste), l.da ? [legende(l, '12 Monate:'), bild(linien(l, W, Math.max(92, hoch ? H : Math.min(175, H))))] : el('p', { className: 'klein leise', textContent: fehlt(l) }), fusszeile(l))));
  if (schmal) liste.forEach((l, i) => dahinter(l) && g.children[i].classList.add('dahinter'));
  return el('div', { className: 'hausansicht' + (hoch ? ' hoch' : '') }, el('div', { className: 'karte szenenkarte' }, bild(szene(liste, hoch, schmal, art))), g);
}

// ---------------------------------------------------------------- Auswahl

/** klappen = { zu: [Nummern], stellen(nummer, zu) }, nur am iPhone. platz: verfügbare Breite in Punkten. Stillgelegte Zähler stehen am Ende. Gehören die Zähler zu mehreren Immobilien, bekommt jede ihren Abschnitt. tage: siehe ZEITRAEUME */
export function uebersichtZeigen(art, zaehler, platz, immobilien = [], klappen = null, tage = 30) {
  platz = Math.max(260, platz);
  const liste = [...zaehler].sort((a, b) => b.aktiv - a.aktiv).map(z => ({ ...lage(z, tage), haupt: zaehler.find(h => h.id === z.haupt_id), klappen }));
  const zeichnen = { zaehlwerk, haus }[art] ?? farbkarten, teile = immobilien.map(i => [i, liste.filter(l => l.z.immobilie_id === i.id)]).filter(t => t[1].length);
  if (teile.length < 2) return zeichnen(liste, platz, liste.length, teile[0]?.[0].art ?? 'haus');
  const n = Math.max(...teile.map(t => t[1].length));
  return el('div', {}, teile.map(([i, l]) => el('section', { className: 'immobilie' }, el('h2', {}, symbol(i.art), i.name), zeichnen(l, platz, n, i.art))));
}

const SKIZZE = {
  farbkarten: ['gas', 'wasser', 'strom'].map((f, i) => `<rect x="${6 + i * 38}" y="8" width="34" height="56" rx="5" fill="var(--karte)" stroke="var(--rand)"/><path d="M${6 + i * 38} 32V13a5 5 0 0 1 5-5h24a5 5 0 0 1 5 5v19z" fill="var(--${f})"/>${[10, 16, 8, 13].map((h, n) => `<rect x="${11 + i * 38 + n * 7}" y="${60 - h}" width="4" height="${h}" fill="var(--${f})"/>`).join('')}`).join(''),
  zaehlwerk: ['gas', 'wasser', 'strom'].map((f, i) => `<rect x="${6 + i * 38}" y="8" width="34" height="56" rx="5" fill="var(--karte)" stroke="var(--rand)"/><path d="M${13 + i * 38} 36a11 11 0 1 1 20 0" fill="none" stroke="var(--${f})" stroke-width="4"/><path d="M${23 + i * 38} 32l5-6" stroke="var(--text)" stroke-width="2"/><rect x="${11 + i * 38}" y="46" width="24" height="10" rx="2" fill="#20272d"/>${[0, 1, 2].map(n => `<rect x="${13 + i * 38 + n * 7}" y="48" width="6" height="6" fill="${n > 1 ? '#d23a30' : '#fff'}"/>`).join('')}`).join(''),
  haus: `<rect x="6" y="8" width="110" height="56" rx="5" fill="${ld('#cfe3f5', '#1b2f47')}"/><path d="M6 48h110v11a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5z" fill="${ld('#bda996', '#4b4037')}"/><path d="M42 32h38v26H42z" fill="${ld('#fdfaf5', '#3d3a33')}"/><path d="M36 33 61 14l25 19z" fill="${ld('#54636f', '#77858f')}"/><path d="M6 54h36" stroke="var(--gas)" stroke-width="3"/><path d="M80 54h36" stroke="var(--wasser)" stroke-width="3"/><path d="M80 38q20 0 36-10" fill="none" stroke="var(--strom)" stroke-width="3"/>`,
};
export const uebersichtwahl = (jetzt, tun) => el('div', { className: 'symbolwahl dreier', role: 'group', ariaLabel: 'Übersicht' }, Object.entries(UEBERSICHTEN).map(([art, name]) => el('button', { type: 'button', ariaPressed: String(art === jetzt), onclick: () => tun(art) }, bild(`<svg class="skizze" viewBox="0 0 122 72" width="150" aria-hidden="true">${SKIZZE[art]}</svg>`), name)));

export const THEMEN = [['system', 'Wie das Gerät'], ['hell', 'Hell'], ['dunkel', 'Dunkel']];
export function themaStellen(art) {
  document.documentElement.style.colorScheme = { hell: 'light', dunkel: 'dark' }[art] ?? '';
  for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = getComputedStyle(document.body).backgroundColor;
}
