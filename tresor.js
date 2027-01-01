// Verschlüsselung wie am PC, siehe abgleich.py: "MZ1" + 12 Byte Nonce + AES-256-GCM, Dateiname als Zusatzdaten.
const text = new TextEncoder();
const ausB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));

export class FalschesPasswort extends Error {}
export class PasstNicht extends Error {}

async function oeffnen(schluessel, name, daten) {
  const b = new Uint8Array(daten);
  if (b[0] !== 77 || b[1] !== 90 || b[2] !== 49) throw new PasstNicht('Unbekanntes Dateiformat: ' + name);
  try {
    return await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(3, 15), additionalData: text.encode(name) }, schluessel, b.subarray(15));
  } catch { throw new PasstNicht('Die Daten passen nicht zum Passwort.'); }
}

/** Passwort prüfen und den Schlüssel für die Inhalte liefern. Auslesen lässt er sich nicht mehr. */
export async function aufschliessen(tresor, passwort) {
  const pw = await crypto.subtle.importKey('raw', text.encode(passwort.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  const kek = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: ausB64(tresor.salz), iterations: tresor.runden }, pw, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  let haupt;
  try { haupt = await oeffnen(kek, 'tresor', ausB64(tresor.schluessel)); } catch { throw new FalschesPasswort('Das Passwort stimmt nicht.'); }
  const hmac = await crypto.subtle.importKey('raw', haupt, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return crypto.subtle.importKey('raw', await crypto.subtle.sign('HMAC', hmac, text.encode('inhalt')), 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function verschliessen(schluessel, name, objekt) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return new Blob([text.encode('MZ1'), iv, await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(name) }, schluessel, text.encode(JSON.stringify(objekt)))]).arrayBuffer();
}

/** Entschlüsseln, entpacken, einlesen */
export async function daten(schluessel, name, roh) {
  return new Response(new Blob([await oeffnen(schluessel, name, roh)]).stream().pipeThrough(new DecompressionStream('deflate'))).json();
}
