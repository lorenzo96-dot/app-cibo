import { costruisciScheda, analizzaIngredienti, normalizzaRisultato, servePrimaFoto, fotoProdotto } from './motore.js';
import { creaMiniatura } from './miniatura.js';
import { preparaOffline } from './offline.js';
import { apriArchivio, salvaProdotto, salvaOsservazione, cercaProdotti, eliminaProdotto, esisteProdotto, esportaDati, importaDati, chiediMemoriaPersistente } from './archivio.js';
import { leggiTestoFoto } from './ocr.js';
import { GRUPPI, STATI, FASI, normalizzaProfilo, applicaProfilo, coloreNutriscore } from './profilo.js';

const $ = id => document.getElementById(id);
const msg = testo => { $('messaggio').textContent = testo; };
const escape = testo => String(testo ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
let db, regole, corrente = null, stream = null, fotoUrl = null;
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
const CHIAVE_PROFILO = 'app-cibo-profilo';
let profilo = normalizzaProfilo((() => { try { return JSON.parse(localStorage.getItem(CHIAVE_PROFILO)); } catch { return null; } })());
const NOME_GRUPPO = { fruttosio: 'Fruttosio (miele, mela, pera, mango)', mannitolo: 'Mannitolo (funghi, alcuni dolcificanti)', sorbitolo: 'Sorbitolo (frutta a nocciolo, dolcificanti)', lattosio: 'Lattosio (latte, yogurt, formaggi freschi)', fruttani: 'Fruttani (aglio, cipolla, grano, inulina)', gos: 'GOS (legumi, soia)' };
const NOME_STATO = { non_verificato: 'non verificato', da_evitare: 'da evitare', tollerato_poco: 'tollerato poco', tollerato: 'tollerato' };
const NOME_FASE = { eliminazione: 'eliminazione', reintroduzione: 'reintroduzione', personalizzazione: 'personalizzazione' };
function disegnaProfilo() {
  const box = $('profilo-campi'); if (!box) return;
  box.replaceChildren();
  const riga = (id, etichetta, valori, nomi, attuale, quandoCambia) => {
    const l = document.createElement('label'); l.htmlFor = id; l.textContent = etichetta;
    const sel = document.createElement('select'); sel.id = id;
    for (const v of valori) { const o = document.createElement('option'); o.value = v; o.textContent = nomi[v]; if (v === attuale) o.selected = true; sel.append(o); }
    sel.addEventListener('change', () => quandoCambia(sel.value)); box.append(l, sel);
  };
  riga('profilo-fase', 'Fase della dieta', FASI, NOME_FASE, profilo.fase, v => salvaProfilo({ ...profilo, fase: v }));
  for (const g of GRUPPI) riga(`profilo-${g}`, NOME_GRUPPO[g], STATI, NOME_STATO, profilo.gruppi[g], v => salvaProfilo({ ...profilo, gruppi: { ...profilo.gruppi, [g]: v } }));
}
function salvaProfilo(nuovo) {
  profilo = normalizzaProfilo(nuovo);
  try { localStorage.setItem(CHIAVE_PROFILO, JSON.stringify(profilo)); } catch { msg('Profilo non salvato: la memoria del telefono non è disponibile.'); }
  if (corrente?.fodmap) mostraScheda(corrente);
}
disegnaProfilo();

try {
  const [risposta, archivio] = await Promise.all([fetch('./regole_fodmap.json'), apriArchivio()]);
  if (!risposta.ok) throw new Error('Regole non disponibili');
  regole = (await risposta.json()).regole;
  db = archivio;
  await aggiornaArchivio();
  chiediMemoriaPersistente().catch(() => {});
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
} catch (errore) { msg(`Avvio non riuscito: ${errore.message}`); }

function mostraScheda(s) {
  corrente = s;
  $('foto-sezione').hidden = true;
  $('scheda').hidden = false;
  $('osservazioni-sezione').hidden = false;
  const f = applicaProfilo(s.fodmap, profilo);
  const nutri = coloreNutriscore(s.nutriscore);
  const motivi = f.motivi.length ? `<ul>${f.motivi.map(m => `<li><strong>${escape(m.termine)}</strong> (${escape(m.gruppo)}, ${escape(m.colore ?? m.livello)})<br><span class="piccolo">Fonte: ${escape(m.fonte)}</span></li>`).join('')}</ul>` : '';
  $('scheda').innerHTML = `<h2>${escape(s.nome || 'Prodotto senza nome')}</h2><div class="indicatore ${escape(f.stato)}"><strong>FODMAP: ${escape(f.stato)}</strong><p>${escape(f.messaggio)}</p>${motivi}<p class="piccolo">Stima dagli ingredienti, non misura di laboratorio. Conta anche la porzione.</p></div><div class="nutri" aria-label="Nutri-Score ${escape(nutri.lettera)}"><span class="nutri-lettera" style="background:${nutri.colore}">${escape(nutri.lettera)}</span><span><strong>Nutri-Score</strong><br><span class="piccolo">${nutri.lettera === '?' ? 'non determinabile dai dati disponibili' : 'da A (migliore) a E'}</span></span></div><p class="scheda-riga"><strong>NOVA:</strong> ${escape(s.nova)}</p><p class="scheda-riga"><strong>Additivi:</strong> ${escape(s.additivi.elenco.join(', ') || 'nessuno dichiarato')}</p><p class="scheda-riga"><strong>Allergeni:</strong> ${escape(s.allergeni.stato === 'sconosciuti' ? 'sconosciuti' : s.allergeni.elenco.join(', '))}</p><details><summary>Ingredienti</summary><p>${escape(s.ingredienti || 'Non disponibili')}</p></details>`;
  $('scheda').prepend(immagine(s.foto_url, 'foto-prodotto', `Foto del prodotto ${s.nome || ''}`.trim(), s.foto_miniatura));
  if (s.fonte === 'Open Food Facts') completaFoto(s).catch(() => {});
  const el = document.createElement('button'); el.type = 'button'; el.id = 'elimina-prodotto'; el.className = 'secondario'; el.textContent = 'Elimina questo prodotto';
  el.addEventListener('click', () => eliminaCorrente(s)); $('scheda').append(el);
  if (s.foto?.startsWith('data:image/')) { const img = document.createElement('img'); img.src = s.foto; img.alt = 'Foto dell’etichetta'; img.className = 'foto-scheda'; $('scheda').append(img); }
  if (!String(s.ingredienti ?? '').trim()) {
    const box = document.createElement('div'); box.className = 'indicatore arancione'; box.id = 'ingredienti-mancanti';
    box.innerHTML = '<p><strong>Gli ingredienti di questo prodotto non sono nella banca dati.</strong> Fotografa l’elenco ingredienti sulla confezione: l’app legge il testo e calcola il colore.</p>';
    const b = document.createElement('button'); b.type = 'button'; b.id = 'foto-mancanti'; b.textContent = 'Fotografa gli ingredienti';
    b.addEventListener('click', () => apriFoto(s));
    box.append(b); $('scheda').prepend(box);
  }
  $('data').value = new Date().toISOString().slice(0, 10);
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
  if (!await esisteProdotto(db, p.codice)) return; // eliminato nel frattempo: non risalvarlo
  await salvaProdotto(db, nuovo);
  Object.assign(p, nuovo);
  if (corrente?.codice === p.codice) { const vecchia = $('scheda').querySelector('.foto-prodotto'); if (vecchia) vecchia.replaceWith(immagine(nuovo.foto_url, 'foto-prodotto', `Foto del prodotto ${nuovo.nome || ''}`.trim(), nuovo.foto_miniatura)); }
  await aggiornaArchivio();
}
async function eliminaCorrente(s) {
  if (!db || !s?.codice) return;
  if (!confirm(`Eliminare «${s.nome || 'questo prodotto'}» e le sue osservazioni dall'archivio? Non si può annullare.`)) return;
  try {
    await eliminaProdotto(db, s.codice);
    corrente = null; $('scheda').hidden = true; $('scheda').replaceChildren(); $('osservazioni-sezione').hidden = true;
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
  $('nome-manuale').value = base?.nome ?? '';
  $('scheda').hidden = !base; $('osservazioni-sezione').hidden = true;
  $('foto-sezione').hidden = false; $('foto-sezione').scrollIntoView({ behavior: 'smooth' }); $('foto').click();
}

async function cercaCodice(codice) {
  if (!db || !regole) return msg('App non pronta. Ricarica la pagina.');
  if (!/^\d{8,14}$/.test(codice)) return msg('Inserisci un codice a barre di 8–14 cifre.');
  fermaCamera();
  msg('Ricerca in corso…');
  const fields = 'code,product_name,product_name_it,generic_name_it,generic_name,lang,ingredients_text,ingredients_text_it,ingredients_text_en,nutriscore_grade,nova_group,additives_tags,allergens_tags,image_front_url,image_front_small_url,image_ingredients_url,image_url,selected_images';
  try {
    const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(codice)}.json?fields=${fields}`;
    const risposta = await scarica(url);
    if (!risposta.ok) throw new Error(`Servizio non disponibile (${risposta.status})`);
    const scheda = costruisciScheda(await risposta.json(), regole);
    if (!scheda.trovato) { corrente = { codice }; $('scheda').hidden = true; $('osservazioni-sezione').hidden = true; $('foto-sezione').hidden = false; msg('Prodotto non trovato: usa la foto dell’etichetta.'); return; }
    mostraScheda(scheda);
    await salvaProdotto(db, { ...scheda, fonte: 'Open Food Facts', salvato_il: new Date().toISOString() });
    await aggiornaArchivio();
    msg('Scheda salvata sul telefono.');
  } catch (errore) { msg(`Ricerca non riuscita: ${errore.message}. I prodotti salvati restano nell’archivio.`); }
}

$('nome-form').addEventListener('submit', async e => {
  e.preventDefault();
  const q = $('nome-cerca').value.trim(); if (q.length < 2) return;
  const box = $('nome-risultati'); box.replaceChildren(); msg('Ricerca per nome in corso…');
  try {
    const r = await scarica(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=10&fields=code,product_name,product_name_it,generic_name_it,generic_name,brands,image_front_small_url,image_front_thumb_url`);
    if (!r.ok) throw new Error(`Servizio non disponibile (${r.status})`);
    const hits = (await r.json()).hits ?? [];
    if (!hits.length) return msg('Nessun prodotto con questo nome. Prova un altro nome o fotografa l’etichetta.');
    for (const h of hits.map(normalizzaRisultato)) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'voce';
      const testo = document.createElement('span'); testo.textContent = `${h.nome || 'Senza nome'}${h.marca ? ' · ' + h.marca : ''} (${h.codice})`;
      b.append(immagine(h.miniatura, 'miniatura', ''), testo);
      b.addEventListener('click', () => { box.replaceChildren(); cercaCodice(h.codice); });
      box.append(b);
    }
    msg('Scegli il prodotto giusto dall’elenco.');
  } catch (errore) { msg(`Ricerca per nome non riuscita: ${errore.message}. Riprova o usa il codice a barre.`); }
});
$('apri-foto').addEventListener('click', () => apriFoto(null));

function fermaCamera() { if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } $('video').hidden = true; }
$('codice-form').addEventListener('submit', e => { e.preventDefault(); cercaCodice($('codice').value.trim()); });
$('scansiona').addEventListener('click', async () => {
  if (!('BarcodeDetector' in window)) return msg('Scansione non disponibile in questo browser. Inserisci il codice a mano.');
  try {
    const detector = new BarcodeDetector({ formats: ['ean_13', 'ean_8', 'upc_a', 'upc_e'] });
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
    $('video').srcObject = stream; $('video').hidden = false; await $('video').play(); msg('Inquadra il codice a barre.');
    const tenta = async () => {
      if (!stream) return;
      try { const codici = await detector.detect($('video')); if (codici.length) { const codice = codici[0].rawValue; $('codice').value = codice; await cercaCodice(codice); return; } }
      catch { fermaCamera(); msg('Scansione non riuscita. Inserisci il codice a mano.'); return; }
      if (stream) setTimeout(tenta, 200); // un controllo ogni 200 ms: meno batteria e telefono meno caldo
    };
    setTimeout(tenta, 200);
  } catch { fermaCamera(); msg('Fotocamera non disponibile. Inserisci il codice a mano.'); }
});

$('foto').addEventListener('change', async e => {
  const file = e.target.files?.[0]; if (!file) return;
  if (fotoUrl) URL.revokeObjectURL(fotoUrl);
  fotoUrl = URL.createObjectURL(file); $('anteprima').src = fotoUrl; $('anteprima').hidden = false;
  $('ocr-avviso').textContent = 'Lettura locale in corso…';
  const testo = await leggiTestoFoto(file);
  if (testo === null) $('ocr-avviso').textContent = 'Riconoscimento locale non disponibile. Trascrivi gli ingredienti a mano.';
  else { $('testo-etichetta').value = testo; $('ocr-avviso').textContent = 'Controlla e correggi il testo prima di confermare.'; }
});
$('conferma-foto').addEventListener('click', async () => {
  if (!db || !regole) return;
  const ingredienti = $('testo-etichetta').value.trim();
  if (!ingredienti) return msg('Trascrivi gli ingredienti prima di confermare.');
  const nome = $('nome-manuale').value.trim() || corrente?.nome || 'Etichetta senza nome';
  const s = { fodmap: analizzaIngredienti(ingredienti, regole), nutriscore: corrente?.nutriscore ?? 'non determinabile', nova: corrente?.nova ?? 'non determinabile', additivi: corrente?.additivi ?? { elenco: [] }, allergeni: corrente?.allergeni ?? { stato: 'sconosciuti', elenco: [] }, trovato: true, codice: corrente?.codice || `foto-${Date.now()}`, nome, ingredienti };
  try {
    const file = $('foto').files?.[0];
    if (!file) return msg('Seleziona una foto dell’etichetta.');
    const foto = await new Promise((resolve, reject) => { const lettore = new FileReader(); lettore.onload = () => resolve(lettore.result); lettore.onerror = () => reject(lettore.error); lettore.readAsDataURL(file); });
    const prodotto = { ...s, foto, fonte: 'foto etichetta', salvato_il: new Date().toISOString() };
    await salvaProdotto(db, prodotto); mostraScheda(prodotto); await aggiornaArchivio(); msg('Etichetta confermata e salvata.');
  }
  catch (errore) { msg(`Salvataggio non riuscito: ${errore.message}`); }
});

$('osservazione-form').addEventListener('submit', async e => {
  e.preventDefault(); if (!corrente || !db) return;
  try { await salvaOsservazione(db, { codice: corrente.codice, data: $('data').value, quantita: $('quantita').value.trim(), sintomi: $('sintomi').value.trim(), livello: $('livello').value }); e.target.reset(); msg('Osservazione salvata.'); }
  catch (errore) { msg(`Osservazione non salvata: ${errore.message}`); }
});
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
