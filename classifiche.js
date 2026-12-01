// Classifiche per tipologia (fase 6, criteri C in CRITERI.md). Solo ricerca pubblica di Open Food Facts, prodotti venduti in Italia.
import { costruisciScheda } from './motore.js';
import { calcolaVoto } from './voto.js';
import { nomiNegozi } from './negozi.js';
import { idoneo } from './idoneita.js';
const URL_RICERCA = 'https://search.openfoodfacts.org/search';
const CAMPI = 'categories,countries,stores,code,nutriments,nutriscore_data,product_name,product_name_it,generic_name_it,generic_name,brands,lang,ingredients_text,ingredients_text_it,ingredients_text_en,nutriscore_grade,nova_group,additives_tags,allergens_tags,image_front_small_url,image_front_thumb_url';
export const DIMENSIONE_BLOCCO = 10;
const T = (id, nome, tags, escludi = []) => ({ id, nome, tags, escludi });
// Tag verificati con una misura del 01/12/2026 (almeno 20 prodotti italiani con Nutri-Score per ogni tag; CRITERI.md fase 8, T1 e T2).
export const TIPOLOGIE = [
  { id: 'pasta', nome: 'Pasta', tag: 'en:pastas', sotto: [
    T('semola', 'Pasta secca di semola', ['en:durum-wheat-pasta'], ['en:egg-pastas', 'en:whole-durum-wheat-pasta', 'en:dried-wholemeal-pasta', 'en:fresh-pasta', 'en:stuffed-pastas', 'en:gluten-free-pasta']),
    T('integrale', 'Pasta integrale', ['en:whole-durum-wheat-pasta', 'en:dried-wholemeal-pasta']),
    T('uovo', "Pasta all'uovo", ['en:egg-pastas']), T('fresca', 'Pasta fresca', ['en:fresh-pasta']), T('ripiena', 'Pasta ripiena (ravioli, tortellini)', ['en:stuffed-pastas']),
    T('senzaglutine', 'Pasta senza glutine', ['en:gluten-free-pasta']), T('gnocchi', 'Gnocchi', ['en:gnocchi'])] },
  { id: 'biscotti', nome: 'Biscotti', tag: 'en:biscuits', sotto: [T('cioccolato', 'Biscotti al cioccolato', ['en:chocolate-biscuits']), T('frollini', 'Frollini', ['en:shortbread-cookies']), T('wafer', 'Wafer', ['en:wafers'])] },
  { id: 'yogurt', nome: 'Yogurt', tag: 'en:yogurts', sotto: [T('bianco', 'Yogurt bianco', ['en:plain-yogurts']), T('frutta', 'Yogurt alla frutta', ['en:fruit-yogurts']), T('greco', 'Yogurt greco', ['en:greek-style-yogurts']), T('magro', 'Yogurt magro', ['en:low-fat-yogurts'])] },
  { id: 'sughi', nome: 'Sughi', tag: 'en:sauces', sotto: [T('pomodoro', 'Sughi di pomodoro', ['en:tomato-sauces']), T('pesto', 'Pesto', ['en:pestos'])] },
  { id: 'creme', nome: 'Creme spalmabili', tag: 'en:spreads', sotto: [T('nocciole', 'Creme alle nocciole e al cioccolato', ['en:hazelnut-spreads', 'en:chocolate-spreads'])] },
  { id: 'bibite', nome: 'Bevande', tag: 'en:beverages', sotto: [T('acqua', 'Acqua', ['en:waters']), T('succhi', 'Succhi di frutta', ['en:fruit-juices']), T('gassate', 'Bibite gassate', ['en:sodas'])] },
  { id: 'pane', nome: 'Pane e sostitutivi', tag: 'en:breads', sotto: [T('cassetta', 'Pane a cassetta', ['en:sliced-breads']), T('fette', 'Fette biscottate', ['en:rusks']), T('grissini', 'Grissini', ['en:breadsticks'])] },
  { id: 'formaggi', nome: 'Formaggi', tag: 'en:cheeses', sotto: [T('mozzarella', 'Mozzarella', ['en:mozzarella']), T('ricotta', 'Ricotta e mascarpone', ['en:ricotta', 'en:mascarpone']), T('grana', 'Parmigiano Reggiano e grana', ['en:parmigiano-reggiano']), T('stagionati', 'Formaggi stagionati', ['en:hard-cheeses']), T('freschi', 'Formaggi freschi', ['en:fresh-cheeses'])] },
  { id: 'cereali', nome: 'Cereali da colazione', tag: 'en:breakfast-cereals', sotto: [T('cornflakes', 'Corn flakes', ['en:corn-flakes']), T('barrette', 'Barrette ai cereali', ['en:cereal-bars'])] },
  { id: 'legumi', nome: 'Legumi', tag: 'en:legumes', sotto: [T('scatola', 'Legumi in scatola', ['en:canned-legumes']), T('ceci', 'Ceci', ['en:chickpeas']), T('lenticchie', 'Lenticchie', ['en:lentils'])] },
  { id: 'dolci', nome: 'Snack dolci', tag: 'en:sweet-snacks', sotto: [T('torte', 'Torte e merendine', ['en:cakes']), T('cornetti', 'Cornetti e croissant', ['en:croissants']), T('cioccolato', 'Cioccolato', ['en:chocolates'])] },
  { id: 'salumi', nome: 'Salumi', tags: ['en:hams', 'en:salami', 'en:mortadella', 'en:bresaola', 'en:sausages'], sotto: [T('prosciutto', 'Prosciutto', ['en:hams']), T('salame', 'Salame', ['en:salami']), T('mortadella', 'Mortadella', ['en:mortadella']), T('bresaola', 'Bresaola', ['en:bresaola'])] }
];
export const tagsDi = t => (t?.tags ?? (t?.tag ? [t.tag] : []));
export const sottotipi = t => (t?.sotto ?? []).map(s => ({ ...s, tag: s.tags[0] }));
// Cerca fra tipologie e sottotipi per id: «pasta» o «pasta:integrale».
export function trovaTipologia(id) {
  if (id === 'tutti') return TUTTI;
  const [a, b] = String(id).split(':'); const t = TIPOLOGIE.find(x => x.id === a);
  if (!t) return null; if (!b) return t;
  return sottotipi(t).find(s => s.id === b) ?? null;
}
export const TUTTI = { id: 'tutti', nome: 'Tutti i prodotti', tag: null };
// Testo libero ripulito: solo lettere e numeri, al massimo 6 parole; mai virgolette, parentesi o operatori della ricerca.
const PAROLE_VUOTE = new Set(['con', 'di', 'del', 'della', 'al', 'alla', 'e', 'ed', 'per', 'il', 'la', 'le', 'lo', 'un', 'una', 'i', 'gli', 'da', 'in', 'a', 'senza']);
export function clausolaTesto(testo) {
  const parole = String(testo ?? '').normalize('NFC').split(/[^\p{L}\p{N}]+/u).filter(w => w && !PAROLE_VUOTE.has(w.toLowerCase())).slice(0, 6);
  return parole.length ? ` AND (${parole.join(' ')})` : '';
}
const tagDi = t => tagsDi(t);
export function clausolaCategoria(t) {
  const tg = tagDi(t); if (!tg.length) return '';
  const pos = tg.length === 1 ? `categories:"${tg[0]}"` : `(${tg.map(x => `categories:"${x}"`).join(' OR ')})`;
  return `${pos}${(t.escludi ?? []).map(x => ` AND NOT categories:"${x}"`).join('')} AND `;
}
export function categoriaCorrisponde(t, categorie) {
  const tg = tagDi(t); if (!tg.length) return true;
  const c = Array.isArray(categorie) ? categorie : [];
  return tg.some(x => c.includes(x)) && !(t.escludi ?? []).some(x => c.includes(x));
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
export async function cercaClassifica(tipologia, regole, scarica, { pagine = 3, pausa = 400, testo = '' } = {}) {
  const trovati = new Map(); let errore = '';
  try {
    for (let p = 1; p <= pagine; p++) {
      const q = `${clausolaCategoria(tipologia)}countries:"en:italy"${clausolaTesto(testo)} AND nutriscore_grade:(a OR b OR c OR d OR e)`;
      const r = await scarica(`${URL_RICERCA}?q=${encodeURIComponent(q)}&page_size=100&page=${p}&fields=${CAMPI}`);
      if (!r.ok) throw new Error(`servizio non disponibile (${r.status})`);
      const hits = (await r.json()).hits ?? [];
      for (const h of hits) {
        const codice = String(h.code ?? '');
        if (!codice || trovati.has(codice)) continue;
        if (!categoriaCorrisponde(tipologia, h.categories)) continue; // la ricerca è per parole: serve il tag esatto
        if (!idoneo(h)) continue; // solo mercato italiano con prova forte e dati completi (fase 8, I1 e C1)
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
