import { costruisciScheda, analizzaIngredienti, normalizzaRisultato, servePrimaFoto, fotoProdotto } from './motore.js';
import { creaMiniatura } from './miniatura.js';
import { preparaOffline } from './offline.js';
import { apriArchivio, salvaProdotto, tutti, cercaProdotti, eliminaProdotto, esisteProdotto, leggiProdotto, aggiornaProdotto, esportaDati, importaDati, chiediMemoriaPersistente } from './archivio.js';
import { avviaFoto, preparaFoto, campiTabella, fotoDaSalvare, mancaOra } from './foto_ui.js';
import { cosaManca, componiScheda, aggiungiFrutta, unisciConSalvato, puoCorreggere, campiPerCorrezione, correggiTabella } from './foto.js';
import { calcolaVoto, coloreNutriscore } from './voto.js';
import { completaDati, nutriscoreCalcolato, ricalcolaSalvati, mostraSceltaCategoria, MOTIVO_SENZA_VOTO } from './completa.js';
import { CATEGORIE_SCELTE } from './nutriscore.js';
import { proponiCategoria } from './categoria_auto.js';
import { avviaGuida } from './guida_ui.js';
import { avviaMiaSpesa } from './miaspesa_ui.js';
import { righeTabella, haNutrienti, haValoriTabella, estraiNutrienti, controllaTabella, CAMPI_TABELLA } from './nutrienti.js';
import { cercaAlternative } from './alternative.js';
import { filtraRisultati, righeNascosti, CAMPI_RICERCA, valutaRisultati } from './ricerca.js';
import { chiediPiano, urlRicercaOFF, scartaEsclusi, ordinaPerVoto, riepilogo, leggiChiave, salvaChiave, cancellaChiave, leggiModello } from './ricerca_ai.js';
import { registra, leggiRegistro, distinti, inCsv } from './registro.js';
import { parametroScan, codiceValido, vibra } from './scansione.js';

const $ = id => document.getElementById(id);
const msg = testo => { $('messaggio').textContent = testo; };
const escape = testo => String(testo ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
let db, regole, corrente = null, stream = null;
const COLORE_TESTO = { Eccellente: '#fff', Buono: '#111', Mediocre: '#111', Scarso: '#fff' };
// Foto del prodotto: se manca o non si carica resta un segnaposto, mai un errore (fase 4).
function segnaposto(classe) { const s = document.createElement('span'); s.className = `${classe} segnaposto`; s.textContent = 'Nessuna foto'; s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Nessuna foto disponibile'); return s; }
function immagine(url, classe, alt, riserva = '') {
  if (!url) return riserva ? immagine(riserva, classe, alt) : segnaposto(classe);
  const img = document.createElement('img'); img.className = classe; img.alt = alt; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
  img.addEventListener('error', () => img.replaceWith(riserva && riserva !== url ? immagine(riserva, classe, alt) : segnaposto(classe)), { once: true });
  img.src = url; return img;
}
async function scarica(url) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 15000);
  try { return await fetch(url, { signal: ctrl.signal }); }
  catch (e) { throw e.name === 'AbortError' ? new Error('il servizio non risponde, riprova fra poco') : e; }
  finally { clearTimeout(t); }
}

try {
  const [risposta, archivio] = await Promise.all([fetch('./regole_fodmap.json'), apriArchivio()]);
  if (!risposta.ok) throw new Error('Regole non disponibili');
  const dati = await risposta.json(); regole = dati.regole;
  for (const f of dati.fonti ?? []) { const li = document.createElement('li'); li.textContent = f.testo; $('fonti-elenco').append(li); }
  db = archivio;
  await aggiornaArchivio();
  await rinfrescaVoti().catch(() => {});
  chiediMemoriaPersistente().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
} catch (errore) { msg(`Avvio non riuscito: ${errore.message}`); }

avviaFoto();

const FRASE_FODMAP = { rosso: 'FODMAP alto', arancione: 'FODMAP medio', grigio: 'FODMAP basso (stimato)' };
const GRUPPI = { fruttani: 'fruttani', gos: 'GOS', fruttosio: 'fruttosio', polioli: 'polioli', lattosio: 'lattosio', generico: 'ingrediente generico' };
function righeSpiega(f) {
  const nomi = [...new Set(f.motivi.map(m => m.termine))];
  if (f.stato === 'grigio') return 'Nessun ingrediente a rischio FODMAP trovato.';
  if (!nomi.length) return f.messaggio;
  return `Da controllare: ${nomi.slice(0, 4).join(', ')}${nomi.length > 4 ? ` e altri ${nomi.length - 4}` : ''}.`;
}
function mostraScheda(s) {
  corrente = s;
  $('foto-sezione').hidden = true;
  $('scheda').hidden = false;
  const f = s.fodmap;
  completaDati(s); // Nutri-Score calcolato dalla tabella e NOVA stimato, solo se Open Food Facts non li dà (fase 12)
  const nutri = coloreNutriscore(s.nutriscore);
  const nutriMotivo = /^[A-E]$/i.test(String(s.nutriscore ?? '')) ? null : nutriscoreCalcolato(s).motivo;
  const v = calcolaVoto(s);
  const unici = [...new Map(f.motivi.map(m => [m.termine, m])).values()];
  const motivi = unici.length ? `<ul>${unici.map(m => `<li><strong>${escape(m.termine)}</strong> <span class="piccolo">${escape(GRUPPI[m.gruppo] ?? m.gruppo)}, livello ${escape(m.livello)}</span></li>`).join('')}</ul>` : '';
  const extra = [`Additivi: ${s.additivi.elenco.join(', ') || 'nessuno dichiarato'}`, `Allergeni: ${s.allergeni.stato === 'sconosciuti' ? 'sconosciuti' : s.allergeni.elenco.join(', ')}`];
  $('scheda').className = 'scheda';
  $('scheda').innerHTML = `<h2>${escape(s.nome || 'Prodotto senza nome')}</h2>`
    + (v.voto === null
      ? `<div class="voto-card senza-voto" id="voto-non-calcolabile"><span><span class="voto-fascia">Voto non calcolabile: manca ${escape(v.mancanti.join(', '))}</span><br><span class="voto-sub">Senza tutti i dati l’app non dà un voto.</span></span></div>`
      : `<div class="voto-card" style="--c:${v.fascia.colore};--t:${COLORE_TESTO[v.fascia.nome] ?? '#111'}" aria-label="Voto ${v.voto} su 100, ${escape(v.fascia.nome)}"><span class="voto-numero">${v.voto}</span><span><span class="voto-fascia">${escape(v.fascia.nome)}</span><br><span class="voto-sub">su 100</span></span></div>`)
    + `<div class="pastiglie"><span class="pill ${escape(f.stato)}">${escape(FRASE_FODMAP[f.stato] ?? 'FODMAP medio')}</span><span class="pill nutri"><span class="punto" style="background:${nutri.colore}">${escape(nutri.lettera)}</span>Nutri-Score${s.nutriscore_origine === 'calcolato' ? ` <em>calcolato${s.categoria_scelta ? ', categoria scelta da te' : ''}</em>` : ''}</span><span class="pill nova">NOVA ${escape(s.nova)}${s.nova_origine === 'stimato' ? ' <em>stimato</em>' : ''}</span></div>`
    + (nutriMotivo ? `<p class="piccolo" id="nutri-motivo">Nutri-Score non calcolato: ${escape(nutriMotivo)}.</p>` : '')
    + `<p class="spiega">${escape(righeSpiega(f))}</p>`
    + `<details class="perche"><summary>Perché questo voto</summary><p class="piccolo">${escape(v.motivo)}</p>${motivi}<p class="piccolo">FODMAP stimato dagli ingredienti, non verificato sulla porzione.</p></details>`
    + `<details id="tabella-nutrizionale"><summary>Tabella nutrizionale</summary>${tabellaHtml(s.nutrienti)}</details>`
    + `<details><summary>Ingredienti, additivi e allergeni</summary><p>${escape(s.ingredienti || 'Non disponibili')}</p><p class="piccolo">${extra.map(escape).join('<br>')}</p></details>`
    + `<div class="consigli"><button type="button" id="consigli-btn" class="consigli-btn" aria-expanded="false" aria-controls="alternative">Consigli per me: alternative</button><div id="alternative" hidden></div></div>`;
  { const cb = $('consigli-btn'); cb.addEventListener('click', () => { const apri = cb.getAttribute('aria-expanded') !== 'true'; cb.setAttribute('aria-expanded', String(apri)); $('alternative').hidden = !apri; }); } // D1369: tendina chiusa all'apertura
  if (nutriMotivo === MOTIVO_SENZA_VOTO && s.nutrienti?.per100) { // R949: la quota di frutta e verdura si può scrivere anche dopo
    const box = document.createElement('div'); box.className = 'indicatore'; box.id = 'frutta-box';
    box.innerHTML = '<label for="frutta-valore"><strong>Frutta e verdura (%)</strong></label><input id="frutta-valore" inputmode="decimal" autocomplete="off" placeholder="0-100"><button type="button" id="frutta-salva" class="neutro">Salva e calcola</button><p class="piccolo" id="frutta-esito" role="status">Se la sai (dall’etichetta), scrivila: serve al Nutri-Score di generici e bevande. Se non la sai lascia vuoto.</p>';
    box.querySelector('button').addEventListener('click', async () => {
      const r = aggiungiFrutta(s, box.querySelector('input').value);
      if (r.errore) { box.querySelector('#frutta-esito').textContent = r.errore; return; }
      completaDati(r.scheda); // v50: il voto calcolato si salva subito, non solo a video
      try { await salvaProdotto(db, r.scheda); mostraScheda(r.scheda); await aggiornaArchivio(); } catch (errore) { msg(`Salvataggio non riuscito: ${errore.message}`); }
    });
    $('scheda').querySelector('#nutri-motivo').after(box);
  }
  $('scheda').prepend(immagine(s.foto_url, 'foto-prodotto', `Foto del prodotto ${s.nome || ''}`.trim(), s.foto_miniatura));
  const el = document.createElement('button'); el.type = 'button'; el.id = 'elimina-prodotto'; el.className = 'secondario'; el.textContent = 'Elimina questo prodotto';
  el.addEventListener('click', () => eliminaCorrente(s)); $('scheda').append(el);
  for (const f of [s.foto, ...(s.foto_altre ?? [])]) if (f?.startsWith('data:image/')) { const img = document.createElement('img'); img.src = f; img.alt = 'Foto dell’etichetta'; img.className = 'foto-scheda'; $('scheda').append(img); }
  boxCategoria(s);
  boxCorrezione(s);
  const manca = cosaManca(s);
  if (manca.ingredienti || manca.tabella) {
    const box = document.createElement('div'); box.className = 'indicatore'; box.id = 'ingredienti-mancanti';
    const frase = !manca.ingredienti ? 'La tabella nutrizionale di questo prodotto manca.' : String(s.ingredienti ?? '').trim() ? 'Gli ingredienti sono in una lingua che l’app non legge bene.' : 'Gli ingredienti di questo prodotto non sono nella banca dati.';
    const cosa = manca.ingredienti && manca.tabella ? 'Manca anche la tabella nutrizionale: fotografa tutte e due, anche con più foto.' : manca.ingredienti ? 'Fotografa l’elenco ingredienti sulla confezione, anche con più foto.' : 'Fotografala sulla confezione, anche con più foto.';
    box.innerHTML = `<p><strong>${frase}</strong> ${cosa}</p>`;
    const b = document.createElement('button'); b.type = 'button'; b.id = 'foto-mancanti'; b.textContent = manca.ingredienti && manca.tabella ? 'Fotografa gli ingredienti e la tabella' : manca.ingredienti ? 'Fotografa gli ingredienti' : 'Fotografa la tabella';
    b.addEventListener('click', () => apriFoto(s));
    box.append(b); $('scheda').querySelector('.voto-card').before(box);
  }
  (async () => { // in fila: una sola scrittura alla volta sul prodotto salvato
    if (s.fonte === 'Open Food Facts' && !s.nutrienti) await completaNutrienti(s).catch(() => {});
    if (s.fonte === 'Open Food Facts') completaFoto(s).catch(() => {});
    await caricaAlternative(s);
  })().catch(() => {});
}
// D1419 (155 A), v50: prodotto senza categoria (foto o banca dati) con tabella: la categoria la sceglie Lorenzo, nessuna preselezionata, cambiabile.
function boxCategoria(s) {
  if (!mostraSceltaCategoria(s)) return;
  const box = document.createElement('div'); box.className = 'indicatore'; box.id = 'categoria-box';
  const r = nutriscoreCalcolato(s);
  const frase = s.categoria_scelta ? (r.grado ? '' : `Nutri-Score non calcolabile: ${r.motivo}.`) : 'Voto non calcolabile: scegli la categoria del prodotto, serve al calcolo del Nutri-Score.';
  box.innerHTML = '<label for="categoria-scelta"><strong>Categoria del prodotto</strong></label>'
    + `<select id="categoria-scelta"><option value="">Scegli…</option>${CATEGORIE_SCELTE.map(c => `<option value="${escape(c.id)}"${s.categoria_scelta === c.id ? ' selected' : ''}>${escape(c.nome)}</option>`).join('')}</select>`
    + `<p class="piccolo" id="categoria-motivo" role="status">${escape(frase)}</p>`;
  const prop = s.categoria_scelta ? null : proponiCategoria(s.nome, s.ingredienti); // D1424: solo una proposta, mai una scelta
  if (prop) {
    const nome = CATEGORIE_SCELTE.find(c => c.id === prop.id)?.nome ?? prop.id;
    const p = document.createElement('p'); p.id = 'categoria-proposta'; p.className = 'piccolo';
    p.append(`Categoria proposta: ${nome} (${prop.perche}). `);
    const b = document.createElement('button'); b.type = 'button'; b.id = 'usa-proposta'; b.className = 'neutro'; b.textContent = 'Usa la proposta';
    b.addEventListener('click', () => { const sel = box.querySelector('select'); sel.value = prop.id; sel.dispatchEvent(new Event('change')); });
    p.append(b); box.append(p);
  }
  box.querySelector('select').addEventListener('change', async e => {
    const agg = { ...s }; if (e.target.value) agg.categoria_scelta = e.target.value; else delete agg.categoria_scelta;
    if (agg.nutriscore_origine === 'calcolato') { agg.nutriscore = 'non determinabile'; delete agg.nutriscore_origine; }
    completaDati(agg);
    try { await salvaProdotto(db, agg); mostraScheda(agg); await aggiornaArchivio(); } catch (errore) { msg(`Salvataggio non riuscito: ${errore.message}`); }
  });
  $('scheda').querySelector('.voto-card').after(box);
}
// v50 (310 A): un errore di battitura nei numeri scritti a mano si corregge senza eliminare il prodotto.
function boxCorrezione(s) {
  if (!puoCorreggere(s)) return;
  const tab = $('tabella-nutrizionale');
  const apri = document.createElement('button'); apri.type = 'button'; apri.id = 'correggi-numeri'; apri.className = 'neutro'; apri.textContent = 'Correggi i numeri';
  apri.addEventListener('click', () => {
    const attuali = campiPerCorrezione(s), base = s.nutrienti.base === '100 ml' ? '100 ml' : '100 g';
    const form = document.createElement('form'); form.id = 'correzione'; form.noValidate = true;
    form.innerHTML = '<p class="piccolo">Cambia solo i numeri sbagliati. Vuoto = dato mancante, non zero.</p>'
      + `<label for="c-base">Valori per</label><select id="c-base">${['100 g', '100 ml'].map(b => `<option value="${b}"${b === base ? ' selected' : ''}>${b}</option>`).join('')}</select>`
      + `<div class="campi-tabella">${CAMPI_TABELLA.map(([k, nome, unita]) => `<label for="c-${k}">${escape(nome)} (${escape(unita)})</label><input id="c-${k}" inputmode="decimal" autocomplete="off" value="${escape(attuali[k])}">`).join('')}</div>`
      + '<ul class="avvisi" id="c-avvisi" role="status"></ul><p class="piccolo" id="c-esito" role="status"></p>'
      + '<div class="riga"><button type="submit" id="c-salva">Salva le correzioni</button><button type="button" id="c-annulla" class="neutro">Annulla</button></div>';
    const campi = () => Object.fromEntries(CAMPI_TABELLA.map(([k]) => [k, form.querySelector(`#c-${k}`).value]));
    const avvisa = () => { const r = correggiTabella(s, campi(), form.querySelector('#c-base').value); form.querySelector('#c-avvisi').replaceChildren(...(r.scheda ? controllaTabella(r.scheda.nutrienti.per100) : []).map(a => { const li = document.createElement('li'); li.textContent = a; return li; })); };
    form.addEventListener('input', avvisa);
    form.querySelector('#c-annulla').addEventListener('click', () => { form.remove(); apri.hidden = false; });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const r = correggiTabella(s, campi(), form.querySelector('#c-base').value);
      if (r.errore) { form.querySelector('#c-esito').textContent = r.errore; return; }
      completaDati(r.scheda);
      try { await salvaProdotto(db, r.scheda); mostraScheda(r.scheda); await aggiornaArchivio(); msg('Numeri corretti e salvati.'); } catch (errore) { msg(`Salvataggio non riuscito: ${errore.message}`); }
    });
    apri.hidden = true; tab.append(form); avvisa();
  });
  tab.append(apri);
}
function tabellaHtml(n) {
  if (!haNutrienti(n)) return '<p class="piccolo">Dato mancante: Open Food Facts non ha la tabella nutrizionale di questo prodotto (o è un prodotto salvato prima di questa versione: riaprilo con internet).</p>';
  const conPorzione = !!n.porzione;
  const righe = righeTabella(n).map(r => `<tr class="${r.nome.startsWith('di cui') ? 'sub' : ''}"><th scope="row">${escape(r.nome)}</th><td>${escape(r.per100)}</td>${conPorzione ? `<td>${escape(r.porzione)}</td>` : ''}</tr>`).join('');
  return `${n.origine ? `<p class="piccolo">Valori ${escape(n.origine)}.</p>` : ''}<table class="nutrienti"><thead><tr><th></th><th scope="col">per ${n.base === '100 ml' ? '100 ml' : '100 g'}</th>${conPorzione ? `<th scope="col">per porzione${n.porzione.etichetta ? ' (' + escape(n.porzione.etichetta) + ')' : ''}</th>` : ''}</tr></thead><tbody>${righe}</tbody></table>`;
}
const TITOLO_ALT = '<h3>Alternative con voto più alto</h3>';
async function caricaAlternative(s) {
  const box = $('alternative'); if (!box) return;
  if (!(s.categorie?.length)) { box.innerHTML = TITOLO_ALT + '<p class="piccolo">Non disponibili: categoria del prodotto sconosciuta.</p>'; return; }
  if (!navigator.onLine) { box.innerHTML = TITOLO_ALT + '<p class="piccolo">Servono internet.</p>'; return; }
  box.innerHTML = TITOLO_ALT + '<p class="piccolo">Cerco prodotti simili…</p>';
  const codice = s.codice;
  const alt = await cercaAlternative(s, regole, scarica, 5);
  if (corrente?.codice !== codice || !$('alternative')) return;
  if (!alt.length) { $('alternative').innerHTML = TITOLO_ALT + '<p class="piccolo">Nessuna alternativa chiaramente migliore trovata. Controlla sempre gli ingredienti.</p>'; return; }
  $('alternative').replaceChildren();
  const h = document.createElement('h3'); h.textContent = 'Alternative con voto più alto'; $('alternative').append(h);
  for (const a of alt) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'voce';
    const t = document.createElement('span');
    const nome = document.createElement('strong'); nome.textContent = `${a.nome}${a.marca ? ' · ' + a.marca : ''}`;
    const voto = document.createElement('span'); voto.className = 'voto-mini'; voto.style.background = a.fascia.colore; voto.textContent = a.voto;
    const m = document.createElement('span'); m.className = 'piccolo'; m.textContent = ` ${a.fascia.nome}. ${a.motivo}`;
    t.append(nome, document.createElement('br'), voto, m);
    b.append(immagine(a.foto, 'miniatura', ''), t);
    b.addEventListener('click', () => { $('cerca').value = a.codice; cercaCodice(a.codice); window.scrollTo({ top: 0, behavior: 'smooth' }); });
    $('alternative').append(b);
  }
}
// Prodotti salvati prima della fase 5: tabella e categorie si scaricano riaprendoli con internet.
async function completaNutrienti(p) {
  if (!db || !navigator.onLine || p.fonte !== 'Open Food Facts') return;
  const r = await scarica(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(p.codice)}.json?fields=code,categories_tags,nutriments,serving_size`);
  if (!r.ok) return;
  const prod = (await r.json())?.product; if (!prod) return;
  const nuovo = { ...p, categorie: (prod.categories_tags ?? []).filter(t => /^en:[a-z0-9-]+$/.test(t)), nutrienti: estraiNutrienti(prod) };
  if (!await esisteProdotto(db, p.codice)) return;
  await salvaProdotto(db, nuovo); Object.assign(p, nuovo);
  if (corrente?.codice === p.codice && (completaDati({ ...p }) || $('nutri-motivo'))) { mostraScheda(p); return; } // fase 12: con la tabella ora disponibile il Nutri-Score si può calcolare
  if (corrente?.codice === p.codice) { const d = $('tabella-nutrizionale'); if (d) { d.querySelector('summary').nextElementSibling?.remove?.(); d.querySelectorAll('table,p').forEach(x => x.remove()); d.insertAdjacentHTML('beforeend', tabellaHtml(p.nutrienti)); } }
}
// Punto 6 e 8: foto per i prodotti vecchi e miniatura salvata per l'uso senza internet.
async function completaFoto(p) {
  if (!db || !navigator.onLine) return;
  let cambiato = false; const nuovo = { ...p };
  if (servePrimaFoto(p)) {
    const r = await scarica(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(p.codice)}.json?fields=code,image_front_url,image_front_small_url,image_ingredients_url,image_url,selected_images`);
    if (r.ok) { const u = fotoProdotto((await r.json())?.product); if (u) { nuovo.foto_url = u; cambiato = true; } }
  }
  if (nuovo.foto_url && !nuovo.foto_miniatura) { const m = await creaMiniatura(nuovo.foto_url); if (m) { nuovo.foto_miniatura = m; cambiato = true; } }
  if (!cambiato) return;
  const foto = { ...(nuovo.foto_url ? { foto_url: nuovo.foto_url } : {}), ...(nuovo.foto_miniatura ? { foto_miniatura: nuovo.foto_miniatura } : {}) };
  if (!await aggiornaProdotto(db, p.codice, foto)) return; // v50: solo le foto; eliminato nel frattempo: non risalvarlo
  Object.assign(p, foto);
  if (corrente?.codice === p.codice) { const vecchia = $('scheda').querySelector('.foto-prodotto'); if (vecchia) vecchia.replaceWith(immagine(nuovo.foto_url, 'foto-prodotto', `Foto del prodotto ${nuovo.nome || ''}`.trim(), nuovo.foto_miniatura)); }
  await aggiornaArchivio();
}
async function eliminaCorrente(s) {
  if (!db || !s?.codice) return;
  if (!confirm(`Eliminare «${s.nome || 'questo prodotto'}» dall'archivio? Non si può annullare.`)) return;
  try {
    await eliminaProdotto(db, s.codice);
    corrente = null; $('scheda').hidden = true; $('scheda').replaceChildren();
    await aggiornaArchivio(); msg('Prodotto eliminato dall’archivio.');
  } catch (errore) { msg(`Eliminazione non riuscita: ${errore.message}`); }
}
$('prepara-offline').addEventListener('click', async () => {
  if (!confirm('Scarico circa 15 MB per leggere le etichette senza internet. Continuare?')) return;
  const stato = $('offline-stato'); stato.textContent = 'Scarico in corso…';
  try { await preparaOffline((n, tot) => { stato.textContent = `Scaricato ${n} file su ${tot}…`; }); stato.textContent = 'Fatto: la lettura delle etichette funziona anche senza internet.'; }
  catch (e) { stato.textContent = `Non riuscito: ${e.message}. Riprova con il Wi-Fi.`; }
});
function apriFoto(base) {
  corrente = base ?? { codice: `foto-${Date.now()}` };
  preparaFoto(base);
  $('scheda').hidden = !base;
  $('foto-sezione').hidden = false; $('foto-sezione').scrollIntoView({ behavior: 'smooth' });
}

async function cercaCodice(codice, origine = 'elenco') {
  if (!db || !regole) return msg('App non pronta. Ricarica la pagina.');
  if (!/^\d{8,14}$/.test(codice)) return msg('Inserisci un codice a barre di 8–14 cifre.');
  fermaCamera();
  msg('Ricerca in corso…');
  const fields = 'code,product_name,product_name_it,generic_name_it,generic_name,lang,ingredients_text,ingredients_text_it,ingredients_text_en,nutriscore_grade,nova_group,additives_tags,allergens_tags,image_front_url,image_front_small_url,image_ingredients_url,image_url,selected_images,categories_tags,nutriments,nutriscore_data,countries_tags,stores,serving_size';
  try {
    const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(codice)}.json?fields=${fields}`;
    const risposta = await scarica(url);
    // Open Food Facts risponde 404 a un codice che non conosce: è «non trovato», non un guasto del servizio (fase 9, riga datata in CRITERI).
    if (!risposta.ok && risposta.status !== 404) throw new Error(`Servizio non disponibile (${risposta.status})`);
    let scheda = costruisciScheda(risposta.status === 404 ? { status: 0 } : await risposta.json(), regole);
    if (!scheda.trovato) { registra(localStorage, { codice, origine, esito: 'non_trovato', mostrato: false }); aggiornaRegistro(); corrente = { codice }; $('scheda').hidden = true; preparaFoto(null); $('foto-sezione').hidden = false; msg('Prodotto non trovato: usa la foto dell’etichetta.'); return; }
    // v50: la scheda ha subito fonte e data (le scelte fatte dalla scheda le conservano) e tiene ciò che Lorenzo aveva scritto.
    const salvata = await leggiProdotto(db, scheda.codice).catch(() => undefined);
    scheda = { ...unisciConSalvato(scheda, salvata), fonte: 'Open Food Facts', salvato_il: new Date().toISOString() };
    completaDati(scheda);
    let nonSalvata = null;
    await salvaProdotto(db, { ...scheda }).catch(e => { nonSalvata = e; });
    mostraScheda(scheda); $('scheda').scrollIntoView({ behavior: 'smooth' });
    registra(localStorage, { codice, origine, esito: 'trovato', mostrato: true, scheda }); aggiornaRegistro();
    if (nonSalvata) return msg(`Scheda mostrata ma non salvata: ${nonSalvata.message}.`);
    await aggiornaArchivio();
    msg('Scheda salvata sul telefono.');
  } catch (errore) { registra(localStorage, { codice, origine, esito: 'errore', mostrato: false }); aggiornaRegistro(); msg(`Ricerca non riuscita: ${errore.message}. I prodotti salvati restano nell’archivio.`); }
}

async function cercaPerNome(q) {
  if (q.length < 2) return;
  const box = $('nome-risultati'); box.replaceChildren(); msg('Ricerca per nome in corso…');
  try {
    const r = await scarica(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=20&fields=${CAMPI_RICERCA}`);
    if (!r.ok) throw new Error(`Servizio non disponibile (${r.status})`);
    const hits = (await r.json()).hits ?? [];
    if (!hits.length) return msg('Nessun prodotto con questo nome. Prova un altro nome o fotografa l’etichetta.');
    const { mostrati, nascosti } = await filtraRisultati(hits, regole, scarica); // fase 14: via i prodotti senza dati per il voto
    for (const h of mostrati) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'voce';
      const testo = document.createElement('span'); testo.textContent = `${h.nome || 'Senza nome'}${h.marca ? ' · ' + h.marca : ''} (${h.codice})`;
      b.append(immagine(h.miniatura, 'miniatura', ''), testo);
      b.addEventListener('click', () => { box.replaceChildren(); cercaCodice(h.codice); });
      box.append(b);
    }
    if (nascosti) { const riga = document.createElement('p'); riga.className = 'piccolo'; riga.id = 'nome-nascosti'; riga.textContent = righeNascosti(nascosti, mostrati.length); box.append(riga); }
    if (!mostrati.length) return msg('Nessun prodotto con questo nome ha dati sufficienti per il voto.');
    msg('Scegli il prodotto giusto dall’elenco.');
  } catch (errore) { msg(`Ricerca per nome non riuscita: ${errore.message}. Riprova o usa il codice a barre.`); }
}
$('cerca-form').addEventListener('submit', e => {
  e.preventDefault();
  const q = $('cerca').value.trim();
  if (/^\d{8,14}$/.test(q)) cercaCodice(q, 'digitato'); else cercaPerNome(q);
});
// v52 (D1557): ricerca con una frase. L'AI (Gemini, chiave di Lorenzo salvata solo su questo telefono) trasforma la frase in parole di ricerca; poi Open Food Facts (Italia, più scansionati) e il voto dell'app. Senza chiave o con errore: ricerca a parole di prima.
let ultimaFrase = 0; // risposte lente di una ricerca vecchia non coprono la nuova
async function cercaConFrase(frase) {
  const mia = ++ultimaFrase;
  const box = $('frase-risultati'); box.replaceChildren(); $('nome-risultati').replaceChildren();
  const ripiego = testo => { msg(`${testo} Uso la ricerca a parole.`); return cercaPerNome(frase); };
  const chiave = leggiChiave(localStorage);
  if (!chiave) return ripiego('Per la ricerca con l’AI serve la chiave (sezione «Ricerca con AI», più in basso).');
  msg('Capisco cosa cerchi…');
  let piano;
  try { piano = await chiediPiano(frase, chiave, leggiModello(localStorage), (u, o) => fetch(u, o)); }
  catch (errore) { return ripiego(`${String(errore.message).replace(/\.$/, '')}.`); }
  msg(`Cerco «${piano.prodotto}» tra i prodotti più scansionati in Italia…`);
  try {
    const r = await scarica(urlRicercaOFF(piano));
    if (!r.ok) throw new Error(`Servizio non disponibile (${r.status})`);
    const hits = (await r.json()).hits ?? [];
    if (mia !== ultimaFrase) return;
    const esaminabili = scartaEsclusi(hits, piano.escludi);
    if (!esaminabili.length) return msg(`Nessun prodotto «${piano.prodotto}» trovato in Italia. Prova a scrivere in modo diverso.`);
    const voci = ordinaPerVoto(await valutaRisultati(esaminabili, regole, scarica)).slice(0, 10);
    if (mia !== ultimaFrase) return;
    const riga = document.createElement('p'); riga.className = 'piccolo'; riga.id = 'frase-riepilogo'; riga.textContent = riepilogo(esaminabili.length, voci.length);
    for (const v of voci) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'voce';
      const testo = document.createElement('span');
      const titolo = document.createElement('strong'); titolo.textContent = `${v.voto}/100 · ${v.risultato.nome || 'Senza nome'}${v.risultato.marca ? ' · ' + v.risultato.marca : ''}`;
      const motivo = document.createElement('small'); motivo.textContent = v.motivo;
      testo.append(titolo, document.createElement('br'), motivo);
      b.append(immagine(v.risultato.miniatura, 'miniatura', ''), testo);
      b.addEventListener('click', () => { box.replaceChildren(); cercaCodice(v.risultato.codice); });
      box.append(b);
    }
    box.append(riga);
    msg(voci.length ? `I migliori ${voci.length} per «${piano.prodotto}», dal voto più alto. Tocca un prodotto per la scheda.` : 'Nessun prodotto ha dati sufficienti per il voto.');
  } catch (errore) { msg(`Ricerca non riuscita: ${errore.message}. Riprova.`); }
}
$('frase-form').addEventListener('submit', e => { e.preventDefault(); const f = $('frase').value.trim(); if (f.length >= 2) cercaConFrase(f); });
const mostraChiave = () => { $('chiave-stato').textContent = leggiChiave(localStorage) ? 'Chiave salvata su questo telefono.' : 'Nessuna chiave salvata: la ricerca con AI usa la ricerca a parole.'; };
$('salva-chiave').addEventListener('click', () => { salvaChiave(localStorage, $('chiave-ai').value); $('chiave-ai').value = ''; mostraChiave(); });
$('togli-chiave').addEventListener('click', () => { cancellaChiave(localStorage); $('chiave-ai').value = ''; mostraChiave(); });
mostraChiave();
$('apri-foto').addEventListener('click', () => apriFoto(null));

function fermaCamera() { if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } $('video').srcObject = null; $('scanner').hidden = true; document.body.style.overflow = ''; }
async function avviaScansione() {
  if (!('BarcodeDetector' in window) || !navigator.mediaDevices?.getUserMedia) return msg('Scansione non disponibile in questo browser. Inserisci il codice a mano.');
  try {
    const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    $('video').srcObject = stream; $('scanner').hidden = false; document.body.style.overflow = 'hidden'; $('scanner-msg').textContent = 'Inquadra il codice a barre.'; await $('video').play();
    const tenta = async () => {
      if (!stream) return;
      try {
        const codici = await detector.detect($('video'));
        const codice = codici.map(c => codiceValido(c.rawValue)).find(Boolean);
        if (codice) { vibra(navigator); $('cerca').value = codice; fermaCamera(); await cercaCodice(codice, 'camera'); return; } // ricerca subito alla lettura
      } catch { fermaCamera(); msg('Scansione non riuscita. Inserisci il codice a mano.'); return; }
      if (stream) setTimeout(tenta, 150);
    };
    setTimeout(tenta, 150);
  } catch { fermaCamera(); msg('Fotocamera non disponibile o non consentita. Inserisci il codice a mano.'); }
}
$('scansiona').addEventListener('click', avviaScansione);
$('scanner-chiudi').addEventListener('click', fermaCamera);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && stream) fermaCamera(); });
if (parametroScan(location.search)) avviaScansione(); // ?scan=1: scansione subito all'apertura (il browser può chiedere il permesso della fotocamera)

$('conferma-foto').addEventListener('click', async () => {
  if (!db || !regole) return;
  const manca = mancaOra();
  const ingredienti = manca.ingredienti ? $('testo-etichetta').value.trim() : '';
  const { valori, errati } = campiTabella();
  const conTabella = manca.tabella && haValoriTabella(valori);
  if (manca.tabella && errati.length) return msg(`Correggi o svuota: ${errati.join(', ')}.`);
  if (!ingredienti && !conTabella) return msg(manca.ingredienti ? (manca.tabella ? 'Trascrivi gli ingredienti o scrivi i numeri della tabella prima di confermare.' : 'Trascrivi gli ingredienti prima di confermare.') : 'Scrivi i numeri della tabella prima di confermare.');
  try {
    const base = corrente?.trovato ? corrente : null;
    const foto = await fotoDaSalvare();
    const s = componiScheda(base, { codice: corrente?.codice || `foto-${Date.now()}`, nome: $('nome-manuale').value.trim(), ingredienti, valori, per: $('base-tabella').value }, regole);
    const prodotto = { ...s, ...(foto.length ? { foto: foto[0], foto_altre: foto.slice(1) } : {}), salvato_il: new Date().toISOString() };
    await salvaProdotto(db, prodotto); mostraScheda(prodotto); await aggiornaArchivio(); msg('Etichetta confermata e salvata.');
  }
  catch (errore) { msg(`Salvataggio non riuscito: ${errore.message}`); }
});

// R949: i voti calcolati salvati con una regola vecchia si aggiornano all'avvio (prima restavano nell'archivio e nelle esportazioni fino alla riapertura della scheda).
async function rinfrescaVoti() {
  for (const p of ricalcolaSalvati(await tutti(db, 'prodotti'))) if (await esisteProdotto(db, p.codice)) await salvaProdotto(db, p);
}
async function aggiornaArchivio() {
  if (!db) return;
  const prodotti = await cercaProdotti(db, $('ricerca').value);
  const contenitore = $('risultati'); contenitore.replaceChildren();
  if (!prodotti.length) { contenitore.textContent = 'Nessun prodotto trovato.'; return; }
  prodotti.sort((a, b) => String(b.salvato_il ?? '').localeCompare(String(a.salvato_il ?? ''))); // i più recenti per primi
  for (const p of prodotti) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'voce';
    const testo = document.createElement('span'); testo.textContent = `${p.nome || 'Senza nome'} (${p.codice})`;
    b.append(immagine(p.foto_miniatura || p.foto_url, 'miniatura', '', p.foto_miniatura ? p.foto_url : ''), testo);
    b.addEventListener('click', () => { mostraScheda(p); $('scheda').scrollIntoView({ behavior: 'smooth' }); });
    contenitore.append(b);
  }
}
$('ricerca').addEventListener('input', () => aggiornaArchivio().catch(e => msg(e.message)));
// Fase 9 (D1313): registro automatico dei codici cercati; unico gesto di Lorenzo: «Esporta registro» a fine raccolta.
const OBIETTIVO_CODICI = 120;
function aggiornaRegistro() {
  try { const l = leggiRegistro(localStorage); $('registro-conta').textContent = `Registrati ${distinti(l)} codici su circa ${OBIETTIVO_CODICI} (${l.length} ricerche in tutto).`; } catch { /* mai bloccare */ }
}
function scarica_file(nome, testo, tipo) {
  const url = URL.createObjectURL(new Blob([testo], { type: tipo })); const a = document.createElement('a'); a.href = url; a.download = nome; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('esporta-registro').addEventListener('click', () => {
  const l = leggiRegistro(localStorage); if (!l.length) return msg('Il registro è ancora vuoto.');
  const giorno = new Date().toISOString().slice(0, 10);
  scarica_file(`registro-codici-${giorno}.json`, JSON.stringify(l, null, 1), 'application/json');
  setTimeout(() => scarica_file(`registro-codici-${giorno}.csv`, inCsv(l), 'text/csv'), 400);
  msg(`Registro esportato: ${l.length} righe (due file, JSON e CSV).`);
});
aggiornaRegistro();
$('esporta').addEventListener('click', async () => {
  try { const blob = new Blob([await esportaDati(db)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'app-cibo-archivio.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
  catch (e) { msg(`Esportazione non riuscita: ${e.message}`); }
});
$('importa').addEventListener('change', async e => {
  const file = e.target.files?.[0]; if (!file || !db) return;
  if (!confirm('L’importazione sostituirà tutti i dati presenti. Continuare?')) { e.target.value = ''; return; }
  try { await importaDati(db, await file.text()); await aggiornaArchivio(); msg('Archivio importato.'); }
  catch (errore) { msg(`Importazione non riuscita: ${errore.message}`); }
  e.target.value = '';
});


// Fase 13: due sezioni, «Prodotti» e «Guida FODMAP» (la guida si carica la prima volta che si apre).
let guidaCaricata = false, spesaCaricata = false;
function vai(sezione) {
  const g = sezione === 'guida', sp = sezione === 'spesa'; document.querySelector('main').classList.toggle('vista-guida', g || sp);
  $('guida').hidden = !g; $('miaspesa').hidden = !sp;
  for (const [id, on] of [['vai-guida', g], ['vai-spesa', sp], ['vai-prodotti', !g && !sp]]) { $(id).setAttribute('aria-pressed', String(on)); $(id).classList.toggle('attivo', on); }
  if (g && !guidaCaricata) { guidaCaricata = true; avviaGuida($('guida'), scarica).catch(e => { guidaCaricata = false; $('guida').textContent = `Guida non caricata: ${e.message}`; }); }
  if (sp && !spesaCaricata) { spesaCaricata = true; avviaMiaSpesa($('miaspesa'), scarica).catch(e => { spesaCaricata = false; $('miaspesa').textContent = `La mia spesa non è caricata: ${e.message}`; }); }
}
$('vai-prodotti').addEventListener('click', () => vai('prodotti'));
$('vai-guida').addEventListener('click', () => vai('guida'));
$('vai-spesa').addEventListener('click', () => vai('spesa'));
if (location.hash === '#guida') vai('guida');
