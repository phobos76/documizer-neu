// Entschlüsseln. Aufbau wie in Documizer, iphone_ablage.py: "DZ1" + 12 Byte Nonce + AES-256-GCM, Dateiname als Zusatzdaten.
const text = new TextEncoder();
const ausB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export class FalschesPasswort extends Error {}

async function oeffnen(schluessel, name, daten) {
  const b = new Uint8Array(daten);
  if (b[0] !== 68 || b[1] !== 90 || b[2] !== 49) throw new Error('Unbekanntes Dateiformat: ' + name);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(3, 15), additionalData: text.encode(name) }, schluessel, b.subarray(15));
}

/** Passwort prüfen und den Schlüssel für die Inhalte als Bytes liefern. */
export async function schluesselBytes(tresor, passwort) {
  const pw = await crypto.subtle.importKey('raw', text.encode(passwort.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  const kek = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: ausB64(tresor.salz), iterations: tresor.runden }, pw,
    { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  let haupt;
  try {
    haupt = await oeffnen(kek, 'tresor', ausB64(tresor.schluessel));
  } catch {
    throw new FalschesPasswort('Das Passwort stimmt nicht.');
  }
  const hmac = await crypto.subtle.importKey('raw', haupt, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.sign('HMAC', hmac, text.encode('inhalt'));
}

/** Schlüssel zum Benutzen. Auslesen lässt er sich nicht mehr. */
export const benutzbar = roh => crypto.subtle.importKey('raw', roh, 'AES-GCM', false, ['encrypt', 'decrypt']);
export const aufschliessen = async (tresor, passwort) => benutzbar(await schluesselBytes(tresor, passwort));

/** Gegenstück zum Öffnen, für Dokumente an den PC. */
export async function verschliessen(schluessel, name, daten) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return new Blob([text.encode('DZ1'), iv, await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(name) }, schluessel, daten)]).arrayBuffer();
}

export const datei = (schluessel, name, daten) => oeffnen(schluessel, name, daten);

/** Teil des Suchindex: entschlüsseln, entpacken, einlesen. */
export async function teil(schluessel, name, daten) {
  const roh = await oeffnen(schluessel, name, daten);
  return new Response(new Blob([roh]).stream().pipeThrough(new DecompressionStream('deflate'))).json();
}
