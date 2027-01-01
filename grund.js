// Kleine Helfer für die Oberfläche
export const $ = id => document.getElementById(id);

/** Element bauen. Texte landen immer als Text in der Seite, nie als HTML. */
export function el(name, eigenschaften = {}, ...kinder) {
  const e = document.createElement(name);
  for (const [k, v] of Object.entries(eigenschaften)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'farbe') e.style.setProperty('--farbe', `var(--${v})`);
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kinder.flat().filter(k => k !== null && k !== undefined && k !== false));
  return e;
}

export function svg(name, eigenschaften = {}, ...kinder) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [k, v] of Object.entries(eigenschaften)) e.setAttribute(k, v);
  e.append(...kinder.flat().filter(Boolean));
  return e;
}

export const zahl = (w, stellen = 0, mindestens = stellen) => w.toLocaleString('de-DE', { minimumFractionDigits: mindestens, maximumFractionDigits: stellen });
/** Gerundete Menge mit sinnvoll vielen Stellen */
export const menge = w => zahl(w, Math.abs(w) >= 100 ? 0 : Math.abs(w) >= 10 ? 1 : 2);
export const datum = d => `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}`;
export const heute = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
export const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

let uhr;
export function melden(text) {
  const m = $('meldung');
  m.textContent = text;
  m.hidden = false;
  clearTimeout(uhr);
  uhr = setTimeout(() => { m.hidden = true; }, 4000);
}

/** Dialog zeigen. tun() liefert einen Fehlertext, wenn er offen bleiben soll. */
export function dialog(titel, inhalt, knopf, tun, { gefahr = false, links = null } = {}) {
  const d = $('dialog'), fehler = el('p', { className: 'fehler', role: 'alert' });
  const los = el('button', { type: 'submit', className: gefahr ? 'gefahr' : 'haupt', textContent: knopf });
  const f = el('form', { onsubmit: async e => {
    e.preventDefault();
    los.disabled = true;
    fehler.textContent = '';
    const grund = await tun();
    los.disabled = false;
    if (grund) fehler.textContent = grund; else d.close();
  } }, el('h2', { textContent: titel, id: 'dialogtitel' }), inhalt, fehler, el('div', { className: 'unten' }, links, el('button', { type: 'button', textContent: 'Abbrechen', onclick: () => d.close() }), los));
  f.noValidate = true;
  d.setAttribute('aria-labelledby', 'dialogtitel');
  d.replaceChildren(f);
  if (!d.open) d.showModal();
  (f.querySelector('input:not([type=date]),select') ?? (gefahr ? null : los))?.focus();
}
