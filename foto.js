// Fase 15: che cosa chiedere in foto e come si completa la scheda (funzioni pure).
import { analizzaIngredienti } from './motore.js';
import { haNutrienti, haValoriTabella, CAMPI_TABELLA } from './nutrienti.js';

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
    const n = ok ? Number(t.replace(',', '.')) : null;
    const nelLimite = k !== 'frutta' || n === null || n <= 100; // 308 A: la quota di frutta e verdura è una percentuale
    valori[k] = nelLimite ? n : null;
    if (t && !(ok && nelLimite)) errati.push(nome);
  }
  return { valori, errati };
}
// R949 (revisione Codex): la quota di frutta e verdura si può scrivere anche dopo, dalla scheda già salvata. {scheda} oppure {errore}.
export function aggiungiFrutta(s, testo) {
  if (!s?.nutrienti?.per100) return { errore: 'Manca la tabella nutrizionale: prima copiala dalla foto.' };
  const { valori, errati } = leggiNumeri({ frutta: testo });
  if (errati.length || valori.frutta === null) return { errore: 'Frutta e verdura: scrivi un numero da 0 a 100 (per esempio 35).' };
  const scheda = { ...s, nutrienti: { ...s.nutrienti, per100: { ...s.nutrienti.per100, frutta: valori.frutta }, frutta_a_mano: true } };
  if (scheda.nutriscore_origine === 'calcolato') { scheda.nutriscore = 'non determinabile'; delete scheda.nutriscore_origine; }
  return { scheda };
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
  if (manca.tabella && haValoriTabella(dati.valori)) {
    const per100 = { energia_kj: null, frutta: null };
    for (const [k] of CAMPI_TABELLA) per100[k] = dati.valori[k] ?? null;
    if (per100.frutta === null && Number.isFinite(base?.nutrienti?.per100?.frutta)) per100.frutta = base.nutrienti.per100.frutta; // R949: la stima di Open Food Facts non si perde se la tabella a mano non ha la frutta
    s.nutrienti = { per100, porzione: null, base: dati.per === '100 ml' ? '100 ml' : '100 g', origine: 'copiati dalla foto' };
  }
  return s;
}
// v50: lo stesso codice cercato di nuovo aggiorna i dati della banca dati senza cancellare ciò che ha scritto Lorenzo.
export function unisciConSalvato(nuova, salvata) {
  if (!salvata) return nuova;
  const s = { ...nuova };
  if (salvata.categoria_scelta && !s.categorie?.length) s.categoria_scelta = salvata.categoria_scelta;
  const n = salvata.nutrienti;
  if (n?.origine && haNutrienti(n)) s.nutrienti = n; // tabella scritta o corretta a mano
  else if (n?.frutta_a_mano && Number.isFinite(n.per100?.frutta)) s.nutrienti = { ...(s.nutrienti ?? { porzione: null }), per100: { ...s.nutrienti?.per100, frutta: n.per100.frutta }, frutta_a_mano: true };
  return s;
}
// v50: si correggono solo le tabelle scritte a mano (hanno «origine»); quelle di Open Food Facts no.
export const puoCorreggere = s => !!s?.nutrienti?.origine && haNutrienti(s.nutrienti);
export const campiPerCorrezione = s => Object.fromEntries(CAMPI_TABELLA.map(([k]) => {
  const v = s?.nutrienti?.per100?.[k];
  return [k, Number.isFinite(v) ? String(Math.round(v * 1000) / 1000).replace('.', ',') : ''];
}));
// {scheda} oppure {errore}. Campo vuoto = dato mancante, mai zero; l'originale non si tocca.
export function correggiTabella(s, campi, per) {
  if (!puoCorreggere(s)) return { errore: 'Questa tabella non è scritta a mano: non si modifica.' };
  const { valori, errati } = leggiNumeri(campi);
  if (errati.length) return { errore: `Correggi o svuota: ${errati.join(', ')}.` };
  if (!haValoriTabella(valori)) return { errore: 'Scrivi almeno un numero della tabella.' };
  const per100 = { energia_kj: null, ...valori };
  const scheda = { ...s, nutrienti: { per100, porzione: null, base: per === '100 ml' ? '100 ml' : '100 g', origine: 'corretti a mano' } };
  if (scheda.nutriscore_origine === 'calcolato') { scheda.nutriscore = 'non determinabile'; delete scheda.nutriscore_origine; }
  return { scheda };
}
