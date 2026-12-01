// Dalla fase 8 non c'è più un filtro per supermercato (misura: 2 combinazioni su 12 con almeno 20 prodotti idonei, soglia 9; work/app-cibo-fase8-20261201).
// Restano i nomi delle catene italiane, usati solo come una delle prove di vendita in Italia (idoneita.js), e i negozi mostrati come informazione.
export const NEGOZI = [
  { id: 'eurospin', nome: 'Eurospin' }, { id: 'conad', nome: 'Conad' }, { id: 'esselunga', nome: 'Esselunga' }, { id: 'md', nome: 'MD' },
  { id: 'carrefour', nome: 'Carrefour' }, { id: 'iper', nome: 'Iper' }, { id: 'coop', nome: 'Coop' }, { id: 'lidl', nome: 'Lidl' },
  { id: 'aldi', nome: 'Aldi' }, { id: 'tigros', nome: 'Tigros' }, { id: 'pam', nome: 'Pam' }, { id: 'penny', nome: 'Penny' }
];
export const nomiNegozi = stores => (Array.isArray(stores) ? stores : String(stores ?? '').split(',')).map(x => String(x).trim()).filter(Boolean);
