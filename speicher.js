// Speicher auf dem iPhone. „werte“: Anmeldung, Schlüssel und die verschlüsselten Daten vom PC. „ausgang“: eingetragene Stände, bis der PC sie übernommen hat.
let db;
const warte = r => new Promise((gut, schlecht) => { r.onsuccess = () => gut(r.result); r.onerror = () => schlecht(r.error); });

export async function oeffnen() {
  const r = indexedDB.open('meterizer', 1);
  r.onupgradeneeded = () => { for (const n of ['werte', 'ausgang']) r.result.createObjectStore(n); };
  db = await warte(r);
}
const lager = (n, art = 'readonly') => db.transaction(n, art).objectStore(n);

export const lesen = (n, k) => warte(lager(n).get(k));
export const schreiben = (n, k, v) => warte(lager(n, 'readwrite').put(v, k));
export const loeschen = (n, k) => warte(lager(n, 'readwrite').delete(k));
export const leeren = n => warte(lager(n, 'readwrite').clear());
export const alle = n => warte(lager(n).getAll());
