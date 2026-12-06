// Fase 14 (D1356): la ricerca per nome non mostra i prodotti senza dati sufficienti per il voto (ingredienti leggibili, Nutri-Score, NOVA). Criteri B in work/app-cibo-fase14-20261202/CRITERI.md della Control Room.
import { costruisciScheda, normalizzaRisultato } from './motore.js';
import { calcolaVoto } from './voto.js';
import { completaDati } from './completa.js';
export const CAMPI_RICERCA = 'code,product_name,product_name_it,generic_name_it,generic_name,brands,lang,categories,ingredients_text,ingredients_text_it,ingredients_text_en,nutriscore_grade,nova_group,image_front_small_url,image_front_thumb_url';
const CAMPI_PRODOTTO = 'code,categories_tags,nutriments,serving_size,lang,ingredients_text,ingredients_text_it,ingredients_text_en,nutriscore_grade,nova_group';
export const MASSIMO_MOSTRATI = 10;
const sufficienti = s => { if (!s.trovato) return { ok: false, serveTabella: false }; completaDati(s); const v = calcolaVoto(s); return { ok: v.voto !== null, serveTabella: v.voto === null && v.mancanti.length === 1 && v.mancanti[0] === 'Nutri-Score' }; };
const daRisultato = (h, regole) => costruisciScheda({ status: 1, product: { ...h, categories_tags: h.categories } }, regole);
// hits: risultati della ricerca; scaricaProdotto(url): fetch del prodotto singolo (solo per chi ha gli ingredienti ma non il Nutri-Score: la ricerca non porta la tabella nutrizionale).
export async function filtraRisultati(hits, regole, scaricaProdotto) {
  const esiti = hits.map(h => ({ h, ...sufficienti(daRisultato(h, regole)) }));
  await Promise.all(esiti.filter(e => !e.ok && e.serveTabella).slice(0, 12).map(async e => {
    try {
      const r = await scaricaProdotto(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(e.h.code)}.json?fields=${CAMPI_PRODOTTO}`);
      if (!r.ok) return;
      const prod = (await r.json())?.product; if (!prod) return;
      e.ok = sufficienti(costruisciScheda({ status: 1, product: { ...e.h, ...prod, categories_tags: prod.categories_tags ?? e.h.categories } }, regole)).ok;
    } catch { /* servizio fermo: resta nascosto */ }
  }));
  const mostrati = []; let nascosti = 0;
  for (const e of esiti) {
    if (mostrati.length >= MASSIMO_MOSTRATI) break;
    if (e.ok) mostrati.push(normalizzaRisultato(e.h)); else nascosti++;
  }
  return { mostrati, nascosti };
}
// v52 (D1557, ricerca con frase): voto per ogni risultato, senza tagliare a 10. Stessi criteri di filtraRisultati; restituisce solo chi ha il voto, con il motivo in una riga.
const valuta = s => { if (!s.trovato) return null; completaDati(s); return calcolaVoto(s); };
const soloNutri = v => v && v.voto === null && v.mancanti.length === 1 && v.mancanti[0] === 'Nutri-Score';
export async function valutaRisultati(hits, regole, scaricaProdotto) {
  const esiti = hits.map(h => ({ h, v: valuta(daRisultato(h, regole)) }));
  await Promise.all(esiti.filter(e => soloNutri(e.v)).slice(0, 12).map(async e => {
    try {
      const r = await scaricaProdotto(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(e.h.code)}.json?fields=${CAMPI_PRODOTTO}`);
      if (!r.ok) return;
      const prod = (await r.json())?.product; if (!prod) return;
      const v = valuta(costruisciScheda({ status: 1, product: { ...e.h, ...prod, categories_tags: prod.categories_tags ?? e.h.categories } }, regole));
      if (v) e.v = v;
    } catch { /* servizio fermo: resta senza voto */ }
  }));
  return esiti.filter(e => e.v && e.v.voto !== null).map(e => ({
    h: e.h, risultato: normalizzaRisultato(e.h), voto: e.v.voto, fascia: e.v.fascia,
    scansioni: Number(e.h.unique_scans_n) || 0,
    motivo: e.v.componenti.map(c => c.testo).join(' · ')
  }));
}
export const righeNascosti = (n, mostrati) => (n === 0 ? '' : `${n} ${n === 1 ? 'prodotto nascosto' : 'prodotti nascosti'} perché senza dati sufficienti`);
