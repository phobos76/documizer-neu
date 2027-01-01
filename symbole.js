// Einfache Liniensymbole, 24 x 24
import { svg, el } from './grund.js';
export const PFADE = {
  uebersicht: 'M4 11.500 12 5l8 6.500M6.500 10v9.500h11V10M10 19.500v-5h4v5', ablesen: 'M4.5 7h15a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM9 7v10M15 7v10', kosten: 'M17.500 6.500a7 7 0 1 0 0 11M4 10.500h9M4 13.500h8',
  iphone: 'M7.500 3h9v18h-9zM11 18h2', konfiguration: 'M4 7h9M18 7h2M4 17h2M11 17h9M15.5 4.700a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600M8.500 14.700a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600',
  einklappen: 'M4 5h16v14H4zM9.500 5v14M16 9.500 13.500 12l2.5 2.5', ausklappen: 'M4 5h16v14H4zM9.500 5v14M13.500 9.500 16 12l-2.5 2.5', stift: 'M5 19l1-4L16.500 4.5l3 3L9 18zM14 7l3 3', tonne: 'M4.5 7h15M9.500 7V4.5h5V7M6.500 7l1 12.5h9l1-12.5M10 11v5M14 11v5',
  gas: 'M12 3c.6 3.200 5.5 5.300 5.5 10.500a5.5 5.5 0 0 1-11 0c0-2 .9-3.400 2-4.5.3 1.500 1 2.300 1.900 2.600C10 8.500 10.500 5.5 12 3z', wasser: 'M12 3.200c3 3.800 6 6.900 6 10.600a6 6 0 0 1-12 0c0-3.700 3-6.800 6-10.600zM9 14.300a3 3 0 0 0 2.400 2.700', strom: 'M13.500 2.800 5.5 13.500h5.5l-1 7.700 8.500-11h-5.800z',
  sonstige: 'M4.600 18a9 9 0 1 1 14.800 0M12 13.500l4-4.5M12 13.500v.1', uhr: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M12 7v5l3.500 2',
  plus: 'M12 5v14M5 12h14', tausch: 'M5 9h13l-3.500-3.500M19 15H6l3.500 3.500', info: 'M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17M12 11v5M12 7.800v.2', saeulen: 'M5 19v-7M12 19V5M19 19v-9', linie: 'M4 17l5-6 4 3 7-9', prognose: 'M4 17l4-4M10.500 12.5l2 1M15 11l2-2.5M19 6l1-1',
};
export const symbol = name => svg('svg', { viewBox: '0 0 24 24', class: 'symbol', 'aria-hidden': 'true' }, svg('path', { d: PFADE[name] }));
/** Knopf nur mit Symbol. Der Text steht im Tooltip und für Vorleseprogramme bereit. */
export const symbolknopf = (name, text, tun, klasse = '') => el('button', { type: 'button', className: 'nursymbol ' + klasse, ariaLabel: text, 'data-tipp': text, onclick: tun }, symbol(name));
