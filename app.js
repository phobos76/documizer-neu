import { $, el, zahl, datum, heute, melden, dialog } from './grund.js';
import { auswahl, immobilienwahl, offeneEingabe, knopf, bildknopf, voll, werkname, wahl, ablesen, standDialog, verbrauch, zeitvergleich, heizkarte, heizDialog, salzkarte, salzDialog, abrechnung, nachgelagert, preise, kostenseite, staendeliste, symbolwahl, urheber } from './ansichten.js';
import { uebersichtZeigen, uebersichtwahl, ZEITRAEUME, THEMEN, themaStellen } from './uebersichten.js';
import * as F from './fristen.js';
import * as A from './analyse.js';
import { pruefen, geraet, zahl as lies } from './pruefen.js';
import * as D from './dropbox.js';
import * as T from './tresor.js';
import * as L from './speicher.js';
import { symbol as zeichen, symbolknopf } from './symbole.js';
import { fotofeld, zaehlerWaehlen, aufnehmen } from './aufnahme.js';
import { vorhalten } from './lesen.js';

const GEBAUT = '02.01.2027, 17:50';                                // setzt paket.sh
const APPLE = /iP(hone|ad|od)/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;      // das iPad meldet sich als Mac
const ALS_APP = navigator.standalone || matchMedia('(display-mode: standalone)').matches;

let box, schluessel, tresor, daten, ausgang = [], stand = { laeuft: false, fehler: '', neu: false };
const ansicht = {};
const absatz = (t, k = '') => el('p', { textContent: t, className: k });
const schritte = (...t) => el('ol', {}, t.map(x => el('li', { textContent: x })));

// ---------------------------------------------------------------- Symbol

let gelesen = '', eingeklappt = [], staendeZu = [], immobilie = 'alle', symbol = 'dunkel', uebersichtart = 'farbkarten', mittel = '30', thema = 'system';
const bild = (art, px = 192) => `icon-${art === 'hell' ? 'hell-' : ''}${px}.png`;
function symbolStellen(art) {
  symbol = art;
  document.querySelector('link[rel=apple-touch-icon]').href = bild(art, 180);
}
const symbole = neu => symbolwahl([['dunkel', bild('dunkel')], ['hell', bild('hell')]], symbol, async art => { symbolStellen(art); await L.schreiben('werte', 'symbol', art); neu(); });

// ---------------------------------------------------------------- Einrichten

function startseite(titel, ...teile) {
  $('leiste').hidden = true;
  $('seite').style.maxWidth = '';
  $('seite').replaceChildren(el('div', { className: 'start' }, el('img', { src: bild(symbol), alt: '', width: 84, height: 84 }), el('h1', { textContent: titel }), teile, el('p', { id: 's-fehler', className: 'fehler', role: 'alert' })));
}
const startfehler = e => { $('s-fehler').textContent = e.message; };
/** Knopf, der während der Arbeit gesperrt ist und Fehler darunter zeigt */
const tatknopf = (text, tun, klasse = 'haupt') => { const b = knopf(text, async () => { b.disabled = true; try { await tun(); } catch (e) { if ($('s-fehler')) startfehler(e); else melden(e.message); } b.disabled = false; }, klasse); return b; };

function installieren() {
  startseite('Auf den Home-Bildschirm', absatz('So läuft Meterizer im Vollbild und behält seine Daten. Wähle zuerst das Symbol, später lässt es sich auf dem Home-Bildschirm nicht mehr ändern.'), symbole(installieren),
    schritte('Tippe in Safari auf „Teilen“. Je nach iOS-Fassung steckt es hinter den drei Punkten.', 'Wähle „Zum Home-Bildschirm“ und bestätige.', 'Öffne „Meterizer iOS“ dort und mach in der App weiter.'),
    knopf(schluessel ? 'Zurück' : 'Hier im Browser fortfahren', () => schluessel ? (($('leiste').hidden = false), zeigen()) : anmelden()));
}

async function anmelden(meldung = '') {
  const alt = await L.lesen('werte', 'anmeldung') || { appKey: (await L.lesen('werte', 'dropbox'))?.appKey || '', geheim: D.zufall() };
  const feld = id => el('input', { id, autocomplete: 'off', autocapitalize: 'off', spellcheck: false }), key = feld('appkey'), code = feld('code');
  const link = el('a', { className: 'knopf', target: '_blank', rel: 'noopener', textContent: '1. Bei Dropbox anmelden' });
  const adresse = async () => {
    const k = key.value.trim(), gut = /^[a-z0-9]{10,20}$/i.test(k);
    link.setAttribute('aria-disabled', String(!gut));
    if (!gut) return link.removeAttribute('href');
    link.href = await D.anmeldeadresse(k, alt.geheim);
    await L.schreiben('werte', 'anmeldung', { appKey: k, geheim: alt.geheim });
  };
  key.value = alt.appKey;
  key.oninput = adresse;
  startseite('Mit Dropbox verbinden', absatz('Die App sieht nur ihren eigenen Ordner in deiner Dropbox, sonst nichts.'), el('label', {}, 'App-Schlüssel (App key)', key), link,
    absatz('Dropbox zeigt dir danach einen Code. Kopiere ihn, komm hierher zurück und füge ihn ein.', 'klein'), el('label', {}, 'Code von Dropbox', code),
    tatknopf('2. Verbinden', async () => {
      const k = key.value.trim(), c = code.value.trim();
      if (!k || !c) throw new Error('Bitte App-Schlüssel und Code eingeben.');
      let t;
      try { t = await D.einloesen(k, alt.geheim, c); } catch (e) { throw e instanceof D.NeuAnmelden ? new Error('Der Code passt nicht oder ist abgelaufen. Hole dir mit Schritt 1 einen neuen.') : e; }
      await L.schreiben('werte', 'dropbox', { appKey: k, dauertoken: t.refresh_token });
      await L.loeschen('werte', 'anmeldung');
      box = new D.Dropbox(k, t.refresh_token);
      await weiter();
    }));
  if (meldung) startfehler(new Error(meldung));
  await adresse();
}

/** Nach dem Verbinden: Tresor holen und je nach Lage Passwort erfragen oder die Daten zeigen */
async function weiter() {
  let t;
  try { t = JSON.parse(new TextDecoder().decode(await box.datei('/tresor.json'))); } catch (e) {
    if (!(e instanceof D.Fehlt)) throw e;
    await box.liste('');                     // meldet fehlende Rechte gleich hier und nicht erst später
    return startseite('Verbunden', absatz('In deiner Dropbox liegt noch nichts von Meterizer. So geht es am PC weiter:'),
      schritte('Öffne Meterizer und dort „iPhone“.', 'Klicke auf „Abgleich einrichten“, prüfe den Ordner und lege ein Passwort fest.', 'Warte einen Moment, bis Dropbox alles übertragen hat.'), tatknopf('Erneut nachsehen', weiter));
  }
  if (t.art !== 'meterizer') throw new Error('In diesem Dropbox-Ordner liegen Daten eines anderen Programms. Meterizer braucht eine eigene Dropbox-App.');
  tresor = t;
  const da = await L.lesen('werte', 'schluessel');
  if (da?.kennung !== t.kennung) return passwortFragen(!!da);
  schluessel = da.schluessel;
  await oeffnen();
}

function passwortFragen(neu) {
  const pw = el('input', { type: 'password', autocomplete: 'current-password' });
  const los = tatknopf('Entsperren', async () => {
    const s = await T.aufschliessen(tresor, pw.value);
    await L.schreiben('werte', 'schluessel', { schluessel: s, kennung: tresor.kennung });
    for (const a of await L.alle('ausgang')) await L.schreiben('ausgang', a.id, { ...a, oben: false });       // mit dem neuen Schlüssel noch einmal senden
    schluessel = s;
    await oeffnen();
  });
  const f = el('form', { onsubmit: e => { e.preventDefault(); los.click(); } }, el('label', {}, 'Passwort vom PC', pw), los);
  startseite(neu ? 'Neues Passwort' : 'Meterizer iOS', absatz(neu ? 'Am PC wurde das Passwort geändert. Gib das neue einmal ein.' : 'Gib einmal das Passwort ein, das du am PC unter „iPhone“ festgelegt hast.'), f);
  pw.focus();
}

async function oeffnen() {
  ausgang = (await L.alle('ausgang')).sort((a, b) => a.zeit - b.zeit);
  const paket = await L.lesen('werte', 'paket');
  if (paket) try { daten = await T.daten(schluessel, 'daten', paket); } catch { /* alter Schlüssel, der Abgleich holt alles neu */ }
  $('leiste').hidden = false;
  zeigen();
  await abgleichen();
}

// ---------------------------------------------------------------- Abgleichen

let noch = false;
async function abgleichen() {
  if (!schluessel) return;
  if (stand.laeuft) { noch = true; return; }
  stand.laeuft = true;
  noch = false;
  knopfStand();
  let wohin;
  try {
    await senden();
    const roh = await box.datei('/daten.dok');
    daten = await T.daten(schluessel, 'daten', roh);
    await L.schreiben('werte', 'paket', roh);
    await L.schreiben('werte', 'geholt', Date.now());
    if (await quittieren()) await senden();
    stand.fehler = '';
    modelleHolen();
  } catch (e) {
    if (e instanceof T.PasstNicht || e instanceof D.Fehlt) wohin = weiterPruefen;
    else if (e instanceof D.NeuAnmelden) wohin = () => anmelden('Die Verbindung zu Dropbox ist abgelaufen. Bitte verbinde die App neu. Eingetragene Stände bleiben erhalten.');
    stand.fehler = e instanceof D.Offline ? 'Keine Verbindung zu Dropbox. Die App gleicht später von selbst ab.' : e.message;
  }
  stand.laeuft = false;
  stand.geholt = await L.lesen('werte', 'geholt');
  if (wohin) { try { return await wohin(); } catch (e) { stand.fehler = e.message; } }
  zeigenWennFrei();
  if (noch) abgleichen();
}

/** Die Texterkennung einmal im Hintergrund laden, danach geht das Ablesen auch ohne Empfang. */
let modelle = 'fehlt';
async function modelleHolen() {
  if (modelle !== 'fehlt') return;
  modelle = 'laedt';
  try { await vorhalten(); modelle = 'da'; } catch { modelle = 'fehlt'; }
  const p = $('modelle'); if (p) p.textContent = modelltext();
}
const modelltext = () => ({ da: 'Die Texterkennung ist geladen und funktioniert auch ohne Empfang.', laedt: 'Die Texterkennung wird geladen, einmalig rund 28 MB …', fehlt: 'Die Texterkennung ist noch nicht geladen. Das passiert von selbst beim nächsten Abgleich.' })[modelle];

/** Passt der Inhalt nicht zum Schlüssel, gab es am PC ein neues Passwort oder der Abgleich wurde dort ausgeschaltet. */
async function weiterPruefen() {
  const alt = tresor?.kennung ?? (await L.lesen('werte', 'schluessel'))?.kennung;
  let t;
  try { t = JSON.parse(new TextDecoder().decode(await box.datei('/tresor.json'))); } catch (e) {
    if (!(e instanceof D.Fehlt)) throw e;
    stand.fehler = 'In der Dropbox liegt nichts mehr von Meterizer. Ist der Abgleich am PC ausgeschaltet?';
    return zeigenWennFrei();
  }
  if (t.kennung === alt) { stand.fehler = 'Die Daten in der Dropbox sind noch unvollständig. Versuche es gleich noch einmal.'; return zeigenWennFrei(); }
  tresor = t;
  schluessel = null;
  passwortFragen(true);
}

async function senden() {
  for (const a of ausgang.filter(a => !a.oben && !a.fehler && !a.frage)) {
    const { id, oben, fehler, frage, ...rest } = a;
    await box.ablegen(`/e/${id}.dok`, await T.verschliessen(schluessel, 'e/' + id, { fassung: 1, ...rest }));
    if (!ausgang.includes(a)) { await box.entfernen(`/e/${id}.dok`); continue; }                          // inzwischen zurückgezogen
    await merken(a, { oben: true });
  }
}
const merken = (a, neu) => L.schreiben('ausgang', a.id, Object.assign(a, neu));
const verwerfen = async a => { ausgang = ausgang.filter(x => x !== a); await L.loeschen('ausgang', a.id); };

/** Was hat der PC übernommen? true, wenn etwas noch einmal gesendet werden muss. */
async function quittieren() {
  for (const a of ausgang.filter(a => a.oben)) {
    const q = daten.quittungen[a.id];
    if (!q) continue;
    if (q[0] || q[1]) await merken(a, { oben: false, fehler: q[0], frage: q[1] });
    else await verwerfen(a);
  }
  const offen = ausgang.filter(a => a.oben);
  if (!offen.length) return false;
  let da = [];
  try { da = await box.liste('/e'); } catch (e) { if (!(e instanceof D.Fehlt)) throw e; }
  const weg = offen.filter(a => !da.includes(a.id + '.dok'));
  for (const a of weg) await merken(a, { oben: false });                                                   // ohne Quittung verschwunden. Doppelt kommt er am PC nicht an.
  return weg.length > 0;
}

/** Daten vom PC samt den Ständen, die noch unterwegs sind */
function zaehler() {
  return (daten?.zaehler ?? []).map(z => ({ tarife: [], zahlungen: [], ...z, zaehlwerke: z.zaehlwerke.map(w => {
    const meine = ausgang.filter(a => a.werk === w.kennung && !['heizung', 'salz'].includes(a.tat) && !problem(a));
    if (!meine.length) return w;
    const da = w.staende.flatMap(s => {
      const a = meine.find(a => a.tat && a.stand === s.id);
      if (!a || s.datum !== a.alt.datum || s.wert !== a.alt.wert) return [s];                            // schon übernommen oder am PC anders
      return a.tat === 'loeschen' ? [] : [{ ...s, datum: a.datum, wert: a.wert, ueberlauf: a.ueberlauf, notiz: a.notiz ?? '', geraet_id: a.datum === s.datum ? s.geraet_id : geraet(z, a.datum).id, wartet: true, auftrag: a.id }];
    });
    const dazu = meine.filter(a => !a.tat).map(a => ({ id: a.id, auftrag: a.id, datum: a.datum, wert: a.wert, ueberlauf: a.ueberlauf, geraet_id: geraet(z, a.datum).id, notiz: a.notiz ?? '', wartet: true }))
      .filter(a => !da.some(s => s.datum === a.datum && s.geraet_id === a.geraet_id));
    return { ...w, staende: [...da, ...dazu].sort((a, b) => a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : a.geraet_id - b.geraet_id) };
  }) }));
}

// ---------------------------------------------------------------- Ansichten

/** Immobilie wählen. richtung sagt, von wo die neue Seite hereinkommt. */
async function immobilieStellen(wert, richtung = '') {
  if (wert === immobilie || offeneEingabe()) return;
  immobilie = wert;
  zeigen();
  const s = $('seite');
  s.classList.remove('seitlich-links', 'seitlich-rechts');
  if (richtung) { void s.offsetWidth; s.classList.add('seitlich-' + richtung); }
  await L.schreiben('werte', 'immobilie', wert);
}
const umschalter = () => immobilienwahl(daten?.immobilien, auswahl(daten?.immobilien, [], immobilie).ist, wert => immobilieStellen(wert));
const rollt = e => { for (; e && e !== document.body; e = e.parentElement) if (e.scrollWidth > e.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(e).overflowX)) return true; return false; };
let wisch = null;
$('seite').addEventListener('touchstart', e => { const t = e.touches[0]; wisch = e.touches.length === 1 && t.clientX > 28 && t.clientX < innerWidth - 28 && !e.target.closest('input,select') && !rollt(e.target) ? { x: t.clientX, y: t.clientY, zeit: Date.now() } : null; }, { passive: true });      // der Rand gehört der Zurück-Geste von iOS
$('seite').addEventListener('touchend', e => {
  const t = e.changedTouches[0], w = wisch, i = daten?.immobilien ?? [];
  wisch = null;
  if (!w || i.length < 2 || !/^#?(uebersicht|ablesen|kosten)?$/.test(location.hash) || Date.now() - w.zeit > 800) return;
  const dx = t.clientX - w.x, dy = t.clientY - w.y;
  if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
  const reihe = ['alle', ...i.map(x => x.id)], neu = reihe[reihe.indexOf(auswahl(i, [], immobilie).ist) + (dx < 0 ? 1 : -1)];
  if (neu !== undefined) immobilieStellen(neu, dx < 0 ? 'links' : 'rechts');
}, { passive: true });

const wann = t => { const d = new Date(t), h = d.toDateString() === new Date().toDateString(); return (h ? 'heute' : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })) + ', ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr'; };
function knopfStand() { const b = $('b-neu'); if (b) { b.disabled = stand.laeuft; b.classList.toggle('dreht', stand.laeuft); } }
const lage = () => stand.fehler ? el('p', { className: 'warnung', role: 'status', textContent: stand.fehler }) : null;
const problem = a => a.fehler || a.frage;

/** Auf dem iPad den Platz nutzen. Das Haus wird nur so breit, dass auch die Karten darunter noch auf den Bildschirm passen. */
const uebersichtbreite = () => Math.min(innerWidth, uebersichtart === 'haus' ? Math.min(1400, Math.max(760, (innerHeight - 540) / .413)) : 1400);
function uebersicht(liste) {
  const iphone = Math.min(innerWidth, innerHeight) < 600, b = symbolknopf('neu', 'Aktualisieren', abgleichen), mehr = symbolknopf('zahnrad', 'Einstellungen', () => { location.hash = '#einstellungen'; }), aktiv = liste.filter(z => z.aktiv);
  b.id = 'b-neu';
  if (stand.fehler) mehr.append(el('i'));
  return [el('div', { className: 'kopf' }, el('img', { className: 'zeichen', src: bild(symbol), alt: '', width: 40, height: 40 }), el('h1', { textContent: 'Übersicht' }), aktiv.length > 0 && bildknopf('kamera', 'Zähler fotografieren', () => zaehlerWaehlen(aktiv, (z, f) => fotografiert(z, null, f)), 'haupt fotoknopf'), el('div', { className: 'abgleich' }, stand.geholt && el('span', { className: 'klein leise' }, 'Zuletzt aktualisiert', el('br'), wann(stand.geholt)), b, mehr)), lage(), hinweisOffen(), daten && F.fristenstreifen(fristen(), daten.zaehler, daten.kann?.includes('frist') && abhaken), umschalter(), iphone && liste.length > 1 && el('div', { className: 'allezu' }, liste.every(z => eingeklappt.includes(z.id)) ? knopf('Alle ausklappen', () => klappen(liste, false), 'flach') : knopf('Alle einklappen', () => klappen(liste, true), 'flach')),
    !daten ? absatz(stand.laeuft ? 'Daten werden geladen …' : 'Noch keine Daten.', 'leise') : liste.length ? uebersichtZeigen(uebersichtart, liste, uebersichtbreite() - 32, daten.immobilien, iphone ? { zu: eingeklappt, stellen: (nr, zu) => klappen([{ id: nr }], zu) } : null, +mittel) : absatz(daten.zaehler.length ? 'Dieser Immobilie ist noch kein Zähler zugeordnet.' : 'Lege am PC zuerst deine Zähler an.')];
}
/** Zähler in der Übersicht auf eine Zeile verkürzen, nur am iPhone. Die Seite bleibt dabei stehen. */
async function klappen(liste, zu) {
  const ids = liste.map(z => z.id);
  eingeklappt = [...eingeklappt.filter(n => !ids.includes(n)), ...zu ? ids : []];
  const y = scrollY;
  zeigen();
  scrollTo(0, y);
  await L.schreiben('werte', 'eingeklappt', eingeklappt);
}
/** Erinnerungen vom PC ohne die Termine, die hier schon abgehakt und noch unterwegs sind */
const fristen = () => F.mitSalz(daten?.fristen, daten?.zaehler ?? []).filter(f => !ausgang.some(a => !problem(a) && (f.salz ? a.tat === 'salz' && daten.zaehler.find(z => z.id === f.salz).zaehlwerke.some(w => w.kennung === a.werk) : a.tat === 'frist' && a.frist === f.id && a.faellig === f.faellig)));
async function abhaken(f) {
  if (f.salz) { const z = daten.zaehler.find(z => z.id === f.salz); return daten.kann?.includes('salz') ? salzDialog(z, null, d => salzen(z, d)) : undefined; }
  await eintragen({ tat: 'frist', frist: f.id, faellig: f.faellig, titel: f.titel, datum: heute() });
  melden('Erledigt. Der PC übernimmt es beim nächsten Abgleich.');
  zeigen();
  abgleichen();
}
async function salzen(z, d) {
  let kg, preis = null;
  try { kg = d.kg.trim() ? lies(d.kg) : 0; if (d.preis.trim()) preis = lies(d.preis); } catch (e) { return e.message; }
  if (!d.datum || d.datum > heute()) return 'Bitte ein gültiges Datum eingeben, das nicht in der Zukunft liegt.';
  if (!(kg > 0 && kg <= 1000)) return 'Bitte prüfe die Menge in kg.';
  if (preis > 10000) return 'Bitte prüfe den Preis.';
  await eintragen({ tat: 'salz', werk: z.zaehlwerke[0].kennung, ...d, kg, preis });
  melden('Gespeichert. Der PC übernimmt es beim nächsten Abgleich.');
  zeigen();
  abgleichen();
}
async function heizen(z, an, am) {
  await eintragen({ tat: 'heizung', werk: z.zaehlwerke[0].kennung, an, datum: am });
  melden('Gespeichert. Der PC übernimmt es beim nächsten Abgleich.');
  zeigen();
  abgleichen();
}
/** Kalenderdatei weitergeben. Ohne Teilen-Menü wird sie geladen. */
async function inKalender() {
  const datei = new File([F.kalenderdatei(fristen(), daten.zaehler)], 'Meterizer Erinnerungen.ics', { type: 'text/calendar' });
  if (navigator.canShare?.({ files: [datei] })) { try { await navigator.share({ files: [datei] }); } catch (e) { if (e.name !== 'AbortError') melden('Das Teilen hat nicht geklappt.'); } return; }
  const url = URL.createObjectURL(datei);
  el('a', { href: url, download: datei.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
const zurueck = () => el('a', { className: 'zurueck', href: '#uebersicht', textContent: '‹ Übersicht' });
function fristenSeite() {
  const l = fristen(), unter = ausgang.filter(a => a.tat === 'frist');
  return [el('div', { className: 'kopf' }, el('h1', { textContent: 'Erinnerungen' }), l.some(f => !f.fertig) && F.kalenderknopf(inKalender)), lage(), unter.length > 0 && unterwegs(unter, unter.some(problem) ? 'Bitte prüfen' : 'Unterwegs zum PC'),
    ...l.length ? F.fristenliste(l, daten.zaehler, { erledigen: daten.kann?.includes('frist') && abhaken }) : [!unter.length && absatz('Es gibt noch keine Erinnerungen. Lege sie am PC an.')], absatz('Anlegen und ändern kannst du Erinnerungen am PC. Die App erinnert dich nur, wenn du sie öffnest. Mit „In den Kalender“ erinnert dich auch der Kalender.', 'klein leise')];
}
const analyseLesen = () => { if (daten?.analyse && daten.analyse.zeit !== gelesen) L.schreiben('werte', 'analyse_gelesen', gelesen = daten.analyse.zeit); };
/** Akzeptierte Hinweise, auch die, von denen der PC noch nichts weiß */
const akzeptiert = () => [...daten?.akzeptiert ?? [], ...ausgang.filter(a => a.tat === 'akzeptiert' && !problem(a)).map(a => ({ schluessel: a.schluessel, wert: a.wert, titel: a.titel, am: a.datum }))];
async function akzeptieren(b) {
  await eintragen({ tat: 'akzeptiert', schluessel: b.schluessel, wert: b.wert, titel: b.name && !b.titel.includes(b.name) ? `${b.name}: ${b.titel}` : b.titel, datum: heute() });
  melden('Akzeptiert. Der PC übernimmt es beim nächsten Abgleich.');
  zeigen();
  abgleichen();
}
const analyseSeite = () => (analyseLesen(), [el('div', { className: 'kopf' }, el('h1', { textContent: 'Analyse' })), lage(), ...daten?.zaehler?.length ? A.analyseZeigen(daten.analyse ?? undefined, A.auswerten({ ...daten, zaehler: zaehler(), akzeptiert: akzeptiert() }), daten.zaehler.map(z => z.id), { ios: true, akzeptieren: daten.kann?.includes('akzeptieren') && akzeptieren }) : [absatz('Noch keine Analyse. Der PC erstellt sie, sobald Meterizer dort geöffnet ist.')]]);
const hinweisOffen = () => ausgang.some(problem) ? el('a', { className: 'warnung', href: '#ablesen', style: 'display:block;text-decoration:none', textContent: 'Der PC konnte eine Eingabe nicht übernehmen. Tippe hier, um sie zu prüfen.' }) : null;

/** Stand prüfen und für den PC vormerken. Antwort wie am PC: { ok }, { fehler } oder { frage }. */
async function sichern({ werk, zaehlwerk_id, ...d }) {
  const z = zaehler().find(z => z.zaehlwerke.some(w => w.id === werk.id)), w = z?.zaehlwerke.find(w => w.id === werk.id);
  if (!w) return { fehler: 'Diesen Zähler gibt es am PC nicht mehr.' };
  const r = pruefen(z, w, d);
  if (!('ok' in r)) return r;
  await eintragen({ werk: w.kennung, datum: d.datum, wert: r.ok, trotzdem: !!d.trotzdem, ueberlauf: r.ueberlauf });
  return { ok: 1 };
}
/** Ändert oder löscht (neu = null) einen Stand und merkt das für den PC vor. Antwort wie sichern(). */
async function nachtragen(z, w, s, neu) {
  let d = null;
  if (neu) {
    const jetzt = zaehler().find(x => x.id === z.id), wj = jetzt?.zaehlwerke.find(x => x.id === w.id);
    if (!wj) return { fehler: 'Diesen Zähler gibt es am PC nicht mehr.' };
    const r = pruefen(jetzt, wj, neu, s);
    if (!('ok' in r)) return r;
    d = { datum: neu.datum, wert: r.ok, ueberlauf: r.ueberlauf, notiz: neu.notiz.trim(), trotzdem: !!neu.trotzdem };
  }
  const a = s.auftrag && ausgang.find(x => x.id === s.auftrag);      // eine Eingabe, die noch unterwegs ist, wird ersetzt
  if (s.auftrag && !a) return schonDort();
  if (a?.oben) try { if (!await box.entfernen(`/e/${a.id}.dok`)) return schonDort(); } catch (e) { return { fehler: e instanceof D.Offline ? 'Dieser Stand ist schon unterwegs zum PC. Ändern kannst du ihn erst wieder mit Verbindung.' : e.message }; }
  const bezug = a ? a.tat && { stand: a.stand, alt: a.alt } : { stand: s.id, alt: { datum: s.datum, wert: s.wert } };
  if (d) await eintragen({ werk: w.kennung, ...bezug ? { tat: 'aendern', ...bezug } : {}, ...d });
  else if (bezug) await eintragen({ werk: w.kennung, tat: 'loeschen', ...bezug, ...bezug.alt });
  if (a) await verwerfen(a);
  zeigen();
  abgleichen();
  return { ok: 1 };
}
const schonDort = () => { abgleichen(); return { fehler: 'Der PC hat diesen Stand gerade übernommen. Warte einen Moment und öffne ihn dann noch einmal.' }; };
const fotografiert = (z, w, datei) => aufnehmen(z, w, datei, sichern, () => { zeigenWennFrei(); abgleichen(); });

function ablesenSeite(liste) {
  const teile = [el('div', { className: 'kopf' }, el('h1', { textContent: 'Ablesen' })), umschalter(), lage()];
  if (ausgang.some(problem)) teile.push(unterwegs(ausgang.filter(problem), 'Bitte prüfen'));
  teile.push(liste.some(z => z.aktiv) ? ablesen(liste, sichern, gut => { if (gut) abgleichen(); zeigenWennFrei(); }, (z, w) => [fotofeld(true, `${werkname(z, w)}: Foto aufnehmen`, f => fotografiert(z, w, f)), fotofeld(false, `${werkname(z, w)}: vorhandenes Foto wählen`, f => fotografiert(z, w, f))]) : absatz(!daten ? 'Noch keine Daten vom PC.' : daten.zaehler.length ? 'Dieser Immobilie ist noch kein Zähler zugeordnet.' : 'Lege am PC zuerst deine Zähler an.'));
  const offen = ausgang.filter(a => !problem(a));
  if (offen.length) teile.push(unterwegs(offen, 'Unterwegs zum PC'));
  return teile;
}

async function eintragen(d) {
  const a = { id: [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join(''), zeit: Date.now(), oben: false, ...d };
  await L.schreiben('ausgang', a.id, a);
  ausgang.push(a);
}

function unterwegs(liste, titel) {
  const name = a => { if (a.tat === 'akzeptiert') return [a.titel, '']; if (a.tat === 'frist') return [a.titel, datum(a.faellig)]; for (const z of daten?.zaehler ?? []) for (const w of z.zaehlwerke) if (w.kennung === a.werk) return ['heizung', 'salz'].includes(a.tat) ? [voll(z), ''] : [werkname(z, w), `${zahl(a.wert, w.nachkomma)} ${z.einheit}`]; return ['Unbekannter Zähler', zahl(a.wert, 3)]; };
  const zurueck = async a => {
    try {
      if (a.oben && !await box.entfernen(`/e/${a.id}.dok`)) { melden('Der PC hat das schon übernommen. Ändern kannst du den Stand beim Zähler.'); return abgleichen(); }
      await verwerfen(a);
      zeigen();
    } catch (e) { melden(e.message); }
  };
  return el('section', { className: 'karte' }, el('h2', { textContent: titel }), liste.sort((a, b) => a.zeit - b.zeit).map(a => { const [n, w] = name(a); return el('div', { className: 'reihe' },
    el('div', {}, el('b', { textContent: n }), el('div', { textContent: a.tat === 'akzeptiert' ? 'Hinweis der Analyse akzeptiert' : a.tat === 'frist' ? `Erledigt, Termin ${w}` : a.tat === 'heizung' ? `Heizung ${a.an ? 'eingeschaltet' : 'ausgeschaltet'} am ${datum(a.datum)}` : a.tat === 'salz' ? `${zahl(a.kg, 2, 0)} kg Salz nachgefüllt am ${datum(a.datum)}` : a.tat === 'loeschen' ? `Löschen: ${w} am ${datum(a.datum)}` : a.tat ? `Ändern in ${w} am ${datum(a.datum)}` : `${w} am ${datum(a.datum)}` }), el('div', { className: problem(a) ? 'fehler' : 'klein leise', textContent: problem(a) || (a.oben ? 'In der Dropbox, wartet auf den PC' : 'Wird bei Verbindung gesendet') })),
    a.frage && knopf('Stimmt', async () => { const { id, zeit, oben, fehler, frage, ...rest } = a; await eintragen({ ...rest, trotzdem: true }); await verwerfen(a); zeigen(); abgleichen(); }), knopf(problem(a) ? 'Verwerfen' : 'Zurücknehmen', () => zurueck(a), 'flach gefahr')); }));
}

function einzeln(z) {
  const haupt = daten.zaehler.find(h => h.id === z.haupt_id), kann = daten.kann?.includes('aendern');      // ein älterer PC hielte die Änderung für einen neuen Stand
  const weg = (w, s) => dialog('Stand löschen?', absatz(`${datum(s.datum)}: ${zahl(s.wert, w.nachkomma)} ${z.einheit}`), 'Löschen', async () => (await nachtragen(z, w, s, null)).fehler, { gefahr: true });
  return [el('a', { className: 'zurueck', href: '#uebersicht', textContent: '‹ Übersicht' }), el('div', { className: 'kopf' }, el('h1', {}, el('span', { className: 'punkt', farbe: z.art }), voll(z))), verbrauch(z, ansicht[z.id] ??= {}, zeigen, haupt), zeitvergleich(z, ansicht[z.id]), ...haupt ? nachgelagert(z, haupt) : [abrechnung(z, ansicht[z.id], zeigen, null, daten.zaehler), ...z.tarife.length || z.zahlungen.length ? preise(z) : []], z.art === 'gas' && (z.heizzeiten?.length > 0 || daten.kann?.includes('heizung')) && heizkarte(z, { schalten: daten.kann?.includes('heizung') && (an => heizDialog(an, am => heizen(z, an, am))) }, ausgang.some(a => a.tat === 'heizung' && !problem(a) && a.werk === z.zaehlwerke[0].kennung)), z.art === 'wasser' && !haupt && (z.salz?.length > 0 || daten.kann?.includes('salz')) && salzkarte(z, daten.zaehler, { eintragen: daten.kann?.includes('salz') && (() => salzDialog(z, null, d => salzen(z, d))) }, ausgang.filter(a => a.tat === 'salz' && a.werk === z.zaehlwerke[0].kennung && !problem(a)).length), staendeliste(z, kann && ((w, s) => [symbolknopf('stift', 'Ändern', () => standDialog(z, w, s, ({ werk, ...d }) => nachtragen(z, w, s, d))), symbolknopf('tonne', 'Löschen', () => weg(w, s), 'gefahr')]), { zu: staendeZu.includes(z.id), stellen: zu => { staendeZu = [...staendeZu.filter(n => n !== z.id), ...zu ? [z.id] : []]; L.schreiben('werte', 'staende_zu', staendeZu); } }),
    z.fremd && absatz('Diese Immobilie führt ein anderes Meterizer. Was du hier einträgst, gibt dein PC dorthin weiter.', 'klein leise'), absatz(z.fremd ? 'Preise und Abschläge lassen sich nur dort ändern.' : kann ? 'Preise und Abschläge änderst du am PC.' : 'Stände kannst du hier ändern, sobald am PC die neue Fassung von Meterizer läuft.', 'klein leise')].filter(Boolean);
}

function einstellungen() {
  return [zurueck(), el('div', { className: 'kopf' }, el('h1', { textContent: 'Einstellungen' })),
    el('section', { className: 'karte' }, el('h2', { textContent: 'Abgleich' }), lage(), absatz(stand.geholt ? `Zuletzt aktualisiert: ${wann(stand.geholt)}` : 'Noch nicht abgeglichen.'), daten && absatz(`Letzte Änderung am PC: ${wann(daten.zeit)}`),
      absatz('Neue Stände gehen verschlüsselt in deine Dropbox. Der PC übernimmt sie, sobald Meterizer dort läuft.', 'klein leise'), Object.assign(bildknopf('neu', 'Aktualisieren', abgleichen), { id: 'b-neu' })),
    el('section', { className: 'karte' }, el('h2', { textContent: 'Übersicht' }), uebersichtwahl(uebersichtart, async art => { uebersichtart = art; zeigen(); await L.schreiben('werte', 'uebersicht', art); }), el('p', { className: 'zeitwahl' }, el('span', { textContent: 'Verbrauch pro Tag im Durchschnitt über' }), wahl('Zeitraum', ZEITRAEUME, mittel, async w => { mittel = w; zeigen(); await L.schreiben('werte', 'mittel', w); }))),
    el('section', { className: 'karte' }, el('h2', { textContent: 'Design' }), el('p', {}, wahl('Design', THEMEN, thema, async art => { themaStellen(thema = art); zeigen(); await L.schreiben('werte', 'thema', art); }))),
    el('section', { className: 'karte' }, el('h2', { textContent: 'Symbol in der App' }), symbole(zeigen), absatz('Auf dem Home-Bildschirm bleibt das Symbol, das du beim Hinzufügen gewählt hast.', 'klein leise')),
    APPLE && !ALS_APP && el('section', { className: 'karte' }, el('h2', { textContent: 'Home-Bildschirm' }), absatz('Lege Meterizer iOS mit dem Symbol deiner Wahl auf den Home-Bildschirm.'), knopf('Symbol wählen und hinzufügen …', installieren)),
    el('section', { className: 'karte' }, el('h2', { textContent: 'Ablesen per Foto' }), el('p', { id: 'modelle', textContent: modelltext() }), absatz('Deine Fotos werden nur auf diesem Gerät gelesen. Die App speichert und sendet sie nicht.', 'klein leise')),
    el('section', { className: 'karte' }, el('h2', { textContent: 'Dieses Gerät' }), absatz('Abmelden löscht alle Daten der App auf diesem Gerät und ihren Zugang zu deiner Dropbox. Am PC und in der Dropbox bleibt alles erhalten.'), knopf('Abmelden …', abmelden, 'gefahr')),
    urheber(GEBAUT)];       // unten in den Einstellungen wie in Documizer iOS
}

function abmelden() {
  const n = ausgang.length;
  dialog('Abmelden und löschen?', [n > 0 && el('p', { className: 'fehler', textContent: n === 1 ? 'Ein Stand ist noch nicht beim PC angekommen und kann verloren gehen.' : `${n} Stände sind noch nicht beim PC angekommen und können verloren gehen.` }), absatz('Zum Weiternutzen verbindest du die App neu und gibst das Passwort wieder ein.')].filter(Boolean), 'Abmelden', async () => {
    try { await box.widerrufen(); } catch (e) { return e instanceof D.Offline ? 'Zum Abmelden braucht die App eine Internetverbindung.' : e.message; }
    await L.leeren('werte');
    await L.leeren('ausgang');
    schluessel = daten = box = tresor = null;
    ausgang = [];
    stand = { laeuft: false, fehler: '' };
    location.hash = '';
    anmelden();
  }, { gefahr: true });
}

// ---------------------------------------------------------------- Rahmen

function zeigen() {
  if (!schluessel) return;
  const [bereich, nr] = (location.hash.slice(1) || 'uebersicht').split('/'), liste = zaehler(), z = bereich === 'zaehler' && liste.find(x => x.id === +nr);
  const sicht = auswahl(daten?.immobilien, liste, immobilie).liste;
  const teile = z ? einzeln(z) : bereich === 'ablesen' ? ablesenSeite(sicht) : bereich === 'einstellungen' ? einstellungen() : bereich === 'fristen' ? fristenSeite() : bereich === 'analyse' ? analyseSeite() : bereich === 'kosten' ? [el('div', { className: 'kopf' }, el('h1', { textContent: 'Kosten' })), umschalter(), ...kostenseite(sicht, ansicht.kosten ??= {}, zeigen)] : uebersicht(sicht);
  $('tipp').hidden = true;
  $('seite').style.maxWidth = `${z || ['kosten', 'fristen', 'analyse'].includes(bereich) ? 1100 : ['ablesen', 'einstellungen'].includes(bereich) ? 760 : uebersichtbreite()}px`;
  $('seite').replaceChildren(...teile.filter(Boolean));
  $('punkt-mehr').hidden = !stand.fehler || bereich === 'uebersicht';
  const n = F.anstehend(fristen()).length, neu = daten?.analyse && daten.analyse.zeit !== gelesen;
  Object.assign($('punkt-fristen'), { hidden: !n, textContent: n || '' });
  $('punkt-analyse').hidden = !neu;
  knopfStand();
  for (const a of document.querySelectorAll('nav a')) a.hash === `#${['ablesen', 'kosten', 'fristen', 'analyse'].includes(bereich) ? bereich : 'uebersicht'}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
}
/** Nach einem Abgleich im Hintergrund nichts überschreiben, was gerade eingegeben wird */
function zeigenWennFrei() {
  if ($('dialog').open || [...document.querySelectorAll('.ablesung input:not([type=file])')].some(f => f.value || f === document.activeElement)) return knopfStand();
  zeigen();
}
addEventListener('hashchange', () => { zeigen(); scrollTo(0, 0); $('seite').focus({ preventScroll: true }); });
addEventListener('online', abgleichen);
let breit = innerWidth, drehuhr;
addEventListener('resize', () => { if (innerWidth === breit || innerWidth < 200) return; breit = innerWidth; clearTimeout(drehuhr); drehuhr = setTimeout(() => schluessel && !$('leiste').hidden && zeigenWennFrei(), 150); });      // iPad gedreht oder geteilt
document.addEventListener('visibilitychange', () => { if (!document.hidden) abgleichen(); });
document.addEventListener('pointerdown', e => { if (!e.target.closest('.bild')) $('tipp').hidden = true; });

async function start() {
  await L.oeffnen();
  symbolStellen(await L.lesen('werte', 'symbol') ?? 'dunkel');
  uebersichtart = await L.lesen('werte', 'uebersicht') ?? uebersichtart; mittel = await L.lesen('werte', 'mittel') ?? mittel;
  immobilie = await L.lesen('werte', 'immobilie') ?? immobilie;
  eingeklappt = await L.lesen('werte', 'eingeklappt') ?? eingeklappt;
  staendeZu = await L.lesen('werte', 'staende_zu') ?? staendeZu;
  gelesen = await L.lesen('werte', 'analyse_gelesen') ?? gelesen;
  themaStellen(thema = await L.lesen('werte', 'thema') ?? thema);
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => themaStellen(thema));
  navigator.serviceWorker?.register('sw.js').catch(() => {});
  navigator.storage?.persist?.().catch(() => {});
  const zugang = await L.lesen('werte', 'dropbox'), da = await L.lesen('werte', 'schluessel');
  stand.geholt = await L.lesen('werte', 'geholt');
  if (!zugang) return APPLE && !ALS_APP && !await L.lesen('werte', 'anmeldung') ? installieren() : anmelden();
  box = new D.Dropbox(zugang.appKey, zugang.dauertoken);
  if (da) { schluessel = da.schluessel; return oeffnen(); }
  startseite('Meterizer iOS', absatz('Einen Moment …'));
  try { await weiter(); } catch (e) { if (e instanceof D.NeuAnmelden) return anmelden(e.message); startseite('Meterizer iOS', tatknopf('Erneut versuchen', weiter), knopf('Neu mit Dropbox verbinden', () => anmelden())); startfehler(e); }
}
start().catch(e => { startseite('Meterizer iOS', absatz('Die App konnte nicht starten.')); startfehler(e); });
