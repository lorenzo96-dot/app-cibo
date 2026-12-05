// Fase 15: più foto per ingredienti e tabella, con anteprima, giro, riquadro da leggere e «togli». Tutto resta sul telefono.
import { leggiTestoFoto, preparaImmagine } from './ocr.js';
import { unisciTesti } from './testo_ocr.js';
import { cosaManca, leggiNumeri } from './foto.js';
import { CAMPI_TABELLA, controllaTabella } from './nutrienti.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...figli) => { const e = Object.assign(document.createElement(tag), props); e.append(...figli); return e; };
const GRUPPI = ['ingredienti', 'tabella'];
const stato = { ingredienti: [], tabella: [], aMano: false, manca: { ingredienti: true, tabella: true } };
let coda = Promise.resolve(); // una lettura alla volta

export function preparaFoto(base) {
  for (const g of GRUPPI) { for (const f of stato[g]) f.tolta = true; stato[g] = []; }
  stato.aMano = false; stato.manca = cosaManca(base);
  const m = stato.manca;
  for (const g of GRUPPI) $(`gruppo-${g}`).hidden = !m[g];
  $('foto-intro').textContent = m.ingredienti && m.tabella ? 'Aggiungi le foto: una o più per gli ingredienti, una o più per la tabella nutrizionale.'
    : m.ingredienti ? 'Aggiungi una o più foto dell’elenco ingredienti.' : m.tabella ? 'Aggiungi una o più foto della tabella nutrizionale.' : 'Non manca niente.';
  $('testo-etichetta').value = ''; $('nome-manuale').value = base?.nome ?? '';
  $('ocr-avviso').textContent = 'Puoi anche scrivere gli ingredienti a mano.';
  $('parole-incerte').replaceChildren(); $('rifai-testo').hidden = true; $('tabella-avvisi').replaceChildren(); $('base-tabella').value = '100 g';
  for (const [k] of CAMPI_TABELLA) $(`v-${k}`).value = '';
  for (const g of GRUPPI) disegna(g);
}

function disegna(g) {
  const lista = $(`gruppo-${g}`).querySelector('.lista-foto');
  lista.replaceChildren(...stato[g].map((f, i) => {
    f.titolo.textContent = `Foto ${i + 1}: ${g === 'ingredienti' ? 'ingredienti' : 'tabella nutrizionale'}`;
    return f.scheda;
  }));
  const piene = stato[g].length > 0;
  $(`gruppo-${g}`).querySelector('[data-apri="camera"]').textContent = piene ? 'Aggiungi un’altra foto' : 'Scatta una foto';
}

async function anteprima(f) {
  try {
    const c = await preparaImmagine(f.file, { rotazione: f.rotazione, contrasto: 'no', scala: { minimo: 0, fattore: 1, massimo: 1200 } });
    f.img.src = c.toDataURL('image/jpeg', 0.85);
  } catch { f.nota.textContent = 'Foto non leggibile: toglila e scegline un’altra.'; }
}

// Riquadro disegnato col dito o col mouse sopra l'anteprima.
function riquadro(f, zona, cornice) {
  let da = null;
  const punto = e => { const r = f.img.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
  const mostra = () => {
    cornice.hidden = !f.ritaglio; if (!f.ritaglio) return;
    const [x, y, w, h] = f.ritaglio; Object.assign(cornice.style, { left: `${x * 100}%`, top: `${y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` });
  };
  zona.addEventListener('pointerdown', e => { e.preventDefault(); zona.setPointerCapture?.(e.pointerId); da = punto(e); });
  zona.addEventListener('pointermove', e => { if (!da) return; const a = punto(e); f.ritaglio = [Math.min(da[0], a[0]), Math.min(da[1], a[1]), Math.abs(a[0] - da[0]), Math.abs(a[1] - da[1])]; mostra(); });
  const fine = () => { if (!da) return; da = null; if (f.ritaglio && (f.ritaglio[2] < 0.05 || f.ritaglio[3] < 0.03)) f.ritaglio = null; mostra(); f.leggi.textContent = f.ritaglio ? 'Leggi il riquadro' : 'Leggi tutta la foto'; };
  zona.addEventListener('pointerup', fine); zona.addEventListener('pointercancel', fine);
  f.azzera = () => { f.ritaglio = null; mostra(); f.leggi && (f.leggi.textContent = 'Leggi tutta la foto'); };
}

function aggiungi(g, file) {
  const f = { file, rotazione: 0, ritaglio: null, testo: '', incerte: [], letta: false, tolta: false };
  f.img = el('img', { alt: `Anteprima foto ${g === 'ingredienti' ? 'degli ingredienti' : 'della tabella'}`, draggable: false });
  f.titolo = el('p', { className: 'titolo-foto' });
  f.nota = el('p', { className: 'piccolo nota-foto' });
  const cornice = el('span', { className: 'cornice', hidden: true });
  const zona = el('div', { className: g === 'ingredienti' ? 'zona ritagliabile' : 'zona' }, f.img, cornice);
  const gira = el('button', { type: 'button', className: 'neutro gira', textContent: 'Gira' });
  const togli = el('button', { type: 'button', className: 'neutro togli', textContent: 'Togli' });
  const tasti = el('div', { className: 'riga' });
  if (g === 'ingredienti') {
    riquadro(f, zona, cornice);
    f.leggi = el('button', { type: 'button', className: 'leggi', textContent: 'Leggi tutta la foto' });
    f.leggi.addEventListener('click', () => leggiFoto(f));
    tasti.append(f.leggi);
    f.nota.textContent = 'Per leggere bene: disegna col dito un riquadro stretto attorno agli ingredienti, poi tocca «Leggi».';
  }
  tasti.append(gira, togli);
  f.scheda = el('div', { className: 'scheda-foto' }, f.titolo, zona, f.nota, tasti);
  gira.addEventListener('click', () => { f.rotazione = (f.rotazione + 90) % 360; f.azzera?.(); anteprima(f); });
  togli.addEventListener('click', () => {
    f.tolta = true; stato[g] = stato[g].filter(x => x !== f); disegna(g);
    if (g === 'ingredienti' && f.letta) { if (stato.aMano) $('rifai-testo').hidden = false; else componiTesto(); }
  });
  stato[g].push(f); disegna(g); anteprima(f);
}

function componiTesto() {
  $('testo-etichetta').value = unisciTesti(stato.ingredienti.map(f => f.testo));
  stato.aMano = false; $('rifai-testo').hidden = true; mostraIncerte();
}
function mostraIncerte() {
  const parole = [...new Set(stato.ingredienti.flatMap(f => f.incerte))];
  const box = $('parole-incerte'); box.replaceChildren();
  if (!parole.length) return;
  box.append('Parole lette con poca sicurezza, controllale: ');
  for (const p of parole) box.append(el('mark', { textContent: p }), ' ');
}

function leggiFoto(f) {
  f.leggi.disabled = true; f.nota.textContent = 'Lettura sul telefono in corso…';
  const richiesta = { ritaglio: f.ritaglio, rotazione: f.rotazione };
  coda = coda.then(async () => {
    if (f.tolta) return;
    const r = await leggiTestoFoto(f.file, richiesta);
    if (f.tolta) return;
    f.leggi.disabled = false;
    if (r === null) { f.nota.textContent = 'Riconoscimento locale non disponibile. Trascrivi gli ingredienti a mano.'; return; }
    if (!r.testo) { f.nota.textContent = 'Non ho letto niente. Prova un riquadro più stretto o una foto più nitida, oppure scrivi a mano.'; return; }
    const prima = !f.letta;
    Object.assign(f, { testo: r.testo, incerte: r.incerte, letta: true });
    f.nota.textContent = 'Letta. Il testo è qui sotto.';
    $('ocr-avviso').textContent = 'Controlla e correggi il testo prima di confermare: il lettore può sbagliare parole e numeri.';
    if (!stato.aMano) componiTesto();
    else if (prima) { $('testo-etichetta').value = unisciTesti([$('testo-etichetta').value, r.testo]); mostraIncerte(); }
    else $('rifai-testo').hidden = false; // non si cancellano le correzioni fatte a mano senza chiedere
  }).catch(() => { f.leggi.disabled = false; f.nota.textContent = 'Lettura non riuscita. Trascrivi a mano.'; });
}

export function campiTabella() { return leggiNumeri(Object.fromEntries(CAMPI_TABELLA.map(([k]) => [k, $(`v-${k}`).value]))); }
function controlla() {
  const { valori, errati } = campiTabella();
  const avvisi = [...errati.map(n => n.startsWith('Frutta') ? 'Frutta e verdura: scrivi un numero da 0 a 100 (per esempio 35), oppure lascia vuoto.' : `${n}: scrivi solo il numero (per esempio 6,3). Se c’è «<» o non si legge, lascia vuoto.`), ...controllaTabella(valori)];
  $('tabella-avvisi').replaceChildren(...avvisi.map(a => el('li', { textContent: a })));
}

// Per l'archivio: foto ridotte, girate come nell'anteprima.
export async function fotoDaSalvare() {
  const tutte = [...stato.ingredienti, ...stato.tabella];
  const out = [];
  for (const f of tutte) {
    const c = await preparaImmagine(f.file, { rotazione: f.rotazione, contrasto: 'no', scala: { minimo: 0, fattore: 1, massimo: 1600 } });
    out.push(c.toDataURL('image/jpeg', 0.8));
  }
  return out;
}
export const mancaOra = () => stato.manca;

export function avviaFoto() {
  const griglia = $('campi-tabella');
  for (const [k, nome, unita] of CAMPI_TABELLA) {
    const i = el('input', { id: `v-${k}`, inputMode: 'decimal', autocomplete: 'off' });
    i.addEventListener('input', controlla);
    griglia.append(el('label', { htmlFor: `v-${k}`, textContent: `${nome} (${unita})` }), i);
  }
  for (const g of GRUPPI) {
    const gruppo = $(`gruppo-${g}`);
    for (const fonte of ['camera', 'galleria']) {
      const input = gruppo.querySelector(`input[data-fonte="${fonte}"]`);
      gruppo.querySelector(`[data-apri="${fonte}"]`).addEventListener('click', () => input.click());
      input.addEventListener('change', () => { for (const file of input.files) aggiungi(g, file); input.value = ''; });
    }
  }
  $('testo-etichetta').addEventListener('input', () => { stato.aMano = true; });
  $('rifai-testo').addEventListener('click', componiTesto);
}
