// Lesbare Bezeichnungen aus Dateinamen und Ordnern. Eigene Datei, damit sie sich ohne Oberfläche prüfen lässt.
const glatt = t => t.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** „M20260203 Beispiel-Versicherung Haftpflicht Rechnung.pdf“ -> „Haftpflicht Rechnung“. Namen nach anderem Muster bleiben ganz. */
export function titel(name, absender = '') {
  const stamm = name.replace(/(?<=[^.])\.[^.\s]{1,5}$/, '').trim();
  const m = /^(?:[A-Z]{0,8}(?:0{8}|(?:19|20)\d{6})|[A-Z])[ _]+(\S.*)$/.exec(stamm);
  if (!m) return stamm || name;
  let rest = m[1].replace(/^\[[^\]]*\]\s*/, '').trim();
  const a = glatt(absender);
  if (a) {                                   // Der Absender steht im Namen mit Bindestrichen statt Leerzeichen
    const w = rest.split(/\s+/);
    for (let i = 1; i < w.length; i++) if (glatt(w.slice(0, i).join(' ')) === a) { rest = w.slice(i).join(' '); break; }
  }
  return rest.replaceAll('_', ' ').trim() || m[1];
}

/** Letzte Ebene eines Ordners, ohne den Unterstrich vor eigenen Ordnern wie „_Lena“. */
export const ordnername = pfad => pfad.split('/').at(-1).replace(/^_+(?=.)/, '');
export const oberordner = pfad => pfad.split('/').slice(0, -1).map(o => o.replace(/^_+(?=.)/, '')).join(' › ');

const ZEICHEN = [['schild', /versicher|police/], ['bank', /bank|konto|konten|finanz|depot|kredit|darlehen/], ['auto', /auto|fahrzeug|kfz|motorrad|fahrrad/], ['hut', /schul|zeugnis|kita|kinderg|studium|uni|ausbildung/],
  ['herz', /gesund|arzt|aerzt|ärzt|medizin|kranken|zahn/], ['haus', /wohn|haus|miet|immobil|strom|energie|garten/], ['koffer', /arbeit|gehalt|beruf|job|bewerb|rente/], ['prozent', /steuer|finanzamt/], ['flug', /reise|urlaub/], ['zettel', /rechnung|vertrag|vertr|garantie/]];
export const ordnerzeichen = pfad => { const n = ordnername(pfad).toLowerCase(); return ZEICHEN.find(([, m]) => m.test(n))?.[0] || 'ordner'; };
