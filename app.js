import { $, el, zahl, datum, melden, dialog } from './grund.js';
import { knopf, bildknopf, urheber, werkname, wahl, ablesen, verbrauch, abrechnung, nachgelagert, preise, kostenseite, staendeliste, symbolwahl } from './ansichten.js';
import { uebersichtZeigen, uebersichtwahl, THEMEN, themaStellen } from './uebersichten.js';
import { pruefen, geraet } from './pruefen.js';
import * as D from './dropbox.js';
import * as T from './tresor.js';
import * as L from './speicher.js';
import { symbol as zeichen, symbolknopf } from './symbole.js';
import { fotofeld, zaehlerWaehlen, aufnehmen } from './aufnahme.js';
import { vorhalten } from './lesen.js';

const GEBAUT = '01.01.2027, 13:51';                                // setzt paket.sh
const APPLE = /iP(hone|ad|od)/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;      // das iPad meldet sich als Mac
const ALS_APP = navigator.standalone || matchMedia('(display-mode: standalone)').matches;

let box, schluessel, tresor, daten, ausgang = [], stand = { laeuft: false, fehler: '', neu: false };
const ansicht = {};
const absatz = (t, k = '') => el('p', { textContent: t, className: k });
const schritte = (...t) => el('ol', {}, t.map(x => el('li', { textContent: x })));

// ---------------------------------------------------------------- Symbol

let symbol = 'dunkel', uebersichtart = 'farbkarten', thema = 'system';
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
  $('seite').replaceChildren(el('div', { className: 'start' }, el('img', { src: bild(symbol), alt: '', width: 84, height: 84 }), el('h1', { textContent: titel }), teile, el('p', { id: 's-fehler', className: 'fehler', role: 'alert' }), urheber(GEBAUT)));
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
  ausgang = await L.alle('ausgang');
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
    const { id, werk, datum, wert, trotzdem, ueberlauf } = a;
    await box.ablegen(`/e/${id}.dok`, await T.verschliessen(schluessel, 'e/' + id, { fassung: 1, werk, datum, wert, trotzdem, ueberlauf }));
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
    const dazu = ausgang.filter(a => a.werk === w.kennung && !a.fehler && !a.frage).map(a => ({ id: a.id, datum: a.datum, wert: a.wert, ueberlauf: a.ueberlauf, geraet_id: geraet(z, a.datum).id, notiz: '', wartet: true }))
      .filter(a => !w.staende.some(s => s.datum === a.datum && s.geraet_id === a.geraet_id));
    return dazu.length ? { ...w, staende: [...w.staende, ...dazu].sort((a, b) => a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : a.geraet_id - b.geraet_id) } : w;
  }) }));
}

// ---------------------------------------------------------------- Ansichten

const wann = t => { const d = new Date(t), h = d.toDateString() === new Date().toDateString(); return (h ? 'heute' : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })) + ', ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr'; };
function knopfStand() { const b = $('b-neu'); if (b) { b.disabled = stand.laeuft; b.classList.toggle('dreht', stand.laeuft); } }
const lage = () => stand.fehler ? el('p', { className: 'warnung', role: 'status', textContent: stand.fehler }) : null;
const problem = a => a.fehler || a.frage;

/** Auf dem iPad den Platz nutzen. Das Haus wird nur so breit, dass auch die Karten darunter noch auf den Bildschirm passen. */
const uebersichtbreite = () => Math.min(innerWidth, uebersichtart === 'haus' ? Math.min(1400, Math.max(760, (innerHeight - 540) / .413)) : 1400);
function uebersicht(liste) {
  const b = symbolknopf('neu', 'Aktualisieren', abgleichen), aktiv = liste.filter(z => z.aktiv);
  b.id = 'b-neu';
  return [el('div', { className: 'kopf' }, el('img', { className: 'zeichen', src: bild(symbol), alt: '', width: 40, height: 40 }), el('h1', { textContent: 'Übersicht' }), aktiv.length > 0 && bildknopf('kamera', 'Zähler fotografieren', () => zaehlerWaehlen(aktiv, (z, f) => fotografiert(z, null, f)), 'haupt fotoknopf'), b), lage(), hinweisOffen(),
    !daten ? absatz(stand.laeuft ? 'Daten werden geladen …' : 'Noch keine Daten.', 'leise') : liste.length ? uebersichtZeigen(uebersichtart, liste, uebersichtbreite() - 32) : absatz('Lege am PC zuerst deine Zähler an.'),
    stand.geholt && absatz(`Zuletzt aktualisiert: ${wann(stand.geholt)}`, 'klein leise')];
}
const hinweisOffen = () => ausgang.some(problem) ? el('a', { className: 'warnung', href: '#ablesen', style: 'display:block;text-decoration:none', textContent: 'Der PC konnte einen Stand nicht übernehmen. Tippe hier, um ihn zu prüfen.' }) : null;

/** Stand prüfen und für den PC vormerken. Antwort wie am PC: { ok }, { fehler } oder { frage }. */
async function sichern({ werk, zaehlwerk_id, ...d }) {
  const z = zaehler().find(z => z.zaehlwerke.some(w => w.id === werk.id)), w = z?.zaehlwerke.find(w => w.id === werk.id);
  if (!w) return { fehler: 'Diesen Zähler gibt es am PC nicht mehr.' };
  const r = pruefen(z, w, d);
  if (!('ok' in r)) return r;
  await eintragen({ werk: w.kennung, datum: d.datum, wert: r.ok, trotzdem: !!d.trotzdem, ueberlauf: r.ueberlauf });
  return { ok: 1 };
}
const fotografiert = (z, w, datei) => aufnehmen(z, w, datei, sichern, () => { zeigenWennFrei(); abgleichen(); });

function ablesenSeite(liste) {
  const teile = [el('div', { className: 'kopf' }, el('h1', { textContent: 'Ablesen' })), lage()];
  if (ausgang.some(problem)) teile.push(unterwegs(ausgang.filter(problem), 'Bitte prüfen'));
  teile.push(liste.some(z => z.aktiv) ? ablesen(liste, sichern, gut => { if (gut) abgleichen(); zeigenWennFrei(); }, (z, w) => [fotofeld(true, `${werkname(z, w)}: Foto aufnehmen`, f => fotografiert(z, w, f)), fotofeld(false, `${werkname(z, w)}: vorhandenes Foto wählen`, f => fotografiert(z, w, f))]) : absatz(daten ? 'Lege am PC zuerst deine Zähler an.' : 'Noch keine Daten vom PC.'));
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
  const name = a => { for (const z of daten?.zaehler ?? []) for (const w of z.zaehlwerke) if (w.kennung === a.werk) return [werkname(z, w), `${zahl(a.wert, w.nachkomma)} ${z.einheit}`]; return ['Unbekannter Zähler', zahl(a.wert, 3)]; };
  const zurueck = async a => {
    try {
      if (a.oben && !await box.entfernen(`/e/${a.id}.dok`)) { melden('Der PC hat diesen Stand schon übernommen. Ändern kannst du ihn dort.'); return abgleichen(); }
      await verwerfen(a);
      zeigen();
    } catch (e) { melden(e.message); }
  };
  return el('section', { className: 'karte' }, el('h2', { textContent: titel }), liste.sort((a, b) => a.zeit - b.zeit).map(a => { const [n, w] = name(a); return el('div', { className: 'reihe' },
    el('div', {}, el('b', { textContent: n }), el('div', { textContent: `${w} am ${datum(a.datum)}` }), el('div', { className: problem(a) ? 'fehler' : 'klein leise', textContent: problem(a) || (a.oben ? 'In der Dropbox, wartet auf den PC' : 'Wird bei Verbindung gesendet') })),
    a.frage && knopf('Stimmt', async () => { const { werk, datum, wert, ueberlauf } = a; await eintragen({ werk, datum, wert, ueberlauf, trotzdem: true }); await verwerfen(a); zeigen(); abgleichen(); }), knopf(problem(a) ? 'Verwerfen' : 'Löschen', () => zurueck(a), 'flach gefahr')); }));
}

function einzeln(z) {
  const haupt = daten.zaehler.find(h => h.id === z.haupt_id);
  return [el('a', { className: 'zurueck', href: '#uebersicht', textContent: '‹ Übersicht' }), el('div', { className: 'kopf' }, el('h1', {}, el('span', { className: 'punkt', farbe: z.art }), z.name)), verbrauch(z, ansicht[z.id] ??= {}, zeigen), ...haupt ? nachgelagert(z, haupt) : [abrechnung(z, ansicht[z.id], zeigen, null, daten.zaehler), ...z.tarife.length || z.zahlungen.length ? preise(z) : []], staendeliste(z),
    absatz('Stände, Preise und Abschläge änderst du am PC.', 'klein leise')];
}

function einstellungen() {
  return [el('div', { className: 'kopf' }, el('h1', { textContent: 'Einstellungen' })),
    el('section', { className: 'karte' }, el('h2', { textContent: 'Abgleich' }), lage(), absatz(stand.geholt ? `Zuletzt aktualisiert: ${wann(stand.geholt)}` : 'Noch nicht abgeglichen.'), daten && absatz(`Letzte Änderung am PC: ${wann(daten.zeit)}`),
      absatz('Neue Stände gehen verschlüsselt in deine Dropbox. Der PC übernimmt sie, sobald Meterizer dort läuft.', 'klein leise'), Object.assign(bildknopf('neu', 'Aktualisieren', abgleichen), { id: 'b-neu' })),
    el('section', { className: 'karte' }, el('h2', { textContent: 'Übersicht' }), uebersichtwahl(uebersichtart, async art => { uebersichtart = art; zeigen(); await L.schreiben('werte', 'uebersicht', art); })),
    el('section', { className: 'karte' }, el('h2', { textContent: 'Design' }), el('p', {}, wahl('Design', THEMEN, thema, async art => { themaStellen(thema = art); zeigen(); await L.schreiben('werte', 'thema', art); }))),
    el('section', { className: 'karte' }, el('h2', { textContent: 'Symbol in der App' }), symbole(zeigen), absatz('Auf dem Home-Bildschirm bleibt das Symbol, das du beim Hinzufügen gewählt hast.', 'klein leise')),
    APPLE && !ALS_APP && el('section', { className: 'karte' }, el('h2', { textContent: 'Home-Bildschirm' }), absatz('Lege Meterizer iOS mit dem Symbol deiner Wahl auf den Home-Bildschirm.'), knopf('Symbol wählen und hinzufügen …', installieren)),
    el('section', { className: 'karte' }, el('h2', { textContent: 'Ablesen per Foto' }), el('p', { id: 'modelle', textContent: modelltext() }), absatz('Deine Fotos werden nur auf diesem Gerät gelesen. Die App speichert und sendet sie nicht.', 'klein leise')),
    el('section', { className: 'karte' }, el('h2', { textContent: 'Dieses Gerät' }), absatz('Abmelden löscht alle Daten der App auf diesem Gerät und ihren Zugang zu deiner Dropbox. Am PC und in der Dropbox bleibt alles erhalten.'), knopf('Abmelden …', abmelden, 'gefahr')), urheber(GEBAUT)];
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
  const teile = z ? einzeln(z) : bereich === 'ablesen' ? ablesenSeite(liste) : bereich === 'einstellungen' ? einstellungen() : bereich === 'kosten' ? [el('div', { className: 'kopf' }, el('h1', { textContent: 'Kosten' })), ...kostenseite(liste, ansicht.kosten ??= {}, zeigen)] : uebersicht(liste);
  $('tipp').hidden = true;
  $('seite').style.maxWidth = `${z || bereich === 'kosten' ? 1100 : ['ablesen', 'einstellungen'].includes(bereich) ? 760 : uebersichtbreite()}px`;
  $('seite').replaceChildren(...teile.filter(Boolean));
  $('punkt-mehr').hidden = !stand.fehler;
  knopfStand();
  for (const a of document.querySelectorAll('nav a')) a.hash === `#${['ablesen', 'kosten', 'einstellungen'].includes(bereich) ? bereich : 'uebersicht'}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current');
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
  uebersichtart = await L.lesen('werte', 'uebersicht') ?? uebersichtart;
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
