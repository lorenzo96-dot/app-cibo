// Classifiche per tipologia (fase 6, criteri C in CRITERI.md). Solo ricerca pubblica di Open Food Facts, prodotti venduti in Italia.
import { costruisciScheda } from './motore.js';
import { calcolaVoto } from './voto.js';
import { clausolaNegozio, negozioCorrisponde, nomiNegozi } from './negozi.js';
const URL_RICERCA = 'https://search.openfoodfacts.org/search';
const CAMPI = 'categories,countries,stores,code,product_name,product_name_it,generic_name_it,generic_name,brands,lang,ingredients_text,ingredients_text_it,ingredients_text_en,nutriscore_grade,nova_group,additives_tags,allergens_tags,image_front_small_url,image_front_thumb_url';
export const DIMENSIONE_BLOCCO = 10;
export const TIPOLOGIE = [
  { id: 'pasta', nome: 'Pasta', tag: 'en:pastas' }, { id: 'biscotti', nome: 'Biscotti', tag: 'en:biscuits' }, { id: 'yogurt', nome: 'Yogurt', tag: 'en:yogurts' },
  { id: 'sughi', nome: 'Sughi', tag: 'en:sauces' }, { id: 'creme', nome: 'Creme spalmabili', tag: 'en:spreads' }, { id: 'bibite', nome: 'Bevande', tag: 'en:beverages' },
  { id: 'pane', nome: 'Pane', tag: 'en:breads' }, { id: 'formaggi', nome: 'Formaggi', tag: 'en:cheeses' }, { id: 'cereali', nome: 'Cereali da colazione', tag: 'en:breakfast-cereals' },
  { id: 'legumi', nome: 'Legumi', tag: 'en:legumes' }, { id: 'dolci', nome: 'Snack dolci', tag: 'en:sweet-snacks' }, { id: 'salumi', nome: 'Salumi', tag: 'en:cured-meats' }
];
export const TUTTI = { id: 'tutti', nome: 'Tutti i prodotti', tag: null };
// Testo libero ripulito: solo lettere e numeri, al massimo 6 parole; mai virgolette, parentesi o operatori della ricerca.
const PAROLE_VUOTE = new Set(['con', 'di', 'del', 'della', 'al', 'alla', 'e', 'ed', 'per', 'il', 'la', 'le', 'lo', 'un', 'una', 'i', 'gli', 'da', 'in', 'a', 'senza']);
export function clausolaTesto(testo) {
  const parole = String(testo ?? '').normalize('NFC').split(/[^\p{L}\p{N}]+/u).filter(w => w && !PAROLE_VUOTE.has(w.toLowerCase())).slice(0, 6);
  return parole.length ? ` AND (${parole.join(' ')})` : '';
}
const attesa = ms => new Promise(r => setTimeout(r, ms));

function riga(h, s) {
  const v = calcolaVoto(s);
  return {
    codice: String(h.code), nome: s.nome || 'Senza nome', marca: (Array.isArray(h.brands) ? h.brands.join(', ') : String(h.brands ?? '')).replace(/(^|,\s*)[a-z]{2}:/gi, '$1'),
    foto: h.image_front_small_url || h.image_front_thumb_url || '', voto: v.voto, fascia: v.fascia, fodmap: s.fodmap,
    rischi: (s.fodmap.motivi ?? []).slice(0, 3).map(m => m.termine), nutriscore: String(s.nutriscore).toUpperCase(), nova: s.nova, negozi: nomiNegozi(h.stores)
  };
}
// Ritorna { righe (tutte, ordinate), errore }. Mai un'eccezione. Ritmo antiban: pausa fra una pagina e l'altra.
export async function cercaClassifica(tipologia, negozio, regole, scarica, { pagine = 3, pausa = 400, testo = '' } = {}) {
  const trovati = new Map(); let errore = '';
  try {
    for (let p = 1; p <= pagine; p++) {
      const q = `${tipologia.tag ? `categories:"${tipologia.tag}" AND ` : ''}countries:"en:italy"${clausolaNegozio(negozio)}${clausolaTesto(testo)} AND nutriscore_grade:(a OR b OR c OR d OR e)`;
      const r = await scarica(`${URL_RICERCA}?q=${encodeURIComponent(q)}&page_size=100&page=${p}&fields=${CAMPI}`);
      if (!r.ok) throw new Error(`servizio non disponibile (${r.status})`);
      const hits = (await r.json()).hits ?? [];
      for (const h of hits) {
        const codice = String(h.code ?? '');
        if (!codice || trovati.has(codice)) continue;
        if (tipologia.tag && !(Array.isArray(h.categories) ? h.categories : []).includes(tipologia.tag)) continue; // la ricerca è per parole: serve il tag esatto
        if (!(Array.isArray(h.countries) && h.countries.includes('en:italy'))) continue;
        if (!negozioCorrisponde(h.stores, negozio)) continue;
        const s = costruisciScheda({ status: 1, product: h }, regole);
        if (!s.trovato || !String(s.ingredienti ?? '').trim() || s.nutriscore === 'non determinabile') continue;
        if (s.fodmap.lingua_non_coperta) continue;
        if (calcolaVoto(s).provvisorio) continue;
        trovati.set(codice, riga(h, s));
      }
      if (hits.length < 100) break;
      if (p < pagine && pausa) await attesa(pausa);
    }
  } catch (e) { errore = e?.message || 'errore di rete'; }
  const righe = [...trovati.values()].sort((a, b) => b.voto - a.voto || a.nome.localeCompare(b.nome, 'it'));
  return { righe, errore };
}
// Pagina n (da 0) a blocchi di 10: { righe, ancora }.
export function blocco(righe, n, dim = DIMENSIONE_BLOCCO) {
  const fine = (n + 1) * dim;
  return { righe: righe.slice(n * dim, fine), ancora: righe.length > fine };
}
