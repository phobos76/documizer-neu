// Zugriff auf den App-Ordner in der Dropbox. Geschrieben wird nur in die Ordner „e“ (Eingang für den PC) und „a“ (Aufträge an den PC). Anmeldung mit PKCE, deshalb steckt kein Geheimnis im Code.
export class NeuAnmelden extends Error {}
export class Fehlt extends Error {}
export class Offline extends Error {}
export class FehltRecht extends Error {}

const b64url = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export const zufall = () => b64url(crypto.getRandomValues(new Uint8Array(48)));

export async function anmeldeadresse(appKey, geheim) {
  const p = new URLSearchParams({ client_id: appKey, response_type: 'code', token_access_type: 'offline', code_challenge_method: 'S256',
    code_challenge: b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(geheim))), locale: 'de' });
  return 'https://www.dropbox.com/oauth2/authorize?' + p;
}

async function holen(url, opt) {
  try {
    return await fetch(url, opt);
  } catch {
    throw new Offline('Keine Verbindung zu Dropbox.');
  }
}

async function token(werte) {
  const r = await holen('https://api.dropboxapi.com/oauth2/token', { method: 'POST', body: new URLSearchParams(werte) });
  if (r.status === 400 || r.status === 401) throw new NeuAnmelden('Dropbox hat die Anmeldung nicht angenommen.');
  if (!r.ok) throw new Error(`Dropbox antwortet mit Fehler ${r.status}.`);
  return r.json();
}

export const einloesen = (appKey, geheim, code) => token({ grant_type: 'authorization_code', code, client_id: appKey, code_verifier: geheim });

export class Dropbox {
  constructor(appKey, dauertoken) {
    Object.assign(this, { appKey, dauertoken, kurz: '', bis: 0 });
  }

  async zugang(neu) {
    if (neu || Date.now() > this.bis) {
      this.laeuft ??= token({ grant_type: 'refresh_token', refresh_token: this.dauertoken, client_id: this.appKey }).finally(() => { this.laeuft = null; });
      const t = await this.laeuft;
      this.kurz = t.access_token;
      this.bis = Date.now() + (t.expires_in - 120) * 1000;
    }
    return this.kurz;
  }

  async anfrage(url, kopf, body) {
    for (let versuch = 0; ; versuch++) {
      const r = await holen(url, { method: 'POST', headers: { Authorization: 'Bearer ' + await this.zugang(versuch === 1), ...kopf }, body });
      if (r.ok) return r;
      const t = await r.text();
      if (t.includes('missing_scope')) throw new FehltRecht(t.includes('files.content.write') ? 'Documizer iOS darf in deiner Dropbox noch nichts ablegen.'
        : 'Der Dropbox-App fehlen Rechte. Setze unter „Permissions“ die Haken bei files.metadata.read und files.content.read, klicke auf Submit und melde dich hier neu an.');
      if (r.status === 401 && !versuch) continue;
      if (r.status === 401) throw new NeuAnmelden('Die Verbindung zu Dropbox ist abgelaufen.');
      if ((r.status === 429 || r.status >= 500) && versuch < 4) {
        await new Promise(f => setTimeout(f, (+r.headers.get('Retry-After') || 2 ** versuch) * 1000));
        continue;
      }
      if (r.status === 507 || t.includes('insufficient_space')) throw new Error('In deiner Dropbox ist kein Platz mehr frei.');
      if (r.status === 409 && t.includes('not_found')) throw new Fehlt('Nicht in der Dropbox gefunden.');
      throw new Error(`Dropbox antwortet mit Fehler ${r.status}.`);
    }
  }

  async liste(pfad) {
    const alle = [], json = { 'Content-Type': 'application/json' };
    let r = await (await this.anfrage('https://api.dropboxapi.com/2/files/list_folder', json, JSON.stringify({ path: pfad, limit: 2000 }))).json();
    alle.push(...r.entries);
    while (r.has_more) {
      r = await (await this.anfrage('https://api.dropboxapi.com/2/files/list_folder/continue', json, JSON.stringify({ cursor: r.cursor }))).json();
      alle.push(...r.entries);
    }
    return alle.filter(e => e['.tag'] === 'file');
  }

  /** Mehrfaches Hochladen derselben Datei schadet nicht, falls die Antwort einmal verloren geht. */
  async ablegen(pfad, daten) {
    await this.anfrage('https://content.dropboxapi.com/2/files/upload', { 'Dropbox-API-Arg': JSON.stringify({ path: pfad, mode: 'overwrite', mute: true }), 'Content-Type': 'application/octet-stream' }, daten);
  }

  /** Zugang bei Dropbox ungültig machen, samt Dauertoken. Eine Kopie davon nützt danach niemandem mehr. */
  async widerrufen() {
    try {
      await this.anfrage('https://api.dropboxapi.com/2/auth/token/revoke', {});
    } catch (e) {
      if (!(e instanceof NeuAnmelden)) throw e;          // schon ungültig
    }
  }

  /** false, wenn es die Datei nicht mehr gab */
  async entfernen(pfad) {
    try {
      await this.anfrage('https://api.dropboxapi.com/2/files/delete_v2', { 'Content-Type': 'application/json' }, JSON.stringify({ path: pfad }));
      return true;
    } catch (e) {
      if (!(e instanceof Fehlt)) throw e;
      return false;
    }
  }

  async datei(pfad, fortschritt) {
    const r = await this.anfrage('https://content.dropboxapi.com/2/files/download', { 'Dropbox-API-Arg': JSON.stringify({ path: pfad }) });
    try {
      if (!fortschritt || !r.body) return await r.arrayBuffer();
      const leser = r.body.getReader(), stuecke = [];
      for (let n = 0; ;) {
        const { done, value } = await leser.read();
        if (done) return await new Blob(stuecke).arrayBuffer();
        stuecke.push(value);
        fortschritt(n += value.length);
      }
    } catch {
      throw new Offline('Die Übertragung wurde unterbrochen.');
    }
  }
}
