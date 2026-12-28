// Entsperren mit Face ID oder Touch ID. Grundlage ist ein Passkey: iOS gibt erst nach geprüftem Gesicht ein Geheimnis heraus (Erweiterung „prf“, ab iOS 18),
// und nur damit lässt sich der auf dem Gerät abgelegte Schlüssel öffnen. Ohne diese Erweiterung wäre Face ID bloß ein Vorhang, dann gibt es die Funktion nicht.
const text = new TextEncoder(), zufall = n => crypto.getRandomValues(new Uint8Array(n));

export class Abgebrochen extends Error {}

export async function moeglich() {
  try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
}

async function fragen(vorgang) {
  try {
    return await vorgang;
  } catch (e) {
    if (['NotAllowedError', 'AbortError'].includes(e?.name)) throw new Abgebrochen('Nicht erkannt oder abgebrochen.');
    throw new Error('Face ID oder Touch ID steht hier nicht zur Verfügung.');
  }
}

async function geheimnis(id, salz) {
  const k = await fragen(navigator.credentials.get({ publicKey: { challenge: zufall(32), userVerification: 'required', timeout: 60000,
    allowCredentials: [{ type: 'public-key', id, transports: ['internal'] }], extensions: { prf: { eval: { first: salz } } } } }));
  return k.getClientExtensionResults().prf?.results?.first;
}

async function huelle(geheim, salz) {
  const g = await crypto.subtle.importKey('raw', geheim, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: salz, info: text.encode('documizer entsperren') }, g, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Passkey anlegen und den Schlüssel (Bytes) damit verpacken. Das Ergebnis darf auf dem Gerät liegen. */
export async function einrichten(roh, kennung) {
  const salz = zufall(32);
  // Eigene Kennung je Gerät: Passkeys gleichen sich über iCloud ab und würden sich sonst gegenseitig ersetzen
  const k = await fragen(navigator.credentials.create({ publicKey: { rp: { name: 'Documizer iOS' }, user: { id: zufall(16), name: 'Documizer iOS', displayName: 'Documizer iOS' }, challenge: zufall(32),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000,
    authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', userVerification: 'required' }, extensions: { prf: { eval: { first: salz } } } } }));
  const prf = k.getClientExtensionResults().prf, id = new Uint8Array(k.rawId);
  const geheim = prf?.results?.first || (prf?.enabled && await geheimnis(id, salz));
  if (!geheim) throw new Error('Dieses Gerät kann den Schlüssel nicht mit Face ID schützen. Nötig ist iOS oder iPadOS 18, und der Passkey muss in der App „Passwörter“ von Apple liegen.');
  const iv = zufall(12);
  return { id, salz, iv, kennung, daten: await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(kennung) }, await huelle(geheim, salz), roh) };
}

/** Gesicht prüfen lassen und den Schlüssel (Bytes) auspacken. */
export async function entsperren(e) {
  const geheim = await geheimnis(e.id, e.salz);
  try {
    return await crypto.subtle.decrypt({ name: 'AES-GCM', iv: e.iv, additionalData: text.encode(e.kennung) }, await huelle(geheim, e.salz), e.daten);
  } catch {
    throw new Error('Face ID passt nicht mehr zu dieser App. Nimm das Passwort und richte Face ID in den Einstellungen neu ein.');
  }
}
