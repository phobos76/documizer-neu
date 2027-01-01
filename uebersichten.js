// Drei Übersichten zur Auswahl: Farbkarten, Zählwerk und Haus. Für PC und iPhone.
import { el, zahl, menge, datum, heute, MONATE } from './grund.js';
import * as R from './rechnen.js';
import { verbrauchVon } from './kosten.js';
import { stufen } from './diagramm.js';
import { symbol, PFADE } from './symbole.js';

export const UEBERSICHTEN = { farbkarten: 'Farbkarten', zaehlwerk: 'Zählwerk', haus: 'Haus' };
const ARTNAME = { gas: 'Gas', wasser: 'Wasser', strom: 'Strom', sonstige: 'Sonstiges' };
const esc = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), ld = (hell, dunkel) => `light-dark(${hell},${dunkel})`;
const TEXT = ld('#1a2026', '#eaf0f3'), LEISE = ld('#5a6570', '#9caab4'), KARTE = ld('#fff', '#1b2126');
/** Fertiges SVG als Element. Namen von Zählern müssen vorher durch esc. */
function bild(quelle) { const h = document.createElement('div'); h.innerHTML = quelle; return h.firstElementChild; }
const vorTagen = d => { const n = R.tagNr(heute()) - R.tagNr(d); return n === 0 ? 'heute' : n === 1 ? 'gestern' : `vor ${n} Tagen`; };
const tagwert = w => zahl(w, w < 10 ? 2 : 1);

/** Alles, was die Karten über einen Zähler wissen müssen */
function lage(z) {
  const bezug = verbrauchVon(z, 'bezug'), ein = verbrauchVon(z, 'einspeisung'), nurEin = !z.zaehlwerke.some(w => w.richtung === 'bezug'), liste = nurEin ? ein : bezug, a = R.zuletzt(liste);
  const staende = z.zaehlwerke.map(w => ({ w, s: w.staende.at(-1) })).filter(x => x.s), letzter = staende.map(x => x.s.datum).sort().at(-1), e = nurEin ? {} : R.zuletzt(ein);
  const bis = [a.bis, e.bis].filter(Boolean).sort().at(-1), ende = bis && R.alsDatum(R.tagNr(bis) - 1), um = (w, gleich, sonst) => { if (!(w > 0)) return ''; const d = Math.round((a.proTag / w - 1) * 100); return d ? `${zahl(Math.abs(d))} % ${d > 0 ? 'mehr' : 'weniger'} ${sonst}` : gleich; };
  const ab = a.davorVon && `vom ${datum(a.davorVon).slice(0, a.davorVon.slice(0, 4) === a.davorBis.slice(0, 4) ? 6 : 10)} bis ${datum(a.davorBis)}`;
  return { z, a, e, nurEin, staende, letzter, da: a.proTag !== undefined, m: ende ? R.letzteMonate(liste, ende) : [], x: !nurEin && ein.length ? R.letzteMonate(ein, ende) : null,
    vergleich: um(a.davor, `wie ${ab}`, `als ${ab}`), vorjahr: um(a.vorjahr, 'wie im Vorjahr', 'als im Vorjahr'), knapp: um(a.vorjahr, 'wie im Vorjahr', 'als im Vorjahr') || (a.davor > 0 ? um(a.davor, `gleich seit ${datum(a.von).slice(0, 6)}`, `seit ${datum(a.von).slice(0, 6)}`) : '') };
}
const jahrestipp = l => `Verbrauch pro Tag vom ${datum(l.a.vorjahrVon)} bis ${datum(l.a.vorjahrBis)}: ${tagwert(l.a.vorjahr)} ${l.z.einheit}`;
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
const verweis = (l, klasse, ...teile) => el('a', { className: `karte ${klasse}${l.z.aktiv ? '' : ' still'}`, href: `#zaehler/${l.z.id}` }, ...teile);
/** So viele Spalten, wie gut lesbar nebeneinander passen. Liefert das Gitter und die Breite einer Karte. */
function gitter(anzahl, platz, kleinste = 300) {
  const n = Math.max(1, Math.min(anzahl, Math.floor((platz + 18) / (kleinste + 18)))), g = el('div', { className: 'gitter' });
  g.style.gridTemplateColumns = `repeat(${n},minmax(0,640px))`;
  return [g, Math.min(640, (platz - 18 * (n - 1)) / n)];
}

// ---------------------------------------------------------------- 1 Farbkarten

function farbkarten(liste, platz) {
  const [g, b] = gitter(liste.length, platz), W = b - 42;
  g.append(...liste.map(l => verweis(l, 'farbkarte', el('div', { className: `oben ${l.z.art}` }, symbol(l.z.art), kopf(l), l.da ? [el('div', { className: 'gross' }, tagwert(l.a.proTag), el('small', { textContent: ` ${l.z.einheit} pro Tag` })), el('div', { className: 'chips' }, l.vergleich && el('span', { className: 'chip', textContent: l.vergleich }), l.vorjahr && el('span', { className: 'chip', 'data-tipp': jahrestipp(l), textContent: l.vorjahr }), l.nurEin && el('span', { className: 'chip', textContent: 'Einspeisung' }))]
    : el('p', { textContent: fehlt(l) })), el('div', { className: 'unten12' }, l.da && [el('b', { className: 'klein', textContent: 'Letzte 12 Monate' }), legende(l, l.nurEin ? 'Einspeisung' : 'Verbrauch'), bild(saeulen(l, W, Math.max(130, Math.min(250, W * .45))))], fusszeile(l)))));
  return g;
}

// ---------------------------------------------------------------- 2 Zählwerk

function uhr(l) {
  const tage = l.m.filter(m => m.tage > 4).map(m => m.menge / m.tage), st = stufen(Math.max(l.a.proTag, l.a.davor ?? 0, ...tage)), max = st.at(-1), R0 = 104, X = 150, Y = 132;
  const winkel = w => -210 + 240 * Math.min(1, Math.max(0, w / max)), pt = (w, r) => { const a = winkel(w) * Math.PI / 180; return [X + r * Math.cos(a), Y + r * Math.sin(a)].map(n => +n.toFixed(2)); };
  const bogen = (b, f) => `<path d="M${pt(0, R0)}A${R0} ${R0} 0 ${winkel(b) + 210 > 180 ? 1 : 0} 1 ${pt(b, R0)}" fill="none" stroke="${f}" stroke-width="13" stroke-linecap="round"/>`, a = (winkel(l.a.proTag) + 90) * Math.PI / 180, q = [Math.cos(a) * 5, Math.sin(a) * 5];
  let t = '';
  for (let i = 0; i <= (st.length - 1) * 2; i++) {
    const w = max * i / (st.length - 1) / 2, c = pt(w, 65);
    t += `<path d="M${pt(w, 90)}L${pt(w, i % 2 ? 84 : 79)}" stroke="${ld('#7d8993', '#8695a0')}" stroke-width="${i % 2 ? 1.2 : 2}"/>${i % 2 ? '' : `<text class="ax" text-anchor="middle" x="${c[0]}" y="${c[1] + 4}">${zahl(w, 3, 0)}</text>`}`;
  }
  return `<svg class="uhr" viewBox="20 18 260 188" role="img" aria-label="${esc(`${tagwert(l.a.proTag)} ${l.z.einheit} pro Tag, Skala bis ${zahl(max, 3, 0)}`)}">${bogen(max, `color-mix(in srgb,var(--${farbe(l)}) 20%,var(--karte))`)}${l.a.proTag > 0 ? bogen(l.a.proTag, `var(--${farbe(l)})`) : ''}${t}${l.a.davor > 0 ? `<path d="M${pt(l.a.davor, 97)}L${pt(l.a.davor, 113)}" stroke="${TEXT}" stroke-width="3"/>` : ''}
<path d="M${X + q[0]} ${Y + q[1]}L${pt(l.a.proTag, 82)}L${X - q[0]} ${Y - q[1]}Z" fill="${TEXT}"/><circle cx="${X}" cy="${Y}" r="9" fill="${TEXT}"/><circle cx="${X}" cy="${Y}" r="3" fill="${KARTE}"/>
<text x="${X}" y="181" text-anchor="middle" font-size="31" font-weight="700" fill="${TEXT}">${tagwert(l.a.proTag)}</text><text x="${X}" y="200" text-anchor="middle" font-size="14" fill="${LEISE}">${esc(l.z.einheit)} pro Tag</text></svg>`;
}
function rolle({ w, s }, l) {
  const [vor, nach] = s.wert.toFixed(w.nachkomma).split('.'), name = (l.z.zaehlwerke.length > 1 ? `${w.name}, ` : '') + `Stand in ${l.z.einheit}`;
  return el('div', { className: 'werkstand' }, el('span', { className: 'klein leise', textContent: name }), el('div', { className: 'rolle', role: 'img', ariaLabel: zahl(s.wert, w.nachkomma) }, [...vor.padStart(w.vorkomma, '0')].map(c => el('b', { textContent: c })), nach && [el('i', { textContent: ',' }), [...nach].map(c => el('b', { className: 'rot', textContent: c }))].flat()));
}
function zaehlwerk(liste, platz) {
  const [g, b] = gitter(liste.length, platz), W = b - 42;
  g.append(...liste.map(l => { const k = verweis(l, 'werkkarte', kopf(l), l.da ? [bild(uhr(l)), el('div', { className: 'klein mitte' }, l.vergleich, l.a.davor > 0 && el('span', { className: 'leise', textContent: ' (Strich am Bogen)' })), l.vorjahr && el('div', { className: 'klein mitte', 'data-tipp': jahrestipp(l), textContent: l.vorjahr })] : el('p', { className: 'leise', textContent: fehlt(l) }),
    l.staende.length > 0 && el('div', { className: 'werke' }, l.staende.map(x => rolle(x, l))), el('div', { className: 'unten12' }, l.da && [legende(l, l.nurEin ? '12 Monate Einspeisung:' : '12 Monate:'), bild(saeulen(l, W, Math.max(96, Math.min(190, W * .3))))], fusszeile(l))); k.style.setProperty('--f', `var(--${farbe(l)})`); return k; }));
  return g;
}

// ---------------------------------------------------------------- 3 Haus

const kurz = t => t.length > 20 ? t.slice(0, 19) + '…' : t;
/** Was im Kasten einer Leitung steht. Mehrere Zähler einer Art werden zusammengezählt. */
function leitung(liste, art, richtung) {
  const ein = richtung === 'einspeisung', mit = liste.filter(l => l.z.aktiv && !l.haupt?.aktiv && l.z.art === art && l.z.zaehlwerke.some(w => w.richtung === richtung));
  if (!mit.length) return null;
  const rate = l => ein && !l.nurEin ? l.e.proTag : l.a.proTag, bekannt = mit.filter(l => rate(l) !== undefined), l = mit[0], einer = mit.length === 1, gleich = new Set(mit.map(x => x.z.einheit)).size === 1;
  const name = einer ? kurz(l.z.name) : ARTNAME[art], zusatz = ein ? ', Einspeisung' : mit.some(x => x.x) ? ', Bezug' : '';
  return { ein, art, name: name + zusatz, wert: bekannt.length && gleich ? tagwert(bekannt.reduce((s, x) => s + rate(x), 0)) : null, einheit: l.z.einheit, ziel: einer ? l.z.id : null,
    dazu: !bekannt.length ? 'Noch kein Verbrauch bekannt' : einer ? ein ? 'vom Dach ins Netz' : l.knapp : bekannt.length < mit.length ? `${bekannt.length} von ${mit.length} Zählern` : `${mit.length} Zähler zusammen` };
}

function szene(liste, hoch, schmal) {
  const gas = leitung(liste, 'gas', 'bezug'), wasser = leitung(liste, 'wasser', 'bezug'), strom = leitung(liste, 'strom', 'bezug'), ein = leitung(liste, 'strom', 'einspeisung'), monat = +heute().slice(5, 7), zeit = ['winter', 'fruehling', 'sommer', 'herbst'][Math.floor(monat % 12 / 3)], winter = zeit === 'winter', oy = hoch ? -165 : 0, H = 420 - oy;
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
  const kasten = (x, y, w, k) => { if (!k || schmal) return ''; const f = k.ein ? 'einspeisung' : k.art, inhalt = `<rect width="${w}" height="74" rx="14" fill="${KARTE}" stroke="${ld('#c9d6e2', '#3a464f')}"/><rect x="12" y="16" width="42" height="42" rx="12" fill="var(--${f}-hell)"/><svg x="20" y="24" width="26" height="26" viewBox="0 0 24 24"><path fill="none" stroke="var(--${f}-tief)" stroke-width="2" d="${PFADE[k.art]}"/></svg><text x="66" y="25" font-size="13" fill="${LEISE}">${esc(k.name)}</text><text x="66" y="47" font-size="21" font-weight="700" fill="${TEXT}">${k.wert ?? '–'}${k.wert === null ? '' : `<tspan font-size="13" font-weight="400" fill="${LEISE}"> ${esc(k.einheit)} pro Tag</tspan>`}</text><text x="66" y="64" font-size="12" fill="${LEISE}">${esc(k.dazu)}</text>`; return k.ziel === null ? `<g transform="translate(${x} ${y})">${inhalt}</g>` : `<a href="#zaehler/${k.ziel}" class="kasten" transform="translate(${x} ${y})">${inhalt}</a>`; };
  const rohr = (d, c) => `<path d="${d}" fill="none" stroke="${ld('#fff', '#0f1a24')}" stroke-width="10"/><path d="${d}" fill="none" stroke="var(--${c})" stroke-width="6"/>`, pfeil = (x, y, w, c) => `<g transform="translate(${x} ${y}) rotate(${w})"><circle r="10" fill="${c}" stroke="#fff" stroke-width="2"/><path d="M-3-5 3 0-3 5" fill="none" stroke="#fff" stroke-width="2.500"/></g>`;
  const gestirn = [190, hoch ? -60 : 64, hoch ? 40 : 30];
  return `<svg class="szene" viewBox="${schmal ? '310 30 400 372' : `0 ${oy} 1016 ${H}`}" role="${schmal ? 'img' : 'group'}" aria-label="Haus mit den Leitungen deiner Zähler"><defs><linearGradient id="himmel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ld('#a9cdec', '#0e1b2e')}"/><stop offset=".75" stop-color="${ld('#e9f3fb', '#26405c')}"/></linearGradient><linearGradient id="erde" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ld('#c8b6a3', '#4b4037')}"/><stop offset="1" stop-color="${ld('#b39f8a', '#39302a')}"/></linearGradient></defs>
<rect y="${oy}" width="1016" height="${H}" fill="url(#himmel)"/><circle cx="${gestirn[0]}" cy="${gestirn[1]}" r="${gestirn[2] * 1.45}" fill="${ld('#fff6d8', '#e8eef5')}" opacity=".3"/><circle cx="${gestirn[0]}" cy="${gestirn[1]}" r="${gestirn[2]}" fill="${ld('#fff6d8', '#e8eef5')}"/>
<path d="M0 232Q130 170 290 226T620 205T1016 220V300H0Z" fill="${wiese[0]}"/><path d="M0 262Q200 222 420 262T1016 250V310H0Z" fill="${wiese[1]}"/>${punkte}${winter ? baum(70, 282, 1.5) : ''}${baum(285, 284, 1.1)}
<rect y="291" width="1016" height="129" fill="url(#erde)"/><path d="M0 278Q250 268 508 280T1016 276V297H0Z" fill="${wiese[2]}"/>${winter ? '' : laubbaum(84, 284, 1.55)}${blumen}
<rect x="352" y="284" width="290" height="112" fill="${ld('#e9eef2', '#2a343c')}" stroke="${wand}" stroke-width="5"/><rect x="352" y="160" width="290" height="126" fill="${ld('#fdfaf5', '#3d3a33')}"/><path d="M352 160v126M642 160v126" stroke="${wand}" stroke-width="5"/><path d="M349 285H645" stroke="${wand}" stroke-width="6"/>
<path d="M590 66h26v60h-26z" fill="${ld('#a9523c', '#7f402f')}"/>${winter ? `<path d="M586 62h34v9h-34z" fill="${weiss}"/>` : ''}<path d="M326 166 497 48 668 166Z" fill="${ld('#54636f', '#36424c')}"/><path d="M326 166 497 48 668 166" fill="none" stroke="${dunkel}" stroke-width="7"/>${winter ? `<path d="M497 46 668 164" stroke="${weiss}" stroke-width="7"/>` : ''}
${ein ? `<g transform="translate(345 145) rotate(-34.600) translate(0 6)">${[0, 1, 2].map(i => `<rect x="${10 + i * 50}" y="-17" width="46" height="13" rx="2" fill="#1d4f91" stroke="#dbe8f5" stroke-width="1.500"/><path d="M${25 + i * 50}-17v13M${41 + i * 50}-17v13" stroke="#8fb4de" stroke-width="1"/>`).join('')}</g>` : ''}
<path d="M497 166v118" stroke="${ld('#cdd5db', '#56636d')}" stroke-width="4"/><rect x="376" y="184" width="44" height="46" rx="3" fill="${ld('#bcdcf3', '#1b3048')}" stroke="${wand}" stroke-width="3"/><path d="M398 184v46M376 207h44" stroke="${wand}"/>
<path d="M460 166v16" stroke="${dunkel}"/><path d="M446 194q14-24 28 0z" fill="#f2a600"/><path d="M446 195 424 282H496L474 195Z" fill="#ffe08a" opacity=".38"/><path d="M424 252q0-10 10-10h40q10 0 10 10v22h-60z" fill="#0e7490"/><rect x="418" y="258" width="72" height="18" rx="6" fill="#11859f"/><path d="M426 276v7M482 276v7" stroke="${dunkel}" stroke-width="4"/>
<path d="M520 248h86v12q0 18-18 18h-50q-18 0-18-18z" fill="${gegenstand}" stroke="${wand}" stroke-width="3"/><path d="M594 248v-46q0-8-8-8h-12" fill="none" stroke="${wand}" stroke-width="4"/><path d="M563 194h22l-4 8h-14z" fill="${wand}"/><path d="M568 208l-3 30M574 208v30M580 208l3 30" stroke="var(--wasser)" stroke-width="2.500" stroke-dasharray="6 5"/>
<rect x="404" y="304" width="62" height="74" rx="7" fill="${gegenstand}" stroke="${wand}" stroke-width="3"/><circle cx="435" cy="322" r="6" fill="${ld('#dfe4e8', '#9fb0bc')}"/><svg x="417" y="334" width="36" height="36" viewBox="0 0 24 24"><path fill="#f47230" d="${PFADE.gas}"/></svg>
${gas ? rohr('M0 350H404', 'gas') + pfeil(schmal ? 340 : 330, 350, 0, '#d9540f') : ''}${wasser ? rohr('M1016 350H615V248', 'wasser') + pfeil(690, 350, 180, '#1a66c0') : ''}
${strom || ein ? `<path d="M846 284V112M822 130h48M828 146h36" stroke="${ld('#6b5343', '#86705f')}" stroke-width="7"/><path d="M846 128Q930 150 1016 132M846 144Q930 166 1016 148" fill="none" stroke="${ld('#54636f', '#8b99a4')}" stroke-width="2"/>` : ''}${strom ? rohr('M824 146Q735 206 642 200', 'strom') + pfeil(schmal ? 690 : 735, schmal ? 199 : 192, 168, '#9a6400') : ''}${ein ? rohr('M610 124Q730 150 824 128', 'einspeisung') + pfeil(schmal ? 690 : 735, schmal ? 137 : 140, 2, '#12875a') : ''}
${kasten(700, 20, 272, ein)}${kasten(722, 204, 272, strom)}${kasten(24, 308, 258, gas)}${kasten(722, 312, 272, wasser)}</svg>`;
}

function haus(liste, platz) {
  const hoch = platz >= 1400, schmal = platz < 640, [g, b] = hoch ? [el('div', { className: 'gitter' }), 420] : gitter(liste.length, platz, 270), W = b - 38, H = hoch ? Math.min(300, Math.min(1500, platz - 438) * 585 / 1016 / liste.length - 165) : W * .4;
  g.append(...liste.map(l => verweis(l, 'zeile', kopf(l), schmal && l.da && el('div', { className: 'wert' }, tagwert(l.a.proTag), el('small', { textContent: ` ${l.z.einheit} pro Tag` })), schmal && l.vergleich && el('div', { className: 'klein leise', textContent: [l.vergleich, l.vorjahr].filter(Boolean).join(', ') }), l.da ? [legende(l, '12 Monate:'), bild(linien(l, W, Math.max(92, hoch ? H : Math.min(175, H))))] : el('p', { className: 'klein leise', textContent: fehlt(l) }), fusszeile(l))));
  return el('div', { className: 'hausansicht' + (hoch ? ' hoch' : '') }, el('div', { className: 'karte szenenkarte' }, bild(szene(liste, hoch, schmal))), g);
}

// ---------------------------------------------------------------- Auswahl

/** platz: verfügbare Breite in Punkten. Stillgelegte Zähler stehen am Ende. */
export function uebersichtZeigen(art, zaehler, platz) {
  platz = Math.max(260, platz);
  const liste = [...zaehler].sort((a, b) => b.aktiv - a.aktiv).map(z => ({ ...lage(z), haupt: zaehler.find(h => h.id === z.haupt_id) }));
  return ({ zaehlwerk, haus }[art] ?? farbkarten)(liste, platz);
}

const SKIZZE = {
  farbkarten: ['gas', 'wasser', 'strom'].map((f, i) => `<rect x="${6 + i * 38}" y="8" width="34" height="56" rx="5" fill="var(--karte)" stroke="var(--rand)"/><path d="M${6 + i * 38} 32V13a5 5 0 0 1 5-5h24a5 5 0 0 1 5 5v19z" fill="var(--${f})"/>${[10, 16, 8, 13].map((h, n) => `<rect x="${11 + i * 38 + n * 7}" y="${60 - h}" width="4" height="${h}" fill="var(--${f})"/>`).join('')}`).join(''),
  zaehlwerk: ['gas', 'wasser', 'strom'].map((f, i) => `<rect x="${6 + i * 38}" y="8" width="34" height="56" rx="5" fill="var(--karte)" stroke="var(--rand)"/><path d="M${13 + i * 38} 36a11 11 0 1 1 20 0" fill="none" stroke="var(--${f})" stroke-width="4"/><path d="M${23 + i * 38} 32l5-6" stroke="var(--text)" stroke-width="2"/><rect x="${11 + i * 38}" y="46" width="24" height="10" rx="2" fill="#20272d"/>${[0, 1, 2].map(n => `<rect x="${13 + i * 38 + n * 7}" y="48" width="6" height="6" fill="${n > 1 ? '#d23a30' : '#fff'}"/>`).join('')}`).join(''),
  haus: `<rect x="6" y="8" width="110" height="56" rx="5" fill="${ld('#cfe3f5', '#1b2f47')}"/><path d="M6 48h110v11a5 5 0 0 1-5 5H11a5 5 0 0 1-5-5z" fill="${ld('#bda996', '#4b4037')}"/><path d="M42 32h38v26H42z" fill="${ld('#fdfaf5', '#3d3a33')}"/><path d="M36 33 61 14l25 19z" fill="${ld('#54636f', '#77858f')}"/><path d="M6 54h36" stroke="var(--gas)" stroke-width="3"/><path d="M80 54h36" stroke="var(--wasser)" stroke-width="3"/><path d="M80 38q20 0 36-10" fill="none" stroke="var(--strom)" stroke-width="3"/>`,
};
export const uebersichtwahl = (jetzt, tun) => el('div', { className: 'symbolwahl', role: 'group', ariaLabel: 'Übersicht' }, Object.entries(UEBERSICHTEN).map(([art, name]) => el('button', { type: 'button', ariaPressed: String(art === jetzt), onclick: () => tun(art) }, bild(`<svg class="skizze" viewBox="0 0 122 72" width="150" aria-hidden="true">${SKIZZE[art]}</svg>`), name)));

export const THEMEN = [['system', 'Wie das Gerät'], ['hell', 'Hell'], ['dunkel', 'Dunkel']];
export function themaStellen(art) {
  document.documentElement.style.colorScheme = { hell: 'light', dunkel: 'dark' }[art] ?? '';
  for (const m of document.querySelectorAll('meta[name=theme-color]')) m.content = getComputedStyle(document.body).backgroundColor;
}
