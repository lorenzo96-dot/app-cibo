// Alternative: stessa categoria Open Food Facts (la più specifica è obbligatoria, fase 14), FODMAP non peggiore e voto più alto (criteri A in CRITERI.md). Solo API pubblica di OFF.
import { costruisciScheda } from './motore.js';
import { calcolaVoto } from './voto.js';
import { idoneo } from './idoneita.js';
const URL_RICERCA = 'https://search.openfoodfacts.org/search';
const CAMPI = 'categories,countries,stores,code,nutriments,nutriscore_data,product_name,product_name_it,generic_name_it,generic_name,brands,lang,ingredients_text,ingredients_text_it,ingredients_text_en,nutriscore_grade,nova_group,additives_tags,allergens_tags,image_front_small_url,image_front_url,image_front_thumb_url';
export const MINIMO_MIGLIORAMENTO = 10;
const ORDINE_FODMAP = { rosso: 0, arancione: 1, grigio: 2, verde: 3 };

export function motivoAlternativa(base, alt) {
  const m = [];
  const ordine = { rosso: 0, arancione: 1, grigio: 2, verde: 3 };
  if ((ordine[alt.fodmap?.stato] ?? 1) > (ordine[base.fodmap?.stato] ?? 1)) m.push('FODMAP migliore');
  if ('ABCDE'.indexOf(String(alt.nutriscore).toUpperCase()) >= 0 && ('ABCDE'.indexOf(String(base.nutriscore).toUpperCase()) < 0 || 'ABCDE'.indexOf(String(alt.nutriscore).toUpperCase()) < 'ABCDE'.indexOf(String(base.nutriscore).toUpperCase()))) m.push(`Nutri-Score ${String(alt.nutriscore).toUpperCase()}`);
  if (Number(alt.nova) >= 1 && (!(Number(base.nova) >= 1) || Number(alt.nova) < Number(base.nova))) m.push(`NOVA ${alt.nova}`);
  return m.length ? `Meglio per: ${m.join(', ')}.` : 'Voto complessivo più alto.';
}

// D1369: famiglia d'uso (dolce, salato, ecc.). La categoria OFF piu specifica puo essere larga (es. «biscuits-and-crackers» contiene sia biscotti sia crackers): senza questo controllo un biscotto riceveva crackers come alternativa.
const NEUTRI = new Set(['en:biscuits-and-crackers', 'en:snacks', 'en:meals', 'en:cereals-and-potatoes', 'en:cereals-and-their-products', 'en:plant-based-foods', 'en:plant-based-foods-and-beverages', 'en:foods', 'en:groceries', 'en:beverages-and-beverages-preparations']);
const FAMIGLIE = [ // ordine: la prima che corrisponde vince (salato prima di dolce: «rice-cakes» e «crackers» non sono dolci)
  ['salato', /cracker|salty-snack|appetizer|aperitif|breadstick|grissin|chips|crisps|pretzel|savou?ry|rice-cake|taralli|puffed|popcorn/],
  ['bevande', /beverage|drink|juice|soda|water|wine|beer|coffee|tea|infusion|nectar|spirit|liquor/],
  ['dolce', /biscuit|cookie|wafer|cake|sweet-snack|frollin|pastr|croissant|brioche|cantucci|canestrelli|plumcake|madeleine|dessert|confection|chocolate|candy|candies|sweet/],
  ['latticini', /dairy|milk|yogh?urt|cheese|cream|butter|kefir|ricotta|mozzarella/],
  ['carne-pesce', /meat|fish|seafood|sausage|ham|salami|poultry|beef|pork|tuna|salmon|charcuterie/],
  ['ortofrutta', /fruit|vegetable|legume|salad|tomato|potato|nut|nuts|seed/],
  ['pane-pasta', /bread|pasta|noodle|rice|flour|cereal|semolina/],
  ['condimenti', /sauce|condiment|oil|vinegar|spice|dressing|spread|jam|honey/],
];
const FORTI = new Set(['dolce', 'salato', 'bevande', 'latticini', 'carne-pesce']);
const NOME_DOLCE = /biscott|frollin|cookie|wafer|merend|plumcake|cantucci|brioche|croissant|cornett/i;
const NOME_SALATO = /cracker|grissin|taralli|schiacciat|crostini|salatin|patatine|chips/i;
export function famigliaUso(tags, nome = '') {
  if (NOME_SALATO.test(nome)) return 'salato'; // il nome vince sulle categorie: su Open Food Facts alcuni «crackers» sono catalogati come biscotti (es. 8057741688297)
  if (NOME_DOLCE.test(nome)) return 'dolce';
  const t = (Array.isArray(tags) ? tags : []).filter(x => typeof x === 'string' && !NEUTRI.has(x));
  for (let i = t.length - 1; i >= 0; i--) for (const [f, re] of FAMIGLIE) if (re.test(t[i])) return f; // dal piu specifico al piu largo
  return null;
}
// true se l'alternativa puo stare accanto al prodotto: stessa famiglia d'uso, oppure una delle due non e determinabile (e non c'e contrasto dolce/salato)
export function stessaFamiglia(base, cand) {
  const fb = famigliaUso(base.tags, base.nome), fc = famigliaUso(cand.tags, cand.nome);
  if (fb && fc) return fb === fc || !FORTI.has(fb) || !FORTI.has(fc); // contrasto solo fra famiglie nette; ortofrutta, pane-pasta e condimenti sono troppo miste per scartare
  return !((fb === 'dolce' && fc === 'salato') || (fb === 'salato' && fc === 'dolce'));
}
const tagCategorie = categorie => (Array.isArray(categorie) ? categorie : []).filter(t => /^en:[a-z0-9-]+$/.test(t)).slice(-3).reverse();

async function candidati(tagList, soloItalia, scarica) {
  const q = `${tagList.map(t => `categories:"${t}"`).join(' AND ')}${soloItalia ? ' AND countries:"en:italy"' : ''} AND nutriscore_grade:(a OR b OR c OR d OR e)`;
  const url = `${URL_RICERCA}?q=${encodeURIComponent(q)}&page_size=60&fields=${CAMPI}`;
  const r = await scarica(url);
  if (!r.ok) throw new Error(`servizio ${r.status}`);
  return (await r.json()).hits ?? [];
}

// scheda: la scheda corrente (con .categorie, .codice, .fodmap, .nutriscore, .nova). Ritorna fino a 5 alternative, mai un errore.
export async function cercaAlternative(scheda, regole, scarica, massimo = 5) {
  const trovati = new Map();
  const votoBase = calcolaVoto(scheda).voto;
  if (votoBase === null) return []; // fase 12: senza voto completo non c'è un confronto
  const tags = tagCategorie(scheda.categorie ?? scheda.categorie_tags);
  const metti = hits => {
    for (const h of hits) {
      const s = costruisciScheda({ status: 1, product: h }, regole);
      const codice = String(h.code ?? '');
      const cat = Array.isArray(h.categories) ? h.categories : [];
      if (!tags.length || !cat.includes(tags[0]) || (tags.length > 1 && !tags.slice(1).some(t => cat.includes(t)))) continue; // fase 14: la categoria più specifica è obbligatoria, più un'altra delle ultime 3 se il prodotto ne ha due o più
      if (!stessaFamiglia({ tags: scheda.categorie ?? scheda.categorie_tags, nome: scheda.nome }, { tags: cat, nome: s.nome })) continue; // D1369: biscotti con biscotti, mai crackers
      if (!idoneo(h)) continue; // solo mercato italiano con prova forte e dati completi (fase 8)
      if (!s.trovato || !codice || codice === String(scheda.codice) || trovati.has(codice)) continue;
      if (!String(s.ingredienti ?? '').trim() || s.nutriscore === 'non determinabile' || s.fodmap.stato === 'rosso') continue;
      if ((ORDINE_FODMAP[s.fodmap.stato] ?? 1) < (ORDINE_FODMAP[scheda.fodmap?.stato] ?? 1)) continue; // mai una compatibilità FODMAP meno verificata (parere 01/12)
      if (s.fodmap.lingua_non_coperta) continue; // analisi non affidabile: mai proposta
      const v = calcolaVoto(s);
      if (v.mancanti.length) continue; // dato mancante: non basta per dire «meglio»
      if (v.voto < votoBase + MINIMO_MIGLIORAMENTO) continue;
      trovati.set(codice, { codice, nome: s.nome || 'Senza nome', marca: (Array.isArray(h.brands) ? h.brands.join(', ') : String(h.brands ?? '')).replace(/(^|,\s*)[a-z]{2}:/gi, '$1'), foto: h.image_front_small_url || h.image_front_thumb_url || '', voto: v.voto, fascia: v.fascia, fodmap: s.fodmap, nutriscore: s.nutriscore, nova: s.nova, italia: true, motivo: motivoAlternativa(scheda, s) });
    }
  };
  try {
    // La ricerca di OFF è per parole, quindi si ricontrolla qui. Fase 14: si cerca solo nella categoria più specifica (le più larghe portavano prodotti di altro uso). Il filtro idoneo() richiede l'Italia fra i paesi: la seconda ricerca senza Italia non può dare nulla di valido.
    if (tags.length) metti(await candidati([tags[0]], true, scarica));
  } catch { /* rete assente o servizio fermo: nessuna alternativa, la scheda resta intera */ }
  return [...trovati.values()].sort((a, b) => (ORDINE_FODMAP[b.fodmap.stato] ?? 1) - (ORDINE_FODMAP[a.fodmap.stato] ?? 1) || b.voto - a.voto).slice(0, massimo);
}
