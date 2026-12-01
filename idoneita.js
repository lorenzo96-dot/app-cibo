// Fase 8 (D1305): chi può entrare in classifiche e alternative. Criteri I e C in work/app-cibo-fase8-20261201/CRITERI.md della Control Room.
import { nomiNegozi, NEGOZI } from './negozi.js';
const norm = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const lista = v => (Array.isArray(v) ? v : []);
export const haItalia = p => lista(p?.countries).includes('en:italy') || lista(p?.countries_tags).includes('en:italy');
// Ritorna 'ean' | 'lingua' | 'catena' | '' (nessuna prova forte). Senza Italia fra i paesi: sempre ''.
export function provaItalia(p) {
  if (!haItalia(p)) return '';
  if (/^8[0-3]/.test(String(p.code ?? ''))) return 'ean';
  if (String(p.lang ?? '').toLowerCase() === 'it' && String(p.ingredients_text_it ?? '').trim()) return 'lingua';
  const catene = NEGOZI.map(n => n.id);
  if (nomiNegozi(p.stores).some(n => catene.some(c => norm(n).includes(c)))) return 'catena';
  return '';
}
const CAMPI_NUTRIENTI = ['energy', 'fat', 'saturated-fat', 'carbohydrates', 'sugars', 'fiber', 'proteins', 'salt'];
const num = v => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
export const MINIMO_VALORI = 4;
export function completezza(p) {
  const mancanti = [];
  if (!String(p?.ingredients_text_it || p?.ingredients_text || p?.ingredients_text_en || '').trim()) mancanti.push('ingredienti');
  if (!/^[a-e]$/i.test(String(p?.nutriscore_grade ?? ''))) mancanti.push('Nutri-Score');
  if (!/^[1-4]$/.test(String(p?.nova_group ?? ''))) mancanti.push('NOVA');
  if (!(p?.image_front_small_url || p?.image_front_thumb_url || p?.image_front_url)) mancanti.push('foto');
  const n = p?.nutriments ?? {};
  const trovati = new Set();
  for (const c of CAMPI_NUTRIENTI) if (c === 'energy' ? (num(n['energy-kcal_100g']) || num(n['energy-kj_100g'])) : num(n[`${c}_100g`])) trovati.add(c);
  // La ricerca di Open Food Facts non restituisce `nutriments`: i valori per 100 g del calcolo del Nutri-Score (nutriscore_data) sono la stessa fonte.
  const comp = p?.nutriscore_data?.components; const NS = { energy: 'energy', sugars: 'sugars', saturated_fat: 'saturated-fat', salt: 'salt', fiber: 'fiber', proteins: 'proteins' };
  if (comp) for (const k of [...lista(comp.negative), ...lista(comp.positive)]) if (NS[k?.id] && num(k.value)) trovati.add(NS[k.id]);
  const valori = trovati.size;
  if (valori < MINIMO_VALORI) mancanti.push(`valori nutrizionali (${valori} su 8, ne servono ${MINIMO_VALORI})`);
  return { ok: mancanti.length === 0, mancanti };
}
export const idoneo = p => !!provaItalia(p) && completezza(p).ok;
export const AVVISO_CLASSIFICA = 'Compaiono solo prodotti con prove di vendita in Italia e dati completi (ingredienti, Nutri-Score, NOVA, foto, valori nutrizionali). Gli altri si trovano cercando per codice o per nome, ma restano fuori dalle classifiche.';
// Avviso sulla scheda di un singolo prodotto (null se è idoneo).
export function avvisoScheda(p) {
  const motivi = [];
  if (!provaItalia(p)) motivi.push('mancano prove forti di vendita in Italia');
  const c = completezza(p); if (!c.ok) motivi.push(`dati incompleti: ${c.mancanti.join(', ')}`);
  return motivi.length ? `Non entra nelle classifiche né fra le alternative: ${motivi.join('; ')}.` : null;
}
