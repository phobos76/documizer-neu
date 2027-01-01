// Verbrauch aus Zählerständen berechnen. Ohne Oberfläche, damit PC und iPhone dieselbe Rechnung benutzen.
// Ein Stand gilt zu Beginn seines Tages. Der Verbrauch zwischen zwei Ständen verteilt sich gleichmäßig auf die Tage dazwischen.

export const tagNr = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
export const alsDatum = n => new Date(n * 864e5).toISOString().slice(0, 10);

/** Abschnitte zwischen aufeinanderfolgenden Ständen desselben Geräts: [{ von, bis, menge }], Tage als Nummern, bis ausschließlich */
export function abschnitte(werk) {
  const reihen = new Map(), erg = [];
  for (const s of werk.staende) (reihen.get(s.geraet_id) ?? reihen.set(s.geraet_id, []).get(s.geraet_id)).push(s);
  for (const r of reihen.values()) {
    r.sort((a, b) => a.datum < b.datum ? -1 : 1);
    for (let i = 1; i < r.length; i++) erg.push({ von: tagNr(r[i - 1].datum), bis: tagNr(r[i].datum), menge: r[i].wert - r[i - 1].wert + (r[i].ueberlauf ? 10 ** werk.vorkomma : 0) });
  }
  return erg.sort((a, b) => a.von - b.von);
}

/** Stände als Linien: [[{ tag, wert, datum }]]. Nach einem Wechsel oder Überlauf beginnt eine neue. */
export function standreihen(werk) {
  const erg = [];
  let vor;
  for (const s of [...werk.staende].sort((a, b) => a.datum < b.datum ? -1 : a.datum > b.datum ? 1 : a.geraet_id - b.geraet_id)) {
    if (!vor || vor.geraet_id !== s.geraet_id || s.ueberlauf) erg.push([]);
    erg.at(-1).push({ tag: tagNr(s.datum), wert: s.wert, datum: s.datum });
    vor = s;
  }
  return erg;
}

/** Gas in kWh: an jedem Wechsel des Faktors teilen. Vor dem ersten bekannten Faktor gilt dieser. */
export function inKwh(liste, faktoren) {
  const f = [...faktoren].sort((a, b) => a.ab < b.ab ? -1 : 1).map(x => ({ ab: tagNr(x.ab), wert: x.brennwert * x.zustandszahl }));
  if (!f.length) return [];
  f[0].ab = -Infinity;
  return liste.flatMap(s => f.map((x, i) => {
    const von = Math.max(s.von, x.ab), bis = Math.min(s.bis, f[i + 1]?.ab ?? Infinity);
    return bis > von ? { von, bis, menge: s.menge * (bis - von) / (s.bis - s.von) * x.wert } : null;
  }).filter(Boolean));
}

/** Verbrauch im Zeitraum: { menge, tage (davon bekannt), ganz (Tage im Zeitraum), genau (an beiden Grenzen wurde abgelesen) } */
export function zeitraum(liste, von, bis) {
  let menge = 0, tage = 0, anfang = false, ende = false;
  for (const s of liste) {
    const a = Math.max(s.von, von), b = Math.min(s.bis, bis);
    if (b <= a) continue;
    menge += s.menge * (b - a) / (s.bis - s.von);
    tage += b - a;
    anfang ||= s.von === von;
    ende ||= s.bis === bis;
  }
  return { menge, tage, ganz: bis - von, genau: anfang && ende && tage === bis - von };
}

export const erster = (jahr, monat) => Date.UTC(jahr, monat, 1) / 864e5;
export const monate = (liste, jahr) => Array.from({ length: 12 }, (_, m) => ({ jahr, monat: m, ...zeitraum(liste, erster(jahr, m), erster(jahr, m + 1)) }));

/** Jahre, für die es Verbrauch gibt, aufsteigend */
export function jahre(liste) {
  if (!liste.length) return [];
  const a = new Date(Math.min(...liste.map(s => s.von)) * 864e5).getUTCFullYear(), b = new Date((Math.max(...liste.map(s => s.bis)) - 1) * 864e5).getUTCFullYear();
  return Array.from({ length: b - a + 1 }, (_, i) => ({ jahr: a + i, ...zeitraum(liste, erster(a + i, 0), erster(a + i + 1, 0)) }));
}

/** Die letzten n Monate bis zu dem, in dem das Datum liegt */
export function letzteMonate(liste, datum, n = 12) {
  const j = +datum.slice(0, 4), m = +datum.slice(5, 7) - 1;
  return Array.from({ length: n }, (_, i) => { const k = new Date(Date.UTC(j, m - n + 1 + i, 1)), y = k.getUTCFullYear(), x = k.getUTCMonth(); return { jahr: y, monat: x, ...zeitraum(liste, erster(y, x), erster(y, x + 1)) }; });
}

/** Mehrere Zählwerke zusammen. Nur Zeiten, die alle kennen, damit nichts zu niedrig erscheint. */
export function summe(listen) {
  if (listen.length < 2) return listen[0] ?? [];
  const grenzen = [...new Set(listen.flat().flatMap(s => [s.von, s.bis]))].sort((a, b) => a - b), erg = [];
  for (let i = 1; i < grenzen.length; i++) {
    const teile = listen.map(l => zeitraum(l, grenzen[i - 1], grenzen[i]));
    if (teile.every(t => t.tage === t.ganz)) erg.push({ von: grenzen[i - 1], bis: grenzen[i], menge: teile.reduce((s, t) => s + t.menge, 0) });
  }
  return erg;
}

const vorJahr = d => alsDatum(tagNr(`${d.slice(0, 4) - 1}${d.slice(4)}`));
/** Kurze Abschnitte von hinten her zu mindestens einer Woche zusammenfassen. Sonst vergliche man beim täglichen Ablesen nur einzelne Tage. */
function wochenweise(liste) {
  const erg = [];
  for (const s of [...liste].reverse()) {
    const n = erg[0];
    if (n && s.bis === n.von && n.bis - n.von < 7) Object.assign(n, { von: s.von, menge: n.menge + s.menge }); else erg.unshift({ ...s });
  }
  return erg;
}
/** Tagesverbrauch seit der letzten Ablesung, die mindestens eine Woche zurückliegt, im Abschnitt davor und in denselben Tagen des Vorjahrs. Das Vorjahr nur, wenn dort oft genug abgelesen wurde. */
export function zuletzt(liste) {
  const rate = s => s && s.menge / (s.bis - s.von), l = wochenweise(liste), a = l.at(-1), b = l.at(-2);
  const von = a && alsDatum(a.von), bis = a && alsDatum(a.bis), erg = { proTag: rate(a), davor: rate(b), von, bis, davorVon: b && alsDatum(b.von), davorBis: b && alsDatum(b.bis) };
  if (!a) return erg;
  const jv = tagNr(vorJahr(von)), jb = tagNr(vorJahr(bis)), v = zeitraum(liste, jv, jb);
  if (jb > jv && v.tage === v.ganz && liste.every(s => s.bis <= jv || s.von >= jb || s.bis - s.von <= 70)) Object.assign(erg, { vorjahr: v.menge / v.tage, vorjahrVon: alsDatum(jv), vorjahrBis: alsDatum(jb) });
  return erg;
}

/** Durchschnitt pro Tag über die letzten 7, 30 oder 365 Tage vor dem letzten Stand. tage = 0: alles, was bekannt ist. Dazu dieselben Tage im Vorjahr, sonst der gleich lange Zeitraum davor.
    kurz: Es gibt noch nicht genug Werte für den ganzen Zeitraum. grob: Ein Teil stammt aus einem langen Abschnitt ohne Ablesung, dann wird nicht verglichen. */
export function durchschnitt(liste, tage = 30) {
  if (!liste.length) return {};
  const anfang = Math.min(...liste.map(s => s.von)), ende = Math.max(...liste.map(s => s.bis)), zurueck = n => tage === 365 ? tagNr(vorJahr(alsDatum(n))) : n - tage;
  const von = tage ? Math.max(anfang, zurueck(ende)) : anfang, t = zeitraum(liste, von, ende), grob = (a, b) => liste.some(s => s.bis > a && s.von < b && s.bis - s.von > 70 && (s.von < a || s.bis > b));
  const erg = { proTag: t.menge / t.tage, von: alsDatum(von), bis: alsDatum(ende), tage: ende - von, wunsch: tage, kurz: tage > 0 && von > zurueck(ende), grob: tage > 0 && grob(von, ende) };
  const gegen = (art, a, b) => { const v = zeitraum(liste, a, b); if (b <= a || v.tage < v.ganz || grob(a, b) || !(v.menge > 0)) return false; erg.gegen = { art, proTag: v.menge / v.tage, von: alsDatum(a), bis: alsDatum(b) }; return true; };
  if (tage && !erg.grob && !gegen('vorjahr', tagNr(vorJahr(erg.von)), tagNr(vorJahr(erg.bis))) && !erg.kurz) gegen('davor', zurueck(von), von);
  return erg;
}
/** Verbrauch von gestern, wenn gestern und heute abgelesen wurde */
export const gestern = (liste, heute) => liste.find(s => s.bis === tagNr(heute) && s.von === s.bis - 1)?.menge;

/** Zeit von bis bis in Stücke teilen: [{ von, bis, an }]. an ist undefined vor der ersten eingetragenen Heizzeit. */
export function heizteile(heizzeiten, von, bis) {
  const h = heizzeiten.map(x => ({ von: tagNr(x.ab), bis: x.bis ? tagNr(x.bis) : Infinity })).sort((a, b) => a.von - b.von), erg = [], rein = (a, b, an) => { const x = Math.max(a, von), y = Math.min(b, bis); if (y > x) erg.push({ von: x, bis: y, an }); };
  rein(-Infinity, h[0]?.von ?? Infinity, undefined);
  h.forEach((x, i) => { rein(x.von, x.bis, true); rein(x.bis, h[i + 1]?.von ?? Infinity, false); });
  return erg;
}
export const heiztage = (heizzeiten, von, bis) => heizteile(heizzeiten, von, bis).reduce((s, x) => s + (x.an ? x.bis - x.von : 0), 0);
/** Verbrauch pro Tag bei ein- und ausgeschalteter Heizung: { an, aus }, null ohne genug Ablesungen. Zählt nur Abschnitte, die ganz auf eine Seite fallen. */
export function heizraten(liste, heizzeiten) {
  const s = { true: [0, 0], false: [0, 0] };
  for (const x of liste) { const t = heizteile(heizzeiten, x.von, x.bis); if (t.length === 1 && t[0].an !== undefined) { s[t[0].an][0] += x.menge; s[t[0].an][1] += x.bis - x.von; } }
  const rate = ([m, n]) => n >= 14 ? m / n : null;
  return { an: rate(s.true), aus: rate(s.false) };
}

/** Gas in einem Zeitraum auf Warmwasser und Heizung verteilen, geschätzt: Was bei ausgeschalteter Heizung pro Tag anfällt, gilt auch im Winter für Warmwasser. null ohne Ablesungen außerhalb der Heizzeit. */
export function aufteilung(liste, heizzeiten, von, bis) {
  const { aus } = heizraten(liste, heizzeiten), t = zeitraum(liste, von, bis);
  if (aus === null || !t.tage) return null;
  const warmwasser = Math.min(t.menge, Math.max(0, aus) * t.tage);
  return { warmwasser, heizung: t.menge - warmwasser, tage: t.tage };
}

/** Gradtage zwischen zwei Tagen: An jedem Tag unter 15 Grad im Mittel zählt, was bis 20 Grad fehlt. null, wenn Temperaturen fehlen.
    heizzeiten grenzen ein, wann geheizt wurde. Vor der ersten ist es unbekannt, dort entscheidet nur die Temperatur.
    t ist { ab, werte }. Für die letzten Tage liefert der Wetterdienst noch nichts, dann gilt bis zu einer Woche lang der letzte bekannte Wert. */
const summen = new WeakMap();
export function gradtage(t, von, bis, heizzeiten = []) {
  if (heizzeiten.length) { const teile = heizteile(heizzeiten, von, bis).filter(x => x.an !== false).map(x => gradtage(t, x.von, x.bis)); return gradtage(t, von, bis) === null || teile.includes(null) ? null : teile.reduce((s, x) => s + x, 0); }
  if (!t?.werte?.length || von < tagNr(t.ab)) return null;
  if (!summen.has(t)) { const s = [0]; let w = null, leer = 0; t.werte.forEach((x, i) => { if (x === null) leer++; else { w = x; leer = 0; } s.push(w === null || leer > 7 ? NaN : s[i] + (w < 15 ? 20 - w : 0)); }); summen.set(t, { s, letzter: w === null ? NaN : w < 15 ? 20 - w : 0 }); }
  const { s, letzter } = summen.get(t), bei = n => { const i = n - tagNr(t.ab), voll = Math.min(i, s.length - 1); return i - voll > 7 ? NaN : s[voll] + (i - voll) * letzter; }, g = bei(bis) - bei(von);
  return Number.isNaN(g) ? null : g;
}
/** Verbrauch in Zeitraum a gegen b bei gleichem Wetter, Tage als Nummern [von, bis), bis ausschließlich. null, wenn es nichts zu sagen gibt. */
export const beiGleichemWetter = (...w) => { const x = wetterlage(...w); return x.grund ? null : x; };
/** Wie beiGleichemWetter, aber mit { grund, seite } statt null. grund: temperatur, ablesung, abstand, kurz, warm oder nichts. seite: 0 für a, 1 für b.
    Es zählen nur die Tage mit Ablesungen und Temperaturen, tage und ganz sagen, wie viele das sind.
    Was auch ohne Heizen anfällt, zum Beispiel für Warmwasser, kommt aus der Zeit mit ausgeschalteter Heizung. Ohne Heizzeiten wird es aus den bisherigen Ablesungen geschätzt. Der Rest folgt den Gradtagen. */
export function wetterlage(liste, t, a, b, heizzeiten = []) {
  if (!t?.werte?.length) return { grund: 'temperatur', seite: 0 };
  const grad = (von, bis) => gradtage(t, von, bis, heizzeiten), ab = tagNr(t.ab), ende = ab + t.werte.length + 7;
  const punkte = wochenweise(liste).filter(s => s.bis - s.von >= 7 && s.bis - s.von <= 70).map(s => ({ n: s.bis - s.von, x: grad(s.von, s.bis), y: s.menge })).filter(p => p.x !== null).map(p => ({ n: p.n, x: p.x / p.n, y: p.y / p.n }));
  let sockel = 0;                                // Verbrauch ohne Heizen, ausgedrückt in Gradtagen pro Tag
  if (punkte.length >= 6 && Math.max(...punkte.map(p => p.x)) - Math.min(...punkte.map(p => p.x)) >= 5) {
    const n = punkte.reduce((s, p) => s + p.n, 0), mx = punkte.reduce((s, p) => s + p.n * p.x, 0) / n, my = punkte.reduce((s, p) => s + p.n * p.y, 0) / n, k = punkte.reduce((s, p) => s + p.n * (p.x - mx) * (p.y - my), 0) / punkte.reduce((s, p) => s + p.n * (p.x - mx) ** 2, 0);
    if (k > 0) sockel = Math.max(0, my / k - mx);
  }
  const { aus } = heizraten(liste, heizzeiten);
  if (aus !== null) { const n = punkte.reduce((s, p) => s + p.n * p.x, 0), k = n && punkte.reduce((s, p) => s + p.n * (p.y - aus), 0) / n; if (k > 0) sockel = Math.max(0, aus) / k; }
  const gewicht = (von, bis) => { const x = grad(von, bis); return x === null ? null : x + sockel * (bis - von); };
  const seiten = [a, b].map(([von, bis]) => {
    const r = { menge: 0, tage: 0, grad: 0, heiz: 0, gruende: new Set() };
    for (const s of liste) {
      if (Math.min(s.bis, bis) <= Math.max(s.von, von)) continue;
      if (s.bis - s.von > 70 && (s.von < von || s.bis > bis)) { r.gruende.add('abstand'); continue; }      // wie viel davon in den Zeitraum fällt, wäre geraten
      const x = Math.max(s.von, von, ab), y = Math.min(s.bis, bis, ende), g = y > x ? grad(x, y) : null;
      if (g === null) { r.gruende.add('temperatur'); continue; }
      const voll = x === s.von && y === s.bis, ganz = voll ? null : gewicht(s.von, s.bis);
      r.menge += s.menge * (voll ? 1 : ganz > 0 ? gewicht(x, y) / ganz : (y - x) / (s.bis - s.von));
      r.tage += y - x; r.grad += g; r.heiz += heiztage(heizzeiten, x, y);
    }
    r.grund = !r.tage ? [...r.gruende][0] ?? 'ablesung' : r.tage < Math.min(14, bis - von) ? [...r.gruende][0] ?? 'kurz' : r.grad / r.tage < 1 ? 'warm' : '';
    return r;
  });
  const seite = seiten.findIndex(r => r.grund);
  if (seite >= 0) return { grund: seiten[seite].grund, seite };
  const last = seiten.map(r => r.grad + sockel * r.tage);
  if (!(seiten[1].menge > 0)) return { grund: 'nichts', seite: 1 };
  return { prozent: (seiten[0].menge / last[0] / (seiten[1].menge / last[1]) - 1) * 100, gradtage: seiten.map(r => r.grad), proTag: seiten.map(r => r.grad / r.tage), sockel, tage: seiten.map(r => r.tage), ganz: [a, b].map(([von, bis]) => bis - von),
    heiztage: heizzeiten.length && [a, b].every(([von]) => von >= Math.min(...heizzeiten.map(h => tagNr(h.ab)))) ? seiten.map(r => r.heiz) : null };
}

/** Vorbelegung für den Vergleich zweier Zeiträume: [[von, bis], [von, bis]], beide Tage zählen mit. ende ist der letzte Stand.
    jahr: dieses Jahr, soweit bekannt, letztes: das ganze Jahr davor, zwoelf: 12 Monate bis zum letzten Stand. Dagegen steht jeweils dieselbe Zeit ein Jahr früher. */
export const jahrFrueher = ([von, bis]) => [vorJahr(von), bis.endsWith('-02-29') ? `${bis.slice(0, 4) - 1}-02-28` : vorJahr(bis)];
export function zeitvorlage(art, ende, heute) {
  const j = +heute.slice(0, 4), letzter = alsDatum(tagNr(ende) - 1);
  const a = art === 'jahr' ? [`${j}-01-01`, letzter >= `${j}-01-01` ? letzter : heute] : art === 'letztes' ? [`${j - 1}-01-01`, `${j - 1}-12-31`] : [vorJahr(ende), letzter];
  return [a, jahrFrueher(a)];
}
/** Zwei Zeiträume gegenüberstellen: je { menge, tage, ganz, proTag } und der Unterschied in Prozent pro Tag, weil die Zeiträume verschieden lang sein dürfen */
export function gegenueber(liste, a, b) {
  const [x, y] = [a, b].map(([von, bis]) => { const t = zeitraum(liste, tagNr(von), tagNr(bis) + 1); return { ...t, proTag: t.tage ? t.menge / t.tage : undefined }; });
  return { a: x, b: y, gleichLang: x.tage === y.tage || (x.tage === x.ganz && y.tage === y.ganz && Math.abs(x.ganz - y.ganz) <= 1), prozent: x.tage && y.proTag > 0 ? (x.proTag / y.proTag - 1) * 100 : undefined };
}

/** Alle Monate vom ersten bis zum letzten bekannten */
export function alleMonate(liste) {
  const j = jahre(liste), a = Math.min(...liste.map(s => s.von)), b = Math.max(...liste.map(s => s.bis));
  return j.flatMap(x => monate(liste, x.jahr)).filter(m => erster(m.jahr, m.monat + 1) > a && erster(m.jahr, m.monat) < b);
}

/** Erwarteter Verbrauch nach dem letzten Stand, in ganzen Monaten und mindestens ein Jahr weit: Mittel derselben Monate aus den letzten drei Jahren.
    Kennt ein Monat noch kein Vorjahr, gilt der Durchschnitt des letzten Jahres, dann ist die Prognose grob. Mit Heizzeiten zählt dann stattdessen, ob in diesem Monat zuletzt geheizt wurde. In den Monaten aus pause gilt dann 0. null, wenn zu wenig bekannt ist. */
export function prognose(liste, monateWeit = 12, pause = [], heizzeiten = []) {
  if (!liste.length) return null;
  const ende = Math.max(...liste.map(s => s.bis)), jahr = zeitraum(liste, ende - 365, ende);
  if (jahr.tage < 28) return null;
  const d = new Date(ende * 864e5), j = d.getUTCFullYear(), m = d.getUTCMonth(), erg = [];
  const raten = heizraten(liste, heizzeiten), geheizt = (von, bis) => { for (let y = 1; y <= 3; y++) { const a = von - Math.round(y * 365.25), teile = heizteile(heizzeiten, a, a + bis - von); if (a + bis - von <= ende && teile.every(x => x.an !== undefined)) return heiztage(heizzeiten, a, a + bis - von); } return null; };
  let grob = false;
  for (let i = 0; i < monateWeit + (d.getUTCDate() > 1); i++) {
    const von = Math.max(ende, erster(j, m + i)), bis = erster(j, m + i + 1);
    let menge = 0, tage = 0;
    for (let y = 1; y <= 4; y++) {
      const a = erster(j - y, m + i), b = erster(j - y, m + i + 1);
      if (a < ende - 3 * 366) break;
      const t = zeitraum(liste, a, Math.min(b, ende));
      if (t.tage >= 20) { menge += t.menge; tage += t.tage; }
    }
    if (!tage && pause.includes(((m + i) % 12))) tage = 1;
    else if (!tage) { grob = true; menge = jahr.menge; tage = jahr.tage; const h = raten.an !== null && raten.aus !== null ? geheizt(von, bis) : null; if (h !== null) { tage = bis - von; menge = h * raten.an + (tage - h) * raten.aus; } }
    erg.push({ von, bis, menge: menge / tage * (bis - von) });
  }
  return { liste: erg, grob };
}

/** Im Winter wird nicht gegossen: November bis März, bei Wasserzählern hinter einem anderen */
export const pause = z => z.art === 'wasser' && z.haupt_id ? [10, 11, 0, 1, 2] : [];

/** Den Teil zwischen zwei Tagen herausschneiden */
export const ausschnitt = (liste, von, bis) => liste.map(s => { const a = Math.max(s.von, von), b = Math.min(s.bis, bis); return b > a ? { ...s, von: a, bis: b, menge: s.menge * (b - a) / (s.bis - s.von) } : null; }).filter(Boolean);

/** Salz in der Enthärtungsanlage. Jedes Nachfüllen ersetzt, was seit dem vorigen verbraucht wurde. wasser: Liste des enthärteten Wassers.
    { jahre: [{ jahr, kg, preis, ohne }], proM3, zuletzt (kg je m³ im letzten Abschnitt), naechstes (Datum), genau (nach Wasser geschätzt, sonst nur nach den Abständen) } */
export function salzlage(salz, wasser) {
  const l = [...salz].sort((a, b) => a.datum < b.datum ? -1 : 1), nach = {};
  for (const x of l) { const j = nach[x.datum.slice(0, 4)] ??= { jahr: +x.datum.slice(0, 4), kg: 0, preis: null, ohne: 0 }; j.kg += x.kg; if (x.preis === null) j.ohne++; else j.preis = (j.preis ?? 0) + x.preis; }
  const tage = [], erg = { jahre: Object.values(nach).reverse(), proM3: null, zuletzt: null, naechstes: null, genau: false };
  for (const x of l) tage.at(-1)?.n === tagNr(x.datum) ? tage.at(-1).kg += x.kg : tage.push({ n: tagNr(x.datum), kg: x.kg });
  if (tage.length < 2) return erg;
  const rate = (von, bis, kg) => { const w = zeitraum(wasser, von, bis); return w.tage >= (bis - von) * .9 && w.menge > 0 ? kg / (w.menge / w.tage * (bis - von)) : null; };
  const erster = tage[0].n, letzter = tage.at(-1), kg = tage.slice(1).reduce((s, x) => s + x.kg, 0);
  erg.proM3 = rate(erster, letzter.n, kg);
  if (tage.length > 2) erg.zuletzt = rate(tage.at(-2).n, letzter.n, letzter.kg);
  const bis = Math.max(-Infinity, ...wasser.map(s => s.bis)), jahr = zeitraum(wasser, bis - 365, bis);
  erg.genau = erg.proM3 !== null && jahr.menge > 0;
  const proTag = erg.genau ? erg.proM3 * jahr.menge / jahr.tage : kg / (letzter.n - erster);
  erg.naechstes = alsDatum(letzter.n + Math.min(3650, Math.max(1, Math.floor(letzter.kg / proTag))));
  return erg;
}
