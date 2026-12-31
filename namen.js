// Lesbare Bezeichnungen aus Dateinamen und Ordnern. Eigene Datei, damit sie sich ohne Oberfläche prüfen lässt.
const glatt = t => t.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

let schreibweisen = {};                     // Korrespondent -> weitere Namen, unter denen er im Dateinamen stehen kann
export const schreibweisenSetzen = s => { schreibweisen = s || {}; };

/** Den Korrespondenten am Anfang weglassen, die längste Form zuerst. Im Namen stehen Bindestriche statt Leerzeichen. */
function ohneAbsender(rest, absender) {
  const formen = new Set([absender, ...(schreibweisen[absender] || [])].map(glatt).filter(Boolean)), w = rest.split(/\s+/);
  for (let i = w.length - 1; i > 0; i--) if (formen.has(glatt(w.slice(0, i).join(' ')))) return w.slice(i).join(' ');
  return rest;
}

/** „M20260203 Beispiel-Versicherung Haftpflicht Rechnung.pdf“ -> „Haftpflicht Rechnung“. Wie titel() in suche_index.py. */
export function titel(name, absender = '') {
  const stamm = name.replace(/(?<=[^.])\.[^.\s]{1,5}$/, '').trim();
  const m = /^(?:[A-Z]{0,8}(?:0{8}|(?:19|20)\d{6})|[A-Z])[ _]+(\S.*)$/.exec(stamm);
  const rest = m ? m[1].replace(/^\[[^\]]*\]\s*/, '').trim() : stamm, ohne = absender ? ohneAbsender(rest, absender) : rest;
  // Weder Datum noch Person: nur der Korrespondent fällt weg
  if (!m) return ohne !== rest ? ohne.replaceAll('_', ' ').trim() : stamm || name;
  return ohne.replaceAll('_', ' ').trim() || m[1];
}

/** Wie die Datei nach dem Berichtigen heißt, bis der PC sie wirklich umbenannt hat. */
export function neuerName(d, { absender, datum, person }) {
  const endung = /(?<=[^.])\.[^.\s]{1,5}$/.exec(d.name)?.[0] || '', nullen = /^[A-Z]{0,8}0{8}/.test(d.name) ? '00000000' : '';
  return [person + (datum || nullen), absender.replace(/\s+/g, '-'), titel(d.name, d.absender)].filter(Boolean).join(' ') + endung;
}

/** Letzte Ebene eines Ordners, ohne den Unterstrich vor eigenen Ordnern wie „_Lena“. */
const ebene = (o, nr) => (!nr && ARCHIV.test(o) ? 'Archiv' : o.replace(/^_+(?=.)/, ''));
export const ARCHIV = /^_archive?$/i;       // Ordner, in dem Documizer am PC Archiviertes aufhebt, deutsch oder englisch
export const imArchiv = pfad => ARCHIV.test(pfad.split('/')[0]);
export const ordnername = pfad => { const t = pfad.split('/'); return ebene(t.at(-1), t.length - 1); };
export const oberordner = pfad => pfad.split('/').slice(0, -1).map(ebene).join(' › ');
export const ordnertext = pfad => pfad.split('/').map((o, i) => (i ? o : ebene(o, 0) === 'Archiv' ? 'Archiv' : o)).join(' › ');

const ZEICHEN = [['archiv', /^archiv$/], ['schild', /versicher|police/], ['bank', /bank|konto|konten|finanz|depot|kredit|darlehen/], ['auto', /auto|fahrzeug|kfz|motorrad|fahrrad/], ['hut', /schul|zeugnis|kita|kinderg|studium|uni|ausbildung/],
  ['herz', /gesund|arzt|aerzt|ärzt|medizin|kranken|zahn/], ['haus', /wohn|haus|miet|immobil|strom|energie|garten/], ['koffer', /arbeit|gehalt|beruf|job|bewerb|rente/], ['prozent', /steuer|finanzamt/], ['flug', /reise|urlaub/], ['zettel', /rechnung|vertrag|vertr|garantie/]];
export const ordnerzeichen = pfad => { const n = ordnername(pfad).toLowerCase(); return ZEICHEN.find(([, m]) => m.test(n))?.[0] || 'ordner'; };
