import * as T from './tresor.js';
import * as D from './dropbox.js';
import * as L from './speicher.js';
import * as F from './gesicht.js';
import * as E from './eingang.js';
import * as J from './feiertage.js';
import { datumLesen } from './suche.js';
import { titel, ordnername, oberordner, ordnerzeichen } from './namen.js';

const $ = id => document.getElementById(id);
const el = (art, werte = {}, ...kinder) => { const e = Object.assign(document.createElement(art), werte); e.append(...kinder); return e; };
const zahl = n => n.toLocaleString('de-DE');
const VORGABE = { stufe: 1, farbe: '', sperre: '', bereich: 'dokumente', stil: 'tuerkis', sicht: 'ordner', symbol: '', feiertage: true, sperreGefragt: false, vollHinweise: 0 };

const BEREICHE = { dokumente: ['dokument', 'Dokumente'], bilder: ['bild', 'Bilder'], fotos: ['foto', 'Fotos'] };      // Liste: [Art im Index, Reiter]

let box = null, schluessel = null, tresor = null, einst = { ...VORGABE }, namen = {}, ergebnis = null, gleicht = false, versteckt = 0, geladen = false;

// ---------------------------------------------------------------- Arbeiter

let arbeiter, laufnr = 0;
const offen = new Map();
function frage(befehl, werte = {}) {
  if (!arbeiter) {
    arbeiter = new Worker('arbeiter.js', { type: 'module' });
    arbeiter.onmessage = ({ data }) => { const [gut, schlecht] = offen.get(data.nr); offen.delete(data.nr); data.fehler ? schlecht(new Error(data.fehler)) : gut(data.antwort); };
    arbeiter.onerror = () => { for (const [, schlecht] of offen.values()) schlecht(new Error('Die Suche konnte nicht gestartet werden.')); offen.clear(); arbeiter = null; };
  }
  return new Promise((gut, schlecht) => { offen.set(++laufnr, [gut, schlecht]); arbeiter.postMessage({ nr: laufnr, befehl, ...werte }); });
}

// ---------------------------------------------------------------- Einrichtung

function startseite(titel, ...inhalt) {
  $('suche').hidden = true;
  document.body.classList.remove('geteilt');
  $('start').hidden = false;
  $('s-titel').textContent = titel;
  $('s-fehler').textContent = '';
  $('s-inhalt').replaceChildren(...inhalt);
}
const fehlerZeigen = e => { $('s-fehler').textContent = e.message || String(e); };
const absatz = t => el('p', { textContent: t });

function installieren() {
  // iOS nimmt das Symbol, das beim Hinzufügen eingestellt ist. Später lässt es sich nicht mehr ändern
  const wahl = el('div', { className: 'symbolwahl', role: 'radiogroup', ariaLabel: 'Symbol auf dem Home-Bildschirm' });
  const knoepfe = [['', 'Türkis'], ['nacht', 'Nachtblau'], ['hell', 'Hell']].map(([wert, name]) => {
    const b = el('button', { type: 'button', role: 'radio', onclick: () => { symbolStellen(wert); stand(); } }, el('img', { src: symboldatei(wert, 192), alt: '', width: 64, height: 64 }), name);
    b.wert = wert;
    return b;
  });
  const stand = () => knoepfe.forEach(b => b.setAttribute('aria-checked', String(b.wert === einst.symbol)));
  wahl.append(...knoepfe);
  stand();
  startseite('Auf den Home-Bildschirm', absatz('So läuft die App im Vollbild und behält ihre Daten. Wähle zuerst das Symbol:'), wahl,
    el('ol', {}, ...['Tippe in Safari auf „Teilen“. Je nach iOS-Fassung steckt es hinter den drei Punkten.', 'Wähle „Zum Home-Bildschirm“ und bestätige.', `Öffne „${document.querySelector('meta[name=apple-mobile-web-app-title]').content}“ dort und mach dann in der App weiter.`].map(t => el('li', { textContent: t }))),
    el('button', { textContent: 'Hier im Browser fortfahren', onclick: () => anmelden() }));
}

async function anmelden(meldung = '') {
  const alt = (await L.lesen('werte', 'anmeldung')) || { appKey: (await L.lesen('werte', 'dropbox'))?.appKey || '', geheim: D.zufall() };
  const key = el('input', { id: 'appkey', value: alt.appKey, autocomplete: 'off', autocapitalize: 'off', spellcheck: false });
  const link = el('a', { className: 'knopf', target: '_blank', rel: 'noopener', textContent: '1. Bei Dropbox anmelden' });
  const code = el('input', { id: 'code', autocomplete: 'off', autocapitalize: 'off', spellcheck: false });
  const los = el('button', { className: 'haupt', textContent: '2. Verbinden' });
  const adresse = async () => {
    const k = key.value.trim(), gut = /^[a-z0-9]{10,20}$/i.test(k);
    link.setAttribute('aria-disabled', String(!gut));
    if (gut) {
      link.href = await D.anmeldeadresse(k, alt.geheim);
      await L.schreiben('werte', 'anmeldung', { appKey: k, geheim: alt.geheim });
    } else link.removeAttribute('href');
  };
  key.oninput = adresse;
  los.onclick = async () => {
    los.disabled = true;
    try {
      const k = key.value.trim();
      if (!k || !code.value.trim()) throw new Error('Bitte App-Schlüssel und Code eingeben.');
      const t = await D.einloesen(k, alt.geheim, code.value.trim());
      await L.schreiben('werte', 'dropbox', { appKey: k, dauertoken: t.refresh_token, rechte: t.scope || '' });
      darfAblegen = !t.scope || t.scope.includes('files.content.write');
      await L.loeschen('werte', 'anmeldung');
      box = new D.Dropbox(k, t.refresh_token);
      await weiter();
    } catch (e) {
      fehlerZeigen(e instanceof D.NeuAnmelden ? new Error('Der Code passt nicht oder ist abgelaufen. Hole dir mit Schritt 1 einen neuen.') : e);
      los.disabled = false;
    }
  };
  startseite('Mit Dropbox verbinden', absatz('Die App sieht nur ihren eigenen Ordner in deiner Dropbox, sonst nichts.'),
    el('label', {}, 'App-Schlüssel (App key)', key), link, el('p', { className: 'klein', textContent: 'Dropbox zeigt dir danach einen Code. Kopiere ihn, komm hierher zurück und füge ihn ein.' }),
    el('label', {}, 'Code von Dropbox', code), los);
  if (meldung) fehlerZeigen(meldung);
  await adresse();
}

function nichtsDa() {
  const b = el('button', { className: 'haupt', textContent: 'Erneut nachsehen' });
  b.onclick = async () => { b.disabled = true; try { await weiter(); } catch (e) { fehlerZeigen(e); b.disabled = false; } };
  startseite('Verbunden', absatz('In deinem Dropbox-Ordner liegt noch nichts. So geht es am PC weiter:'),
    el('ol', {}, ...['Öffne in Documizer „Konfiguration“ und dort den Reiter „iOS-App“.', 'Wähle den Dropbox-Ordner der App und lege ein Passwort fest. Klicke dann auf „Speichern“.', 'Warte, bis Dropbox alles übertragen hat.'].map(t => el('li', { textContent: t }))),
    b, el('button', { textContent: 'Mit anderem App-Schlüssel anmelden', onclick: () => anmelden() }));
}

/** Mit Face ID öffnen. iOS fragt gleich beim Start danach, bei Abbruch bleiben Button und Passwort. */
function gesichtFragen(g) {
  const los = el('button', { className: 'haupt', textContent: 'Mit Face ID oder Touch ID entsperren' });
  const versuch = async () => {
    los.disabled = true;
    $('s-fehler').textContent = '';
    try {
      schluessel = await T.benutzbar(await F.entsperren(g));
      await sucheOeffnen();
    } catch (e) {
      if (los.isConnected && !$('start').hidden) fehlerZeigen(e);
      los.disabled = false;
    }
  };
  los.onclick = versuch;
  startseite('Documizer iOS', los, el('button', { textContent: 'Passwort verwenden', onclick: () => passwortFragen() }));
  versuch();
}

function passwortFragen() {
  const pw = el('input', { id: 'passwort', type: 'password', autocomplete: 'current-password' });
  const los = el('button', { className: 'haupt', textContent: 'Entsperren' });
  const f = el('form', {}, el('label', {}, 'Passwort aus Documizer', pw), los);
  f.onsubmit = async e => {
    e.preventDefault();
    los.disabled = true;
    los.textContent = 'Einen Moment …';
    try {
      schluessel = await T.aufschliessen(tresor, pw.value);
      // Neue Ablage oder gelöschter Eintrag: Face ID muss neu eingerichtet werden, bis dahin gilt das Passwort
      if (einst.sperre === 'gesicht' && (await L.lesen('werte', 'gesicht'))?.kennung !== tresor.kennung) { einst.sperre = 'passwort'; await sichern(); }
      await ausgangUmpacken();
      if (!einst.sperre && !einst.sperreGefragt) return await schutzAnbieten(pw.value);
      if (!einst.sperre) await L.schreiben('werte', 'schluessel', { schluessel, kennung: tresor.kennung });
      await sucheOeffnen();
    } catch (x) {
      fehlerZeigen(x);
      los.disabled = false;
      los.textContent = 'Entsperren';
    }
  };
  startseite('Documizer iOS', f);
  pw.focus();
}

/** Einmalige Frage, wie die App künftig entsperrt wird. Mit passwort gleich nach der Eingabe, ohne auf Geräten, die bisher ohne Sperre laufen. */
async function schutzAnbieten(passwort = '') {
  const kann = await F.moeglich(), tresorJetzt = tresor;
  const fertig = async sperre => {
    einst.sperreGefragt = true;
    if (sperre !== null) await sperreSetzen(sperre);
    await sichern();
    await sucheOeffnen();
  };
  const pw = el('input', { id: 'schutz-pw', type: 'password', autocomplete: 'current-password' });
  const mitGesicht = async () => {
    try {
      $('s-fehler').textContent = '';
      const g = await F.einrichten(await T.schluesselBytes(tresorJetzt, passwort || pw.value), tresorJetzt.kennung);
      einst.sperreGefragt = true;
      await sperreSetzen('gesicht', g);
      await sucheOeffnen();
    } catch (e) { fehlerZeigen(e); }
  };
  startseite('App schützen', absatz('Ohne Sperre kann jeder, der dein entsperrtes Gerät in der Hand hält, alle Dokumente öffnen.'),
    ...(kann ? [...(passwort ? [] : [el('label', {}, 'Passwort aus Documizer, nur für Face ID nötig', pw)]), el('button', { className: 'haupt', textContent: 'Mit Face ID oder Touch ID schützen', onclick: mitGesicht })] : []),
    el('button', { className: kann ? '' : 'haupt', textContent: 'Passwort bei jedem Öffnen', onclick: () => fertig('passwort') }),
    el('button', { textContent: 'Ohne Sperre weiter', onclick: () => fertig('') }),
    el('p', { className: 'klein', textContent: 'Ändern kannst du das jederzeit in den Einstellungen.' }));
}

/** Nach der Anmeldung: Tresor holen, dann Passwort oder Suche. */
async function weiter() {
  if (!tresor) {
    try {
      tresor = await tresorHolen();
    } catch (e) {
      if (e instanceof D.Fehlt) return nichtsDa();
      if (e instanceof D.NeuAnmelden) return anmelden(e);
      throw e;
    }
  }
  const s = await L.lesen('werte', 'schluessel');
  if (s && s.kennung === tresor.kennung) { schluessel = s.schluessel; return einst.sperreGefragt || einst.sperre ? sucheOeffnen() : schutzAnbieten(); }
  const g = einst.sperre === 'gesicht' && await L.lesen('werte', 'gesicht');
  if (g && g.kennung === tresor.kennung) return gesichtFragen(g);
  passwortFragen();
}

async function tresorHolen(merken = true) {
  const t = JSON.parse(new TextDecoder().decode(await box.datei('/tresor.json')));
  if (merken) await L.schreiben('werte', 'tresor', t);
  return t;
}

// ---------------------------------------------------------------- Abgleich

async function indexLaden() {
  const u = await frage('laden', { schluessel, teile: await L.alle('teile') });
  namen = u.namen;
  ausstehend = u.offen;
  geladen = u.anzahl > 0;
  const wahl = (id, werte, text = x => x) => {
    const alt = $(id).value;
    $(id).replaceChildren(el('option', { value: '', textContent: 'Alle' }), ...werte.map(w => el('option', { value: w, textContent: text(w) })));
    $(id).value = werte.includes(alt) ? alt : '';
  };
  wahl('f-person', [...u.personen, '-'], p => (p === '-' ? 'Ohne Person' : namen[p] || p));
  ordnerliste = u.ordner;
  ordnerStellen(ordnerliste.includes(ordnerwahl) ? ordnerwahl : '');
  $('l-absender').replaceChildren(...u.absender.map(a => el('option', { value: a })));
}

// Ordnerfilter: je Ebene ein Auswahlfeld, das nächste erscheint erst, wenn es darunter Ordner gibt
let ordnerliste = [], ordnerwahl = '';
function ordnerStellen(ordner) {
  ordnerwahl = ordner;
  const stufen = ordner ? ordner.split('/') : [], felder = [];
  for (let i = 0; i <= stufen.length; i++) {
    const davor = stufen.slice(0, i).join('/'), kinder = ordnerliste.filter(o => (davor ? o.startsWith(davor + '/') : true) && o.split('/').length === i + 1);
    if (!kinder.length) { if (i) break; }
    const s = el('select', { ariaLabel: i ? `Unterordner von ${davor.replaceAll('/', ', ')}` : 'Ordner' }, el('option', { value: davor, textContent: i ? 'Alle darin' : 'Alle' }), ...kinder.map(o => el('option', { value: o, textContent: o.split('/').at(-1) })));
    s.value = i < stufen.length ? stufen.slice(0, i + 1).join('/') : davor;
    s.onchange = () => { ordnerStellen(s.value); $('f-ordner').querySelectorAll('select')[i]?.focus(); spaeter(0); };
    felder.push(el('label', {}, i ? 'Unterordner ' : 'Ordner ', s));
  }
  $('f-ordner').replaceChildren(...felder);
}

async function sucheOeffnen() {
  $('start').hidden = true;
  $('suche').hidden = false;
  schmuecken();
  lage('Suchindex wird geladen …');
  try {
    await indexLaden();
    await suchen();
  } catch (e) {
    await L.leeren('teile');                 // unlesbarer Rest: gleich neu holen
    geladen = false;
  }
  ausgangZeigen();
  abgleichen();
}

async function abgleichen() {
  if (gleicht || !schluessel) return;
  gleicht = true;
  $('b-neu').disabled = true;
  $('b-neu').classList.add('dreht');
  try {
    stand('Sucht nach Neuem …');
    const neu = await tresorHolen(false);
    if (neu.kennung !== tresor.kennung) {    // Ablage wurde neu angelegt
      // Noch nicht Übertragenes ist mit dem alten Schlüssel verpackt: aufheben, bis der neue da ist
      if ((await L.alle('ausgang')).some(a => a.daten)) await L.schreiben('werte', 'altschluessel', await L.lesen('werte', 'altschluessel') || schluessel);
      await L.schreiben('werte', 'tresor', neu);
      tresor = neu;
      schluessel = null;
      await Promise.all([L.loeschen('werte', 'schluessel'), L.loeschen('werte', 'gesicht'), L.leeren('teile'), L.leeren('dateien'), frage('vergessen')]);
      return passwortFragen();
    }
    await L.schreiben('werte', 'tresor', neu);
    tresor = neu;
    ausgangSenden();
    const fern = (await box.liste('/i')).filter(e => /^([0-3][0-9a-f]|meta)\.dok$/.test(e.name)).map(e => ({ name: e.name.slice(0, -4), rev: e.rev }));
    const hier = new Map((await L.alle('teile')).map(t => [t.name, t.rev]));
    const holen = fern.filter(t => hier.get(t.name) !== t.rev), weg = [...hier.keys()].filter(n => !fern.some(t => t.name === n));
    let fertig = 0;
    const reihe = [...holen];
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let t; (t = reihe.pop());) {
        try {
          const daten = await box.datei(`/i/${t.name}.dok`);
          await L.schreiben('teile', t.name, { rev: t.rev, daten });
        } catch (e) {
          if (!(e instanceof D.Fehlt)) throw e;   // Documizer räumt gerade auf
        }
        stand(`Lädt ${++fertig} von ${holen.length}`);
      }
    }));
    for (const n of weg) await L.loeschen('teile', n);
    if (holen.length || weg.length) {
      await indexLaden();
      await suchen(false);
    }
    await L.schreiben('werte', 'stand', Date.now());
    await standZeigen();
    if (!geladen) lage('Documizer hat noch keine Dokumente abgelegt, oder Dropbox überträgt sie noch.');
  } catch (e) {
    if (e instanceof D.NeuAnmelden) return anmelden(e);
    await standZeigen(e instanceof D.Offline ? 'Offline. ' : (e instanceof D.Fehlt ? 'Der Index ist noch nicht in der Dropbox. ' : e.message + ' '));
    if (!geladen) lage(e instanceof D.Offline ? 'Ohne Internet lässt sich der Suchindex nicht zum ersten Mal laden.' : 'Der Suchindex ist noch nicht vollständig. Versuche es gleich noch einmal.');
  } finally {
    gleicht = false;
    $('b-neu').disabled = false;
    $('b-neu').classList.remove('dreht');
  }
}

let ausstehend = 0;                           // so viele Dokumente muss Documizer noch ablegen
const stand = (t, lang = '') => { $('stand').textContent = t; $('hinweis').textContent = lang; $('hinweis').hidden = !lang; };
async function standZeigen(davor = '') {
  const s = await L.lesen('werte', 'stand');
  const kurz = davor === 'Offline. ';
  stand((kurz ? davor : '') + (s ? 'Stand: ' + new Date(s).toLocaleString('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''),
    [kurz ? '' : davor.trim(), ausstehend ? `Documizer legt noch ${zahl(ausstehend)} Dateien ab, sie lassen sich erst danach öffnen.` : ''].filter(Boolean).join(' '));
}

// ---------------------------------------------------------------- Suchen

const lage = t => { $('lage').textContent = t; };
let suchnr = 0, uhr;
const spaeter = (ms = 180) => { clearTimeout(uhr); uhr = setTimeout(() => suchen().catch(e => lage(e.message)), ms); };

let sucht = false;                            // Suchwort oder Filter gesetzt: dann Treffer statt Startseite
async function suchen(nachOben = true) {
  if (!geladen) return;
  const nr = ++suchnr, von = datumLesen($('f-von').value, false), bis = datumLesen($('f-bis').value, true);
  $('f-hinweis').classList.toggle('fehler', von === null || bis === null);
  const filter = { stufe: einst.stufe, person: $('f-person').value, absender: $('f-absender').value.trim(), ordner: ordnerwahl, ganz: $('f-ganz').checked, nurName: $('f-name').checked, von: von || '', bis: bis || '' };
  const aktiv = [filter.person, filter.absender, filter.ordner, filter.von || filter.bis, filter.ganz, filter.nurName, $('f-sortierung').value].filter(Boolean).length;
  $('f-zahl').textContent = aktiv || '';
  $('b-filter').setAttribute('aria-label', aktiv ? `Filter, ${aktiv} aktiv` : 'Filter');
  $('b-filter').classList.toggle('an', !!aktiv);
  const text = $('frage').value, e = await frage('suchen', { anfrage: text, filter });
  if (nr !== suchnr) return;
  ergebnis = e;
  sucht = !!(text.trim() || aktiv);
  filterZeigen(filter);
  const s = $('f-sortierung').value, nach = { neu: (a, b) => b.tag.localeCompare(a.tag), alt: (a, b) => a.tag.localeCompare(b.tag), name: (a, b) => a.name.localeCompare(b.name, 'de') }[s];
  if (nach) { for (const b in BEREICHE) e[b].sort(nach); }
  // Gibt es nur in einem anderen Bereich Treffer, gleich dorthin wechseln
  if (text.trim() && !e.zahl[BEREICHE[einst.bereich][0]]) einst.bereich = Object.keys(BEREICHE).find(b => e.zahl[BEREICHE[b][0]]) || einst.bereich;
  await zeigen();
  if (nachOben) scrollTo(0, 0);
}

function lageText() {
  if (!sucht) return '';
  const e = ergebnis, liste = e[einst.bereich], n = e.zahl[BEREICHE[einst.bereich][0]];
  if (e.unbekannt.length) return `„${e.unbekannt[0]}“ kommt ${$('f-name').checked ? 'in keinem Dateinamen' : 'nirgends'} vor.` + ($('f-name').checked ? ' Im Filter ist „Nur im Dateinamen“ eingeschaltet.' : '') + ($('f-ganz').checked ? ' Im Filter ist „Nur ganze Wörter“ eingeschaltet.' : einst.stufe < 3 ? ' Im Filter kannst du ähnliche Schreibweisen weiter fassen.' : '');
  if (!n) return 'Nichts gefunden.' + ($('f-name').checked ? ' Im Filter ist „Nur im Dateinamen“ eingeschaltet.' : '');
  return [liste.length < n ? `Die ersten ${liste.length} von ${zahl(n)}` : `${zahl(n)} Treffer`, e.aehnlich.length ? 'Auch gesucht: ' + e.aehnlich.slice(0, 6).join(', ') + (e.aehnlich.length > 6 ? ' …' : '') : ''].filter(Boolean).join('. ');
}

function markiert(text, marken) {
  const erg = document.createDocumentFragment(), da = new Set(marken);
  let ab = 0;
  if (da.size) for (const m of text.matchAll(/[\p{L}\p{N}]+/gu)) if (da.has(m[0])) {
    erg.append(text.slice(ab, m.index), el('mark', { textContent: m[0] }));
    ab = m.index + m[0].length;
  }
  erg.append(text.slice(ab));
  return erg;
}

function datumText(d) {
  if (!d.datum) return new Date(d.zeit * 1000).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const [j, m, t] = [d.datum.slice(0, 4), d.datum.slice(4, 6), d.datum.slice(6)];
  return (t !== '00' && m !== '00' ? t + '.' : '') + (m !== '00' ? m + '.' : '') + j;
}

/** Blatt mit Eselsohr in der Farbe des Dateityps, darauf die Endung. */
const TYPEN = [['#c62828', 'pdf'], ['#1f5fbf', 'doc docx rtf'], ['#1b7a43', 'xls xlsx csv'], ['#c2540a', 'ppt pptx'], ['#7a3fb0', 'jpg jpeg png gif bmp tif tiff webp'], ['#0e7490', 'html htm eml']].map(([f, e]) => [f, e.split(' ')]);
function typbild(name) {
  const e = name.includes('.') ? name.split('.').pop().toLowerCase() : '', s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 36 44');
  s.setAttribute('class', 'typ');
  s.setAttribute('aria-hidden', 'true');
  s.style.setProperty('--typ', TYPEN.find(([, l]) => l.includes(e))?.[0] || '#5b6b73');
  s.innerHTML = '<path fill="currentColor" d="M5 0h18l13 13v26a5 5 0 0 1-5 5H5a5 5 0 0 1-5-5V5a5 5 0 0 1 5-5z"/><path fill="#fff" opacity=".45" d="M23 0l13 13H27a4 4 0 0 1-4-4z"/><text x="18" y="33"></text>';
  s.lastChild.textContent = e.slice(0, 4).toUpperCase();
  return s;
}

let gezeigt = 0, liste = [], bauen = null;       // was gerade in der Liste steht und wie eine Zeile daraus wird
const nachladen = new IntersectionObserver(e => e.some(x => x.isIntersecting) && stapel(), { rootMargin: '800px' });
const bildSicht = new IntersectionObserver(e => { for (const x of e) if (x.isIntersecting) { bildSicht.unobserve(x.target); vorschau(x.target); } }, { rootMargin: '400px' });
let bildadressen = [];

const svg = (d, k = '') => { const h = el('span'); h.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"${k ? ` class="${k}"` : ''}><path d="${d}"/></svg>`; return h.firstChild; };
const ZEICHEN = {
  ordner: 'M3 7V5h6l2 2h10v12H3z', schild: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6zM9 12l2 2 4-4', bank: 'M4 9l8-5 8 5zM6 9v8M10 9v8M14 9v8M18 9v8M4 20h16', auto: 'M5 16v3M19 16v3M4 16h16v-4l-2-1-2-5H8l-2 5-2 1zM7.5 13.5h.1M16.5 13.5h.1',
  hut: 'M2 9l10-5 10 5-10 5zM6 11v5c3 3 9 3 12 0v-5', herz: 'M12 20C5 15 3 12 3 8.5 3 4 9 3 12 7c3-4 9-3 9 1.5 0 3.5-2 6.5-9 11.5z', haus: 'M4 11l8-7 8 7M6 10v10h12V10M10 20v-6h4v6', koffer: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16', prozent: 'M6 18L18 6M9 7.5a2 2 0 1 1-4 0a2 2 0 0 1 4 0M19 16.5a2 2 0 1 1-4 0a2 2 0 0 1 4 0',
  flug: 'M21 3L3 11l6 3 3 6zM9 14l5-5', zettel: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6', pfeil: 'M9 5l7 7-7 7', stern: 'M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9-5.2-2.8-5.2 2.8 1-5.9L3.500 9.700l5.900-.8z', weg: 'M7 7l10 10M17 7L7 17',
};

let pfad = null;                             // offener Ordner, '' sind alle Ordner, null heißt keiner
const breit = matchMedia('(min-width:1000px) and (min-height:600px)');      // iPad quer: Liste und Dokument nebeneinander
const geteilt = () => document.body.classList.contains('geteilt');
const modus = () => (pfad !== null ? 'ordner' : sucht || einst.bereich !== 'dokumente' ? 'treffer' : einst.sicht === 'datum' ? 'datum' : 'start');
const heute = () => { const d = new Date(); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };
let jahr = null, zeigenr = 0, vorschlag = null;       // vorschlag: Ordner der Startseite, solange nichts Eigenes gewählt ist

/** Kleine Marken unter dem Suchfeld: Ordner und Person, nach denen gerade gefiltert wird. */
function filterZeigen(f) {
  const marke = (text, weg) => el('button', { type: 'button', ariaLabel: `Filter ${text} entfernen`, onclick: () => { weg(); spaeter(0); } }, el('span', { textContent: text }), svg(ZEICHEN.weg));
  const l = [f.ordner && marke(ordnername(f.ordner), () => ordnerStellen('')), f.person && marke(f.person === '-' ? 'Ohne Person' : namen[f.person] || f.person, () => { $('f-person').value = ''; })].filter(Boolean);
  $('f-marken').replaceChildren(...l);
  $('f-marken').hidden = !l.length;
}

async function zeigen() {
  if (!ergebnis) return;
  const nr = ++zeigenr, m = modus(), bilder = einst.bereich !== 'dokumente' && m === 'treffer';
  // Erst alles holen, dann in einem Zug austauschen, sonst flackert es
  let daten = null;
  if (!einst.meineOrdner && (m === 'start' || (m === 'ordner' && !vorschlag))) vorschlag = (daten = await frage('start', { ordner: null, heute: heute() })).ordner.map(o => o.pfad);
  if (m === 'start') daten ||= await frage('start', { ordner: einst.meineOrdner, heute: heute() });
  else if (m === 'ordner') daten = await frage('ordner', { pfad });
  else if (m === 'datum') {
    const jahre = await frage('jahre'), da = jahre.map(([j]) => j);
    // Beginnen mit dem laufenden oder letzten vergangenen Jahr, nicht mit einem Lesefehler aus der Zukunft
    if (jahr !== '' && !da.includes(jahr)) jahr = da.find(j => j && j <= heute().slice(0, 4)) ?? da[0] ?? '';
    daten = { jahre, docs: await frage('jahr', { jahr }) };
  }
  if (nr !== zeigenr) return;
  for (const [b, [k]] of Object.entries(BEREICHE)) {
    $('r-' + b).querySelector('small').textContent = zahl(ergebnis.zahl[k]);
    $('r-' + b).setAttribute('aria-selected', String(einst.bereich === b));
  }
  // Treffer und Bilder brauchen die ganze Breite, das vorher rechts gezeigte Dokument gehört nicht dazu
  const teilen = breit.matches && !bilder && !sucht;
  if (blatt && geteilt() && (bilder || sucht)) schliessen();
  document.body.classList.toggle('geteilt', teilen);
  document.body.classList.toggle('sucht', sucht);
  $('kopf-haupt').hidden = m === 'ordner';
  $('kopf-ordner').hidden = m !== 'ordner';
  $('umschalter').hidden = m !== 'start' && m !== 'datum';
  for (const s of ['ordner', 'datum']) $('s-' + s).setAttribute('aria-selected', String(einst.sicht === s));
  bildadressen.forEach(URL.revokeObjectURL);
  bildadressen = [];
  $('treffer').className = bilder ? 'bilder' : 'dokumente';
  $('treffer').replaceChildren();
  $('vorne').replaceChildren(...(m === 'start' ? startKopf(daten) : m === 'ordner' ? ordnerKopf(daten) : m === 'datum' ? jahrKopf(daten.jahre) : []));
  if (m === 'treffer') { liste = ergebnis[einst.bereich]; bauen = bilder ? bildZeile : d => dokZeile(d, typbild(d.name), infoZeile(d)); }
  else if (m === 'datum') { liste = nachTagen(daten.docs); bauen = tagZeile; }
  else { liste = m === 'start' ? daten.neueste : daten.docs; bauen = d => dokZeile(d, typbild(d.name), infoZeile(d, false)); }
  gezeigt = 0;
  lage(m === 'treffer' ? lageText() || (liste.length ? '' : 'Hier gibt es noch nichts.') : m === 'datum' && !jahr && !liste.length ? 'Alle Dokumente haben ein Datum.' : '');
  stapel();
  nachladen.disconnect();
  nachladen.observe($('ende'));
}

function stapel() {
  const teil = liste.slice(gezeigt, gezeigt + 40);
  if (!teil.length) return;
  gezeigt += teil.length;
  $('treffer').append(...teil.map(bauen));
  offenMarkieren();
}

/** In der geteilten Ansicht das rechts gezeigte Dokument links hervorheben. */
function offenMarkieren() {
  for (const li of $('treffer').querySelectorAll('li[data-id]')) li.toggleAttribute('data-offen', !!blatt && li.dataset.id === String(blatt.d.id));
}

const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
/** Absender, Datum und Person. In der Trefferliste steht zusätzlich der Ordner, wenn der Absender fehlt. */
const infoZeile = (d, person = true) => [datumText(d), d.absender, person && (namen[d.person] || d.person), !d.absender && ordnername(d.ordner || '')].filter(Boolean).join(' · ');

function infoKnopf(d) {
  if (!d.zusammenfassung && !OHNE[d.ohne]) return null;
  const i = el('button', { className: d.zusammenfassung ? 'info' : 'info ohne', ariaLabel: d.zusammenfassung ? 'Zusammenfassung' : 'Keine Zusammenfassung', onclick: () => infoZeigen(d) });
  i.append(svg(d.zusammenfassung ? 'M21 12a9 9 0 1 1-18 0a9 9 0 0 1 18 0M12 11v5.5M12 7.6v.1' : 'M21 12a9 9 0 1 1-18 0a9 9 0 0 1 18 0M5.7 18.3L18.3 5.7'));
  return i;
}

function dokZeile(d, links, info) {
  const b = el('button', { onclick: () => oeffnen(d) }, links), zeile = el('div', {}, el('b', { textContent: titel(d.name, d.absender) }), el('small', { textContent: info }));
  b.append(zeile);
  const p = sucht && (d.stelle || d.fehler);
  if (p) zeile.append(el('p', {}, markiert(p, d.marken)));
  const li = el('li', {}, b), i = infoKnopf(d);
  li.dataset.id = d.id;
  if (i) { li.className = 'mit-info'; li.append(i); }
  return li;
}

function bildZeile(d) {
  const r = el('div', { className: 'bild', textContent: d.vorschau ? '' : 'Keine Vorschau' }), text = d.beschreibung || titel(d.name, d.absender);
  r.d = d;
  if (d.vorschau) bildSicht.observe(r);
  const li = el('li', {}, el('button', { onclick: () => oeffnen(d, liste) }, r, el('b', {}, markiert(text, d.marken)), el('small', { textContent: [datumText(d), namen[d.person] || d.person].filter(Boolean).join(' · ') })));
  li.dataset.id = d.id;
  return li;
}

/** Monatsüberschriften einfügen, der Tag steht nur beim ersten Dokument eines Tages. */
function nachTagen(docs) {
  const erg = [], zahlen = new Map();
  const monat = d => (jahr ? d.datum.slice(4, 6) : '');
  for (const d of docs) zahlen.set(monat(d), (zahlen.get(monat(d)) || 0) + 1);
  let m = null, t = null;
  for (const d of docs) {
    if (monat(d) !== m) { m = monat(d); t = null; erg.push({ kopf: jahr ? MONATE[+m - 1] || 'Ohne Monat' : 'Ohne Datum', zahl: zahlen.get(m) }); }
    const tag = jaTag(d);
    erg.push({ d, tag: jahr && tag === t ? '' : tag });      // ohne Datum: null, dann steht dort der Dateityp
    t = tag;
  }
  return erg;
}
const jaTag = d => (jahr ? (d.datum.slice(6) === '00' ? '–' : String(+d.datum.slice(6))) : null);

function tagZeile(z) {
  if (z.kopf) return el('li', { className: 'monat' }, el('h2', {}, z.kopf, jahr ? el('span', { textContent: ' ' + jahr }) : ''), el('span', { textContent: z.zahl === 1 ? '1 Dokument' : `${zahl(z.zahl)} Dokumente` }));
  const info = [z.d.absender, namen[z.d.person] || z.d.person, !z.d.absender && ordnername(z.d.ordner || '')].filter(Boolean).join(' · ') || 'Ohne Absender';
  // Vorlesen soll das Datum in jeder Zeile, auch wenn der Tag nur einmal zu sehen ist
  const li = dokZeile(z.d, z.tag === null ? typbild(z.d.name) : el('span', { className: z.tag ? 'tag' : 'tag leer', textContent: z.tag, ariaHidden: 'true' }), info);
  if (jahr) li.firstChild.setAttribute('aria-label', `${titel(z.d.name, z.d.absender)}, ${datumText(z.d)}, ${info}`);
  return li;
}

const dateien = n => (n === 1 ? '1 Datei' : `${zahl(n)} Dateien`);
function startKopf({ ordner }) {
  const alle = el('button', { className: 'mehr', onclick: () => ordnerAuf('') }, 'Alle Ordner', svg(ZEICHEN.pfeil));
  const kacheln = el('div', { className: 'kacheln' }, ...ordner.map((o, i) => {
    const b = el('button', { className: 'kachel', onclick: () => ordnerAuf(o.pfad), ariaLabel: `${ordnername(o.pfad)}, ${dateien(o.zahl)}` }, el('span', { className: 'oben' }, svg(ZEICHEN[ordnerzeichen(o.pfad)]), zahl(o.zahl)), el('span', { className: 'unten' }, el('small', { textContent: oberordner(o.pfad) }), el('b', { textContent: ordnername(o.pfad) })));
    b.dataset.ton = i % 6;
    return b;
  }));
  const tipp = !ordner.length ? 'Lege mit dem Stern unter „Alle Ordner“ fest, was hier stehen soll.' : !einst.meineOrdner ? 'Das ist ein Vorschlag. Mit dem Stern unter „Alle Ordner“ wählst du selbst aus.' : '';
  return [el('div', { className: 'zwischen' }, el('h2', { textContent: 'Meine Ordner' }), alle), ...(ordner.length ? [kacheln] : []), ...(tipp ? [el('p', { className: 'tipp', textContent: tipp })] : []), el('div', { className: 'zwischen' }, el('h2', { textContent: 'Neueste' }))];
}

function ordnerKopf({ zahl: n, unter, docs }) {
  $('o-name').textContent = pfad ? ordnername(pfad) : 'Alle Ordner';
  $('o-davor').textContent = pfad ? oberordner(pfad) || 'Alle Ordner' : '';
  $('o-suchen').hidden = !pfad;
  const eigene = einst.meineOrdner || vorschlag;
  const zeilen = unter.map(u => {
    const an = !!eigene?.includes(u.pfad), stern = el('button', { className: 'stern', onclick: () => sternen(u.pfad, stern) }, svg(ZEICHEN.stern));
    sternStellen(stern, u.pfad, an);
    return el('li', {}, el('button', { onclick: () => ordnerAuf(u.pfad) }, svg(ZEICHEN[ordnerzeichen(u.pfad)]), el('span', {}, el('b', { textContent: ordnername(u.pfad) }), el('small', { textContent: u.kinder.slice(0, 3).map(ordnername).join(', ') + (u.kinder.length > 3 ? ' …' : '') })), el('span', { className: 'zahl', textContent: zahl(u.zahl) })), stern);
  });
  return [el('p', { className: 'tipp', textContent: dateien(n) + (unter.length ? `. Der Stern legt einen Ordner auf die Startseite.` : '') }), ...(zeilen.length ? [el('ul', { className: 'ordner' }, ...zeilen)] : []), ...(zeilen.length && docs.length ? [el('div', { className: 'zwischen' }, el('h2', { textContent: pfad ? `Direkt in ${ordnername(pfad)}` : 'Ohne Ordner' }))] : [])];
}
function sternStellen(b, p, an) {
  b.setAttribute('aria-pressed', String(an));
  b.setAttribute('aria-label', `${ordnername(p)} auf der Startseite`);
}
function sternen(p, b) {
  // Beim ersten Stern mit dem Vorschlag weitermachen, damit die Startseite nicht plötzlich leer ist
  einst.meineOrdner ??= [...vorschlag];
  const an = !einst.meineOrdner.includes(p);
  einst.meineOrdner = an ? [...einst.meineOrdner, p] : einst.meineOrdner.filter(o => o !== p);
  sternStellen(b, p, an);
  sichern();
}

let leisteBei = null;
function jahrKopf(jahre) {
  const zukunft = ([j]) => (!j ? 2 : +(j > heute().slice(0, 4)));      // Lesefehler wie 2062 nach hinten
  const l = el('div', { className: 'jahre', role: 'group', ariaLabel: 'Jahr' }, ...[...jahre].sort((a, b) => zukunft(a) - zukunft(b)).map(([j, n]) => {
    const b = el('button', { textContent: j || 'Ohne Datum', ariaLabel: `${j || 'Ohne Datum'}, ${zahl(n)} Dokumente`, onclick: async () => {
      // Das gewählte Jahr noch einmal antippen: keines gewählt, also Dokumente ohne Datum. Die Leiste bleibt dabei stehen
      leisteBei = j === jahr ? l.scrollLeft : null;
      jahr = j !== jahr ? j : j ? '' : null;
      await zeigen();
      scrollTo(0, 0);
    } });
    b.setAttribute('aria-pressed', String(j === jahr));
    return b;
  }));
  const bei = jahr === '' ? leisteBei : null;
  leisteBei = null;
  requestAnimationFrame(() => { const a = l.querySelector('[aria-pressed=true]'); if (bei !== null) l.scrollLeft = bei; else if (a) l.scrollLeft = a.offsetLeft - l.clientWidth / 2 + a.clientWidth / 2; });
  return [l];
}

// Ordner und Dokumente liegen im Verlauf, damit auch das Wischen vom Rand zurückführt
const lageMerken = () => history.replaceState({ ...history.state, y: scrollY }, '');
async function ordnerAuf(p) {
  lageMerken();
  history.pushState({ pfad: p, tiefe: (history.state?.tiefe || 0) + 1 }, '');
  pfad = p;
  await zeigen();
  scrollTo(0, 0);
  if (!geteilt()) $('o-zurueck').focus({ preventScroll: true });
}
/** An die frühere Stelle zurück. Lange Listen dafür erst so weit aufbauen. */
function scrollenNach(y) {
  while (gezeigt < liste.length && document.documentElement.scrollHeight < y + innerHeight) stapel();
  scrollTo(0, y);
}
async function ordnerVerlassen() {
  if (pfad === null) return;
  const t = history.state?.tiefe || 0;
  pfad = null;
  if (t) { uebergehen = true; history.go(-t); }
}
let uebergehen = false;

/** Warum es zu einem Dokument keine Zusammenfassung gibt, wie in der Suche am PC. */
const OHNE = {
  wenig: 'Keine Zusammenfassung: Die Datei enthält zu wenig Text dafür oder ist nicht lesbar.',
  ki: 'Keine Zusammenfassung: Die KI konnte mit dem Inhalt nichts anfangen, das kommt z. B. bei Tabellen vor. Am PC kannst du es in der Suche mit „Von der KI neu zusammenfassen“ noch einmal versuchen.',
};

function infoZeigen(d) {
  $('i-name').textContent = titel(d.name, d.absender);
  $('i-text').textContent = d.zusammenfassung || OHNE[d.ohne];
  $('i-ki').hidden = !d.zusammenfassung;
  $('i-worte').textContent = d.schlagworte ? 'Schlagwörter: ' + d.schlagworte : '';
  $('i-datei').textContent = 'Datei: ' + d.name;
  $('i-oeffnen').onclick = () => { $('d-info').close(); oeffnen(d); };
  fensterZeigen('d-info');
}

/** Verschlüsselte Datei vom iPhone oder aus der Dropbox. */
async function dateiHolen(name, fortschritt) {
  const hier = await L.lesen('dateien', name).catch(() => null);
  const daten = hier ? hier.daten : await box.datei(`/${name}.dok`, fortschritt);
  const klar = await T.datei(schluessel, name, daten);
  if (!hier) L.dateiMerken(name, daten);
  return klar;
}

async function vorschau(r) {
  try {
    const url = URL.createObjectURL(new Blob([await dateiHolen('v/' + r.d.datei)], { type: 'image/jpeg' }));
    bildadressen.push(url);
    r.replaceChildren(el('img', { src: url, alt: '' }));
  } catch { r.textContent = 'Keine Vorschau'; }
}

// ---------------------------------------------------------------- Dokument ansehen

const ARTEN = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff',
  txt: 'text/plain', csv: 'text/csv', md: 'text/plain', html: 'text/html', htm: 'text/html', rtf: 'application/rtf', eml: 'message/rfc822', doc: 'application/msword', xls: 'application/vnd.ms-excel', ppt: 'application/vnd.ms-powerpoint',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
let blatt = null;                        // das offene Dokument

/** Titel, Angaben und Zusammenfassung unter dem Dokument. */
function blattFuellen(d) {
  $('b-titel').textContent = titel(d.name, d.absender);
  $('b-info').textContent = d.holen ? 'Noch nicht vom PC übernommen' : [d.absender, datumText(d), namen[d.person] || d.person].filter(Boolean).join(' · ');
  const kurz = d.zusammenfassung || d.beschreibung || OHNE[d.ohne] || '';
  $('b-kurz').hidden = !kurz;
  $('b-kurz-titel').hidden = !d.zusammenfassung && !d.beschreibung;
  $('b-kurz-titel').textContent = d.zusammenfassung ? 'Kurz gesagt' : 'Zu sehen';
  $('b-text').textContent = kurz;
  $('b-ki').hidden = !d.zusammenfassung && !d.beschreibung;
  $('b-worte').replaceChildren(...(d.schlagworte || '').split(',').map(w => w.trim()).filter(Boolean).slice(0, 8).map(w => el('span', { textContent: w })));
  $('b-pfad').textContent = d.ordner ? d.ordner.replaceAll('/', ' › ') : '';
  $('b-datei').textContent = d.holen ? '' : d.name;
  $('b-ort').hidden = !!d.holen;
  $('a-blatt').hidden = false;
  blattStellen(innerHeight < 500);           // quer gehaltenes iPhone: erst einmal das Dokument zeigen
}
function blattStellen(zu) {
  $('a-blatt').classList.toggle('zu', zu);
  $('b-griff').setAttribute('aria-expanded', String(!zu));
  if (!zu) $('b-rest').scrollTop = 0;
}

/** Dokument öffnen. reihe: die Bilder oder Fotos, zwischen denen das Wischen wechselt. */
async function oeffnen(d, reihe = null) {
  const eingeklappt = !!reihe && $('a-blatt').classList.contains('zu') && !!blatt;      // beim Wischen so lassen, wie es ist
  if (blatt) blatt.aufraeumen.forEach(f => f());
  const b = blatt = { d, reihe, zoom: 1, textzoom: 1, grenzen: [.25, 10], textAn: false, aufraeumen: [] }, inhalt = $('a-inhalt');
  blattFuellen(d);
  if (eingeklappt) blattStellen(true);
  inhalt.classList.remove('bild');
  $('a-seite').textContent = reihe ? `${zahl(reihe.indexOf(d) + 1)} von ${zahl(reihe.length)}` : '';
  $('a-teilen').disabled = true;
  $('a-text').hidden = !d.hatText;
  $('a-text').textContent = 'Text';
  $('ansicht').hidden = false;
  if (!geteilt()) {
    document.body.style.overflow = 'hidden';
    if (!history.state?.dok) { lageMerken(); history.pushState({ ...history.state, dok: 1 }, ''); }
  }
  offenMarkieren();
  const warten = el('div', { className: 'warten', textContent: 'Wird geladen …' });
  inhalt.replaceChildren(warten);
  if (reihe && d.vorschau) dateiHolen('v/' + d.datei).then(v => {      // bis das Bild da ist, schon die kleine Vorschau zeigen
    if (blatt !== b || b.datei || !warten.isConnected || b.gescheitert) return;
    const url = URL.createObjectURL(new Blob([v], { type: 'image/jpeg' }));
    b.aufraeumen.push(() => URL.revokeObjectURL(url));
    bildZeigen(b, url, '');
  }).catch(() => {});
  try {
    if (!d.datei && !d.holen) throw new Error(d.groesse > 100 * 1024 * 1024 ? 'Diese Datei ist größer als 100 MB und liegt nur auf dem PC.' : 'Diese Datei konnte Documizer noch nicht ablegen. Aktualisiere am PC den Index.');
    const daten = await (d.holen || (f => dateiHolen('d/' + d.datei, f)))(n => { if (blatt === b) warten.textContent = `Wird geladen, ${zahl(Math.round(n / 1024))} KB …`; });
    if (blatt !== b) return;
    const endung = d.name.split('.').pop().toLowerCase(), typ = ARTEN[endung] || 'application/octet-stream';
    b.datei = new File([daten], d.name, { type: typ });
    $('a-teilen').disabled = false;
    if (endung === 'pdf') await pdfZeigen(b, daten);
    else if (typ.startsWith('image/')) {
      const url = URL.createObjectURL(b.datei);
      b.aufraeumen.push(() => URL.revokeObjectURL(url));
      await bildZeigen(b, url, d.beschreibung || d.name);
    } else await textZeigen(true);
  } catch (e) {
    if (blatt !== b) return;
    b.gescheitert = true;
    b.zoomen = null;
    inhalt.classList.remove('bild');
    warten.textContent = e instanceof D.Fehlt && d.holen ? 'Documizer am PC hat dieses Dokument inzwischen übernommen.' : e instanceof D.Fehlt ? 'Dieses Dokument wird noch vom PC übertragen oder liegt nicht mehr in der Dropbox. Versuche es später noch einmal.' : e instanceof D.Offline ? 'Ohne Internet lassen sich nur Dokumente öffnen, die du schon einmal geöffnet hast.' : e.message;
    inhalt.replaceChildren(warten);
  }
}

/** Ein Bild so groß zeigen, dass es ganz zu sehen ist. */
async function bildZeigen(b, url, alt) {
  const inhalt = $('a-inhalt'), img = el('img', { src: url, alt });
  try { await img.decode(); } catch {
    if (blatt === b && alt) { b.zoomen = null; inhalt.classList.remove('bild'); inhalt.replaceChildren(el('div', { className: 'warten', textContent: 'Dieses Bildformat lässt sich hier nicht zeigen. Über „Teilen“ öffnest du es in einer anderen App.' })); }
    return;
  }
  if (blatt !== b || (!alt && b.datei) || b.gescheitert) return;
  const { naturalWidth: w, naturalHeight: h } = img;
  b.grenzen = [.2, 15];
  b.zoomen = () => { img.style.width = Math.min(inhalt.clientWidth, inhalt.clientHeight * w / h) * b.zoom + 'px'; };
  b.anpassen = b.zoomen;
  inhalt.classList.add('bild');
  b.zoomen();
  inhalt.replaceChildren(img);
}

async function pdfZeigen(b, daten) {
  const pdf = await import('./pdf/pdf.js');
  pdf.GlobalWorkerOptions.workerSrc = new URL('pdf/pdf.worker.js', location.href).href;
  const auftrag = pdf.getDocument({ data: new Uint8Array(daten.slice(0)), isEvalSupported: false, standardFontDataUrl: new URL('pdf/schriften/', location.href).href });
  b.aufraeumen.push(() => auftrag.destroy());
  let doc;
  try {
    doc = await auftrag.promise;
  } catch (e) {
    throw new Error(e?.name === 'PasswordException' ? 'Dieses PDF ist selbst mit einem Passwort geschützt. Über „Teilen“ öffnest du es in einer anderen App.' : 'Das PDF lässt sich hier nicht anzeigen. Über „Teilen“ öffnest du es in einer anderen App.');
  }
  if (blatt !== b) return;
  const inhalt = $('a-inhalt'), erste = (await doc.getPage(1)).getViewport({ scale: 1 });
  const seiten = Array.from({ length: doc.numPages }, (_, i) => { const s = el('div', { className: 'seite' }); s.nr = i + 1; s.mass = erste; return s; });
  const breite = s => { const w = Math.min(inhalt.clientWidth, voll() ? Infinity : 900) * b.zoom; s.style.width = w + 'px'; s.style.height = w * s.mass.height / s.mass.width + 'px'; };
  const dichte = Math.min(devicePixelRatio || 1, 3), pixel = s => Math.min(2400, s.clientWidth * dichte);
  const malen = async s => {
    if (s.dran === pixel(s)) return;
    s.dran = pixel(s);
    const seite = await doc.getPage(s.nr);
    s.mass = seite.getViewport({ scale: 1 });
    breite(s);
    // Safari begrenzt den Speicher für Zeichenflächen, deshalb höchstens 2400 Punkte breit
    const px = pixel(s), sicht = seite.getViewport({ scale: px / s.mass.width });
    const c = el('canvas', { width: Math.round(sicht.width), height: Math.round(sicht.height) });
    const lauf = seite.render({ canvasContext: c.getContext('2d'), viewport: sicht });
    s.lauf = lauf;
    try { await lauf.promise; } catch { return; }
    if (s.lauf !== lauf) return;
    s.replaceChildren(c, ...await fundstellen(pdf, seite, b.d.marken));
    schaerfen();
  };
  // Stark vergrößert reicht das nicht: den sichtbaren Ausschnitt dann eigens in voller Schärfe darüberlegen
  let uhr;
  const schaerfen = () => { clearTimeout(uhr); uhr = setTimeout(() => seiten.forEach(s => lupe(s).catch(() => {})), 180); };
  const lupe = async s => {
    const r = s.getBoundingClientRect(), k = inhalt.getBoundingClientRect();
    const x = Math.max(0, k.left - r.left), y = Math.max(0, k.top - r.top), w = Math.min(r.width, k.right - r.left) - x, h = Math.min(r.height, k.bottom - r.top) - y;
    if (!s.dran || r.width * dichte <= 2500 || w <= 0 || h <= 0) { s.lupe?.cancel(); s.lupe = null; s.querySelector('.lupe')?.remove(); return; }
    const seite = await doc.getPage(s.nr), sicht = seite.getViewport({ scale: r.width * dichte / s.mass.width });
    const c = el('canvas', { className: 'lupe', width: Math.round(w * dichte), height: Math.round(h * dichte) });
    Object.assign(c.style, { left: x / r.width * 100 + '%', top: y / r.height * 100 + '%', width: w / r.width * 100 + '%', height: h / r.height * 100 + '%' });
    s.lupe?.cancel();
    const lauf = s.lupe = seite.render({ canvasContext: c.getContext('2d'), viewport: sicht, transform: [1, 0, 0, 1, -x * dichte, -y * dichte] });
    try { await lauf.promise; } catch { return; }
    if (s.lupe !== lauf || !s.dran) return;
    const alt = s.querySelector('.lupe');
    if (alt) { alt.replaceWith(c); alt.width = alt.height = 0; } else s.querySelector('canvas')?.after(c);
  };
  const leeren = s => { s.lauf?.cancel(); s.lupe?.cancel(); s.lauf = s.lupe = s.dran = null; for (const c of s.querySelectorAll('canvas')) c.width = c.height = 0; s.replaceChildren(); };
  const sicht = new IntersectionObserver(e => { for (const x of e) x.isIntersecting ? malen(x.target).catch(() => {}) : leeren(x.target); }, { root: inhalt, rootMargin: '900px' });
  const zaehlen = () => {
    const mitte = inhalt.scrollTop + inhalt.clientHeight / 3, s = seiten.findLast(x => x.offsetTop - inhalt.offsetTop <= mitte) || seiten[0];
    if (!b.textAn) $('a-seite').textContent = `Seite ${s.nr} von ${seiten.length}`;
  };
  const gescrollt = () => { zaehlen(); schaerfen(); };
  inhalt.addEventListener('scroll', gescrollt, { passive: true });
  b.aufraeumen.push(() => { clearTimeout(uhr); inhalt.removeEventListener('scroll', gescrollt); sicht.disconnect(); seiten.forEach(leeren); });
  b.zeigen = () => { seiten.forEach(breite); inhalt.replaceChildren(...seiten); seiten.forEach(s => sicht.observe(s)); };
  b.zoomen = fertig => {
    seiten.forEach(breite);
    if (!fertig) return;                 // während der Geste nur die Größe ändern
    for (const s of seiten) if (s.dran) malen(s).catch(() => {});
    schaerfen();
  };
  // Andere Breite, z. B. im Vollbild: neu einpassen und an derselben Stelle weiterlesen
  let weite = inhalt.clientWidth;
  b.anpassen = () => {
    if (inhalt.clientWidth === weite || b.textAn) return;
    weite = inhalt.clientWidth;
    const oben = inhalt.getBoundingClientRect().top, s = seiten.find(x => x.getBoundingClientRect().bottom > oben) || seiten[0], r = s.getBoundingClientRect(), teil = (oben - r.top) / r.height;
    b.zoomen(true);
    const n = s.getBoundingClientRect();
    inhalt.scrollTop += n.top + teil * n.height - oben;
    zaehlen();
  };
  b.zeigen();
  seiten[Math.min(b.d.seite, seiten.length - 1)].scrollIntoView();
  zaehlen();
}

/** Misst, bei welchem Anteil der Zeilenbreite ein Zeichen beginnt; schmale und breite Buchstaben zählen dabei unterschiedlich. */
const messblatt = document.createElement('canvas').getContext('2d');
function messer(seite, inhalt) {
  const schriften = new Map();
  return (s, bis) => {
    if (!schriften.has(s.fontName)) {
      let f = {};
      try { f = seite.commonObjs.get(s.fontName) || {}; } catch { /* Schrift nicht geladen: Grundform genügt */ }
      const n = f.name || '', art = inhalt.styles[s.fontName]?.fontFamily || 'sans-serif';
      const familie = /times|serif(?!.*sans)|georgia|garamond|cambria|roman/i.test(n) && !/sans/i.test(n) || art === 'serif' ? '"Times New Roman", Times, serif' : /courier|mono|consol/i.test(n) || art === 'monospace' ? '"Courier New", Courier, monospace' : 'Helvetica, Arial, sans-serif';
      schriften.set(s.fontName, `${f.italic || /ital|obli/i.test(n) ? 'italic ' : ''}${f.bold || f.black || /bold|black|heavy/i.test(n) ? 'bold ' : ''}100px ${familie}`);
    }
    messblatt.font = schriften.get(s.fontName);
    return messblatt.measureText(s.str.slice(0, bis)).width / (messblatt.measureText(s.str).width || 1);
  };
}

/** Gelbe Flächen über den gefundenen Wörtern, in Prozent der Seite. */
async function fundstellen(pdf, seite, marken) {
  if (!marken.length) return [];
  const da = new Set(marken), v = seite.getViewport({ scale: 1 }), erg = [], inhalt = await seite.getTextContent(), anteil = messer(seite, inhalt);
  for (const s of inhalt.items) {
    if (!s.str || !s.width) continue;
    for (const m of s.str.matchAll(/[\p{L}\p{N}]+/gu)) {
      if (!da.has(m[0]) || erg.length > 200) continue;
      const h = Math.hypot(s.transform[2], s.transform[3]), [a, b] = [s.transform[0], s.transform[1]], l = Math.hypot(a, b) || 1;
      const punkt = (weg, hoch) => v.convertToViewportPoint(s.transform[4] + a / l * weg - b / l * hoch, s.transform[5] + b / l * weg + a / l * hoch);
      const p = punkt(s.width * anteil(s, m.index), -h * .22), q = punkt(s.width * anteil(s, m.index + m[0].length), h * .92);
      const i = el('i');
      Object.assign(i.style, { left: Math.min(p[0], q[0]) / v.width * 100 + '%', top: Math.min(p[1], q[1]) / v.height * 100 + '%', width: Math.abs(q[0] - p[0]) / v.width * 100 + '%', height: Math.abs(q[1] - p[1]) / v.height * 100 + '%' });
      erg.push(i);
    }
  }
  return erg;
}

async function textZeigen(nurText) {
  const b = blatt, text = await frage('text', { id: b.d.id });
  if (blatt !== b) return;
  b.textAn = true;
  $('a-inhalt').classList.remove('bild');
  $('a-seite').textContent = nurText ? 'Nur Text' : 'Erkannter Text';
  const pre = el('pre', {}, text.trim() ? markiert(text.replaceAll('\f', '\n\n'), b.d.marken) : 'Zu dieser Datei gibt es keinen Text. Über „Teilen“ öffnest du sie in einer anderen App.');
  if (nurText) $('a-text').hidden = true;
  b.textgroesse = () => { pre.style.fontSize = 16 * b.textzoom + 'px'; };
  b.textgroesse();
  $('a-inhalt').replaceChildren(pre);
  pre.querySelector('mark')?.scrollIntoView({ block: 'center' });
}

function schliessen() {
  if (!blatt) return;
  const { aufraeumen, nachher } = blatt;
  aufraeumen.forEach(f => f());
  blatt = null;
  $('a-inhalt').replaceChildren();
  $('ansicht').hidden = true;
  vollStellen(false);
  document.body.style.overflow = '';
  offenMarkieren();
  nachher?.();
}

$('a-zurueck').onclick = () => (history.state?.dok ? history.back() : schliessen());
addEventListener('popstate', async e => {
  if (uebergehen) { uebergehen = false; return; }
  schliessen();
  const p = e.state?.pfad ?? null;
  if (p === pfad || $('suche').hidden) return;
  pfad = p;
  await zeigen();
  scrollenNach(e.state?.y || 0);
});
$('o-zurueck').onclick = () => (history.state?.tiefe ? history.back() : (pfad = null, zeigen()));
$('o-suchen').onclick = async () => {
  const p = pfad;
  await ordnerVerlassen();
  ordnerStellen(p);
  $('kopf-ordner').hidden = !($('kopf-haupt').hidden = false);
  $('frage').focus();                      // sofort, sonst öffnet iOS die Tastatur nicht
  spaeter(0);
};
$('b-griff').onclick = () => blattStellen(!$('a-blatt').classList.contains('zu'));
// Wer im Dokument blättert, will es lesen: Zusammenfassung einklappen
for (const art of ['touchmove', 'wheel']) $('a-inhalt').addEventListener(art, () => { if (blatt && !geteilt() && !wisch?.quer && !(wisch && wisch.quer === null)) blattStellen(true); }, { passive: true });
breit.addEventListener('change', () => { if ($('suche').hidden) return; zeigen().then(() => { if (blatt) document.body.style.overflow = geteilt() ? '' : 'hidden'; }); });
$('a-text').onclick = async () => {
  const b = blatt;
  if (!b.textAn) { await textZeigen(false); $('a-text').textContent = 'Original'; return; }
  $('a-text').textContent = 'Text';
  b.textAn = false;
  const d = b.d;
  if (b.zeigen) { b.zeigen(); $('a-inhalt').scrollTop = 0; $('a-inhalt').dispatchEvent(new Event('scroll')); } else oeffnen(d);
};
/** Größe ändern, der Punkt (x, y) des Bildschirms bleibt dabei an seinem Platz. */
function zoomen(f, x, y, fertig = true) {
  const b = blatt, i = $('a-inhalt'), r = i.getBoundingClientRect();
  if (!b) return;
  if (b.textAn) { b.textzoom = Math.min(5, Math.max(.6, b.textzoom * f)); return b.textgroesse(); }
  if (!b.zoomen) return;
  x ??= r.left + r.width / 2;
  y ??= r.top + r.height / 2;
  const teile = [...i.children], t = teile.find(e => e.getBoundingClientRect().bottom >= y) || teile.at(-1), a = t.getBoundingClientRect();
  const [u, v] = [(x - a.left) / a.width, (y - a.top) / a.height];
  b.zoom = Math.min(b.grenzen[1], Math.max(b.grenzen[0], b.zoom * f));
  b.zoomen(fertig);
  const n = t.getBoundingClientRect();
  i.scrollLeft += n.left + u * n.width - x;
  i.scrollTop += n.top + v * n.height - y;
}
$('a-groesser').onclick = () => zoomen(1.5);
$('a-kleiner').onclick = () => zoomen(1 / 1.5);

// ---------------------------------------------------------------- Vollbild und Wischen

const voll = () => document.body.classList.contains('voll');
let vollUhr;
/** Nur noch das Dokument zeigen. Ein- und ausgeschaltet wird mit doppeltem Tippen. */
function vollStellen(an) {
  if (an === voll()) return;
  document.body.classList.toggle('voll', an);
  faerben();                               // die Leiste mit der Uhr oben wird mit schwarz
  clearTimeout(vollUhr);
  $('voll-hinweis').hidden = !an || einst.vollHinweise >= 3;
  if ($('voll-hinweis').hidden) return;
  einst.vollHinweise++;
  sichern();
  vollUhr = setTimeout(() => { $('voll-hinweis').hidden = true; }, 2500);
}
new ResizeObserver(() => blatt?.anpassen?.()).observe($('a-inhalt'));

/** Zum nächsten (1) oder vorherigen (-1) Bild. */
function nachbar(richtung) {
  const r = blatt?.reihe, d = r?.[r.indexOf(blatt.d) + richtung];
  if (d) oeffnen(d, r);
  return !!d;
}
let wisch = null, getippt = null, fingerzeit = 0;
const verschieben = (x, weich) => { const k = $('a-inhalt').firstElementChild; if (k) { k.style.transition = weich ? 'transform .18s ease-out' : ''; k.style.transform = x ? `translateX(${x}px)` : ''; } };
$('a-inhalt').addEventListener('touchstart', e => {
  fingerzeit = Date.now();
  if (e.touches.length > 1) { if (wisch?.quer) verschieben(0, true); wisch = getippt = null; return; }
  const { clientX: x, clientY: y } = e.touches[0];
  // Ganz am Rand gehört das Wischen iOS (zurück)
  wisch = { x, y, dx: 0, zeit: Date.now(), quer: blatt?.reihe && !blatt.textAn && blatt.zoom <= 1.01 && x > 24 && x < innerWidth - 24 ? null : false };
}, { passive: true });
$('a-inhalt').addEventListener('touchmove', e => {
  if (!wisch || e.touches.length !== 1) return;
  const dx = e.touches[0].clientX - wisch.x, dy = e.touches[0].clientY - wisch.y;
  if (Math.hypot(dx, dy) > 10) { wisch.bewegt = true; if (wisch.quer === null) wisch.quer = Math.abs(dx) > Math.abs(dy) * 1.2; }
  if (!wisch.quer) return;
  e.preventDefault();
  const r = blatt.reihe, ziel = r[r.indexOf(blatt.d) + (dx < 0 ? 1 : -1)];
  wisch.dx = dx;
  verschieben(ziel ? dx : dx / 4);         // am ersten und letzten Bild nur ein Stück nachgeben
}, { passive: false });
$('a-inhalt').addEventListener('touchend', e => {
  const w = wisch;
  if (!w || e.touches.length) return;
  wisch = null;
  fingerzeit = Date.now();
  if (w.quer) {
    if (Math.abs(w.dx) < 70 && !(Math.abs(w.dx) > 25 && Date.now() - w.zeit < 250) || !nachbar(w.dx < 0 ? 1 : -1)) verschieben(0, true);
    return;
  }
  if (w.bewegt || Date.now() - w.zeit > 300) { getippt = null; return; }
  if (getippt && Date.now() - getippt.zeit < 350 && Math.hypot(w.x - getippt.x, w.y - getippt.y) < 40) {
    e.preventDefault();                    // sonst markiert iOS dabei ein Wort
    getippt = null;
    vollStellen(!voll());
  } else getippt = { x: w.x, y: w.y, zeit: Date.now() };
}, { passive: false });
$('a-inhalt').addEventListener('touchcancel', () => { if (wisch?.quer) verschieben(0, true); wisch = getippt = null; });
$('a-inhalt').addEventListener('dblclick', () => { if (Date.now() - fingerzeit > 800) vollStellen(!voll()); });      // Maus und Trackpad
addEventListener('keydown', e => {
  if (!blatt || document.querySelector('dialog[open]') || document.activeElement?.matches('input,select')) return;
  if (e.key === 'Escape' && voll()) vollStellen(false);
  else if (blatt.zoom <= 1.01 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && nachbar(e.key === 'ArrowRight' ? 1 : -1)) e.preventDefault();
});

// Zwei Finger: Größe ändern und verschieben. Den Zoom der ganzen Seite dabei unterdrücken
let griff = null;
const finger = e => { const [a, b] = e.touches; return { weite: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) || 1, x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; };
$('a-inhalt').addEventListener('touchstart', e => { if (e.touches.length === 2) { e.preventDefault(); griff = finger(e); } }, { passive: false });
$('a-inhalt').addEventListener('touchmove', e => {
  if (!griff || e.touches.length !== 2) return;
  e.preventDefault();
  const n = finger(e);
  $('a-inhalt').scrollLeft -= n.x - griff.x;
  $('a-inhalt').scrollTop -= n.y - griff.y;
  zoomen(n.weite / griff.weite, n.x, n.y, false);
  griff = n;
}, { passive: false });
for (const art of ['touchend', 'touchcancel']) $('a-inhalt').addEventListener(art, e => { if (griff && e.touches.length < 2) { griff = null; zoomen(1); } });
for (const art of ['gesturestart', 'gesturechange']) $('ansicht').addEventListener(art, e => e.preventDefault());
$('a-teilen').onclick = async () => {
  const f = blatt?.datei;
  if (!f) return;
  try {
    if (navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f] });
  } catch (e) {
    if (e.name === 'AbortError') return;
  }
  const url = URL.createObjectURL(f);
  el('a', { href: url, download: f.name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
};

// ---------------------------------------------------------------- Bedienung

const sichern = () => L.schreiben('werte', 'einstellungen', einst);
const dunkel = matchMedia('(prefers-color-scheme: dark)');
const STILE = { tuerkis: 'Türkis', neutral: 'Neutral', lila: 'Lila' };
const symboldatei = (wert, px) => `icon-${wert ? wert + '-' : ''}${px}.png`;
function symbolStellen(wert) {
  einst.symbol = wert;
  for (const i of document.querySelectorAll('img.symbol')) i.src = symboldatei(wert, 192);
  document.querySelector('link[rel=apple-touch-icon]').href = symboldatei(wert, 180);
}

function faerben() {
  const w = document.documentElement;
  w.dataset.stil = einst.stil;
  w.style.colorScheme = einst.stil === 'lila' ? 'dark' : einst.farbe;      // leer: wie im System. Lila gibt es nur dunkel
  // Safari braucht hier eine schlichte Farbangabe, deshalb über einen gemalten Punkt umrechnen
  const c = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d');
  c.fillStyle = getComputedStyle($('rand')).backgroundColor;
  c.fillRect(0, 0, 1, 1);
  document.querySelector('meta[name=theme-color]').content = '#' + [...c.getImageData(0, 0, 1, 1).data].slice(0, 3).map(x => x.toString(16).padStart(2, '0')).join('');
}

function stilZeigen() {
  for (const b of $('e-stile').children) b.setAttribute('aria-checked', String(b.dataset.stil === einst.stil));
  $('e-farbe').disabled = einst.stil === 'lila';
  $('e-farbe-hinweis').hidden = einst.stil !== 'lila';
}
// Eigene Namen, damit die bisherige App ihre Farben behält
const farbeMerken = () => { try { localStorage[MERK + 'farbe'] = einst.farbe; localStorage[MERK + 'stil'] = einst.stil; } catch { /* dann erst nach dem Laden */ } };
const MERK = L.PROBE ? 'neu-' : 'v2-';
for (const [k, name] of Object.entries(STILE)) {
  const b = el('button', { type: 'button', onclick: () => { einst.stil = k; faerben(); stilZeigen(); farbeMerken(); sichern(); } }, el('span', { className: 'probe' }, el('i'), el('i'), el('i')), name);
  b.dataset.stil = k;
  b.setAttribute('role', 'radio');
  $('e-stile').append(b);
}

/** Fenster öffnen, ohne dass Safari gleich das erste Feld antippt und dessen Auswahlliste aufklappt. */
function fensterZeigen(id) {
  const d = $(id), f = d.querySelector('form');
  f.inert = true;                          // was nicht ansprechbar ist, bekommt beim Öffnen auch nicht den Fokus
  d.showModal();
  f.inert = false;
  d.querySelector('h2').focus({ preventScroll: true });
  d.scrollTop = 0;
}
dunkel.addEventListener('change', faerben);
/** Band und Gruß über den Treffern, nur an Feiertagen. */
function schmuecken() {
  const art = einst.feiertage ? J.anlass() : '';
  $('schmuck').hidden = !art;
  if (!art || $('schmuck').dataset.art === art) return;
  $('schmuck').dataset.art = art;
  $('schmuck-band').innerHTML = J.band(art);
  $('schmuck-gruss').textContent = J.GRUSS[art];
}
$('e-feiertage').onchange = () => { einst.feiertage = $('e-feiertage').checked; schmuecken(); sichern(); };
$('e-farbe').onchange = () => {
  einst.farbe = $('e-farbe').value;
  farbeMerken();
  faerben();
  sichern();
};
$('e-symbol').onchange = () => { symbolStellen($('e-symbol').value); sichern(); };
$('frage').oninput = () => { $('b-leeren').hidden = !$('frage').value; spaeter(); };
$('b-leeren').onclick = () => { $('frage').value = ''; $('b-leeren').hidden = true; $('frage').focus(); spaeter(0); };
$('frage').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };
for (const b in BEREICHE) $('r-' + b).onclick = async () => { await ordnerVerlassen(); einst.bereich = b; sichern(); if (ergebnis) { await zeigen(); scrollTo(0, 0); } };
for (const s of ['ordner', 'datum']) $('s-' + s).onclick = async () => { einst.sicht = s; sichern(); await zeigen(); scrollTo(0, 0); };
/** Vom App-Symbol aus: alles zurück auf Anfang. */
async function heim() {
  $('d-filter').querySelectorAll('input:not([type=checkbox])').forEach(f => { f.value = ''; });
  $('f-person').value = $('f-sortierung').value = $('frage').value = '';
  $('f-ganz').checked = $('f-name').checked = false;
  $('b-leeren').hidden = true;
  ordnerStellen('');
  if (blatt) schliessen();
  await ordnerVerlassen();
  einst.bereich = 'dokumente';
  einst.sicht = 'ordner';
  sichern();
  clearTimeout(uhr);
  await suchen().catch(e => lage(e.message));
}
for (const b of document.querySelectorAll('.heim')) b.onclick = heim;
$('b-filter').onclick = () => {
  const j = new Date().getFullYear();
  $('f-von').placeholder = $('f-bis').placeholder = j;
  $('f-hinweis').textContent = `Möglich sind ${j}, 3.${j} oder 1.3.${j}.`;
  $('f-stufe').value = einst.stufe; fensterZeigen('d-filter'); };
$('b-mehr').onclick = () => { $('e-farbe').value = einst.farbe; $('e-symbol').value = einst.symbol; $('e-feiertage').checked = einst.feiertage; stilZeigen(); $('e-sperre').value = einst.sperre; $('e-abmelden').textContent = 'Abmelden und alles hier löschen'; abmeldung = 0; platzZeigen(); fensterZeigen('d-mehr'); };
for (const d of document.querySelectorAll('dialog')) d.onclick = e => { if (e.target === d) d.close(); };
for (const id of ['f-person', 'f-sortierung', 'f-ganz', 'f-name']) $(id).onchange = () => spaeter(0);
for (const id of ['f-absender', 'f-von', 'f-bis']) $(id).oninput = () => spaeter(300);
$('f-leeren').onclick = () => { for (const id of ['f-person', 'f-absender', 'f-von', 'f-bis', 'f-sortierung']) $(id).value = ''; ordnerStellen(''); $('f-ganz').checked = $('f-name').checked = false; spaeter(0); };
$('b-neu').onclick = abgleichen;
$('f-stufe').onchange = () => { einst.stufe = +$('f-stufe').value; sichern(); spaeter(0); };
$('e-sperre').onchange = async () => {
  const neu = $('e-sperre').value;
  if (neu === 'gesicht') { $('e-sperre').value = einst.sperre; return gesichtEinrichten(); }
  await sperreSetzen(neu);
};
async function sperreSetzen(neu, gesicht = null) {
  if (gesicht) await L.schreiben('werte', 'gesicht', gesicht);
  einst.sperre = neu;
  await sichern();
  if (!gesicht) await L.loeschen('werte', 'gesicht');
  if (neu) await L.loeschen('werte', 'schluessel');
  else await L.schreiben('werte', 'schluessel', { schluessel, kennung: tresor.kennung });
  einst.sperreGefragt = true;
  await sichern();
  $('e-sperre').value = neu;
}
async function gesichtEinrichten() {
  $('g-passwort').value = '';
  $('g-fehler').textContent = await F.moeglich() ? '' : 'Face ID oder Touch ID ist auf diesem Gerät nicht eingerichtet.';
  $('g-los').disabled = !!$('g-fehler').textContent;
  fensterZeigen('d-gesicht');
}
$('g-abbrechen').onclick = () => $('d-gesicht').close();
$('d-gesicht').querySelector('form').onsubmit = async e => {
  e.preventDefault();
  if ($('g-los').disabled) return;
  $('g-los').disabled = true;
  $('g-fehler').textContent = '';
  try {
    await sperreSetzen('gesicht', await F.einrichten(await T.schluesselBytes(tresor, $('g-passwort').value), tresor.kennung));
    $('d-gesicht').close();
  } catch (x) {
    $('g-fehler').textContent = x.message;
  } finally {
    $('g-los').disabled = false;
    $('g-passwort').value = '';
  }
};
$('e-puffer').onclick = async () => { await L.leeren('dateien'); platzZeigen(); $('e-puffer').textContent = 'Entfernt'; setTimeout(() => { $('e-puffer').textContent = 'Geöffnete Dokumente vom Gerät entfernen'; }, 1500); };
let abmeldung = 0;                         // 0: noch nicht gefragt, 1: gefragt, 2: Dropbox war nicht erreichbar
$('e-abmelden').onclick = async () => {
  const k = $('e-abmelden');
  if (!abmeldung) {
    const n = (await L.alle('ausgang')).filter(x => x.daten).length;
    k.textContent = `Wirklich abmelden?${n ? ` ${n} noch nicht übertragene Dokumente gehen verloren.` : ''} Noch einmal tippen`;
    abmeldung = 1;
    return;
  }
  if (abmeldung === 1 && box) {              // zuerst den Zugang bei Dropbox ungültig machen, dann löschen
    k.disabled = true;
    k.textContent = 'Einen Moment …';
    try {
      await box.widerrufen();
    } catch {
      abmeldung = 2;
      k.textContent = 'Dropbox ist nicht erreichbar, der Zugang bleibt dort gültig. Trenne ihn später auf dropbox.com unter Einstellungen, „Verbundene Apps“. Zum Löschen noch einmal tippen';
      return;
    } finally { k.disabled = false; }
  }
  await Promise.all(['werte', 'teile', 'dateien', 'ausgang'].map(L.leeren));
  location.reload();
};

// ---------------------------------------------------------------- Dokumente hinzufügen

let darfAblegen = true, neue = [], sendet = false, wartend = 0;       // neue: { art: 'bild' | 'pdf', datei, dreh, url }
const MAX_NEU = 60 * 1024 * 1024;

const mb = n => n >= 1024 ** 3 ? (n / 1024 ** 3).toLocaleString('de-DE', { maximumFractionDigits: 1 }) + ' GB' : n >= 1024 ** 2 ? Math.round(n / 1024 ** 2) + ' MB' : Math.max(n ? 1 : 0, Math.round(n / 1024)) + ' KB';

let fremde = new Map();                    // von anderen Geräten hinzugefügt: Name -> { groesse, zeit, titel }
const istOffen = a => a.titel === undefined ? 'Von einem anderen Gerät' : a.titel;

/** Klartext eines hinzugefügten Dokuments, vom Gerät oder aus der Dropbox: { angaben, daten } */
async function hinzugefuegtes(name, daten, fortschritt) {
  return E.auspacken(await T.datei(schluessel, 'e/' + name, daten || await box.datei(`/e/${name}.dok`, fortschritt)));
}

/** Zahl am Plus, Hinweis über den Treffern und die Liste „Neue Dokumente“ */
async function ausgangZeigen() {
  const eigene = await L.alle('ausgang'), alle = [...eigene, ...[...fremde].map(([name, f]) => ({ name, ...f, fremd: true }))].sort((a, b) => a.zeit - b.zeit), n = alle.length;
  wartend = n;
  $('n-zahl').textContent = n || '';
  $('b-dazu').setAttribute('aria-label', 'Dokument hinzufügen' + (n ? `, ${n} noch nicht übernommen` : ''));
  $('b-eingang').hidden = $('n-unterwegs').hidden = !n;
  $('b-eingang-text').textContent = n === 1 ? '1 neues Dokument, vom PC noch nicht übernommen' : `${n} neue Dokumente, vom PC noch nicht übernommen`;
  $('n-liste').replaceChildren(...(n ? [] : [el('li', { textContent: 'Der PC hat alles übernommen.' })]), ...alle.map(a => {
    const lage = a.fremd ? 'Wartet auf den PC, anderes Gerät' : !a.daten ? 'Wartet auf den PC' : !darfAblegen ? 'Wartet auf die Erlaubnis' : a.fehler || (sendet ? 'Wird übertragen …' : 'Wartet auf Internet');
    const auf = el('button', { type: 'button', className: 'offen', ariaLabel: `${istOffen(a)} ansehen` }, typbild('x.pdf'), el('div', {}, istOffen(a), el('small', { textContent: `${lage} · ${mb(a.groesse)}` })));
    auf.onclick = () => {
      $('d-eingang').close();
      oeffnen({ name: istOffen(a) + '.pdf', groesse: a.groesse, marken: [], seite: 0, hatText: false, holen: async f => (await hinzugefuegtes(a.name, a.daten, f)).daten });
      blatt.nachher = eingangOeffnen;                     // zurück zur Liste
    };
    const weg = el('button', { type: 'button', className: 'gefahr', ariaLabel: `${istOffen(a)} löschen`, textContent: 'Löschen' });
    weg.onclick = async () => {
      if (!weg.dataset.sicher) { weg.dataset.sicher = 1; weg.textContent = 'Wirklich?'; return; }
      weg.disabled = true;
      let text = `„${istOffen(a)}“ ist gelöscht.`;
      try {
        // Der PC kann es genau in diesem Moment geholt haben, dann gibt es hier nichts mehr zu löschen
        if (!a.daten && !await box.entfernen(`/e/${a.name}.dok`)) text = `„${istOffen(a)}“ hat der PC gerade schon übernommen. Lösche es dort.`;
        await L.loeschen('ausgang', a.name);
        fremde.delete(a.name);
      } catch (e) { text = e.message; }
      await ausgangZeigen();
      $('n-meldung').textContent = text;
    };
    return el('li', {}, auf, weg);
  }));
}

function eingangOeffnen() {
  $('n-meldung').textContent = '';
  ausgangZeigen();
  fensterZeigen('d-eingang');
  ausgangSenden();
}

/** Bezeichnung von Dokumenten anderer Geräte: steht verschlüsselt in der Datei, deshalb nur bei kleinen von selbst nachsehen. */
async function titelHolen() {
  for (const [name, f] of [...fremde]) {
    if (f.titel !== undefined || f.versucht || f.groesse > 8 * 1024 * 1024) continue;
    f.versucht = true;
    try { f.titel = String((await hinzugefuegtes(name)).angaben.name || 'Dokument').replace(/\.pdf$/i, ''); } catch { /* bleibt ohne Bezeichnung */ }
  }
}

/** Nach einem neuen Schlüssel am PC: noch nicht Übertragenes neu verpacken, sonst könnte Documizer es nicht lesen. */
async function ausgangUmpacken() {
  const alt = await L.lesen('werte', 'altschluessel');
  if (!alt) return;
  for (const { name, ...a } of await L.alle('ausgang')) {
    if (!a.daten) continue;
    try {
      const daten = await T.verschliessen(schluessel, 'e/' + name, await T.datei(alt, 'e/' + name, a.daten));
      await L.schreiben('ausgang', name, { ...a, daten });
    } catch { /* schon neu verpackt */ }
  }
  await L.loeschen('werte', 'altschluessel');
}

/** Fertig verpackte Dokumente hochladen und nachsehen, was der PC schon abgeholt hat. */
async function ausgangSenden() {
  if (sendet || !box || !schluessel) return;
  const alle = await L.alle('ausgang');
  sendet = true;
  try {
    // Hat der PC inzwischen einen neuen Schlüssel, zuerst das neue Passwort erfragen: Mit dem alten Verpacktes könnte er nicht lesen
    if (alle.some(x => x.daten) && (await tresorHolen(false)).kennung !== tresor.kennung) { setTimeout(abgleichen); return; }
    for (const a of alle.filter(x => x.daten).sort((x, y) => x.zeit - y.zeit)) {
      await ausgangZeigen();
      const { name, ...rest } = a;
      try {
        await box.ablegen(`/e/${name}.dok`, a.daten);
      } catch (e) {
        if (e instanceof D.Offline || e instanceof D.FehltRecht || e instanceof D.NeuAnmelden) throw e;
        await L.schreiben('ausgang', name, { ...rest, fehler: e.message });
        continue;
      }
      darfAblegen = true;
      if (await L.lesen('ausgang', name)) await L.schreiben('ausgang', name, { ...rest, daten: null, fehler: '' });
      else await box.entfernen(`/e/${name}.dok`);       // inzwischen zurückgezogen
    }
    const da = new Map((await box.liste('/e').catch(e => { if (e instanceof D.Fehlt) return []; throw e; })).filter(e => /^[0-9a-f]{32}\.dok$/.test(e.name)).map(e => [e.name.slice(0, -4), e]));
    const eigene = await L.alle('ausgang');
    for (const a of eigene) if (!a.daten && !da.has(a.name)) await L.loeschen('ausgang', a.name);
    const mein = new Set(eigene.map(a => a.name));
    fremde = new Map([...da].filter(([n]) => !mein.has(n)).map(([n, e]) => [n, { ...fremde.get(n), groesse: e.size || 0, zeit: Date.parse(e.server_modified) || 0 }]));
    await titelHolen();
  } catch (e) {
    if (e instanceof D.FehltRecht) { darfAblegen = false; if ($('d-dazu').open) dazuStand(); }
  } finally {
    sendet = false;
    await ausgangZeigen();
  }
}
setInterval(() => { if (wartend && !document.hidden) ausgangSenden(); }, 30000);
addEventListener('online', () => ausgangSenden());
$('b-eingang').onclick = eingangOeffnen;
$('n-unterwegs').onclick = () => { $('d-dazu').close(); eingangOeffnen(); };
$('n-neu').onclick = async () => { $('n-meldung').textContent = ''; await ausgangSenden(); };

function dazuStand() {
  $('n-recht').hidden = darfAblegen;
  $('n-wahl').hidden = $('n-los').hidden = !darfAblegen;
  const bilder = neue.filter(x => x.art === 'bild').length, pw = !schluessel?.usages.includes('encrypt');
  $('n-einzeln-zeile').hidden = bilder < 2;
  $('n-name-zeile').hidden = !neue.length;
  $('n-pw-zeile').hidden = !neue.length || !pw;
  $('n-los').disabled = !neue.length;
  $('n-seiten').replaceChildren(...neue.map((x, i) => {
    const weg = el('button', { type: 'button', className: 'weg', ariaLabel: 'Entfernen', textContent: '✕', onclick: () => { if (x.url) URL.revokeObjectURL(x.url); neue.splice(i, 1); dazuStand(); } });
    if (x.art === 'pdf') return el('li', {}, el('span', { textContent: x.datei.name }), weg);
    const img = el('img', { src: x.url, alt: `Seite ${i + 1}` });
    img.style.transform = `rotate(${x.dreh * 90}deg)`;
    return el('li', {}, img, el('button', { type: 'button', className: 'dreh', ariaLabel: 'Drehen', textContent: '↻', onclick: () => { x.dreh = (x.dreh + 1) % 4; dazuStand(); } }), weg);
  }));
}

function dazuNehmen(e) {
  $('n-fehler').textContent = '';
  for (const datei of e.target.files) {
    const istPdf = datei.type === 'application/pdf' || /\.pdf$/i.test(datei.name);
    if (!istPdf && !datei.type.startsWith('image/')) $('n-fehler').textContent = `„${datei.name}“ geht nicht. Möglich sind Fotos und PDFs.`;
    else if (datei.size > MAX_NEU) $('n-fehler').textContent = `„${datei.name}“ ist größer als 60 MB.`;
    else neue.push(istPdf ? { art: 'pdf', datei } : { art: 'bild', datei, dreh: 0, url: URL.createObjectURL(datei) });
  }
  e.target.value = '';                     // dieselbe Datei soll sich noch einmal wählen lassen
  dazuStand();
}
$('n-foto').onchange = $('n-datei').onchange = dazuNehmen;

$('b-dazu').onclick = () => { $('n-fehler').textContent = ''; dazuStand(); ausgangZeigen(); fensterZeigen('d-dazu'); ausgangSenden(); };
$('n-zu').onclick = () => $('d-dazu').close();
$('n-anmelden').onclick = () => { $('d-dazu').close(); anmelden(); };
$('d-dazu').onclose = () => { for (const x of neue) if (x.url) URL.revokeObjectURL(x.url); neue = []; $('n-name').value = $('n-passwort').value = ''; $('n-einzeln').checked = false; };

const dateiname = t => t.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
$('d-dazu').querySelector('form').onsubmit = async e => {
  e.preventDefault();
  if ($('n-los').disabled) return;
  $('n-los').disabled = true;
  $('n-los').textContent = 'Einen Moment …';
  $('n-fehler').textContent = '';
  try {
    if (!schluessel.usages.includes('encrypt')) {       // Schlüssel aus einer Fassung, die nur lesen konnte
      schluessel = await T.aufschliessen(tresor, $('n-passwort').value);
      if (!einst.sperre) await L.schreiben('werte', 'schluessel', { schluessel, kennung: tresor.kennung });
    }
    const jetzt = new Date(), stempel = `${jetzt.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })} ${jetzt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).replaceAll(':', '.')}`;
    const eigen = dateiname($('n-name').value), bilder = neue.filter(x => x.art === 'bild'), stapel = $('n-einzeln').checked ? bilder.map(b => [b]) : bilder.length ? [bilder] : [];
    const auftrag = [...stapel.map(s => ({ s, titel: eigen || `Foto ${stempel}` })), ...neue.filter(x => x.art === 'pdf').map(x => ({ x, titel: eigen || dateiname(x.datei.name.replace(/\.pdf$/i, '')) || `Dokument ${stempel}` }))];
    const fertig = [];
    for (const [i, a] of auftrag.entries()) {
      let daten;
      if (a.s) {
        const seiten = [];
        for (const b of a.s) seiten.push(await E.seiteAusBild(b.datei, b.dreh));
        daten = await E.pdf(seiten);
      } else daten = new Uint8Array(await a.x.datei.arrayBuffer());
      const gleich = auftrag.filter(y => y.titel === a.titel), titel = a.titel + (gleich.length > 1 ? ` ${gleich.indexOf(a) + 1}` : ''), name = E.neueKennung();
      const verpackt = await T.verschliessen(schluessel, 'e/' + name, E.paket({ name: titel + '.pdf', zeit: Math.floor(Date.now() / 1000) }, daten));
      fertig.push([name, { titel, zeit: Date.now() + i, groesse: verpackt.byteLength, daten: verpackt, fehler: '' }]);
    }
    for (const [name, a] of fertig) await L.schreiben('ausgang', name, a);
    $('d-dazu').close();
    await ausgangZeigen();
    ausgangSenden();
  } catch (x) {
    $('n-fehler').textContent = x.name === 'QuotaExceededError' ? 'Auf dem Gerät ist zu wenig Platz frei.' : x.message;
  } finally {
    $('n-los').textContent = 'Hinzufügen';
    $('n-los').disabled = !neue.length;
  }
};

// ---------------------------------------------------------------- Speicherplatz

let dort = null;                          // [Bytes, Dokumente, Zeit]
async function platzZeigen() {
  const [teile, dateien] = await Promise.all([L.alle('teile'), L.alle('dateien')]), summe = (l, f) => l.reduce((s, x) => s + (f(x) || 0), 0);
  const offen = summe(dateien, d => d.groesse), index = summe(teile, t => t.daten?.byteLength), n = dateien.filter(d => d.name.startsWith('d/')).length;
  $('p-hier').textContent = `${mb(offen + index)} (${zahl(n)} ${n === 1 ? 'geöffnetes Dokument' : 'geöffnete Dokumente'} und der Suchindex)`;
  const zeigen = () => { $('p-dort').textContent = `${mb(dort[0])} (${zahl(dort[1])} ${dort[1] === 1 ? 'Dokument' : 'Dokumente'})`; };
  if (dort) zeigen(); else $('p-dort').textContent = 'wird ermittelt …';
  if (dort && Date.now() - dort[2] < 5 * 60000) return;
  try {
    const listen = await Promise.all(['/d', '/v', '/i', '/e'].map(p => box.liste(p).catch(e => { if (e instanceof D.Fehlt) return []; throw e; })));
    dort = [summe(listen.flat(), e => e.size), listen[0].length, Date.now()];
    zeigen();
  } catch (e) {
    if (!dort) $('p-dort').textContent = e instanceof D.Offline ? 'nur mit Internet' : 'nicht verfügbar';
  }
}

document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { versteckt = Date.now(); return; }
  if (schluessel) schmuecken();
  if (!schluessel || $('d-dazu').open) return;      // nach dem Fotografieren nicht neu laden, sonst wären die Seiten weg
  if (einst.sperre && Date.now() - versteckt > 60000) return location.reload();
  const s = await L.lesen('werte', 'stand');
  if (!s || Date.now() - s > 5 * 60000) abgleichen();
});

async function los() {
  try { einst.farbe = localStorage[MERK + 'farbe'] || ''; einst.stil = STILE[localStorage[MERK + 'stil']] ? localStorage[MERK + 'stil'] : 'tuerkis'; } catch { /* gesperrt */ }
  if (L.PROBE) {                         // zum Ausprobieren neben der bisherigen App: am Namen zu unterscheiden
    document.querySelector('link[rel=manifest]').href = 'manifest-neu.webmanifest';
    document.querySelector('meta[name=apple-mobile-web-app-title]').content = document.title = 'Documizer neu';
  }
  if (history.state) history.replaceState(null, '');      // nach einem Neuladen beginnt die App wieder vorn
  faerben();                             // vor dem ersten Bild, sonst blitzt es hell auf
  await L.oeffnen();
  einst = { ...VORGABE, ...(await L.lesen('werte', 'einstellungen')) };
  if (!STILE[einst.stil]) einst.stil = 'tuerkis';
  if (!['ordner', 'datum'].includes(einst.sicht)) einst.sicht = 'ordner';
  if (einst.sperre === true) einst.sperre = 'passwort';      // bis Fassung 9 nur an oder aus
  einst.sperre ||= '';
  if (!BEREICHE[einst.bereich]) einst.bereich = 'dokumente';
  faerben();
  symbolStellen(einst.symbol);
  navigator.storage?.persist?.().catch(() => {});
  if ('serviceWorker' in navigator) {
    // Eine neue Fassung der App gleich zeigen, außer beim Lesen oder Tippen
    if (navigator.serviceWorker.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { if (!blatt && !$('d-dazu').open && !document.activeElement?.matches('input')) location.reload(); });
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  const zugang = await L.lesen('werte', 'dropbox');
  tresor = (await L.lesen('werte', 'tresor')) || null;
  if (zugang?.rechte) darfAblegen = zugang.rechte.includes('files.content.write');
  if (zugang) { box = new D.Dropbox(zugang.appKey, zugang.dauertoken); return weiter(); }
  // iPads geben sich in Safari als Mac aus, haben aber einen Touchscreen
  const iphone = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1), app = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  return iphone && !app ? installieren() : anmelden();
}
los().catch(e => { startseite('Das hat nicht geklappt', el('button', { textContent: 'Erneut versuchen', onclick: () => location.reload() })); fehlerZeigen(e); });
