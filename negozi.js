// Filtro per supermercato (fase 6). Il campo `stores` di Open Food Facts è testo libero scritto dagli utenti: incompleto, mai garanzia di vendita.
export const NEGOZI = [
  { id: 'eurospin', nome: 'Eurospin' }, { id: 'conad', nome: 'Conad' }, { id: 'esselunga', nome: 'Esselunga' }, { id: 'md', nome: 'MD' },
  { id: 'carrefour', nome: 'Carrefour' }, { id: 'iper', nome: 'Iper' }, { id: 'coop', nome: 'Coop' }, { id: 'lidl', nome: 'Lidl' },
  { id: 'aldi', nome: 'Aldi' }, { id: 'tigros', nome: 'Tigros' }, { id: 'pam', nome: 'Pam' }, { id: 'penny', nome: 'Penny' }
];
export const AVVISO_NEGOZI = "Prodotti segnalati per questo supermercato su Open Food Facts (testo libero scritto dagli utenti). L'elenco è incompleto e non garantisce la disponibilità in negozio.";
const ID = new Set(NEGOZI.map(n => n.id));
export const clausolaNegozio = id => (ID.has(id) ? ` AND stores:"${id}"` : '');
const norm = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export const nomiNegozi = stores => (Array.isArray(stores) ? stores : String(stores ?? '').split(',')).map(x => String(x).trim()).filter(Boolean);
export function negozioCorrisponde(stores, id) {
  if (!id) return true;
  return nomiNegozi(stores).some(n => norm(n).includes(id));
}
