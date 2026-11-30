// Profilo personale per gruppo FODMAP (Per te 20 = A, versione D di fase2/PARERE_ARANCIONE.md).
// Resta sul telefono; il colore del prodotto si ricalcola dal profilo, le regole e le fonti non cambiano.
export const GRUPPI = ['fruttosio', 'mannitolo', 'sorbitolo', 'lattosio', 'fruttani', 'gos'];
export const STATI = ['non_verificato', 'da_evitare', 'tollerato_poco', 'tollerato'];
export const FASI = ['eliminazione', 'reintroduzione', 'personalizzazione'];
export const PROFILO_PREDEFINITO = Object.freeze({ fase: 'eliminazione', gruppi: Object.freeze(Object.fromEntries(GRUPPI.map(g => [g, 'non_verificato']))) });

const GRUPPI_REGOLA = {
  R01: ['fruttani'], R02: ['fruttani'], R03: ['gos'], R04: ['fruttani'], R05: ['gos', 'fruttani'], R06: ['fruttani'],
  R08: ['fruttosio'], R10: ['lattosio'], R10b: ['lattosio'], R10c: ['lattosio'],
  R11: ['fruttosio', 'sorbitolo'], R11b: ['fruttosio', 'sorbitolo'], R12: ['mannitolo']
};
// Parere di ChatGPT (PARERE.md, parte 2): anguria, cachi e pesca hanno anche fruttani; i legumi (R05, sopra) anche.
const FRUTTA_CON_FRUTTANI = /(anguria|cocomero|pasteque|sandia|wassermelone|watermelon|cachi|kaki|persimmon|pesca|pesche|peach|melocoton|durazno|pfirsich|nettarin|nectarin|nektarin)/;
// Anguria: anche mannitolo (parere ChatGPT, PARERE2.md).
const FRUTTA_CON_MANNITOLO = /(anguria|cocomero|pasteque|sandia|wassermelone|watermelon)/;
const semplice = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const gruppiMotivo = m => {
  if (m.regola === 'R09') {
    const t = semplice(m.termine);
    if (t.includes('mannit') || t.includes('manit') || t === 'e421') return ['mannitolo'];
    if (t.includes('sorbit') || t === 'e420') return ['sorbitolo'];
    return []; // maltitolo, xilitolo, isomalto, eritritolo, polioli generici: nessun gruppo del profilo li copre, mai verdi
  }
  const base = GRUPPI_REGOLA[m.regola] ?? [];
  if (m.regola !== 'R11' && m.regola !== 'R11b') return base;
  const t = semplice(m.termine);
  const extra = [...(FRUTTA_CON_FRUTTANI.test(t) ? ['fruttani'] : []), ...(FRUTTA_CON_MANNITOLO.test(t) ? ['mannitolo'] : [])];
  return [...base, ...extra];
};

export function normalizzaProfilo(x) {
  const fase = FASI.includes(x?.fase) ? x.fase : 'eliminazione';
  const gruppi = {};
  for (const g of GRUPPI) gruppi[g] = STATI.includes(x?.gruppi?.[g]) ? x.gruppi[g] : 'non_verificato';
  return { fase, gruppi };
}

const PESO = { verde: 0, arancione: 1, rosso: 2 };
function coloreGruppo(stato, livelloRegola) {
  if (stato === 'da_evitare') return 'rosso';
  if (stato === 'tollerato_poco') return 'arancione';
  if (stato === 'tollerato') return 'verde';
  return livelloRegola; // non verificato: mai un rosso declassato senza dati, in nessuna fase (parere ChatGPT, parte 2)
}

export function applicaProfilo(fodmap, profilo) {
  const p = normalizzaProfilo(profilo);
  const motivi = (fodmap.motivi ?? []).map(m => {
    const gruppi = gruppiMotivo(m);
    if (!gruppi.length) return { ...m, colore: m.livello === 'rosso' ? 'rosso' : 'arancione' };
    const colori = gruppi.map(g => coloreGruppo(p.gruppi[g], m.livello));
    return { ...m, colore: colori.reduce((a, b) => PESO[b] > PESO[a] ? b : a) };
  });
  if (!motivi.length) return { ...fodmap, motivi };
  let stato = motivi.reduce((a, m) => PESO[m.colore] > PESO[a] ? m.colore : a, 'verde');
  let messaggio = stato === 'rosso' ? 'Ingredienti da evitare secondo il tuo profilo (o a rischio, se il profilo non li conosce ancora).'
    : stato === 'arancione' ? 'Ingredienti da valutare: quantità o tolleranza ancora da verificare nel tuo profilo.'
    : 'Gruppi tollerati nel tuo profilo. Non è una certificazione low FODMAP: conta anche la porzione.';
  if (fodmap.lingua_non_coperta && stato === 'verde') { stato = 'arancione'; messaggio = fodmap.messaggio; }
  return { ...fodmap, stato, messaggio, motivi };
}

const NUTRI = { A: '#1e8f4e', B: '#85bb2f', C: '#f2c500', D: '#ee8100', E: '#e63e11' };
export function coloreNutriscore(lettera) {
  const l = String(lettera ?? '').toUpperCase();
  return NUTRI[l] ? { lettera: l, colore: NUTRI[l] } : { lettera: '?', colore: '#8a8a8a' };
}
