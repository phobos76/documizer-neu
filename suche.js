// Suche wie in Documizer (suche_index.py): gleiche Regeln, gleiche Reihenfolge der Treffer.
const WORT = /[\p{L}\p{N}]+/gu;
const NUR_ASCII = /^[\x00-\x7f]*$/;
const GEWICHT = [8, 3, 1, 5, 2];         // Name, Ordner, Inhalt, Beschreibung, Schlagwörter
const OHNE_SCHLAGWORTE = 4;              // „Nur ganze Wörter“ und Wortfolgen sehen nur die ersten vier Felder

export function falten(t) {
  t = t.toLowerCase();
  if (NUR_ASCII.test(t)) return t;
  return t.replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').normalize('NFKD').replace(/\p{M}/gu, '');
}
const worte = t => t.match(WORT) || [];
const ziffern = w => /^\p{Nd}+$/u.test(w);

export function abweichung(laenge, stufe) {
  const grenzen = [[], [[5, 1]], [[8, 2], [4, 1]], [[9, 3], [6, 2], [3, 1]]][stufe];
  return (grenzen.find(([ab]) => laenge >= ab) || [0, 0])[1];
}

export function abstand(a, b, k) {
  if (Math.abs(a.length - b.length) > k) return k + 1;
  let vor = null, reihe = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const neu = [i];
    let kleinste = i;
    for (let j = 1; j <= b.length; j++) {
      let w = Math.min(reihe[j] + 1, neu[j - 1] + 1, reihe[j - 1] + (a[i - 1] !== b[j - 1] ? 1 : 0));
      if (vor && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) w = Math.min(w, vor[j - 2] + 1);
      neu.push(w);
      if (w < kleinste) kleinste = w;
    }
    if (kleinste > k) return k + 1;
    vor = reihe; reihe = neu;
  }
  return reihe[b.length];
}

/** Kölner Phonetik: Meier und Mayer bekommen denselben Code. */
export function klang(wort) {
  const w = wort.replace(/[^a-z]/g, '').replace(/ph/g, 'f');
  let erg = '';
  for (let i = 0; i < w.length; i++) {
    const c = w[i], vor = w[i - 1] || '', nach = w[i + 1] || '', in_ = (s, x) => x !== '' && s.includes(x);
    if ('aeijouy'.includes(c)) erg += '0';
    else if (c === 'h') continue;
    else if ('bp'.includes(c)) erg += '1';
    else if ('dt'.includes(c)) erg += in_('csz', nach) ? '8' : '2';
    else if ('fvw'.includes(c)) erg += '3';
    else if ('gkq'.includes(c)) erg += '4';
    else if (c === 'c') erg += in_(i ? 'ahkoqux' : 'ahkloqrux', nach) && !in_('sz', vor) ? '4' : '8';
    else if (c === 'x') erg += in_('ckq', vor) ? '8' : '48';
    else erg += { l: '5', m: '6', n: '6', r: '7', s: '8', z: '8' }[c];
  }
  const s = erg.replace(/(.)\1+/g, '$1');
  return s.slice(0, 1) + s.slice(1).replace(/0/g, '');
}

/** „2025“, „3.2025“ oder „1.3.2025“ als JJJJMMTT; null, wenn es kein Datum ist. */
export function datumLesen(t, ende) {
  t = t.trim();
  if (!t) return '';
  const m = /^(?:(?:(\d{1,2})[.\-/ ])?(\d{1,2})[.\-/ ])?(\d{4})$/.exec(t);
  if (!m || (m[2] && !(+m[2] >= 1 && +m[2] <= 12)) || (m[1] && !(+m[1] >= 1 && +m[1] <= 31))) return null;
  const zwei = n => String(n).padStart(2, '0');
  return m[3] + zwei(+m[2] || (ende ? 12 : 0)) + zwei(+m[1] || (ende ? 31 : 0));
}

export function zerlegen(anfrage) {
  const erg = [];
  for (const m of anfrage.replace(/[„“”]/g, '"').replace(/(^|\s)[–—]/g, '$1-').matchAll(/(?<!\S)(-?)(?:"([^"]*)"?|(\S+))/g)) {
    const w = worte(falten(m[2] || m[3] || ''));
    if (w.length) erg.push([w, !!m[1], !!m[2]]);
  }
  return erg;
}

// Dateitypen, die als Suchwort ein Filter sind, wie in suche_index.py. Mit Punkt davor gilt jede Endung
const TYPEN = new Set('pdf doc docx docm xls xlsx xlsm xlsb ppt pptx pptm odt ods odp rtf txt csv jpg jpeg png gif bmp tif tiff webp heic eml msg zip htm html xml'.split(' '));
const gleicherTyp = t => ({ jpeg: 'jpg', tiff: 'tif', html: 'htm' })[t] || t;
const typVon = name => gleicherTyp(/\.([^.\s]+)$/.exec(name)?.[1].toLowerCase() || '');
/** Anfrage ohne Dateitypen, gesuchte und ausgeschlossene Typen. „strom xlsx“ sucht in Excel-Dateien, „"xlsx"“ sucht das Wort. */
export function typen(anfrage, vorhanden = null) {
  const mit = new Set(), ohne = new Set();
  const rest = anfrage.replace(/[„“”]/g, '"').replace(/(^|\s)[–—]/g, '$1-').replace(/(?<!\S)-?"[^"]*"?|\S+/g, stueck => {
    const m = /^(-?)(?:\*?(\.))?([a-z0-9]{2,5})$/i.exec(stueck), t = m?.[3].toLowerCase();
    if (!m || !(m[2] ? !/^\d+$/.test(t) : TYPEN.has(t) && (!vorhanden || vorhanden.has(gleicherTyp(t))))) return stueck;
    (m[1] ? ohne : mit).add(gleicherTyp(t));
    return '';
  });
  return { rest, mit, ohne };
}

const tagAus = zeit => { const d = new Date(zeit * 1000); return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`; };

const imArchiv = ordner => /^_archive?(?:\/|$)/i.test(ordner);
const gewohnt = ordner => (imArchiv(ordner) ? ordner.split('/').slice(1).join('/') : ordner);      // ohne „_Archiv“ davor

/** Vergleichsform eines Schlagworts wie am PC: „Handwerker“ und „Handwerk“, „Rechnungen“ und „Rechnung“ gelten als dasselbe. */
export function wortstamm(wort) {
  const teile = falten(wort).split(/\s+/).filter(Boolean), l = teile.at(-1);
  if (l) for (const e of ['ern', 'en', 'er', 'e', 'n', 's']) if (l.endsWith(e) && l.length - e.length >= 5) { teile[teile.length - 1] = l.slice(0, -e.length); break; }
  return teile.join(' ');
}

export class Index {
  /** zeilen: Einträge, wie Documizer sie ablegt (Reihenfolge der Felder siehe iphone_ablage.py). */
  constructor(zeilen) {
    this.docs = zeilen.map(z => ({ id: z[0], name: z[1], ordner: z[2], groesse: z[3], zeit: z[4], seiten: z[5], text: z[6], person: z[7], datum: z[8], absender: z[9],
      art: z[10], beschreibung: z[11], fehler: z[12], datei: z[13], vorschau: !!z[14], zusammenfassung: z[15] || '', schlagworte: z[16] || '', synonyme: z[17] || '', ohne: z[18] || '', tag: z[8] || tagAus(z[4]), archiv: imArchiv(z[2]), wartet: false, vorher: null }));
    this.arten = new Set(this.docs.map(d => typVon(d.name)));
    this.nach = new Map(this.docs.map(d => [d.id, d]));
    this.aufbauen();
  }

  /** Am Gerät schon Archiviertes oder Berichtigtes, das der PC noch nicht erledigt hat: hier gleich so zeigen. liste: [{ id }] oder [{ id, neu: Angaben }]. Liefert die davon, die der Index noch im alten Stand führt. */
  vormerken(liste) {
    for (const d of this.docs) if (d.vorher) { Object.assign(d, d.vorher); d.vorher = null; }
    const wurzel = this.docs.find(d => d.archiv)?.ordner.split('/')[0] || '_Archiv', offen = [];
    for (const { id, neu } of liste) {
      const d = this.nach.get(id);
      if (!d || (!neu && d.archiv)) continue;
      offen.push(id);
      d.vorher ??= { name: d.name, absender: d.absender, datum: d.datum, person: d.person, tag: d.tag, ordner: d.ordner, archiv: d.archiv, wartet: false };
      if (neu) Object.assign(d, neu, { tag: neu.datum || tagAus(d.zeit), wartet: true });
      else Object.assign(d, { ordner: d.ordner ? `${wurzel}/${d.ordner}` : wurzel, archiv: true, wartet: true });
    }
    this.reihe = null;
    return offen;
  }

  /** Dokumente mit Stern: [{ id, datei }] -> [[Stand mit gültigen Kennungen, Dokument oder null]]. Umbenannt gilt die Kennung des Inhalts, geändert die des Eintrags. */
  sterne(liste) {
    let nachInhalt = null;
    return liste.map(s => {
      const d = this.nach.get(s.id) || (s.datei && (nachInhalt ??= new Map(this.docs.map(x => [x.datei, x]))).get(s.datei)) || null;
      return [d ? { id: d.id, datei: d.datei } : s, d && Index.leicht(d)];
    });
  }

  /** Fristen aus dem Index mit ihrem Dokument. liste: [[Kennung des Eintrags, Tag, Art, Text, Beleg, bestätigt]] */
  fristen(liste) {
    return liste.flatMap(([id, tag, art, text, beleg, fest]) => { const d = this.nach.get(id); return d && !d.archiv ? [{ tag, art, text, beleg, fest: !!fest, d: Index.leicht(d) }] : []; });
  }

  /** Was im Alltag zu sehen ist: alles außer dem Archiv. */
  get aktive() { return this.docs.filter(d => !d.archiv); }

  aufbauen() {
    this.verzeichnis = new Map();          // Wort -> [Nummer, gewichtete Häufigkeit, Nummer, …]
    this.laengen = new Uint32Array(this.docs.length);
    let summe = 0;
    this.docs.forEach((d, nr) => {
      const haeufig = new Map();
      this.felder(d).forEach((feld, i) => {
        const w = worte(feld);
        this.laengen[nr] += w.length;
        for (const x of w) haeufig.set(x, (haeufig.get(x) || 0) + GEWICHT[i]);
      });
      summe += this.laengen[nr];
      for (const [w, n] of haeufig) {
        const liste = this.verzeichnis.get(w);
        if (liste) liste.push(nr, n); else this.verzeichnis.set(w, [nr, n]);
      }
    });
    this.schnitt = summe / Math.max(1, this.docs.length);
    this.worte = [...this.verzeichnis.keys()];
    this.klaenge = null;
  }

  /** Derselbe Bestand, aber es zählen nur die Dateinamen. */
  nurNamen() {
    if (!this.namen) {
      this.namen = Object.create(Index.prototype);
      Object.assign(this.namen, { docs: this.docs, arten: this.arten, nach: this.nach, nurName: true });
      this.namen.aufbauen();
    }
    return this.namen;
  }

  felder(d) {
    if (this.nurName) return [falten(d.name.replace(/(?<=[^.])\.[^.]*$/, ''))];
    return [falten(d.name.replace(/(?<=[^.])\.[^.]*$/, '')), falten(d.ordner), falten(d.text), falten(d.beschreibung), falten(`${d.zusammenfassung}\n${d.schlagworte}\n${d.synonyme}`)];
  }

  genau(wort) {
    if (wort.length < 3) return this.verzeichnis.has(wort) ? [wort] : [];
    return this.worte.filter(w => w.includes(wort)).sort((a, b) => a.length - b.length || (a < b ? -1 : 1)).slice(0, 400);
  }

  aehnlich(wort, stufe) {
    const k = abweichung(wort.length, stufe);
    if (!k || ziffern(wort)) return [];
    const n = Math.min(wort.length, k === 1 ? 3 : k + 1), stuecke = [], erg = new Map();
    // Bei höchstens k Fehlern bleibt mindestens eines der Wortstücke unversehrt; das spart fast alle Vergleiche
    const grenze = i => { const x = i * wort.length / n, u = Math.floor(x), r = x - u; return r > .5 || (r === .5 && u % 2) ? u + 1 : u; };
    for (let i = 0; i < n; i++) stuecke.push(wort.slice(grenze(i), grenze(i + 1)));
    for (const w of this.worte) {
      if (Math.abs(w.length - wort.length) <= k && !w.includes(wort) && stuecke.some(s => w.includes(s)) && !ziffern(w)) {
        const d = abstand(wort, w, k);
        if (d <= k) erg.set(w, d);
      }
    }
    if (stufe >= 2 && wort.length >= 4) {
      if (!this.klaenge) {
        this.klaenge = new Map();
        for (const w of this.worte) {
          if (w.length >= 4 && w.length <= 25 && /^\p{L}+$/u.test(w)) {
            const c = klang(w);
            if (this.klaenge.has(c)) this.klaenge.get(c).push(w); else this.klaenge.set(c, [w]);
          }
        }
      }
      const c = klang(wort);
      for (const w of c.length > 1 ? this.klaenge.get(c) || [] : []) {
        if (!erg.has(w) && !w.includes(wort) && abstand(wort, w, k + 1) <= k + 1) erg.set(w, k + 1);
      }
    }
    return [...erg.keys()].sort((a, b) => erg.get(a) - erg.get(b) || (a < b ? -1 : 1)).slice(0, 60);
  }

  /** Dokumente, in denen die Wörter direkt hintereinander stehen: Nummer -> gewichtete Häufigkeit */
  wortfolge(folge) {
    let kandidaten = null;
    for (const w of folge) {
      const liste = this.verzeichnis.get(w) || [], da = new Set();
      for (let i = 0; i < liste.length; i += 2) if (!kandidaten || kandidaten.has(liste[i])) da.add(liste[i]);
      kandidaten = da;
    }
    const erg = new Map();
    for (const nr of kandidaten) {
      let n = 0;
      this.felder(this.docs[nr]).slice(0, OHNE_SCHLAGWORTE).forEach((feld, i) => {
        const w = worte(feld);
        for (let a = 0; a + folge.length <= w.length; a++) if (folge.every((x, j) => w[a + j] === x)) n += GEWICHT[i];
      });
      if (n) erg.set(nr, n);
    }
    return erg;
  }

  einzeln(wort) {
    const liste = this.verzeichnis.get(wort) || [], erg = new Map();
    for (let i = 0; i < liste.length; i += 2) erg.set(liste[i], liste[i + 1]);
    return erg;
  }

  suchen(anfrage, { stufe = 0, person = '', absender = '', worte: schlag = [], von = '', bis = '', ordner = '', ganz = false, nurName = false, archiv = false, grenze = 400 } = {}) {
    if (nurName && !this.nurName) return this.nurNamen().suchen(anfrage, { stufe, person, absender, worte: schlag, von, bis, ordner, ganz, archiv, grenze });
    const { rest, mit, ohne } = typen(anfrage, this.arten);
    anfrage = rest;
    const abs = falten(absender);
    // Gibt es das Schlagwort so nicht, genügt der Anfang, etwa beim Tippen
    const mitWort = schlag.map(w => { const s = wortstamm(w), z = this.schlagwoerter().zu; return z.get(s) || new Set([...z].filter(([k]) => k.startsWith(falten(w))).flatMap(([, m]) => [...m])); });
    const passt = d => mitWort.every(m => m.has(d.id)) && (!person || (person === '-' ? !d.person : d.person === person)) && (!abs || (d.absender && falten(d.absender).includes(abs)))
      && (!mit.size || mit.has(typVon(d.name))) && (!ohne.size || !ohne.has(typVon(d.name)))
      && (!von || d.tag >= von) && (!bis || d.tag <= bis) && (!ordner || [d.ordner, gewohnt(d.ordner)].some(o => o === ordner || o.startsWith(ordner + '/')));
    const teile = [], marken = [], aehnlich = [], unbekannt = [], verboten = new Set();
    for (const [w, aus, fest] of zerlegen(anfrage)) {
      if (w.length > 1 || ganz || fest) {
        const f = this.wortfolge(w);
        if (aus) { for (const nr of f.keys()) verboten.add(nr); continue; }
        if (w.length === 1 && !f.size) { unbekannt.push(w[0]); continue; }
        teile.push({ genau: [f], alle: [f] });
        marken.push(new Set(w));
        continue;
      }
      const g = this.genau(w[0]);
      if (aus) { for (const x of g) for (const nr of this.einzeln(x).keys()) verboten.add(nr); continue; }
      const a = this.aehnlich(w[0], stufe);
      aehnlich.push(...a);
      if (!g.length && !a.length) { unbekannt.push(w[0]); continue; }
      const gm = g.map(x => this.einzeln(x));
      teile.push({ genau: gm, alle: [...gm, ...a.map(x => this.einzeln(x))] });
      marken.push(new Set([...g, ...a]));
    }
    const erg = { dokumente: [], bilder: [], fotos: [], zahl: { dokument: 0, bild: 0, foto: 0 }, archiv: { dokument: 0, bild: 0, foto: 0 }, aehnlich: [...new Set(aehnlich)], unbekannt, typen: [...mit, ...[...ohne].map(t => '-' + t)] };
    if (unbekannt.length) return erg;

    let nummern;
    if (teile.length) {
      const N = this.docs.length, rang = new Map(), erste = new Map();
      let gemeinsam = null;
      for (const t of teile) {
        const hier = new Set();
        for (const m of t.alle) for (const nr of m.keys()) if (!gemeinsam || gemeinsam.has(nr)) hier.add(nr);
        gemeinsam = hier;
      }
      for (const t of teile) {
        for (const m of t.alle) {              // BM25 wie in SQLite
          const idf = Math.max(1e-6, Math.log((N - m.size + .5) / (m.size + .5)));
          for (const [nr, tf] of m) if (gemeinsam.has(nr)) rang.set(nr, (rang.get(nr) || 0) + idf * tf * 2.2 / (tf + 1.2 * (.25 + .75 * this.laengen[nr] / this.schnitt)));
        }
        const da = new Set();
        for (const m of t.genau) for (const nr of m.keys()) da.add(nr);
        for (const nr of da) erste.set(nr, (erste.get(nr) || 0) + 1);
      }
      const vorn = nr => (erste.get(nr) === teile.length ? 0 : 1);
      nummern = [...gemeinsam].filter(nr => !verboten.has(nr) && passt(this.docs[nr])).sort((a, b) => vorn(a) - vorn(b) || rang.get(b) - rang.get(a) || a - b);
    } else {
      nummern = this.docs.map((_, nr) => nr).filter(nr => !verboten.has(nr) && passt(this.docs[nr])).sort((a, b) => {
        const x = this.docs[a], y = this.docs[b];
        return x.tag !== y.tag ? (x.tag < y.tag ? 1 : -1) : x.name < y.name ? -1 : x.name > y.name ? 1 : 0;
      });
    }
    const alle = new Set(marken.flatMap(m => [...m]));
    for (const nr of nummern) {
      const { text, synonyme, vorher, ...d } = this.docs[nr];
      if (archiv === 'nur' && !d.archiv) continue;
      if (d.archiv && !archiv) { erg.archiv[d.art]++; continue; }      // nur zählen, damit die App darauf hinweisen kann
      erg.zahl[d.art]++;
      const liste = erg[{ bild: 'bilder', foto: 'fotos' }[d.art] || 'dokumente'];
      if (liste.length >= grenze) continue;
      Object.assign(d, { stelle: '', seite: 0, marken: [], hatText: !!text.trim() }, alle.size && !this.nurName ? fundstelle(text, marken, alle) : {});
      if (alle.size && !this.nurName && !d.stelle && d.art === 'dokument') d.stelle = ueberSchlagwort(d.zusammenfassung, d.schlagworte, synonyme, falten(d.name + ' ' + d.ordner), alle);
      liste.push(d);
    }
    return erg;
  }

  /** Welche Dokumente welches Schlagwort der KI haben, dazu die häufigste Schreibweise. */
  schlagwoerter() {
    if (this.schlag) return this.schlag;
    const zu = new Map(), formen = new Map();
    for (const d of this.docs) for (const w of d.schlagworte.split(', ')) {
      const s = w && wortstamm(w);
      if (!s) continue;
      if (!zu.has(s)) { zu.set(s, new Set()); formen.set(s, new Map()); }
      zu.get(s).add(d.id);
      formen.get(s).set(w, (formen.get(s).get(w) || 0) + 1);
    }
    const namen = [...zu.keys()].sort((a, b) => zu.get(b).size - zu.get(a).size || (a < b ? -1 : 1)).map(s => [...formen.get(s)].reduce((a, b) => (b[1] > a[1] || (b[1] === a[1] && b[0].length < a[0].length) ? b : a))[0]);
    return (this.schlag = { zu, namen });
  }

  uebersicht() {
    const zaehle = f => { const m = new Map(); for (const d of this.docs) { const k = f(d); if (k) m.set(k, (m.get(k) || 0) + 1); } return m; };
    const sortiert = m => [...m.keys()].sort((a, b) => a.localeCompare(b, 'de'));
    return { anzahl: this.docs.length, personen: sortiert(zaehle(d => d.person)), absender: sortiert(zaehle(d => d.absender)), ordner: this.ordnerliste(), worte: this.schlagwoerter().namen };
  }

  // ---- Für die Startseite, die Ordner und die Ansicht nach Datum

  static jahrVon(d) { const j = d.datum.slice(0, 4); return j >= '1900' && j <= '2100' ? j : ''; }
  static leicht({ text, synonyme, vorher, ...d }) { return { ...d, stelle: '', seite: 0, marken: [], hatText: !!text.trim() }; }

  /** Alles nach Datum absteigend, gleiche Tage nach Namen. */
  geordnet() {
    return this.reihe ??= this.docs.slice().sort((a, b) => (a.tag !== b.tag ? (a.tag < b.tag ? 1 : -1) : a.name.localeCompare(b.name, 'de')));
  }

  /** Kacheln mit Anzahl und die neuesten Dokumente. Ohne eigene Auswahl schlägt der Index die größten Ordner vor. */
  start(gewaehlt, heute) {
    const zahl = new Map(), nah = new Map();
    for (const d of this.docs) if (d.archiv && d.ordner) { const t = d.ordner.split('/'); t.forEach((_, i) => { const p = t.slice(0, i + 1).join('/'); zahl.set(p, (zahl.get(p) || 0) + 1); }); }
    for (const d of this.aktive) {
      if (!d.ordner) continue;
      const t = d.ordner.split('/');
      t.forEach((_, i) => { const p = t.slice(0, i + 1).join('/'); zahl.set(p, (zahl.get(p) || 0) + 1); });
      // Jahresordner sagen allein nichts aus, dafür steht dann der Ordner darüber
      const p = t.length > 1 && !/^\d+$/.test(t[1]) ? t[0] + '/' + t[1] : t[0];
      if (d.art === 'dokument') nah.set(p, (nah.get(p) || 0) + 1);
    }
    const ordner = gewaehlt || [...nah].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de')).slice(0, 4).map(([p]) => p);
    const doks = this.geordnet().filter(d => d.art === 'dokument' && !d.archiv);
    // Ein Datum in der Zukunft ist fast immer ein Lesefehler und soll nicht oben stehen bleiben
    return { ordner: ordner.filter(p => zahl.has(p)).map(p => ({ pfad: p, zahl: zahl.get(p) })), neueste: [...doks.filter(d => d.tag <= heute), ...doks.filter(d => d.tag > heute)].slice(0, 30).map(Index.leicht) };
  }

  /** Inhalt eines Ordners: Unterordner mit Anzahl und die Dateien, die direkt darin liegen. */
  /** alle: auch die Dokumente sämtlicher Unterordner. */
  imOrdner(pfad, alle = false) {
    const davor = pfad ? pfad + '/' : '', unter = new Map(), docs = [];
    const drin = imArchiv(pfad), archiv = new Map();      // das Archiv steht für sich, unter „Alle Ordner“ ganz unten
    let zahl = 0;
    for (const d of this.geordnet()) {
      if (d.archiv && !drin) { if (!pfad) { const o = d.ordner.split('/')[0]; archiv.set(o, (archiv.get(o) || 0) + 1); } continue; }
      if (d.ordner === pfad) { docs.push(Index.leicht(d)); zahl++; continue; }
      if (!d.ordner.startsWith(davor)) continue;
      zahl++;
      if (alle) docs.push(Index.leicht(d));
      const [name, kind] = d.ordner.slice(davor.length).split('/');
      const u = unter.get(name) || { pfad: davor + name, zahl: 0, kinder: new Set() };
      u.zahl++;
      if (kind) u.kinder.add(kind);
      unter.set(name, u);
    }
    const nach = (a, b) => a.localeCompare(b, 'de', { numeric: true }), zahlen = [...unter.keys()].every(n => /^\d+$/.test(n));
    return { zahl, docs, archiv: [...archiv].map(([p, n]) => ({ pfad: p, zahl: n })), unter: [...unter.values()].sort((a, b) => nach(a.pfad, b.pfad) * (zahlen ? -1 : 1)).map(u => ({ ...u, kinder: [...u.kinder].sort((a, b) => nach(a, b) * (/^\d+$/.test(a) && /^\d+$/.test(b) ? -1 : 1)) })) };
  }

  /** [[Jahr, Anzahl], …] absteigend, Dokumente ohne Datum unter '' am Ende. */
  jahre() {
    const m = new Map();
    for (const d of this.aktive) if (d.art === 'dokument') { const j = Index.jahrVon(d); m.set(j, (m.get(j) || 0) + 1); }
    return [...m].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }

  imJahr(jahr) { return this.geordnet().filter(d => d.art === 'dokument' && !d.archiv && Index.jahrVon(d) === jahr).map(Index.leicht); }

  /** Alle Ordner samt Unterordnern, jede Ebene nach Namen sortiert. */
  ordnerliste() {
    const alle = new Set();
    for (const d of this.docs) if (gewohnt(d.ordner)) { const t = gewohnt(d.ordner).split('/'); t.forEach((_, i) => alle.add(t.slice(0, i + 1).join('/'))); }
    return [...alle].sort((a, b) => a.localeCompare(b, 'de'));
  }
}

/** Erklärt einen Treffer, dessen Suchwort weder im Text noch im Namen steht. */
export function ueberSchlagwort(zusammenfassung, schlagworte, synonyme, name, alle) {
  if (worte(name).some(w => alle.has(w))) return '';
  const treffer = [...new Set(`${schlagworte}, ${synonyme}`.split(', ').filter(w => worte(falten(w)).some(x => alle.has(x))))];
  if (treffer.length) return 'Gefunden über Schlagwort: ' + treffer.slice(0, 4).join(', ');
  return worte(falten(zusammenfassung)).some(w => alle.has(w)) ? 'Gefunden in der Zusammenfassung' : '';
}

/** Ausschnitt an der Stelle, an der möglichst viele Begriffe zusammenstehen, dazu Seite (ab 0) und gefundene Wörter. */
export function fundstelle(text, marken, alle) {
  const funde = [], anfang = text.slice(0, 150000), gemerkt = new Map();
  for (const m of anfang.matchAll(WORT)) {
    let w = gemerkt.get(m[0]);
    if (w === undefined) gemerkt.set(m[0], w = falten(m[0]));
    if (alle.has(w)) {
      funde.push({ a: m.index, b: m.index + m[0].length, wort: m[0], welche: marken.flatMap((s, i) => (s.has(w) ? [i] : [])) });
      if (funde.length >= 300) break;
    }
  }
  if (!funde.length) return {};
  let beste = funde[0], punkte = 0;
  funde.forEach((f, i) => {
    const n = new Set(funde.slice(i, i + 12).filter(g => g.a - f.a < 160).flatMap(g => g.welche)).size;
    if (n > punkte) { beste = f; punkte = n; }
  });
  let a = Math.max(0, beste.a - 45);
  if (a) { const l = text.indexOf(' ', a); a = l >= 0 && l < beste.a ? l + 1 : a; }
  const ausschnitt = text.slice(a, beste.a + 170).split(/\s+/).filter(Boolean).join(' ');
  return { stelle: (a ? '… ' : '') + ausschnitt + ' …', seite: (text.slice(0, beste.a).match(/\f/g) || []).length, marken: [...new Set(funde.map(f => f.wort))].slice(0, 12) };
}
