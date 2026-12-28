// Läuft neben der Oberfläche: entschlüsselt den Suchindex und sucht, ohne dass die App stockt.
import { Index } from './suche.js';
import { teil } from './tresor.js';

const gelesen = new Map();               // Name -> { rev, inhalt }
let index = null, meta = {};

const befehle = {
  async laden({ schluessel, teile }) {
    const da = new Set(teile.map(t => t.name));
    for (const n of [...gelesen.keys()]) if (!da.has(n)) gelesen.delete(n);
    for (const t of teile) {
      if (gelesen.get(t.name)?.rev !== t.rev) gelesen.set(t.name, { rev: t.rev, inhalt: await teil(schluessel, 'i/' + t.name, t.daten) });
    }
    meta = gelesen.get('meta')?.inhalt || {};
    index = new Index([...gelesen].filter(([n]) => n !== 'meta').flatMap(([, g]) => g.inhalt));
    return { ...index.uebersicht(), namen: meta.personen || {}, offen: meta.offen || 0 };
  },
  suchen: ({ anfrage, filter }) => index.suchen(anfrage, filter),
  start: ({ ordner, heute }) => index.start(ordner, heute),
  ordner: ({ pfad }) => index.imOrdner(pfad),
  jahre: () => index.jahre(),
  jahr: ({ jahr }) => index.imJahr(jahr),
  text: ({ id }) => index.nach.get(id)?.text || '',
  vergessen() { gelesen.clear(); index = null; },
};

// Nacheinander, damit eine Suche nie auf einen halb geladenen Index trifft
let reihe = Promise.resolve();
self.onmessage = ({ data: { nr, befehl, ...w } }) => {
  reihe = reihe.then(async () => {
    try {
      self.postMessage({ nr, antwort: await befehle[befehl](w) });
    } catch (e) {
      self.postMessage({ nr, fehler: String(e?.message || e) });
    }
  });
};
