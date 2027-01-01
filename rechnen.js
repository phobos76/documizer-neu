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

/** Alle Monate vom ersten bis zum letzten bekannten */
export function alleMonate(liste) {
  const j = jahre(liste), a = Math.min(...liste.map(s => s.von)), b = Math.max(...liste.map(s => s.bis));
  return j.flatMap(x => monate(liste, x.jahr)).filter(m => erster(m.jahr, m.monat + 1) > a && erster(m.jahr, m.monat) < b);
}

/** Erwarteter Verbrauch nach dem letzten Stand, in ganzen Monaten und mindestens ein Jahr weit: Mittel derselben Monate aus den letzten drei Jahren.
    Kennt ein Monat noch kein Vorjahr, gilt der Durchschnitt des letzten Jahres, dann ist die Prognose grob. In den Monaten aus pause gilt dann 0. null, wenn zu wenig bekannt ist. */
export function prognose(liste, monateWeit = 12, pause = []) {
  if (!liste.length) return null;
  const ende = Math.max(...liste.map(s => s.bis)), jahr = zeitraum(liste, ende - 365, ende);
  if (jahr.tage < 28) return null;
  const d = new Date(ende * 864e5), j = d.getUTCFullYear(), m = d.getUTCMonth(), erg = [];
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
    else if (!tage) { grob = true; menge = jahr.menge; tage = jahr.tage; }
    erg.push({ von, bis, menge: menge / tage * (bis - von) });
  }
  return { liste: erg, grob };
}

/** Im Winter wird nicht gegossen: November bis März, bei Wasserzählern hinter einem anderen */
export const pause = z => z.art === 'wasser' && z.haupt_id ? [10, 11, 0, 1, 2] : [];

/** Den Teil zwischen zwei Tagen herausschneiden */
export const ausschnitt = (liste, von, bis) => liste.map(s => { const a = Math.max(s.von, von), b = Math.min(s.bis, bis); return b > a ? { ...s, von: a, bis: b, menge: s.menge * (b - a) / (s.bis - s.von) } : null; }).filter(Boolean);
