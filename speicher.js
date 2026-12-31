// Speicher auf dem iPhone. Suchindex und Dokumente liegen hier nur verschlüsselt.
// Liegt die App zum Ausprobieren unter einer Adresse mit „-neu“ am Ende, bekommt sie eigene Daten und kommt der bisherigen App nicht in die Quere
export const PROBE = /-neu\/([^/]*)$/i.test(location.pathname);
const NAME = PROBE ? 'documizer-neu' : 'documizer';
let db;
const warte = r => new Promise((gut, schlecht) => { r.onsuccess = () => gut(r.result); r.onerror = () => schlecht(r.error); });

export async function oeffnen() {
  const r = indexedDB.open(NAME, 2);
  r.onupgradeneeded = () => { for (const n of ['werte', 'teile', 'dateien', 'ausgang']) if (!r.result.objectStoreNames.contains(n)) r.result.createObjectStore(n); };
  db = await warte(r);
}
const lager = (n, art = 'readonly') => db.transaction(n, art).objectStore(n);

export const lesen = (n, k) => warte(lager(n).get(k));
export const schreiben = (n, k, v) => warte(lager(n, 'readwrite').put(v, k));
export const loeschen = (n, k) => warte(lager(n, 'readwrite').delete(k));
export const leeren = n => warte(lager(n, 'readwrite').clear());

export const namen = n => warte(lager(n).getAllKeys());

export async function alle(n) {
  const l = lager(n), [k, v] = await Promise.all([warte(l.getAllKeys()), warte(l.getAll())]);
  return k.map((name, i) => ({ name, ...v[i] }));
}

/** Zuletzt geöffnete Dokumente behalten, die ältesten weichen. immer: Namen, die davon ausgenommen sind. */
export async function dateiMerken(name, daten, immer = new Set(), grenze = 150e6) {
  try {
    await schreiben('dateien', name, { daten, zeit: Date.now(), groesse: daten.byteLength });
    const liste = await new Promise((gut, schlecht) => {
      const erg = [], r = lager('dateien').openCursor();
      r.onsuccess = () => { const c = r.result; if (!c) return gut(erg); erg.push([c.key, c.value.zeit, c.value.groesse]); c.continue(); };
      r.onerror = () => schlecht(r.error);
    });
    let summe = 0;
    for (const [k, , g] of liste.sort((a, b) => b[1] - a[1])) if (!immer.has(k) && (summe += g) > grenze) await loeschen('dateien', k);
  } catch { /* voller Speicher ist kein Grund, das Dokument nicht zu zeigen */ }
}
