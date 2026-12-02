// Fase 15: che cosa chiedere in foto e come si completa la scheda (funzioni pure).
import { analizzaIngredienti } from './motore.js';
import { haNutrienti, CAMPI_TABELLA } from './nutrienti.js';

export function cosaManca(s) {
  if (!s || (!s.trovato && s.ingredienti === undefined && !s.nutrienti)) return { ingredienti: true, tabella: true };
  // Se la tabella di Open Food Facts non è ancora stata scaricata (prodotto salvato in passato), non si chiede.
  const daScaricare = s.fonte === 'Open Food Facts' && !s.nutrienti;
  return {
    ingredienti: !String(s.ingredienti ?? '').trim() || !!s.fodmap?.lingua_non_coperta,
    tabella: !daScaricare && !haNutrienti(s.nutrienti)
  };
}
// Campi scritti a mano. Vuoto = dato mancante; ciò che non è un numero esatto resta fuori ed è segnalato.
export function leggiNumeri(campi) {
  const valori = {}, errati = [];
  for (const [k, nome] of CAMPI_TABELLA) {
    const t = String(campi[k] ?? '').trim();
    const ok = /^\d{1,4}(?:[.,]\d{1,3})?$/.test(t);
    valori[k] = ok ? Number(t.replace(',', '.')) : null;
    if (t && !ok) errati.push(nome);
  }
  return { valori, errati };
}
// Scheda del prodotto dopo le foto: si aggiunge solo ciò che mancava, il resto resta quello di partenza.
export function componiScheda(base, dati, regole) {
  const manca = cosaManca(base);
  const s = {
    ...(base ?? {}),
    codice: base?.codice || dati.codice,
    nome: dati.nome || base?.nome || 'Etichetta senza nome',
    nutriscore: base?.nutriscore ?? 'non determinabile',
    nova: base?.nova ?? 'non determinabile',
    additivi: base?.additivi ?? { elenco: [] },
    allergeni: base?.allergeni ?? { stato: 'sconosciuti', elenco: [] },
    trovato: true,
    fonte: 'foto etichetta'
  };
  if (manca.ingredienti) {
    s.ingredienti = String(dati.ingredienti ?? '').trim();
    s.fodmap = analizzaIngredienti(s.ingredienti, regole);
    if (s.nova_origine === 'stimato') { s.nova = 'non determinabile'; delete s.nova_origine; }
    if (s.nutriscore_origine === 'calcolato') { s.nutriscore = 'non determinabile'; delete s.nutriscore_origine; } // dipende dagli ingredienti per le bevande (dolcificanti)
  }
  if (manca.tabella && Object.values(dati.valori ?? {}).some(v => v !== null && v !== undefined)) {
    const per100 = { energia_kj: null, frutta: null };
    for (const [k] of CAMPI_TABELLA) per100[k] = dati.valori[k] ?? null;
    s.nutrienti = { per100, porzione: null, base: dati.per === '100 ml' ? '100 ml' : '100 g', origine: 'copiati dalla foto' };
  }
  return s;
}
