// Säulen- und Liniendiagramm für Verbrauch und Kosten
import { $, el, svg, menge, zahl } from './grund.js';

export function zeigen(ziel, oben, unten) {
  const t = $('tipp'), r = (ziel.querySelector?.('.saeule,.ort') ?? ziel).getBoundingClientRect();
  t.replaceChildren(...[oben && el('b', { textContent: oben }), unten].filter(Boolean));
  t.hidden = false;
  if (t.showPopover && t.matches(':popover-open')) t.hidePopover();          // als Popover liegt er auch über Dialogen
  t.showPopover?.();
  t.style.left = Math.max(8, Math.min(innerWidth - t.offsetWidth - 8, r.left + r.width / 2 - t.offsetWidth / 2)) + 'px';
  const y = r.top - t.offsetHeight - (oben ? 24 : 8);
  t.style.top = (y < 8 ? r.bottom + 8 : y) + 'px';
}
export const weg = () => { $('tipp').hidden = true; };
addEventListener('scroll', weg, true);
// Tooltips für alles mit data-tipp, mit Maus und Tastatur
for (const art of ['pointerover', 'focusin']) document.addEventListener(art, e => { const z = e.target.closest?.('[data-tipp]'); if (z && (art === 'focusin' ? z.matches(':focus-visible') : e.pointerType === 'mouse')) zeigen(z, '', z.dataset.tipp); });
for (const art of ['pointerout', 'focusout', 'click']) document.addEventListener(art, e => { if (e.target.closest?.('[data-tipp]')) weg(); });

/** Runde Schritte für die Achse, höchstens fünf Linien */
export function stufen(hoechstes) {
  if (!(hoechstes > 0)) return [0, 1];
  const roh = hoechstes / 4, p = 10 ** Math.floor(Math.log10(roh)), s = [1, 2, 2.5, 5, 10].find(f => f * p >= roh) * p;
  return Array.from({ length: Math.ceil(hoechstes / s - 1e-9) + 1 }, (_, i) => i * s);
}

const kasten = (x, y, b, h, r) => `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + b - r}Q${x + b} ${y} ${x + b} ${y + r}V${y + h}Z`;
const betrag = (w, einheit) => einheit === '€' ? `${zahl(w, 2)} €` : `${menge(w)} ${einheit}`;
const da = p => p.tage + (p.progTage ?? 0) > 0, hoch = p => p.menge + (p.prog ?? 0);

/** punkte: [{ kurz, name, menge, tage, ganz, genau, prog?, progTage?, teile?: [{ name, farbe, menge, prog }] }]. prog ist der erwartete Teil, teile stapelt mehrere Zähler. */
export function diagramm(punkte, { einheit, farbe, titel, klein = false, breite = 820, linie = false }) {
  const schmal = breite < 500, B = klein ? 260 : breite, H = klein ? 56 : schmal ? 230 : 290, links = klein ? 0 : schmal ? 46 : 60, oben = klein ? 2 : 24, unten = klein ? 2 : 28, hoehe = H - oben - unten;
  const hoechstes = Math.max(0, ...punkte.map(hoch)), st = klein ? [0, hoechstes || 1] : stufen(hoechstes), max = st.at(-1), feld = (B - links) / punkte.length, b = Math.max(1.5, Math.min(klein ? 14 : 34, feld - Math.min(6, feld * .3)));
  const s = svg('svg', { viewBox: `0 0 ${B} ${H}`, class: 'bild', role: klein ? 'img' : 'group', 'aria-label': titel });
  s.style.setProperty('--farbe', `var(--${farbe})`);
  const y = w => oben + hoehe - w / max * hoehe, mitte = i => links + feld * (i + .5), text = (x, y, t, mehr = {}) => { const e = svg('text', { x, y, 'text-anchor': 'middle', ...mehr }); e.textContent = t; return e; };
  if (!klein) for (const w of st) s.append(svg('line', { class: 'linie', x1: links, x2: B, y1: y(w), y2: y(w) }), text(links - 8, y(w) + 4, zahl(w, 3, 0), { 'text-anchor': 'end' }));
  const spitze = punkte.findIndex(p => da(p) && hoch(p) === hoechstes);
  if (linie) punkte.forEach((p, i) => {
    const v = punkte[i - 1];
    if (i && da(p) && da(v)) s.append(svg('line', { class: 'kurve' + (p.tage < p.ganz || v.tage < v.ganz ? ' offen' : ''), x1: mitte(i - 1), y1: y(hoch(v)), x2: mitte(i), y2: y(hoch(p)) }));
  });
  punkte.forEach((p, i) => {
    const m = mitte(i), g = svg('g');
    if (linie) { if (da(p)) g.append(svg('circle', { class: 'ort' + (p.tage < p.ganz ? ' offen' : ''), cx: m, cy: y(hoch(p)), r: feld < 14 ? 2 : 4 })); }
    else {
      const schichten = (p.teile ?? [p]).flatMap(t => [[t.menge, 'saeule' + (p.tage < p.ganz && !p.progTage ? ' teil' : ''), t.farbe], [t.prog ?? 0, 'saeule erwartet', t.farbe]]).filter(x => x[0] > 0);
      let w = 0;
      schichten.forEach(([h0, klasse, f], n) => {
        const h = h0 / max * hoehe, letzte = n === schichten.length - 1, luecke = letzte || h < 3 ? 0 : 1;
        w += h0;
        const e = svg('path', { class: klasse, d: kasten(m - b / 2, y(w) + luecke, b, h - luecke, letzte ? Math.min(4, h, b / 2) : 0) });
        if (f) e.style.setProperty('--farbe', `var(--${f})`);
        g.append(e);
      });
    }
    if (!klein) {
      const wert = da(p) ? betrag(hoch(p), einheit) : einheit === '€' ? 'Keine Kosten bekannt' : 'Keine Ablesung', dazu = `${p.name}${erklaerung(p, einheit)}${p.teile?.length > 1 && da(p) ? ': ' + p.teile.filter(t => hoch(t) > 0).map(t => `${t.name} ${betrag(hoch(t), einheit)}`).join(', ') : ''}`;
      g.append(svg('rect', { class: 'flaeche', x: links + feld * i, y: oben, width: feld, height: hoehe }));
      g.setAttribute('tabindex', 0);
      g.setAttribute('role', 'img');
      g.setAttribute('aria-label', `${dazu}: ${wert}`);
      for (const art of ['pointerenter', 'focus']) g.addEventListener(art, () => zeigen(g, wert, dazu));
      g.addEventListener('blur', weg);
      g.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') weg(); });       // nach dem Antippen bleibt er stehen
      if (p.kurz) s.append(text(m, H - 8, p.kurz, schmal && punkte.length > 8 ? { style: 'font-size:10px' } : {}));
      if (i === spitze) s.append(text(Math.min(m, B - 22), y(hoch(p)) - 9, menge(hoch(p)), { class: 'oben' }));
    }
    s.append(g);
  });
  return s;
}

export const erklaerung = (p, einheit = '') => !da(p) ? '' : p.progTage ? p.tage ? `, davon ${betrag(p.prog, einheit)} Prognose` : ', Prognose' : p.tage < p.ganz ? `, erst ${p.tage} von ${p.ganz} Tagen bekannt` : p.genau ? '' : ', anteilig berechnet';
