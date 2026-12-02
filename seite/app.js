'use strict';
/* Heizungs-Matrix. Liest daten/matrix.json und baut daraus zwei Ansichten:
 * die ganze Matrix als Tabelle und eine Liste fuer einen gewaehlten Haustyp.
 * Ohne Bibliotheken, damit die Seite lange ohne Pflege laeuft. */

// Bewertungsstufen. Die Farbe allein reicht nicht (Farbfehlsichtigkeit,
// Screenreader): Jede Stufe hat ein Zeichen und einen Text.
const STUFEN = {
  sehr:    { text: 'Sehr gut geeignet',        kurz: 'sehr gut', zeichen: '✓✓', farbe: '#00994d', hell: '#a6dcbf', rang: 0 },
  gut:     { text: 'Gut geeignet',             kurz: 'gut', zeichen: '✓',  farbe: '#5dc66d', hell: '#d5f0d9', rang: 1 },
  weniger: { text: 'Bedingt geeignet',         kurz: 'bedingt', zeichen: '~',  farbe: '#f1ea32', hell: '#faf5b8', rang: 2 },
  nicht:   { text: 'Nicht geeignet',           kurz: 'ungeeignet', zeichen: '✗',  farbe: '#ff512e', hell: '#ffcfc4', rang: 3 },
  sinnlos: { text: 'Technisch nicht sinnvoll', kurz: 'nicht sinnvoll', zeichen: '–',  farbe: '#ffffff', hell: '#ffffff', rang: 4 },
};
const REIHENFOLGE = ['sehr', 'gut', 'weniger', 'nicht', 'sinnlos'];

// Zusatzspalten (Warmwasser, Smart Grid) verwenden + / ++ / -.
const ZUSATZ = {
  '++': { text: 'Sehr empfehlenswert', zeichen: '✓✓', wort: 'sehr empfehlenswert' },
  '+':  { text: 'Empfehlenswert', zeichen: '✓',  wort: 'empfehlenswert' },
  '-':  { text: 'Nicht empfehlenswert', zeichen: '–', wort: 'nicht empfehlenswert' },
  '':   { text: 'Keine Angabe',   zeichen: '',   wort: '' },
};

// Symbole fuer die Zusatzspalten, eigene Entwuerfe in der EWO-Palette.
// Rein schmueckend (aria-hidden): Der Spaltenname steht immer daneben.
const SVG_KOPF = '<svg class="symbol" viewBox="0 0 32 32" aria-hidden="true" focusable="false" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">';
const SYMBOLE = {
  // Sonne ueber einem Roehrenkollektor
  'Solarthermie': `${SVG_KOPF}
    <circle cx="25" cy="7" r="3" fill="#F28705" stroke="none"/>
    <path stroke="#F28705" d="M29.8 7h2M28.4 10.4l1.4 1.4M21.6 10.4l-1.4 1.4M20.2 7h-2M21.6 3.6l-1.4-1.4M25 2.2V.6M28.4 3.6l1.4-1.4"/>
    <rect x="2" y="13" width="19" height="16" rx="1.5" stroke="#2E62A6"/>
    <path stroke="#2E62A6" d="M2 17.5h19M6.75 17.5V29M11.5 17.5V29M16.25 17.5V29"/></svg>`,
  // Photovoltaik-Modul speist das Aussengeraet einer Waermepumpe
  'Wärmepumpe + PV': `${SVG_KOPF}
    <rect x="2" y="3" width="14" height="10" rx="1" fill="#e7eef7" stroke="#2E62A6"/>
    <path stroke="#2E62A6" stroke-width="1.5" d="M2 8h14M6.7 3v10M11.3 3v10"/>
    <path stroke="#F28705" d="M9 13v5.5h3"/>
    <rect x="12" y="16" width="18" height="13" rx="2" stroke="#2E62A6"/>
    <circle cx="19" cy="22.5" r="4" stroke="#2E62A6"/>
    <path stroke="#2E62A6" stroke-width="1.5" d="M19 18.5v8M15 22.5h8M26.5 19.5v6"/></svg>`,
  // Strom und Waerme im Kreislauf
  'Smart Grid Ready': `${SVG_KOPF}
    <path stroke="#F28705" d="M5.4 13A11 11 0 0 1 26.6 13"/>
    <polyline stroke="#F28705" points="23.7,10.7 26.6,13 27.9,9.5"/>
    <path stroke="#2E62A6" d="M26.6 19A11 11 0 0 1 5.4 19"/>
    <polyline stroke="#2E62A6" points="8.3,21.3 5.4,19 4.1,22.5"/>
    <polygon points="18,7.5 11,17.5 15.2,17.5 14,24.5 21,14.5 16.8,14.5" fill="#2E62A6" stroke="none"/></svg>`,
};

// Symbole der Heizsysteme, gleiches Raster (32 px) und gleiche Farben wie
// oben. Ebenfalls rein schmueckend, der Name steht immer daneben.
const sym = inhalt => `${SVG_KOPF}${inhalt}</svg>`;
const B = '#2E62A6', O = '#F28705', H = '#F2B05E';
const FLAMME_KLEIN = 'M16 25.6c-1.4-.7-1.6-2-.6-3.2.1.7.5 1 1 1.1-.2-1 .2-1.9 1-2.4 0 1.2.9 1.8.7 3.1-.2.9-.9 1.4-2.1 1.4z';
const FLAMME_GAS = 'M8 23c-2-1-2.4-3.2-.9-5 .2 1.1.8 1.6 1.4 1.8-.3-1.7.3-3.3 1.7-4.3-.1 2 1.5 3 1 5.2-.3 1.5-1.4 2.3-3.2 2.3z';
const ERDE = `<circle cx="6" cy="23" r="1" fill="${H}" stroke="none"/><circle cx="12" cy="26.5" r="1" fill="${H}" stroke="none"/>` +
  `<circle cx="17" cy="22.5" r="1" fill="${H}" stroke="none"/><circle cx="7" cy="29" r="1" fill="${H}" stroke="none"/>` +
  `<circle cx="29" cy="24" r="1" fill="${H}" stroke="none"/>`;
const SYSTEM_SYMBOLE = {
  // Gedaemmtes Haus, Lueftung mit Waermerueckgewinnung
  'Passivhaussystem': sym(`<path stroke="${B}" d="M3 29V13L16 3l13 10v16z"/><path stroke="${H}" d="M7 29V15l9-7 9 7v14"/>
    <path stroke="${O}" d="M11 19h10M18.5 17l2.5 2-2.5 2"/><path stroke="${B}" d="M21 24H11M13.5 22L11 24l2.5 2"/>`),
  // Kompaktgeraet: Luefter, Heizung, Warmwasser
  'Kombigerät': sym(`<rect x="7" y="3" width="18" height="26" rx="2" stroke="${B}"/><circle cx="16" cy="10" r="4" stroke="${B}"/>
    <path stroke="${B}" stroke-width="1.5" d="M16 7v6M13 10h6"/><path stroke="${B}" d="M7 17h18"/>
    <path stroke="${O}" d="M11 21.5c1.7-1.3 3.3-1.3 5 0c1.7 1.3 3.3 1.3 5 0"/><path stroke="${B}" d="M11 25.5c1.7-1.3 3.3-1.3 5 0c1.7 1.3 3.3 1.3 5 0"/>`),
  // Haus mit Erdsonde
  'Erdreich-Wärmepumpe': sym(`<path stroke="${B}" d="M2 18h28"/><path stroke="${B}" d="M4 18V10.5l6-5 6 5V18"/>
    <path stroke="${O}" d="M16 13.5h7v14.5a1.75 1.75 0 0 0 3.5 0V11.5"/>${ERDE}`),
  // Haus mit zwei Brunnen ins Grundwasser
  'Grundwasser-Wärmepumpe': sym(`<path stroke="${B}" d="M2 17h28"/><path stroke="${B}" d="M4 17V10.5l6-5 6 5V17"/>
    <path stroke="${O}" d="M16 12.5h10V28M19.5 12.5V28"/>
    <path stroke="${B}" stroke-width="1.5" d="M2 23.5c1.75-1.2 3.5-1.2 5.25 0c1.75 1.2 3.5 1.2 5.25 0c1.75-1.2 3.5-1.2 5.25 0c1.75 1.2 3.5 1.2 5.25 0c1.75-1.2 3.5-1.2 5.25 0"/>`),
  // Aussengeraet mit Ventilator und Luftstrom
  'Außenluft-Wärmepumpe': sym(`<rect x="2" y="8" width="23" height="17" rx="2" stroke="${B}"/><circle cx="11" cy="16.5" r="5" stroke="${B}"/>
    <path stroke="${B}" stroke-width="1.5" d="M11 11.5c2 1.5 2 3.5 0 5M11 21.5c-2-1.5-2-3.5 0-5M19 12.5v8M22 12.5v8M6 25v3M21 25v3"/>
    <path stroke="${O}" d="M27.5 12h2.5M27.5 16.5h3.5M27.5 21h2.5"/>`),
  // Kessel mit Flamme, daneben Pellets
  'Pellets-Zentralheizung': sym(`<rect x="3" y="4" width="15" height="25" rx="2" stroke="${B}"/><path stroke="${B}" d="M3 9h15"/>
    <rect x="6.5" y="13" width="8" height="12" rx="1.5" stroke="${B}"/>
    <path fill="${O}" stroke="none" d="M10.5 23.5c-2.2-1.2-2.6-3.6-.9-5.6.2 1.3.9 1.9 1.7 2.1-.4-1.9.4-3.8 1.9-4.9-.2 2.3 1.6 3.4 1.2 5.8-.3 1.6-1.6 2.6-3.9 2.6z"/>
    <rect x="20" y="26" width="8" height="3" rx="1.5" fill="${H}" stroke="none"/>
    <rect x="21.5" y="21.5" width="8" height="3" rx="1.5" fill="${H}" stroke="none" transform="rotate(-25 25.5 23)"/>
    <rect x="20.5" y="17" width="8" height="3" rx="1.5" fill="${O}" stroke="none" transform="rotate(15 24.5 18.5)"/>`),
  // Kessel mit Fuelltuer, daneben Holzscheite
  'Scheitholzvergaser-Zentralheizung': sym(`<rect x="3" y="4" width="15" height="25" rx="2" stroke="${B}"/>
    <rect x="6.5" y="7.5" width="8" height="7" rx="1" stroke="${B}" stroke-width="1.5"/>
    <rect x="6.5" y="18" width="8" height="7.5" rx="1" stroke="${B}" stroke-width="1.5"/>
    <path fill="${O}" stroke="none" transform="translate(-5.5,-0.6)" d="${FLAMME_KLEIN}"/>
    <circle cx="23" cy="26.5" r="2.5" fill="${H}" stroke="${O}" stroke-width="1.5"/>
    <circle cx="28.3" cy="26.5" r="2.5" fill="${H}" stroke="${O}" stroke-width="1.5"/>
    <circle cx="25.65" cy="21.8" r="2.5" fill="${H}" stroke="${O}" stroke-width="1.5"/>`),
  // Heizwerk versorgt drei Haeuser
  'Nahwärme/Fernwärme': sym(`<rect x="10" y="7.5" width="12" height="7" rx="1" stroke="${B}"/><path stroke="${B}" d="M18 7.5V3h2.5v4.5"/>
    <path fill="${O}" stroke="none" d="M16 13.4c-1.3-.7-1.5-2-.6-3.1.1.7.5 1 .9 1.1-.2-1.1.2-2.1 1.1-2.7 0 1.3 1 1.9.7 3.3-.2.9-.9 1.4-2.1 1.4z"/>
    <path stroke="${O}" d="M16 14.5V19M5 19h22M5 19v2.5M16 19v2.5M27 19v2.5"/>
    <path stroke="${B}" d="M1.5 29.5V25L5 22l3.5 3v4.5zM12.5 29.5V25l3.5-3 3.5 3v4.5zM23.5 29.5V25l3.5-3 3.5 3v4.5z"/>`),
  // Kachelofen mit Feuertuer und Waermewellen
  'Kaminofen (Scheitholz/Pellets) / Kachelofen': sym(`<path stroke="${O}" d="M11 4.5c1-1 0-2 1-3M16 4.5c1-1 0-2 1-3M21 4.5c1-1 0-2 1-3"/>
    <rect x="5" y="6.5" width="22" height="3" rx="1" stroke="${B}"/><rect x="7" y="9.5" width="18" height="19" rx="1.5" stroke="${B}"/>
    <path stroke="${B}" stroke-width="1.5" d="M7 15h18M13 9.5V15M19 9.5V15M10 15v5.5M16 15v5.5M22 15v5.5M7 20.5h5M20 20.5h5"/>
    <rect x="12.5" y="21" width="7" height="5.5" rx="1" stroke="${B}" stroke-width="1.5"/>
    <path fill="${O}" stroke="none" d="${FLAMME_KLEIN}"/>`),
  // Ofen mitten im Haus, Waerme ueber die Raumluft
  'Kaminofen- / Kachelofen-Ganzhausheizung': sym(`<path stroke="${B}" d="M3 29V13L16 3l13 10v16z"/><path stroke="${B}" d="M16 18v-5"/>
    <rect x="12.5" y="18" width="7" height="9" rx="1" stroke="${B}"/>
    <path fill="${O}" stroke="none" transform="translate(0,-0.5)" d="${FLAMME_KLEIN}"/>
    <path stroke="${O}" d="M9.5 18.5c-1.3 1.5-1.3 3.5 0 5M22.5 18.5c1.3 1.5 1.3 3.5 0 5M6.5 16.5c-2.2 2.5-2.2 6.5 0 9M25.5 16.5c2.2 2.5 2.2 6.5 0 9"/>`),
  // Infrarotplatte mit Strahlung und Strom
  'Elektro-Direktheizung (z.B. Infrarot)': sym(`<rect x="3" y="4" width="8" height="24" rx="1.5" fill="#e7eef7" stroke="${B}"/>
    <path stroke="${O}" d="M14 9c1.5-1.2 3-1.2 4.5 0c1.5 1.2 3 1.2 4.5 0M14 14.5c1.5-1.2 3-1.2 4.5 0c1.5 1.2 3 1.2 4.5 0M14 20c1.5-1.2 3-1.2 4.5 0c1.5 1.2 3 1.2 4.5 0"/>
    <polygon fill="${B}" stroke="none" points="28,21.5 24,27.5 26.8,27.5 25.6,31.5 30,25 27.2,25"/>`),
  // Zellenstapel: Gas hinein, Strom und Waerme heraus
  'Brennstoffzelle': sym(`<rect x="9" y="8" width="13" height="16" rx="1.5" stroke="${B}"/>
    <path stroke="${B}" stroke-width="1.5" d="M12.5 8v16M15.5 8v16M18.5 8v16"/><path stroke="${B}" d="M1.5 16h5.5M4.5 13.5L7 16l-2.5 2.5"/>
    <polygon fill="${O}" stroke="none" points="28.5,5 24.5,11.5 27.3,11.5 26,16.5 30.8,9.5 27.8,9.5"/>
    <path stroke="${O}" d="M24.5 21c1.4-1.1 2.8-1.1 4.2 0c1 .8 1.6.8 2.3 0M24.5 25.5c1.4-1.1 2.8-1.1 4.2 0c1 .8 1.6.8 2.3 0"/>`),
  // Gaskessel plus Waermepumpe
  'Gas-Hybridgerät': sym(`<rect x="2" y="5" width="12" height="22" rx="2" stroke="${B}"/><path stroke="${B}" d="M2 10h12"/>
    <path fill="${B}" stroke="none" d="${FLAMME_GAS}"/><rect x="18" y="12" width="12.5" height="11" rx="1.5" stroke="${B}"/>
    <circle cx="23" cy="17.5" r="3.2" stroke="${B}" stroke-width="1.5"/><path stroke="${B}" stroke-width="1.5" d="M28 14.5v6"/>
    <path stroke="${O}" d="M14 15h4M14 20h4"/>`),
  // Gaskessel plus Solarkollektor
  'Gas-Solarkombination': sym(`<circle cx="23" cy="5" r="2.5" fill="${O}" stroke="none"/>
    <path stroke="${O}" d="M27.5 5h2M16.5 5h2M26.2 1.8l1.2-1.2M19.8 1.8l-1.2-1.2M26.2 8.2l1.2 1.2M19.8 8.2l-1.2 1.2"/>
    <rect x="16" y="11.5" width="14" height="10" rx="1" stroke="${B}"/><path stroke="${B}" stroke-width="1.5" d="M16 14.5h14M19.5 14.5v7M23 14.5v7M26.5 14.5v7"/>
    <rect x="2" y="12" width="11" height="17" rx="2" stroke="${B}"/><path stroke="${B}" d="M2 16h11"/>
    <path fill="${B}" stroke="none" transform="translate(-0.5,4.5)" d="${FLAMME_GAS}"/><path stroke="${O}" d="M23 21.5v4H13"/>`),
};

/** Erklaertext einer Zusatzspalte (bisher nur Smart Grid Ready). */
function zusatzErklaerung(s, zi) {
  return (s.zusatz_erklaerung && s.zusatz_erklaerung[zi]) || '';
}

/* Symbole je Haustyp: gleiches Haus, innen so viele orange Waermewellen,
 * wie das Haus Heizwaerme braucht (Passivhaus keine, unsanierter Altbau
 * fuenf). Bewusst ohne Klassenbuchstaben: die oesterreichischen Klassen
 * verwechselt man sonst mit der Effizienzklasse im deutschen Energieausweis.
 * Immer nur Schmuck, der Titel steht daneben. */
const HAUS_UMRISS = 'M4 15.5 16 5l12 10.5M7 13v16h18V13M20.5 8.5V5.5h3v5.6';
function plakette(h, i) {
  const n = i;   // 0 bis 4 Wellen, Reihenfolge wie daten.haustypen
  const wellen = Array.from({ length: n }, (_, k) => {
    const x = 16 + (k - (n - 1) / 2) * 3.2;
    return `<path d="M${x.toFixed(1)} 26.5q1.2-1.2 0-2.4q-1.2-1.2 0-2.4q1.2-1.2 0-2.4" stroke="${O}" stroke-width="1.5"/>`;
  }).join('');
  return `<svg class="haus-symbol" viewBox="0 0 32 32" aria-hidden="true" focusable="false" fill="none" ` +
    `stroke-linecap="round" stroke-linejoin="round"><path d="${HAUS_UMRISS}" stroke="${B}" stroke-width="2"/>${wellen}</svg>`;
}

/** Info-Knopf zu einem Haustyp (Titel, Unterzeile, Kennwert, Erklaerung). */
function haustypInfo(i) {
  return `<button type="button" class="info-knopf" data-haustyp-info="${i}" aria-label="Erklärung: ${esc(daten.haustypen[i].name)}">i</button>`;
}

let daten = null;
const zustand = { ansicht: null, haustyp: null };
const SCHMAL = matchMedia('(max-width: 899px)');

const $ = id => document.getElementById(id);

function esc(t) {
  return String(t).replace(/[&<>"']/g, z => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[z]);
}

/** Link-Ziel: Eingebettet steht die Matrix auf energiewende-oberland.de,
 *  dort oeffnen Links auf die eigene Webseite im selben Fenster (die ganze
 *  Seite wechselt, nicht nur der Rahmen). Sonst und fuer fremde Seiten:
 *  neues Fenster mit Hinweis fuer Screenreader. */
const EWO_SEITE = /^https?:\/\/(www\.)?energiewende-oberland\.de(\/|$)/i;
function imSelbenFenster(url) {
  return EINGEBETTET && EWO_SEITE.test(url);
}
function linkEinstellen(a) {
  if (imSelbenFenster(a.href)) {
    a.target = '_top';
    a.removeAttribute('rel');
    return;
  }
  a.target = '_blank';
  a.rel = 'noopener';
  if (!a.querySelector('.unsichtbar')) a.insertAdjacentHTML('beforeend', NEUES_FENSTER);
}

/** Erklaertexte stammen aus der eigenen Datendatei und enthalten nur
 *  wenige, beim Erzeugen gesaeuberte Elemente. */
function erklaerungHtml(html) {
  const vorlage = document.createElement('template');
  vorlage.innerHTML = html;
  for (const a of vorlage.content.querySelectorAll('a')) linkEinstellen(a);
  const div = document.createElement('div');
  div.className = 'erklaerung';
  div.append(vorlage.content);
  return div;
}

// Wortlaut wie im Redaktionssystem der EWO-Webseite
const NEUES_FENSTER = '<span class="unsichtbar"> (öffnet in neuem Fenster)</span>';

/** Linkliste nach den EWO-Linkregeln: fett, Ziel wie bei linkEinstellen. */
function linklisteHtml(links) {
  return `<ul class="linkliste">${links.map(l => imSelbenFenster(l.url)
    ? `<li><strong><a href="${esc(l.url)}" target="_top">${esc(l.text)}</a></strong></li>`
    : `<li><strong><a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.text)}${NEUES_FENSTER}</a></strong></li>`
  ).join('')}</ul>`;
}

/** Abschnitt „Mehr dazu“ fuer Dialoge und die Haustyp-Liste. */
function mehrDazu(links) {
  const div = document.createElement('div');
  div.className = 'mehr-dazu';
  div.innerHTML = `<h3 class="detail-zwischen">Mehr dazu</h3>${linklisteHtml(links)}`;
  return div;
}

// ----------------------------------------------------------------- Texte

// Trennstellen fuer lange Woerter in schmalen Spaltenkoepfen. Nicht jeder
// Browser bringt eine deutsche Silbentrennung mit.
const FUGEN = ['energie', 'haus', 'erzeugung', 'pumpe', 'voltaik', 'thermie', 'bereitung'];
const FUGE = new RegExp(String.raw`(?<=\p{L}{3})(?=(${FUGEN.join('|')}))`, 'giu');
function trennbar(text) {
  return esc(text).replace(/\p{L}{10,}/gu, w => w.replace(FUGE, '&shy;'));
}

function haustypName(h) {
  return h.name;
}

/** „Heizwärmebedarf ≤ 10 kWh/(m²·a)“, Wert und Einheit ohne Umbruch. */
function kennwertHtml(h) {
  return `Heizwärmebedarf <span class="ohne-umbruch">${esc(h.hwb)} kWh/(m²·a)</span>`;
}

/** „Sehr gut geeignet bis bedingt geeignet“ */
function bewertungText(stufen) {
  if (!stufen.length) return 'Keine Angabe';
  const t = stufen.map(s => STUFEN[s].text);
  if (t.length === 1) return t[0];
  const klein = s => s.charAt(0).toLowerCase() + s.slice(1);
  if (t.length === 2) return `${t[0]} bis ${klein(t[1])}`;
  return `${t[0]} über ${klein(t[1])} bis ${klein(t[2])}`;
}

/** Farbe als weicher Uebergang zwischen den Stufen (links sparsameres,
 *  rechts weniger sparsames Ende der Spalte). */
function verlauf(stufen, feld) {
  const f = stufen.map(k => STUFEN[k][feld]);
  if (f.length === 1) return f[0];
  return `linear-gradient(to right, ${f.map((c, i) => `${c} ${Math.round(i / (f.length - 1) * 100)}%`).join(', ')})`;
}

/** Bewertung als Feld: Farbverlauf ueber alle Stufen, dazu in Worten die
 *  beste Stufe und bei einer Spanne darunter klein „teils …“ mit der
 *  schlechtesten. Worte statt Zeichen, damit das Feld ohne Legende verstaendlich
 *  ist. Nur Anzeige; Screenreader bekommen den vollen Text. */
function segmenteHtml(stufen) {
  const rang = k => STUFEN[k].rang;
  const beste = stufen.reduce((a, k) => (rang(k) < rang(a) ? k : a), stufen[0]);
  const schlechteste = stufen.reduce((a, k) => (rang(k) > rang(a) ? k : a), stufen[0]);
  const teils = schlechteste !== beste ? `<span class="teils">teils ${esc(STUFEN[schlechteste].kurz)}</span>` : '';
  return `<span class="segmente" aria-hidden="true"><span class="haupt seg-${beste}" ` +
    `style="--hell:${verlauf(stufen, 'hell')}"><span class="wort">${esc(STUFEN[beste].kurz)}</span>${teils}</span></span>`;
}

/** Sichtbare Zeichen plus Text fuer Screenreader. */
function bewertungMarke(stufen, { gross = false } = {}) {
  return `<span class="marke${gross ? ' marke-gross' : ''}">${segmenteHtml(stufen)}</span>` +
    `<span class="unsichtbar">${esc(bewertungText(stufen))}</span>`;
}

// ---------------------------------------------------------------- Legende

function legendeHtml() {
  return `<div class="legende" role="group" aria-labelledby="legende-titel">
    <h3 id="legende-titel" class="legende-titel">Legende</h3>
    <ul>${REIHENFOLGE.map(k => `<li><span class="marke"><span class="segmente"><span class="haupt seg-${k}" style="--hell:${STUFEN[k].hell}">${STUFEN[k].text}</span></span></span></li>`).join('')}</ul>
    <p>Jedes Feld nennt die beste Bewertung. „teils bedingt“ und ein Farbverlauf heißen: Innerhalb der Spalte
      ändert sich die Bewertung, links für Häuser mit geringerem, rechts für Häuser mit höherem Heizwärmebedarf.</p>
    <ul class="legende-ergaenzung">
      <li><span class="haken-marke" aria-hidden="true">✓✓</span> sehr empfehlenswert</li>
      <li><span class="haken-marke" aria-hidden="true">✓</span> empfehlenswert</li>
      <li><span class="haken-marke" aria-hidden="true">–</span> nicht empfehlenswert</li>
    </ul>
  </div>`;
}

// ---------------------------------------------------------------- Matrix

function matrixBauen() {
  const tabelle = $('matrix');
  const { haustypen, zusatzspalten, gruppen, systeme } = daten;
  const ww = zusatzspalten.filter(z => z.gruppe === 'warmwasser').length;
  const strom = zusatzspalten.length - ww;

  const info = (schluessel, titel) =>
    `<button type="button" class="info-knopf" data-info="${schluessel}" aria-label="Erklärung: ${esc(titel)}">i</button>`;

  const kopf1 = `<tr>
    <td class="ecke" rowspan="2"></td>
    <th scope="colgroup" colspan="${haustypen.length}" class="gruppe">${esc(gruppen.haustypen.titel)}<sup><a href="#fn-2" aria-label="Anmerkung 2: Heizwärmebedarf">2</a></sup> ${info('haustypen', gruppen.haustypen.titel)}</th>
    <th scope="colgroup" colspan="${ww + strom}" class="gruppe gruppe-zusatz">${esc(gruppen.ergaenzung.titel)} ${info('ergaenzung', gruppen.ergaenzung.titel)}</th>
  </tr>`;
  const kopf2 = `<tr>${haustypen.map((h, i) => `<th scope="col" data-spalte="${i}" class="haustyp-kopf">
      <span class="kopf-name">${trennbar(h.name)}${h.fussnote ? `<sup><a href="#fn-${h.fussnote}" aria-label="Anmerkung ${h.fussnote}">${h.fussnote}</a></sup>` : ''}</span>
      <span class="kopf-klasse">${plakette(h, i)}</span>
      <span class="kopf-werte"><span class="kopf-hwb"><span class="ohne-umbruch">${esc(h.hwb)}</span> <span class="ohne-umbruch">kWh/(m²·a)</span></span>
      ${haustypInfo(i)}</span>
    </th>`).join('')}
    ${zusatzspalten.map((z, i) => `<th scope="col" data-spalte="${haustypen.length + i}" class="zusatz-kopf"><span class="kopf-name">${trennbar(z.name)}</span>${SYMBOLE[z.name] || ''}</th>`).join('')}
  </tr>`;

  const zeilen = systeme.map((s, si) => `<tr>
    <th scope="row" class="system">
      <button type="button" class="system-knopf" data-system="${si}">${SYSTEM_SYMBOLE[s.name] || ''}<span class="system-text">
        <span class="system-name">${esc(s.name)}</span>${s.beschreibung ? `<span class="system-beschreibung">${esc(s.beschreibung)}</span>` : ''}
      </span></button>${s.fussnote ? `<sup><a href="#fn-${s.fussnote}" aria-label="Anmerkung ${s.fussnote}">${s.fussnote}</a></sup>` : ''}
    </th>
    ${s.bewertungen.map((b, hi) => `<td data-spalte="${hi}" class="bewertung">
      <button type="button" class="feld" data-system="${si}" data-haustyp="${hi}" >
        ${segmenteHtml(b.stufen)}
        <span class="unsichtbar">${esc(bewertungText(b.stufen))}. Begründung anzeigen</span>
      </button></td>`).join('')}
    ${s.zusatz.map((z, zi) => `<td data-spalte="${haustypen.length + zi}" class="zusatz">${zusatzErklaerung(s, zi)
      ? `<button type="button" class="zusatz-knopf" data-system="${si}" data-zusatz="${zi}">
        <span class="zusatz-wort" aria-hidden="true">${esc(ZUSATZ[z].zeichen)}</span><span class="zusatz-i" aria-hidden="true">i</span>
        <span class="unsichtbar">${esc(ZUSATZ[z].text)}. Erklärung anzeigen</span></button>`
      : `<span class="zusatz-wort" aria-hidden="true">${esc(ZUSATZ[z].zeichen)}</span><span class="unsichtbar">${esc(ZUSATZ[z].text)}</span>`}</td>`).join('')}
  </tr>`).join('');

  // Feste Spaltenbreiten: sonst machen lange Verlaeufe einzelne Spalten breit.
  const spalten = `<colgroup><col class="sp-system">${haustypen.map(() => '<col class="sp-haustyp">').join('')}` +
    `${zusatzspalten.map(() => '<col class="sp-zusatz">').join('')}</colgroup>`;
  tabelle.insertAdjacentHTML('beforeend', `${spalten}<thead>${kopf1}${kopf2}</thead><tbody>${zeilen}</tbody>`);
  $('legende-matrix').innerHTML = legendeHtml();
  // Ueberschriften im Tabellenkopf gleich hoch machen, damit Symbole, kWh-Werte
  // und i-Knoepfe auf einer Linie stehen, egal wie viele Zeilen ein Titel braucht.
  const kopfAngleichen = () => {
    const namen = [...tabelle.querySelectorAll('thead .kopf-name')];
    namen.forEach(n => { n.style.minHeight = '0'; });
    const hoehe = Math.max(...namen.map(n => n.offsetHeight));
    namen.forEach(n => { n.style.minHeight = `${hoehe}px`; });
  };
  kopfAngleichen();
  if (document.fonts) document.fonts.ready.then(kopfAngleichen);
  let kopfWarten;
  addEventListener('resize', () => { clearTimeout(kopfWarten); kopfWarten = setTimeout(kopfAngleichen, 100); });
  kartenBauen();

  // Spalte hervorheben, solange Maus oder Fokus darin ist (Zeile macht CSS).
  const markieren = ziel => {
    const zelle = ziel && ziel.closest('[data-spalte]');
    const spalte = zelle ? zelle.dataset.spalte : null;
    for (const z of tabelle.querySelectorAll('.spalte-aktiv')) z.classList.remove('spalte-aktiv');
    if (spalte !== null) for (const z of tabelle.querySelectorAll(`[data-spalte="${spalte}"]`)) z.classList.add('spalte-aktiv');
  };
  tabelle.addEventListener('pointerover', e => markieren(e.target));
  tabelle.addEventListener('pointerleave', () => markieren(document.activeElement));
  tabelle.addEventListener('focusin', e => markieren(e.target));
  tabelle.addEventListener('focusout', () => setTimeout(() => {
    if (!tabelle.contains(document.activeElement)) markieren(null);
  }));
}

/** Gesamte Matrix fuer schmale Bildschirme: je System eine Karte mit den
 *  fünf Bewertungen. Kein Querscrollen, Lesereihenfolge wie gesprochen.
 *  Per CSS wird je nach Breite nur Tabelle oder Karten gezeigt. */
function kartenBauen() {
  const { haustypen, zusatzspalten, systeme, gruppen } = daten;
  const schluessel = `<div class="karten-schluessel">
    <h3 class="karten-schluessel-titel">${esc(gruppen.haustypen.titel)}
      <button type="button" class="info-knopf" data-info="haustypen" aria-label="Erklärung: ${esc(gruppen.haustypen.titel)}">i</button></h3>
    <ul>${haustypen.map((h, i) => `<li>${plakette(h, i)} <span>${esc(h.name)}
      <span class="karten-hwb">(${esc(h.hwb)} kWh/(m²·a))</span></span> ${haustypInfo(i)}</li>`).join('')}</ul>
  </div>`;
  const karten = systeme.map((s, si) => `<section class="karte" aria-labelledby="karte-${si}">
    <h3 class="karte-titel" id="karte-${si}"><button type="button" class="system-knopf" data-system="${si}">${SYSTEM_SYMBOLE[s.name] || ''}<span class="system-text">
      <span class="system-name">${esc(s.name)}</span>${s.beschreibung ? `<span class="system-beschreibung">${esc(s.beschreibung)}</span>` : ''}
    </span></button></h3>
    <ul class="karte-bewertungen">${s.bewertungen.map((b, hi) => `<li>
      ${plakette(haustypen[hi], hi)}
      <span class="karte-haustyp" aria-hidden="true">${esc(haustypen[hi].name)}</span>
      <button type="button" class="feld" data-system="${si}" data-haustyp="${hi}" >
        ${segmenteHtml(b.stufen)}
        <span class="unsichtbar">${esc(haustypName(haustypen[hi]))}: ${esc(bewertungText(b.stufen))}. Begründung anzeigen</span>
      </button></li>`).join('')}</ul>
    ${s.zusatz.some(Boolean) ? `<dl class="karte-zusatz">${zusatzspalten.map((z, zi) => s.zusatz[zi]
      ? `<div><dt>${esc(z.name)}</dt><dd>${esc(ZUSATZ[s.zusatz[zi]].text)}</dd></div>` : '').join('')}</dl>` : ''}
  </section>`).join('');
  $('matrix-karten').innerHTML = schluessel + karten;
}

// ---------------------------------------------------------- Nach Haustyp

function haustypWahlBauen() {
  // Der Info-Knopf steht neben dem label, nicht darin: sonst wuerde ein Klick
  // darauf zugleich den Haustyp waehlen.
  $('haustypen').innerHTML = daten.haustypen.map((h, i) => `
    <div class="haustyp-kachel">
      <label class="haustyp">
        <input type="radio" name="haustyp" value="${i}">
        <span class="haustyp-text">
          <span class="haustyp-klasse">${plakette(h, i)}</span>
          <span class="haustyp-name">${trennbar(haustypName(h))}</span>
          <span class="haustyp-unter">${esc(h.zusatz)}</span>
          <span class="haustyp-details">${kennwertHtml(h)}</span>
        </span>
      </label>
      ${haustypInfo(i)}
    </div>`).join('');
  $('haustypen').addEventListener('change', e => {
    zustand.haustyp = Number(e.target.value);
    ergebnisZeichnen();
    adresseSchreiben();
  });
}

function ergebnisZeichnen() {
  const ziel = $('ergebnis');
  const hi = zustand.haustyp;
  for (const r of document.querySelectorAll('input[name="haustyp"]')) r.checked = Number(r.value) === hi;
  if (hi === null) {
    ziel.innerHTML = '<p class="leer">Bitte oben einen Haustyp wählen.</p>';
    return;
  }
  const h = daten.haustypen[hi];
  // Eingeordnet nach der besten Bewertung innerhalb der Spalte.
  const gruppen = new Map(REIHENFOLGE.map(k => [k, []]));
  daten.systeme.forEach((s, si) => {
    const b = s.bewertungen[hi];
    const beste = b.stufen.reduce((a, k) => (STUFEN[k].rang < STUFEN[a].rang ? k : a), b.stufen[0]);
    gruppen.get(beste).push({ s, si, b });
  });

  const teile = [`<h3 class="ergebnis-titel">Heizsysteme für: ${esc(haustypName(h))}</h3>
    <p class="ergebnis-unter">${kennwertHtml(h)}. Eingeordnet nach der besten Bewertung in dieser
      Spanne; ändert sich die Bewertung innerhalb der Spanne, steht das dabei.</p>`];
  if (h.hinweis) teile.push(hinweisHtml(h.hinweis).outerHTML);
  for (const [k, liste] of gruppen) {
    if (!liste.length) continue;
    const kopf = (s, b) => `${bewertungMarke(b.stufen)}
          <span class="eintrag-symbol">${SYSTEM_SYMBOLE[s.name] || ''}</span>
          <span class="eintrag-name"><span>${esc(s.name)}</span></span>
          ${s.beschreibung ? `<span class="eintrag-beschreibung">${esc(s.beschreibung)}</span>` : ''}
          ${b.stufen.length > 1 ? `<span class="eintrag-verlauf">${esc(bewertungText(b.stufen))}</span>` : ''}`;
    // Eingebettet (feste Rahmenhoehe, kein Hilfsskript): Begruendung im Dialog
    // statt Aufklappen, damit die Seite nicht laenger wird als der Rahmen.
    const eintraege = liste.map(({ s, si, b }) => EINGEBETTET
      ? `<li><div class="system-eintrag">
        <button type="button" class="eintrag-knopf" data-system="${si}" data-haustyp="${hi}">
          ${kopf(s, b)}<span class="unsichtbar">. Begründung anzeigen</span>
        </button></div></li>`
      : `<li>
      <details class="system-eintrag">
        <summary>
          ${kopf(s, b)}
        </summary>
        <div class="eintrag-inhalt" data-system="${si}" data-haustyp="${hi}"></div>
      </details></li>`).join('');
    const titel = `${STUFEN[k].text} <span class="anzahl">(${liste.length})</span>`;
    // „Technisch nicht sinnvoll“ standardmaessig eingeklappt. Die
    // Ueberschrift steht ausserhalb von summary, sonst verliert sie ihre Rolle.
    const liste_html = `<ul class="systemliste">${eintraege}</ul>`;
    teile.push(`<section class="stufe stufe-${k}"><h4 class="stufe-titel">${titel}</h4>${k === 'sinnlos'
      ? `<details class="gruppe-sinnlos"${EINGEBETTET ? ' open' : ''}><summary>Anzeigen</summary>${liste_html}</details>`
      : liste_html}</section>`);
  }
  ziel.innerHTML = teile.join('');
  // Inhalte erst beim Aufklappen fuellen: haelt die Liste schlank.
  for (const d of ziel.querySelectorAll('.system-eintrag')) {
    d.addEventListener('toggle', () => {
      const inhalt = d.querySelector('.eintrag-inhalt');
      if (d.open && !inhalt.childElementCount) {
        inhalt.append(...detailInhalt(Number(inhalt.dataset.system), Number(inhalt.dataset.haustyp), { mitBewertung: false }));
      }
    });
  }
}

// ----------------------------------------------------------------- Dialog

/* Prinzipskizzen zu einzelnen Systemen. Erscheinen unter dem Systemtext;
 * fuer Screenreader steht die Beschreibung in aria-label. Nicht massstaeblich. */
const BODEN = '#f6ead8', WASSER = '#d3deef', GRAU = '#6b6b6b';
const TXT = 'font-size="11" fill="#0d0d0d" stroke="none"';
const HAUS_SK = `<path d="M126 36 160 12l34 24M132 32v28h56V32" stroke="${B}" stroke-width="2.5"/>
  <rect x="148" y="42" width="24" height="14" rx="2" stroke="${B}" stroke-width="2"/>
  <text x="160" y="52.5" text-anchor="middle" font-size="9" font-weight="700" fill="${B}" stroke="none">WP</text>`;
function pfeil(x1, y1, x2, y2, farbe) {
  const w = Math.atan2(y2 - y1, x2 - x1), a = 4.5;
  const p = d => `${(x2 - a * Math.cos(w + d)).toFixed(1)} ${(y2 - a * Math.sin(w + d)).toFixed(1)}`;
  return `<path d="M${x1} ${y1}L${x2} ${y2}M${p(0.6)}L${x2} ${y2}L${p(-0.6)}" stroke="${farbe}" stroke-width="2"/>`;
}
function lueftung(mitFussboden) {
  const welle = 'l4-4 4 4 4-4 4 4 4-4 4 4';
  return `
  <path d="M60 44 160 8l100 36M66 41v99h188V41" stroke="${B}" stroke-width="2.5"/>
  <path d="M0 140h320" stroke="#8a6d3b" stroke-width="1.5"/>
  <rect x="116" y="86" width="88" height="28" rx="3" stroke="${B}" stroke-width="2"/>
  <text x="160" y="104" text-anchor="middle" font-size="10" font-weight="700" fill="${B}" stroke="none">${mitFussboden ? 'Kombigerät' : 'Lüftung + WP'}</text>
  ${pfeil(14, 94, 114, 94, B)}${pfeil(114, 108, 14, 108, GRAU)}
  ${pfeil(134, 84, 100, 64, O)}${pfeil(220, 64, 186, 84, GRAU)}
  ${mitFussboden ? `<path d="M72 134h8${welle}h104${welle}h12" stroke="${O}" stroke-width="2"/>` : ''}
  <g ${TXT}>
    <text x="14" y="88">Außenluft</text><text x="14" y="122">Fortluft</text>
    <text x="74" y="60">Zuluft, warm</text><text x="200" y="60">Abluft</text>
    ${mitFussboden ? '<text x="72" y="128">Fußbodenheizung</text>' : ''}
  </g>`;
}
const SKIZZEN = {
  'Erdreich-Wärmepumpe': {
    text: 'Skizze: Ein Haus mit Wärmepumpe. Links liegt ein Flächenkollektor als Rohrschlange in 1,2 bis 2 Meter '
      + 'Tiefe, rechts führt eine Erdsonde senkrecht bis zu 200 Meter tief ins Erdreich. Beide nehmen Wärme aus dem '
      + 'Boden auf.',
    unter: 'Zwei Möglichkeiten: Flächenkollektor (links, vor allem im Neubau) oder Erdsonde (rechts, auch im Bestand). Nicht maßstäblich.',
    svg: `<svg viewBox="0 0 320 172" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <rect x="0" y="60" width="320" height="112" fill="${BODEN}"/>
      <path d="M0 60h320" stroke="#8a6d3b" stroke-width="1.5"/>${HAUS_SK}
      <path d="M148 52h-6v34H22v6h96v6H22v6h120V56h6" stroke="${B}" stroke-width="2"/>
      <path d="M172 52h52v108h6V58h-58" stroke="${B}" stroke-width="2"/>
      ${pfeil(44, 132, 44, 114, O)}${pfeil(84, 132, 84, 114, O)}
      ${pfeil(198, 130, 218, 130, O)}${pfeil(198, 152, 218, 152, O)}${pfeil(258, 130, 238, 130, O)}${pfeil(258, 152, 238, 152, O)}
      <g ${TXT}>
        <text x="22" y="150" font-weight="700">Flächenkollektor</text><text x="22" y="164">in 1,2–2 m Tiefe</text>
        <text x="242" y="86" font-weight="700">Erdsonde</text><text x="242" y="100">bis 200 m tief</text>
      </g>
    </svg>`,
  },
  'Grundwasser-Wärmepumpe': {
    text: 'Skizze: Ein Haus mit Wärmepumpe. Links fördert ein Förderbrunnen (Saugbrunnen) Grundwasser nach oben, die Wärmepumpe '
      + 'entzieht ihm Wärme, rechts fließt das abgekühlte Wasser über einen Schluckbrunnen zurück ins Grundwasser.',
    unter: 'Zwei Brunnen: Der Förderbrunnen (Saugbrunnen) entnimmt das Wasser, der Schluckbrunnen gibt es abgekühlt zurück. Nicht maßstäblich.',
    svg: `<svg viewBox="0 0 320 172" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <rect x="0" y="60" width="320" height="112" fill="${BODEN}"/>
      <path d="M0 118q10-4 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0V172H0Z" fill="${WASSER}"/>
      <path d="M0 60h320" stroke="#8a6d3b" stroke-width="1.5"/>${HAUS_SK}
      <path d="M148 50H48v108M172 50h100v108" stroke="${B}" stroke-width="2.5"/>
      ${pfeil(58, 150, 58, 126, B)}${pfeil(262, 126, 262, 150, B)}
      ${pfeil(22, 146, 40, 146, O)}
      <g ${TXT}>
        <text x="56" y="84" font-weight="700">Förder-/Saugbrunnen</text><text x="56" y="98">Wasser nach oben</text>
        <text x="264" y="84" text-anchor="end" font-weight="700">Schluckbrunnen</text><text x="264" y="98" text-anchor="end">Wasser zurück</text>
        <text x="160" y="160" text-anchor="middle">Grundwasser, etwa 10 °C</text>
      </g>
    </svg>`,
  },
  'Gas-Hybridgerät': {
    text: 'Skizze: Im Haus stehen ein Gas-Brennwertkessel und ein Heizkörper, draußen eine Außenluft-Wärmepumpe. '
      + 'Die Wärmepumpe deckt den Großteil der Heizwärme, der Gaskessel springt an kalten Tagen ein.',
    unter: 'Die Wärmepumpe heizt den Großteil des Jahres, der Gaskessel hilft an kalten Tagen.',
    svg: `<svg viewBox="0 0 320 172" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <path d="M40 48 120 12l80 36M46 45v83h148V45" stroke="${B}" stroke-width="2.5"/>
      <path d="M0 128h320" stroke="#8a6d3b" stroke-width="1.5"/>
      <rect x="60" y="70" width="36" height="46" rx="3" stroke="${B}" stroke-width="2"/>
      <path d="M78 110c-5 0-7-6-3-10 0 3 2 4 3 2-1-4 2-7 4-8-1 4 3 6 2 10-1 4-3 6-6 6Z" stroke="${O}" stroke-width="1.6"/>
      <text x="78" y="84" text-anchor="middle" font-size="10" font-weight="700" fill="${B}" stroke="none">Gas</text>
      <rect x="128" y="88" width="44" height="24" rx="2" stroke="${B}" stroke-width="2"/>
      <path d="M137 88v24M146 88v24M155 88v24M164 88v24" stroke="${B}" stroke-width="1.5"/>
      <path d="M140 80q2-3 0-6t0-6M160 80q2-3 0-6t0-6" stroke="${O}" stroke-width="1.6"/>
      <rect x="226" y="86" width="56" height="42" rx="3" stroke="${B}" stroke-width="2"/>
      <circle cx="248" cy="107" r="12" stroke="${B}" stroke-width="2"/><path d="M248 95v24M236 107h24" stroke="${B}" stroke-width="1.5"/>
      <path d="M96 108h32M172 104h54" stroke="${B}" stroke-width="2"/>
      <g ${TXT}>
        <text x="60" y="146" font-weight="700">Gaskessel</text><text x="60" y="160">an kalten Tagen</text>
        <text x="200" y="146" font-weight="700">Wärmepumpe</text><text x="200" y="160">den Großteil des Jahres</text>
      </g>
    </svg>`,
  },
  'Kombigerät': {
    text: 'Skizze: Ein Kombigerät im Haus saugt Außenluft an, gewinnt die Wärme aus der verbrauchten Abluft zurück '
      + 'und gibt warme Zuluft in die Räume. Den Großteil der Wärme verteilt es über eine Fußbodenheizung.',
    unter: 'Lüftung, Heizung und Warmwasser in einem Gerät. Nicht maßstäblich.',
    svg: `<svg viewBox="0 0 320 152" fill="none" stroke-linecap="round" stroke-linejoin="round">${lueftung(true)}</svg>`,
  },
  'Passivhaussystem': {
    text: 'Skizze: Ein Lüftungsgerät mit kleiner Wärmepumpe saugt Außenluft an, gewinnt die Wärme aus der '
      + 'verbrauchten Abluft zurück und heizt das Haus allein über die warme Zuluft, ohne Heizkörper.',
    unter: 'Geheizt wird nur über die Zuluft, Heizkörper gibt es keine. Nicht maßstäblich.',
    svg: `<svg viewBox="0 0 320 152" fill="none" stroke-linecap="round" stroke-linejoin="round">${lueftung(false)}</svg>`,
  },
};

function skizzeHtml(name) {
  const s = SKIZZEN[name];
  if (!s) return null;
  const fig = document.createElement('figure');
  fig.className = 'skizze';
  fig.innerHTML = s.svg.replace('<svg ', `<svg role="img" aria-label="${esc(s.text)}" `) +
    `<figcaption>${esc(s.unter)}</figcaption>`;
  return fig;
}

/** Hinweiskasten eines Systems (z. B. Nahwaerme: Gibt es bei mir ein Waermenetz?). */
function systemHinweisHtml(s) {
  if (!s.hinweis) return null;
  const div = document.createElement('div');
  div.className = 'system-hinweis';
  if (s.hinweis.titel) {
    const h = document.createElement('h3');
    h.className = 'detail-zwischen';
    h.textContent = s.hinweis.titel;
    div.append(h);
  }
  div.append(erklaerungHtml(s.hinweis.text));
  return div;
}

/** Hinweis eines Haustyps (z. B. Sanierungs-Check beim unsanierten Altbau). */
function hinweisHtml(html) {
  const div = erklaerungHtml(html);
  div.classList.add('haustyp-hinweis');
  return div;
}

/** Inhalt fuer System x Haustyp: Begruendung, Zusatzempfehlungen, System. */
function detailInhalt(si, hi, { mitBewertung = true } = {}) {
  const s = daten.systeme[si];
  const b = s.bewertungen[hi];
  const teile = [];
  if (mitBewertung) {
    const p = document.createElement('p');
    p.className = 'detail-bewertung';
    p.innerHTML = `${bewertungMarke(b.stufen, { gross: true })} <span aria-hidden="true">${esc(bewertungText(b.stufen))}</span>`;
    teile.push(p);
  }
  if (b.erklaerung) teile.push(erklaerungHtml(b.erklaerung));
  // Prinzipskizze gleich sichtbar, nicht erst unter „Über das System“
  const sk = skizzeHtml(s.name);
  if (sk) teile.push(sk);
  // In der Liste „Nach Haustyp“ steht der Hinweis schon einmal oben
  if (mitBewertung && daten.haustypen[hi].hinweis) teile.push(hinweisHtml(daten.haustypen[hi].hinweis));

  const zusatz = document.createElement('dl');
  zusatz.className = 'detail-zusatz';
  daten.zusatzspalten.forEach((z, i) => {
    if (!s.zusatz[i]) return;
    const dt = document.createElement('dt');
    dt.textContent = z.name;
    const dd = document.createElement('dd');
    dd.textContent = ZUSATZ[s.zusatz[i]].text;
    zusatz.append(dt, dd);
    // Zweites dd zum selben dt, ueber die ganze Breite
    if (zusatzErklaerung(s, i)) {
      const text = document.createElement('dd');
      text.className = 'zusatz-text';
      text.append(erklaerungHtml(zusatzErklaerung(s, i)));
      zusatz.append(text);
    }
  });
  if (zusatz.childElementCount) {
    const h = document.createElement('h3');
    h.className = 'detail-zwischen';
    h.textContent = 'Kombination mit Sonnenenergie';
    teile.push(h, zusatz);
  }
  if (systemHinweisHtml(s)) teile.push(systemHinweisHtml(s));
  if (s.links && s.links.length) teile.push(mehrDazu(s.links));
  if (s.erklaerung) {
    const mehr = document.createElement('details');
    mehr.className = 'detail-system';
    mehr.innerHTML = `<summary>Über das System: ${esc(s.name)}</summary>`;
    mehr.append(erklaerungHtml(s.erklaerung));
    teile.push(mehr);
  }
  return teile;
}

let dialogAusloeser = null;
function dialogOeffnen(titel, inhalt, ausloeser) {
  const d = $('dialog');
  $('dialog-titel').textContent = titel;
  $('dialog-inhalt').replaceChildren(...inhalt);
  dialogAusloeser = ausloeser;
  d.showModal();
  dialogInSicht();
  d.querySelector('.dialog-zu').focus({ preventScroll: true });
}

function dialogEinrichten() {
  const d = $('dialog');
  d.querySelector('.dialog-zu').addEventListener('click', () => d.close());
  // Klick auf den abgedunkelten Hintergrund schliesst
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => { if (dialogAusloeser) dialogAusloeser.focus(); });

  document.addEventListener('click', e => {
    const ek = e.target.closest('.eintrag-knopf');
    if (ek) {
      const si = Number(ek.dataset.system), hi = Number(ek.dataset.haustyp);
      dialogOeffnen(`${daten.systeme[si].name}: ${haustypName(daten.haustypen[hi])}`, detailInhalt(si, hi), ek);
      return;
    }
    const feld = e.target.closest('.feld');
    if (feld) {
      const si = Number(feld.dataset.system), hi = Number(feld.dataset.haustyp);
      const h = daten.haustypen[hi];
      dialogOeffnen(`${daten.systeme[si].name}: ${haustypName(h)}`, detailInhalt(si, hi), feld);
      return;
    }
    const hk = e.target.closest('[data-haustyp-info]');
    if (hk) {
      const h = daten.haustypen[Number(hk.dataset.haustypInfo)];
      const unter = document.createElement('p');
      unter.className = 'detail-unter';
      unter.textContent = h.zusatz;
      const wert = document.createElement('p');
      wert.className = 'detail-bewertung';
      wert.innerHTML = kennwertHtml(h);
      const text = document.createElement('p');
      text.textContent = h.tooltip;
      dialogOeffnen(h.name, [unter, wert, text], hk);
      return;
    }
    const zk = e.target.closest('.zusatz-knopf');
    if (zk) {
      const s = daten.systeme[Number(zk.dataset.system)];
      const zi = Number(zk.dataset.zusatz);
      const p = document.createElement('p');
      p.className = 'detail-bewertung';
      p.textContent = ZUSATZ[s.zusatz[zi]].text;
      dialogOeffnen(`${s.name}: ${daten.zusatzspalten[zi].name}`,
        [p, erklaerungHtml(zusatzErklaerung(s, zi))], zk);
      return;
    }
    const sys = e.target.closest('.system-knopf');
    if (sys) {
      const s = daten.systeme[Number(sys.dataset.system)];
      const inhalt = [];
      if (s.beschreibung) {
        const p = document.createElement('p');
        p.className = 'detail-unter';
        p.textContent = s.beschreibung;
        inhalt.push(p);
      }
      inhalt.push(erklaerungHtml(s.erklaerung));
      const sk = skizzeHtml(s.name);
      if (sk) inhalt.push(sk);
      if (systemHinweisHtml(s)) inhalt.push(systemHinweisHtml(s));
      if (s.links && s.links.length) inhalt.push(mehrDazu(s.links));
      dialogOeffnen(s.name, inhalt, sys);
      return;
    }
    const info = e.target.closest('.info-knopf');
    if (info) {
      const g = daten.gruppen[info.dataset.info];
      const inhalt = [erklaerungHtml(g.erklaerung)];
      if (g.links && g.links.length) inhalt.push(mehrDazu(g.links));
      dialogOeffnen(g.titel.replace(/ …$/, ''), inhalt, info);
    }
  });
}

// --------------------------------------------------------- Ansicht, Adresse

function ansichtSetzen(ansicht) {
  zustand.ansicht = ansicht;
  for (const k of document.querySelectorAll('.ansicht-knopf')) {
    k.setAttribute('aria-pressed', String(k.dataset.ansicht === ansicht));
  }
  $('ansicht-haustyp').hidden = ansicht !== 'haustyp';
  $('ansicht-matrix').hidden = ansicht !== 'matrix';
  // Tabellenkopf erst messbar, wenn die Matrix sichtbar ist
  if (ansicht === 'matrix') dispatchEvent(new Event('resize'));
}

function adresseLesen() {
  const p = new URLSearchParams(location.search);
  const a = p.get('ansicht');
  const h = parseInt(p.get('haustyp'), 10);
  if (h >= 0 && h < daten.haustypen.length) zustand.haustyp = h;
  // Ohne Vorgabe: auf schmalen Bildschirmen die Liste, sonst die Matrix.
  return a === 'matrix' || a === 'haustyp' ? a : (SCHMAL.matches || zustand.haustyp !== null ? 'haustyp' : 'matrix');
}

// „In neuem Fenster oeffnen“ (nur eingebettet sichtbar) zeigt dieselbe Ansicht als volle Seite
function neuesFensterSetzen() {
  const p = new URLSearchParams();
  p.set('ansicht', zustand.ansicht);
  if (zustand.ansicht === 'haustyp' && zustand.haustyp !== null) p.set('haustyp', zustand.haustyp);
  $('neues-fenster').href = `${location.pathname}?${p}`;
}

function adresseSchreiben() {
  const p = new URLSearchParams();
  if (EINGEBETTET) p.set('eingebettet', '1');
  p.set('ansicht', zustand.ansicht);
  if (zustand.ansicht === 'haustyp' && zustand.haustyp !== null) p.set('haustyp', zustand.haustyp);
  history.replaceState(null, '', `${location.pathname}?${p}`);
  neuesFensterSetzen();
}

// ------------------------------------------------------------------ Einbettung
// Im iframe einer anderen Seite (?eingebettet=1) meldet die Matrix ihre Hoehe an
// die Elternseite, damit der Rahmen mitwaechst. Die Elternseite meldet zurueck,
// welcher Teil des Rahmens gerade sichtbar ist; dort erscheinen die Dialoge.
// Das passende Skript fuer die Elternseite steht in oeffentlich/einbinden.html.
const EINGEBETTET = document.documentElement.classList.contains('eingebettet') && window.parent !== window;
let sicht = null; // { oben, hoehe } in Pixeln innerhalb des Rahmens

function anElternseite(nachricht) {
  window.parent.postMessage({ quelle: 'heizungsmatrix', ...nachricht }, '*');
}

function dialogInSicht() {
  const d = $('dialog');
  if (!EINGEBETTET || !d.open) return;
  const rand = 16;
  if (!sicht) {
    // Statische Einbindung ohne einbinden.js: Die Elternseite meldet nicht, was
    // sichtbar ist. Sichtbar ist aber das angeklickte Feld, also dort oeffnen.
    if (!dialogAusloeser) return;
    // Dialogkopf mit Schliessen-Knopf auf Hoehe des Feldes, damit er sicher im Bild ist.
    // Der Rahmen ist hoch genug (feste Hoehe ca. 2400 px): Dialog in voller Laenge
    // zeigen, ohne eigenen Scrollbalken; gelesen wird mit dem Scrollen der Seite.
    const hoehe = innerHeight - 2 * rand;
    d.style.maxHeight = `${hoehe}px`;
    const feldOben = dialogAusloeser.getBoundingClientRect().top;
    const oben = Math.min(feldOben - 8, innerHeight - Math.min(d.offsetHeight, hoehe) - rand);
    d.style.margin = `${Math.max(rand, oben)}px auto auto`;
    return;
  }
  const hoehe = Math.max(200, sicht.hoehe - 2 * rand);
  d.style.maxHeight = `${hoehe}px`;
  d.style.margin = `${Math.max(rand, sicht.oben + rand)}px auto auto`;
}

function einbettungEinrichten() {
  if (!EINGEBETTET) return;
  let zuletzt = 0;
  const melden = () => {
    // Hoehe des Inhalts, nicht des Fensters (scrollHeight waere nie kleiner als der Rahmen)
    const hoehe = Math.ceil(document.body.getBoundingClientRect().height);
    if (hoehe !== zuletzt) { zuletzt = hoehe; anElternseite({ typ: 'hoehe', hoehe }); }
  };
  new ResizeObserver(melden).observe(document.body);
  melden();
  addEventListener('message', e => {
    if (e.source !== window.parent || !e.data || e.data.quelle !== 'heizungsmatrix-eltern') return;
    if (e.data.typ === 'sicht') {
      sicht = { oben: Number(e.data.oben) || 0, hoehe: Number(e.data.hoehe) || innerHeight };
      dialogInSicht();
    }
  });
  // Sprunglinks (Anmerkungen, „Zum Inhalt“): die Elternseite scrollt, der Rahmen selbst nicht
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    const ziel = a && document.getElementById(decodeURIComponent(a.hash.slice(1)));
    if (!ziel) return;
    e.preventDefault();
    anElternseite({ typ: 'springen', y: Math.round(ziel.getBoundingClientRect().top + scrollY) });
    ziel.setAttribute('tabindex', '-1');
    ziel.focus({ preventScroll: true });
  });
  anElternseite({ typ: 'bereit' });
}

// ------------------------------------------------------------------ Start

function weiterBauen() {
  if (!daten.weiterlesen || !daten.weiterlesen.length) return;
  $('weiter-links').innerHTML = linklisteHtml(daten.weiterlesen);
  $('weiter').hidden = false;
}

function fussnotenBauen() {
  $('fussnoten').innerHTML = Object.entries(daten.fussnoten)
    .map(([n, t]) => `<li id="fn-${n}" value="${n}">${esc(t)}</li>`).join('');
}

function euSterne() {
  // 12 Sterne im Kreis, wie in der Flagge der Europaeischen Union
  const g = $('sterne');
  const stern = (cx, cy, r) => {
    const p = [];
    for (let i = 0; i < 10; i++) {
      const w = -Math.PI / 2 + i * Math.PI / 5;
      const rr = i % 2 ? r * 0.382 : r;
      p.push(`${(cx + rr * Math.cos(w)).toFixed(1)},${(cy + rr * Math.sin(w)).toFixed(1)}`);
    }
    return `<polygon points="${p.join(' ')}"/>`;
  };
  let s = '';
  for (let i = 0; i < 12; i++) {
    const w = i * Math.PI / 6;
    s += stern(405 + 180 * Math.sin(w), 270 - 180 * Math.cos(w), 30);
  }
  g.innerHTML = s;
}

async function starten() {
  euSterne();
  // Feste Links auf die EWO-Webseite (Logo, Fusszeile)
  for (const a of document.querySelectorAll('a[href]')) if (EWO_SEITE.test(a.href)) linkEinstellen(a);
  try {
    const antwort = await fetch('daten/matrix.json');
    if (!antwort.ok) throw new Error(antwort.statusText);
    daten = await antwort.json();
  } catch (f) {
    $('inhalt').insertAdjacentHTML('afterbegin',
      '<p class="hinweis" role="alert">Die Daten der Matrix konnten nicht geladen werden. Bitte die Seite neu laden.</p>');
    return;
  }
  matrixBauen();
  haustypWahlBauen();
  weiterBauen();
  fussnotenBauen();
  dialogEinrichten();
  einbettungEinrichten();
  ansichtSetzen(adresseLesen());
  neuesFensterSetzen();
  ergebnisZeichnen();
  for (const k of document.querySelectorAll('.ansicht-knopf')) {
    k.addEventListener('click', () => { ansichtSetzen(k.dataset.ansicht); adresseSchreiben(); });
  }
}

starten();
