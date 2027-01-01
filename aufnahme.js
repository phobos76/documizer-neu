// Stand vom Foto erfassen: Foto wählen, Ziffern in den Rahmen schieben, gelesenen Stand prüfen, speichern.
import { el, zahl, heute, melden, dialog } from './grund.js';
import { knopf, wahl, datumsfeld, voll, werkname } from './ansichten.js';
import { symbol, symbolknopf } from './symbole.js';
import { foto, suchen, lesen } from './lesen.js';
import { zahl as alsZahl } from './pruefen.js';
import { tagNr } from './rechnen.js';
import * as L from './speicher.js';

/** Feld, das die Kamera oder die Mediathek öffnet */
export function fotofeld(kamera, text, gewaehlt, beschriftet) {
  const f = el('input', { type: 'file', accept: 'image/*', ariaLabel: text, onchange: () => { const d = f.files[0]; f.value = ''; if (d) gewaehlt(d); } });
  if (kamera) f.setAttribute('capture', 'environment');
  return el('label', { className: 'foto' + (beschriftet ? '' : ' nurbild') }, f, symbol(kamera ? 'kamera' : 'bild'), beschriftet && el('span', { textContent: beschriftet }));
}

/** Aus der Übersicht: erst den Zähler wählen */
export function zaehlerWaehlen(zaehler, gewaehlt) {
  const d = document.getElementById('dialog'), zu = () => d.close();
  d.setAttribute('aria-labelledby', 'dialogtitel');
  d.replaceChildren(el('h2', { id: 'dialogtitel', textContent: 'Welchen Zähler fotografierst du?', tabIndex: -1 }), zaehler.map(z => el('div', { className: 'reihe' }, el('div', {}, el('b', {}, el('span', { className: 'punkt', farbe: z.art }), voll(z))),
    fotofeld(true, `${voll(z)}: Foto aufnehmen`, f => { zu(); gewaehlt(z, f); }, 'Foto'), fotofeld(false, `${voll(z)}: vorhandenes Foto wählen`, f => { zu(); gewaehlt(z, f); })))
    .reduce((a, x) => (a.append(x), a), el('div')), el('div', { className: 'unten' }, knopf('Abbrechen', zu)));
  d.showModal();
  d.querySelector('h2').focus();
}

/** In welchem Bereich liegt der nächste Stand? Als ganze Zahl über die Stellen im Rahmen, [] ohne Vorgeschichte oder kurz vor dem Überlauf. */
export function grenzen(w, am, nachkomma) {
  const vorher = w.staende.filter(s => s.datum < am), l = vorher.at(-1), a = vorher.at(-2);
  if (!l) return [];
  const tage = Math.max(1, tagNr(am) - tagNr(l.datum)), rate = a && a.geraet_id === l.geraet_id && l.wert > a.wert ? (l.wert - a.wert) / (tagNr(l.datum) - tagNr(a.datum)) : 0;
  const oben = l.wert + (rate ? Math.max(5 * rate * tage, 10) : Math.max(l.wert * .5, 100));
  return oben >= 10 ** w.vorkomma ? [] : [Math.floor(l.wert * 10 ** nachkomma), Math.ceil(oben * 10 ** nachkomma)];
}

const SEITEN = { gas: 1.25, wasser: 1, strom: 1.5, sonstige: 1.25 };        // Höhe einer Stelle im Verhältnis zu ihrer Breite
const KENNZAHL = { bezug: '1', einspeisung: '2' };

/** sichern wie bei ablesen() in ansichten.js, fertig() nach dem Speichern */
export async function aufnehmen(z, werk, datei, sichern, fertig) {
  let bild;
  try { bild = await foto(datei); } catch (e) { return melden(e.message); }
  const merk = await L.lesen('werte', 'stellen') ?? {};
  let w = werk ?? z.zaehlwerke[0], mitKomma, mehr = {}, lauf = 0, uhr, form, vonHand = false;
  const c = el('canvas', { className: 'sucher', tabIndex: -1, role: 'img', ariaLabel: 'Dein Foto mit Rahmen für die Ziffern' }), x = c.getContext('2d'), blick = { x: bild.width / 2, y: bild.height / 2, f: 1, w: 0 };
  const stand = el('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', oninput: () => { vonHand = true; mehr = {}; } }), tag = datumsfeld({ value: heute(), max: heute() }), hinweis = el('p', { className: 'klein', role: 'status' }), wahlplatz = el('div');
  const anzahl = () => w.vorkomma + (mitKomma ? w.nachkomma : 0);

  // ---- Sucher: Der Rahmen steht fest, das Foto bewegt sich darunter
  const mass = () => { const b = c.clientWidth || 320, h = c.clientHeight || 240, rb = Math.min(b * .9, (h * .62) / form * anzahl()); return { b, h, rb, rh: rb / anzahl() * form }; };
  const rahmen = () => { const m = mass(); return { x: blick.x, y: blick.y, b: m.rb / blick.f, h: m.rh / blick.f, w: blick.w }; };
  function malen() {
    const { b, h, rb, rh } = mass(), d = Math.min(3, devicePixelRatio || 1), n = anzahl(), l = (b - rb) / 2, o = (h - rh) / 2;
    c.width = b * d; c.height = h * d;
    x.fillStyle = '#111518'; x.fillRect(0, 0, c.width, c.height);
    x.setTransform(d, 0, 0, d, b / 2 * d, h / 2 * d); x.scale(blick.f, blick.f); x.rotate(-blick.w); x.translate(-blick.x, -blick.y);
    x.drawImage(bild, 0, 0);
    x.setTransform(d, 0, 0, d, 0, 0);
    x.fillStyle = '#0008'; x.beginPath(); x.rect(0, 0, b, h); x.rect(l, o, rb, rh); x.fill('evenodd');
    x.strokeStyle = '#fff9'; x.lineWidth = 1; x.beginPath();
    for (let i = 1; i < n; i++) { x.moveTo(l + rb * i / n, o); x.lineTo(l + rb * i / n, o + rh); }
    x.stroke();
    if (mitKomma && w.nachkomma) { x.fillStyle = '#ffb08a'; x.beginPath(); x.arc(l + rb * w.vorkomma / n, o + rh + 7, 3.5, 0, 7); x.fill(); }
    x.strokeStyle = '#5cc6df'; x.lineWidth = 2.5; x.strokeRect(l, o, rb, rh);
  }
  const bewegt = () => { blick.x = Math.min(bild.width, Math.max(0, blick.x)); blick.y = Math.min(bild.height, Math.max(0, blick.y)); blick.f = Math.min(12, Math.max(.1, blick.f)); malen(); clearTimeout(uhr); lauf++; uhr = setTimeout(erkennen, 350); };
  const schieben = (dx, dy) => { const k = Math.cos(blick.w), s = Math.sin(blick.w); blick.x -= (dx * k - dy * s) / blick.f; blick.y -= (dx * s + dy * k) / blick.f; };
  const finger = new Map();
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); finger.set(e.pointerId, [e.clientX, e.clientY]); };
  c.onpointerup = c.onpointercancel = e => finger.delete(e.pointerId);
  c.onpointermove = e => {
    const alt = finger.get(e.pointerId), neu = [e.clientX, e.clientY];
    if (!alt) return;
    const anderer = [...finger].find(([id]) => id !== e.pointerId)?.[1];
    if (anderer) {
      // Zwei Finger: um den ruhenden Finger vergrößern und drehen
      const k = c.getBoundingClientRect(), px = anderer[0] - k.left - k.width / 2, py = anderer[1] - k.top - k.height / 2, v = [alt[0] - anderer[0], alt[1] - anderer[1]], n = [neu[0] - anderer[0], neu[1] - anderer[1]];
      const gr = Math.min(12 / blick.f, Math.max(.1 / blick.f, Math.hypot(...n) / (Math.hypot(...v) || 1))), dreh = Math.atan2(n[1], n[0]) - Math.atan2(v[1], v[0]);
      schieben(-px, -py); blick.f *= gr; blick.w -= dreh; schieben(px, py);
    } else schieben(neu[0] - alt[0], neu[1] - alt[1]);
    finger.set(e.pointerId, neu);
    bewegt();
  };
  c.onwheel = e => { e.preventDefault(); blick.f *= Math.exp(-e.deltaY / 400); bewegt(); };
  const taste = (name, text, tun) => symbolknopf(name, text, () => { tun(); bewegt(); });
  const werkzeug = el('div', { className: 'werkzeug' }, taste('minus', 'Foto verkleinern', () => { blick.f /= 1.15; }), taste('plus', 'Foto vergrößern', () => { blick.f *= 1.15; }), taste('linksdrehen', 'Nach links drehen', () => { blick.w += .035; }), taste('rechtsdrehen', 'Nach rechts drehen', () => { blick.w -= .035; }),
    taste('flacher', 'Rahmen flacher', () => { form = Math.max(.6, form / 1.1); }), taste('hoeher', 'Rahmen höher', () => { form = Math.min(2.6, form * 1.1); }));

  // ---- Lesen
  function eintragen({ text, sicher }) {
    if (vonHand) return;                            // was schon berichtigt wurde, bleibt stehen
    const wert = Number(text) / 10 ** (mitKomma ? w.nachkomma : 0), unsicher = sicher.map((s, i) => s < .6 ? i + 1 : 0).filter(Boolean);
    stand.value = zahl(wert, mitKomma ? w.nachkomma : 0).replaceAll('.', '');
    const zeiger = !mitKomma && w.nachkomma ? ' Nachkommastellen ergänzt du selbst, wenn du sie brauchst.' : '';
    hinweis.textContent = (unsicher.length > anzahl() / 2 ? 'Kaum zu erkennen. Schiebe die Ziffern genauer in den Rahmen oder trage den Stand selbst ein.' : unsicher.length ? `Bitte prüfen, unsicher ${unsicher.length === 1 ? `ist die ${unsicher[0]}. Stelle` : `sind die Stellen ${unsicher.join(', ')}`} von links.` : 'Bitte mit dem Foto vergleichen.') + zeiger;
  }
  const bereich = () => grenzen(w, tag.value || heute(), mitKomma ? w.nachkomma : 0);
  async function erkennen() {
    const nr = ++lauf;
    vonHand = false;
    hinweis.textContent = 'Liest …';
    try { const e = await lesen(bild, rahmen(), anzahl(), bereich()); if (nr === lauf && c.isConnected) eintragen(e); } catch (e) { if (nr === lauf) hinweis.textContent = e.message; }
  }
  function einstellen(neu, komma) {
    w = neu;
    mitKomma = komma ?? merk[w.kennung] ?? (w.nachkomma > 0 && z.art !== 'wasser');
    form ??= SEITEN[z.art];
    const komm = ['ohne', 'mit'];
    wahlplatz.replaceChildren(...[z.zaehlwerke.length > 1 && el('label', {}, 'Zählwerk', el('select', { onchange: e => { einstellen(z.zaehlwerke.find(k => k.id === +e.target.value)); mehr = {}; bewegt(); } }, z.zaehlwerke.map(k => el('option', { value: k.id, textContent: k.name, selected: k === w })))),
      w.nachkomma > 0 && el('div', { className: 'stellen' }, el('span', { textContent: 'Ziffern im Rahmen' }), wahl('Ziffern im Rahmen', [['ohne', `${w.vorkomma}, ohne Komma`], ['mit', `${w.vorkomma} + ${w.nachkomma}`]], komm[+!!mitKomma], a => { einstellen(w, a === 'mit'); merk[w.kennung] = mitKomma; L.schreiben('werte', 'stellen', merk); bewegt(); }))].filter(Boolean));
  }
  einstellen(w);
  dialog(z.zaehlwerke.length > 1 ? voll(z) : werkname(z, w), [c, werkzeug, hinweis, wahlplatz, el('div', { className: 'felder' }, el('label', {}, `Stand in ${z.einheit}`, stand), el('label', {}, 'Abgelesen am', tag))], 'Speichern', async () => {
    try { alsZahl(stand.value); } catch (e) { return e.message; }
    const r = await sichern({ werk: w, zaehlwerk_id: w.id, datum: tag.value, wert: stand.value, ...mehr });
    if (r.frage) { mehr.trotzdem = true; return `${r.frage} Wenn ja, tippe noch einmal auf „Speichern“.`; }
    if (r.fehler) {
      const l = w.staende.filter(s => s.datum < tag.value).at(-1);
      if (l && l.wert > .9 * 10 ** w.vorkomma && r.fehler.startsWith('Der Stand ist kleiner')) { mehr.ueberlauf = true; return `${r.fehler} Ist der Zähler über null gelaufen, tippe noch einmal auf „Speichern“.`; }
      return r.fehler;
    }
    clearTimeout(uhr); lauf++;
    melden('Ein Stand gespeichert.');
    setTimeout(fertig);                             // erst, wenn der Dialog zu ist
  });
  c.focus({ preventScroll: true });
  blick.f = Math.min(c.clientWidth / bild.width, c.clientHeight / bild.height) || 1;
  malen();

  // ---- Digitalanzeigen findet die App selbst
  hinweis.textContent = 'Sucht den Zählerstand …';
  const nr = ++lauf;
  try {
    const moeglich = z.zaehlwerke.map(k => { const n = merk[k.kennung] ?? (k.nachkomma > 0 && z.art !== 'wasser') ? k.nachkomma : 0; return { werk: k, komma: n > 0, anzahl: k.vorkomma + n, grenzen: grenzen(k, heute(), n), kennzahl: z.art === 'strom' ? KENNZAHL[k.richtung] : '' }; });
    const fund = await suchen(bild, moeglich);
    if (nr !== lauf || !c.isConnected) return;
    if (!fund) { hinweis.textContent = 'Schiebe das Foto mit einem Finger und vergrößere und drehe es mit zweien, bis jede Ziffer in einem Kästchen steht.'; return; }
    einstellen(fund.wahl.werk, fund.wahl.komma);
    const r = fund.rahmen;
    form = Math.min(2.6, Math.max(.6, r.h / r.b * anzahl()));
    Object.assign(blick, { x: r.x, y: r.y, w: r.w, f: mass().rb / r.b });
    malen();
    eintragen(fund);
  } catch (e) { if (nr === lauf) hinweis.textContent = e.message; }
}
