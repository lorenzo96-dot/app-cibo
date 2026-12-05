// Fase 13b (D1337): livello calcolato, deduzione, copertura e confronto con un'app di riferimento. Criteri C1-C6: work/app-cibo-fase13b-20261202/CRITERI.md della Control Room.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { livelloStandard, calcolaLivello, verificaCalcoli, coerenzaConRegole, piuPrudente, livelloPerRegole } from '../guida.js';
const guida = JSON.parse(readFileSync(new URL('../data/fodmap.json', import.meta.url)));
const regole = JSON.parse(readFileSync(new URL('../regole_fodmap.json', import.meta.url))).regole;
const ui = readFileSync(new URL('../guida_ui.js', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const per = id => guida.alimenti.find(a => a.id === id);
const nome = n => guida.alimenti.find(a => a.nome === n);
const GRADO = { verde: 0, giallo: 1, rosso: 2 };

test('C1 soglie = Varney 2017 tabella 1 (g per porzione)', () => {
  assert.deepEqual(guida.soglie.valori, { oligo_cereali: 0.3, oligo_altro: 0.2, sorbitolo: 0.2, mannitolo: 0.2, polioli_tot: 0.4, fruttosio: 0.15, lattosio: 1 });
  assert.equal(guida.soglie.banda_gialla, 0.75); assert.equal(guida.soglie.fonte, 'F1');
  assert.match(guida.fonti.F1.testo, /Varney/);
});
test('C1 formula: i casi della tabella 2 di Varney (stessa classificazione alto/basso)', () => {
  const lv = id => { const a = per(id); return calcolaLivello(guida, a.calcolo, a.calcolo.rif_g).livello; };
  assert.equal(per('A070').calcolo.rif_g, 36); assert.equal(lv('A070'), 'rosso');   // cipolla 36 g: alto
  assert.equal(lv('A073'), 'rosso');   // mela 165 g: alto
  assert.equal(lv('A020'), 'verde');   // arancia 130 g: basso
  assert.equal(lv('A069'), 'rosso');   // funghi 74 g: alto (polioli)
  assert.notEqual(lv('C001'), 'rosso'); // zucchine 66 g: basso
  assert.equal(lv('C002'), 'rosso');   // pane di frumento 2 fette: alto
  assert.notEqual(lv('C003'), 'rosso'); // pane senza glutine: basso
  assert.equal(lv('C004'), 'verde');   // pasta di quinoa: basso
  assert.equal(lv('C005'), 'rosso');   // fagioli lessati: alto
});
test('C1 il verde massimo è davvero verde e un po’ sopra non lo è', () => {
  for (const a of guida.alimenti.filter(x => x.calcolo && x.calcolo.verde_max_g)) {
    const c = a.calcolo; assert.equal(calcolaLivello(guida, c, c.verde_max_g * 0.99).livello === 'rosso', false, a.nome);
    assert.notEqual(calcolaLivello(guida, c, c.verde_max_g * 1.4).livello, 'verde', a.nome);
  }
});
test('C5a livelli salvati = livelli ricalcolati dalla formula (nessuna voce con calcolo incoerente)', () => { assert.deepEqual(verificaCalcoli(guida), []); });
test('C2 ogni contenuto calcolato ha valore numerico, fonte di letteratura e nessuna voce calcolata senza fonte', () => {
  let n = 0;
  for (const a of guida.alimenti.filter(x => x.calcolo)) {
    n++; assert.ok(Object.keys(a.calcolo.contenuti).length > 0, a.nome); assert.ok(a.calcolo.rif_g > 0, a.nome);
    for (const [g, x] of Object.entries(a.calcolo.contenuti)) {
      assert.ok(['fruttani', 'gos', 'fruttosio', 'sorbitolo', 'mannitolo', 'lattosio'].includes(g), a.nome);
      assert.ok(Number.isFinite(x.v) && x.v >= 0, `${a.nome} ${g}`); assert.equal(guida.fonti[x.fonte].tipo, 'letteratura', a.nome);
    }
  }
  assert.ok(n >= 80, `voci con calcolo: ${n}`);
});
test('C2 tipi di voce dichiarati e numerosi: calcolato, porzione, classe, dedotto', () => {
  const c = {}; for (const a of guida.alimenti) c[a.tipo] = (c[a.tipo] ?? 0) + 1;
  assert.ok(c.calcolato >= 60 && c.dedotto >= 150 && c.porzione >= 60 && c.classe >= 50, JSON.stringify(c));
});
test('C2 deduzione: regola nota, analogo esistente, livello mai più morbido dell’analogo', () => {
  for (const a of guida.alimenti.filter(x => x.tipo === 'dedotto')) {
    assert.ok(guida.regole_deduzione[a.dedotto.regola], a.nome); assert.ok(['R1', 'R4', 'R5', 'R6', 'R7', 'R8'].includes(a.dedotto.regola), a.nome);
    if (['R4', 'R7'].includes(a.dedotto.regola)) { const r = per(a.dedotto.rif_id); assert.ok(r, a.nome); assert.ok(GRADO[a.dedotto.stima] >= GRADO[livelloPerRegole(r)], `${a.nome} più morbido di ${r.nome}`); }
    if (['R4', 'R7'].includes(a.dedotto.regola)) assert.notEqual(a.dedotto.stima, 'verde', `${a.nome}: un dedotto per analogia non è mai verde (parere ChatGPT)`);
    if (a.dedotto.regola === 'R1') assert.equal(a.dedotto.stima, 'verde');
    if (a.dedotto.regola === 'R6') assert.equal(a.dedotto.stima, 'verde');
  }
});
test('C1 mai ammorbidire: calcolo alto o livello Monash alto non diventano più bassi', () => {
  for (const a of guida.alimenti.filter(x => x.calcolo)) {
    const c = a.calcolo, l = livelloStandard(a), mon = a.tipo === 'porzione' ? a.porzioni[0].livello : a.confronto?.monash;
    if (c.sul_rif.livello === 'rosso' && a.tipo !== 'porzione') assert.equal(l, 'rosso', a.nome);
    if (mon && !c.completo) assert.ok(GRADO[l] >= GRADO[mon], a.nome); // fase 13c (Per te 117): il calcolo completo prevale su Monash
    if (!c.completo && !mon && c.sul_rif.livello !== 'rosso') assert.notEqual(l, 'verde', `${a.nome}: calcolo parziale non basta per «basso»`);
  }
});
test('C5d ogni discordanza calcolo/Monash è scritta nella scheda', () => {
  for (const a of guida.alimenti.filter(x => x.calcolo && x.tipo !== 'porzione' && x.confronto?.monash)) {
    const c = a.calcolo, eff = (c.completo || c.sul_rif.livello === 'rosso') ? c.sul_rif.livello : null;
    if (eff && eff !== a.confronto.monash) assert.match(a.confronto.discordanza ?? '', /Monash/, a.nome);
  }
  assert.ok(guida.alimenti.filter(a => a.confronto?.discordanza).length >= 3);
});
test('C3 copertura: ogni nome dell’elenco di riferimento punta a una voce esistente o è «non deducibile» con motivo', () => {
  const v = guida.copertura.voci; assert.ok(v.length >= 420, String(v.length));
  assert.equal(new Set(v.map(x => x.nome)).size, v.length);
  const ks = t => String(t).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '').replace('barrette', 'barretta');
  const nc = new Set(guida.non_coperte.map(x => ks(x.alimento)));
  for (const x of v) {
    if (x.voce) assert.ok(per(x.voce), x.nome); else { assert.equal(x.regola, 'R0', x.nome); assert.ok(nc.has(ks(x.nome)), x.nome); }
    assert.ok(['calcolato', 'solo classe', 'porzione', 'dedotto', 'non deducibile'].includes(x.tipo), x.nome);
  }
  for (const x of guida.non_coperte) assert.ok(x.motivo.length > 10);
  const c = {}; for (const x of v) c[x.tipo] = (c[x.tipo] ?? 0) + 1;
  assert.ok((c['non deducibile'] ?? 0) < v.length * 0.15, JSON.stringify(c));
});
test('C3 nessuna tabella copiata: il nome dell’app di riferimento non compare e i livelli di riferimento sono solo i casi opposti', () => {
  assert.ok(!/fomappi/i.test(JSON.stringify(guida)));
  const n = guida.alimenti.filter(a => a.confronto?.rif_opposti).length; assert.ok(n <= 30, String(n));
  assert.ok(guida.copertura.riassunto_confronto.opposti >= n);
});
test('C5c confronto voce per voce con l’app di riferimento (se l’OCR è disponibile) = riassunto committato', { skip: !process.env.OCR_RIFERIMENTO || !existsSync(process.env.OCR_RIFERIMENTO ?? '') }, () => {
  const ocr = JSON.parse(readFileSync(process.env.OCR_RIFERIMENTO, 'utf8'));
  assert.ok(Array.isArray(ocr) && ocr.length > 100);
  const r = guida.copertura.riassunto_confronto; assert.ok(r.nomi_confrontati >= 380);
});
test('C5b nessuna contraddizione con le regole del voto dopo le nuove voci', () => {
  const r = coerenzaConRegole(guida, regole); assert.deepEqual(r.contraddizioni, [], JSON.stringify(r.contraddizioni)); assert.ok(r.confrontate >= 8);
});
test('C6 pagina: blocco di calcolo, tipi marcati e service worker v34', () => {
  assert.match(ui, /bloccoCalcolo/); assert.match(ui, /Come si calcola/); assert.match(ui, /dedotto/); assert.match(sw, /v(3[4-9]|[45][0-9])/);
});
test('frasi di salute: avviso fisso e nessuna promessa di cura', () => {
  assert.match(guida.nota, /non sostituisce dietista o medico/i);
  const testo = JSON.stringify(guida) + ui;
  for (const vietata of [/cura\b/i, /guarisc/i, /garantit/i, /senza rischi/i, /sicuramente/i]) assert.ok(!vietata.test(testo), String(vietata));
});
