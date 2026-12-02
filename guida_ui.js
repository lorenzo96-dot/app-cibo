// Fase 13: pagina della guida FODMAP. Logica in guida.js, dati in data/fodmap.json. Tolleranze, fase e preferiti restano sul telefono (localStorage).
import { cerca, perTe, scheda, livelloStandard, livelloPorzione, FASI } from './guida.js';
const el = (tag, cls, testo) => { const e = document.createElement(tag); if (cls) e.className = cls; if (testo !== undefined) e.textContent = testo; return e; };
const leggi = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; } };
const salva = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* spazio pieno o navigazione privata: la scelta vale solo per ora */ } };
const NOME_LIVELLO = { verde: 'basso', giallo: 'medio', rosso: 'alto' };
const NOME_STATO = { ok: 'Per te: ok', attenzione: 'Per te: attenzione', evita: 'Per te: da evitare', prova: 'Per te: da provare', incerto: 'Per te: da verificare' };
const TOLLERANZE = [['', 'Non so'], ['si', 'Tollerato'], ['parziale', 'In parte'], ['no', 'Non tollerato'], ['prova', 'Lo sto provando']];
export async function avviaGuida(radice, scarica = fetch) {
  const r = await scarica('./data/fodmap.json'); if (!r.ok) { radice.textContent = 'Guida non disponibile: dati non caricati.'; return; }
  const guida = await r.json();
  const st = { testo: '', categoria: '', gruppo: '', livello: '', soloPreferiti: false, soloPerTe: false, fase: leggi('guida.fase', 'eliminazione'), tolleranze: leggi('guida.tolleranze', {}), preferiti: leggi('guida.preferiti', []), aperto: null, porzione: {} };
  radice.replaceChildren();
  radice.append(el('h2', '', 'Guida FODMAP agli alimenti'), el('p', 'avviso-fisso', 'Guida informativa: non sostituisce dietista o medico. Tutto va letto con la porzione: lo stesso alimento può essere basso, medio o alto.'));
  // fase della dieta
  const fasi = el('div', 'fasi'); fasi.setAttribute('role', 'group'); fasi.setAttribute('aria-label', 'Fase della dieta');
  const tol = document.createElement('details'); tol.className = 'tolleranze';
  const lista = el('div', 'elenco-guida'); lista.setAttribute('aria-live', 'polite');
  const conta = el('p', 'piccolo conta');
  const disegnaFasi = () => { fasi.replaceChildren(...FASI.map(([id, nome]) => { const b = el('button', 'chip-fase' + (st.fase === id ? ' attivo' : ''), nome); b.type = 'button'; b.setAttribute('aria-pressed', String(st.fase === id)); b.addEventListener('click', () => { st.fase = id; salva('guida.fase', id); disegnaFasi(); disegnaTol(); disegna(); }); return b; })); };
  const disegnaTol = () => {
    tol.replaceChildren(el('summary', '', 'Le mie tolleranze (per gruppo FODMAP)'));
    tol.append(el('p', 'piccolo', st.fase === 'eliminazione' ? 'In eliminazione contano solo i semafori. Le tolleranze servono da reintroduzione in poi.' : 'Segna come reagisci a ogni gruppo: l’elenco «per te» si adatta. Restano solo su questo telefono.'));
    for (const [g, nome] of Object.entries(guida.gruppi)) {
      const riga = el('label', 'riga-tol'); riga.append(el('span', '', nome));
      const s = document.createElement('select'); s.setAttribute('aria-label', `Tolleranza ${nome}`);
      for (const [v, t] of TOLLERANZE) { const o = el('option', '', t); o.value = v; if ((st.tolleranze[g] ?? '') === v) o.selected = true; s.append(o); }
      s.addEventListener('change', () => { if (s.value) st.tolleranze[g] = s.value; else delete st.tolleranze[g]; salva('guida.tolleranze', st.tolleranze); disegna(); });
      riga.append(s); tol.append(riga);
    }
  };
  // ricerca e filtri
  const form = el('div', 'filtri');
  const q = document.createElement('input'); q.type = 'search'; q.placeholder = 'Cerca un alimento (anche sinonimi)'; q.setAttribute('aria-label', 'Cerca un alimento'); q.autocomplete = 'off';
  q.addEventListener('input', () => { st.testo = q.value; disegna(); });
  const sel = (etichetta, opzioni, chiave) => { const s = document.createElement('select'); s.setAttribute('aria-label', etichetta); for (const [v, t] of [['', etichetta], ...opzioni]) { const o = el('option', '', t); o.value = v; s.append(o); } s.addEventListener('change', () => { st[chiave] = s.value; disegna(); }); return s; };
  const usate = new Set(guida.alimenti.map(a => a.categoria));
  form.append(q, sel('Tutte le categorie', guida.categorie.filter(c => usate.has(c.id)).map(c => [c.id, c.nome]), 'categoria'), sel('Ogni gruppo FODMAP', Object.entries(guida.gruppi), 'gruppo'), sel('Ogni livello', [['verde', 'Basso (verde)'], ['giallo', 'Medio (giallo)'], ['rosso', 'Alto (rosso)']], 'livello'));
  const spunta = (testo, chiave) => { const l = el('label', 'spunta'); const c = document.createElement('input'); c.type = 'checkbox'; c.addEventListener('change', () => { st[chiave] = c.checked; disegna(); }); l.append(c, ' ' + testo); return l; };
  form.append(spunta('Solo i miei preferiti', 'soloPreferiti'), spunta('Solo «per te: ok»', 'soloPerTe'));
  radice.append(el('h3', '', 'Fase della dieta'), fasi, tol, form, conta, lista);
  // dettaglio di una voce
  function dettaglio(a) {
    const s = scheda(guida, a); const box = el('div', 'dettaglio');
    if (a.tipo === 'porzione') {
      const i0 = st.porzione[a.id] ?? 0; const sceltaBox = el('div', 'porzioni'); sceltaBox.setAttribute('role', 'group'); sceltaBox.setAttribute('aria-label', 'Porzione');
      const esito = el('p', 'esito-porzione');
      const mostra = i => { st.porzione[a.id] = i; const p = a.porzioni[i]; esito.className = 'esito-porzione ' + p.livello; esito.textContent = `${p.misura} (${p.g} g): ${NOME_LIVELLO[p.livello]} in FODMAP`; [...sceltaBox.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i))); };
      a.porzioni.forEach((p, i) => { const b = el('button', 'chip-porz ' + p.livello, `${p.g} g`); b.type = 'button'; b.addEventListener('click', () => mostra(i)); sceltaBox.append(b); });
      box.append(sceltaBox, esito); mostra(i0);
      if (a.porzioni.length === 1) box.append(el('p', 'piccolo', 'Per porzioni più grandi la fonte pubblica non dà il livello.'));
    } else box.append(el('p', 'esito-porzione ' + s.livello, a.classe === 'ricco' ? 'Ricco di FODMAP: livello e porzione non indicati dalla fonte.' : `${NOME_LIVELLO[s.livello][0].toUpperCase() + NOME_LIVELLO[s.livello].slice(1)} in FODMAP (solo classe, senza porzione).`));
    if (s.gruppi.length) box.append(el('p', '', 'Gruppi FODMAP: ' + s.gruppi.join(', ')));
    else box.append(el('p', 'piccolo', 'Gruppi FODMAP: non indicati dalla fonte.'));
    if (s.nota) box.append(el('p', 'piccolo', s.nota));
    const f = el('ul', 'fonti-voce'); for (const x of s.fonti) { const li = el('li', 'piccolo'); const link = document.createElement('a'); link.href = x.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = x.testo; li.append(link, ` · fonte del ${x.data}, letta il ${x.letta}`); f.append(li); }
    box.append(f, el('p', 'piccolo', `Voce rivista il ${s.rivista}.`));
    return box;
  }
  function disegna() {
    const risultati = cerca(guida, st);
    conta.textContent = `${risultati.length} ${risultati.length === 1 ? "alimento" : "alimenti"} su ${guida.alimenti.length}`;
    lista.replaceChildren();
    for (const a of risultati.slice(0, 200)) {
      const lv = livelloStandard(a); const per = perTe(a, st.fase, st.tolleranze);
      const d = document.createElement('details'); d.className = 'voce-guida'; if (st.aperto === a.id) d.open = true;
      d.addEventListener('toggle', () => { if (d.open) st.aperto = a.id; else if (st.aperto === a.id) st.aperto = null; });
      const sm = el('summary'); const dot = el('span', 'semaforo ' + lv); dot.setAttribute('role', 'img'); dot.setAttribute('aria-label', 'Livello ' + NOME_LIVELLO[lv]);
      const nome = el('span', 'nome', a.nome); const stato = el('span', 'per-te ' + per.stato, NOME_STATO[per.stato]); const tipo = a.tipo === 'classe' ? el('span', 'solo-classe piccolo', 'solo classe') : null;
      sm.append(dot, nome, ...(tipo ? [tipo] : []), stato); d.append(sm);
      const fav = el('button', 'preferito', st.preferiti.includes(a.id) ? '★ Tra i preferiti' : '☆ Aggiungi ai preferiti'); fav.type = 'button'; fav.setAttribute('aria-pressed', String(st.preferiti.includes(a.id)));
      fav.addEventListener('click', () => { st.preferiti = st.preferiti.includes(a.id) ? st.preferiti.filter(x => x !== a.id) : [...st.preferiti, a.id]; salva('guida.preferiti', st.preferiti); fav.textContent = st.preferiti.includes(a.id) ? '★ Tra i preferiti' : '☆ Aggiungi ai preferiti'; fav.setAttribute('aria-pressed', String(st.preferiti.includes(a.id))); });
      d.append(dettaglio(a), el('p', 'piccolo', per.testo), fav); lista.append(d);
    }
    if (!risultati.length) lista.append(el('p', 'piccolo', 'Nessun alimento trovato. Se non c’è, la guida non ha una fonte pubblica letta per quell’alimento: vedi «Alimenti non coperti» qui sotto.'));
  }
  const nc = document.createElement('details'); nc.className = 'non-coperti'; nc.append(el('summary', '', `Alimenti non coperti (${guida.non_coperte.length})`), el('p', 'piccolo', 'Alimenti che ci si aspetta di trovare e per i quali non c’è una fonte pubblica letta. Non sono «sicuri» né «da evitare»: manca il dato. Per questi serve l’app Monash o il dietista.'));
  const ul = el('ul', 'piccolo'); for (const x of guida.non_coperte) ul.append(el('li', '', `${x.alimento}: ${x.motivo}`)); nc.append(ul);
  const fonti = document.createElement('details'); fonti.className = 'fonti-guida'; fonti.append(el('summary', '', 'Fonti usate'));
  const ul2 = el('ul', 'piccolo'); for (const [id, f] of Object.entries(guida.fonti)) { const li = el('li'); const a = document.createElement('a'); a.href = f.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = f.testo; li.append(`${id}: `, a, ` · ${f.data} · letta il ${f.letta}`); ul2.append(li); } fonti.append(ul2, el('p', 'piccolo', `Dati rivisti il ${guida.revisione}. ${guida.nota}`));
  radice.append(nc, fonti);
  disegnaFasi(); disegnaTol(); disegna();
}
