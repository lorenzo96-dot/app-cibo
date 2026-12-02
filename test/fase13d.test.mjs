// Fase 13d (D1348): nuove fonti nella guida FODMAP (Per te 117: studi, poi fonte più autorevole, poi dedotto). Criteri N1-N4 scritti prima dei dati: work/app-cibo-fase13d-20261202/CRITERI.md della Control Room.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cerca, livelloStandard, perTe, verificaCalcoli, calcolaLivello, coerenzaConRegole } from '../guida.js';
const file = n => readFileSync(new URL(n, import.meta.url), 'utf8');
const guida = JSON.parse(file('../data/fodmap.json')), vecchi = JSON.parse(file('./livelli_13b.json')), regole = JSON.parse(file('../regole_fodmap.json')).regole;
const ui = file('../guida_ui.js'), sw = file('../sw.js');
const nome = n => guida.alimenti.find(a => a.nome === n);

// Dedotte che diventano voci vere (Iacovou 2015, classe Monash): nome -> livello della fonte.
const DA_DEDOTTO = {
  verde: ['Anice stellato', 'Cardamomo', 'Cilantro e coriandolo', 'Coriandolo', 'Cumino', 'Cannella', 'Paprika', 'Zafferano', 'Lemongrass', 'Erba cipollina', 'Peperoncino', 'Zenzero', 'Germogli di fagioli', 'Porri, foglie', 'Scalogno, parte verde', 'Litchi', 'Lime'],
  rosso: ['Fagioli mungo', 'Semi di soia', 'Soia', 'Taro (tubero)', 'Scalogno', 'Pompelmo', 'Pane di segale', 'Tagliatelle di grano', 'Tagliolini di frumento', 'Udon (tagliolini)']
};
// Voci nuove con fonte forte: nome -> [tipo, livello]. Sorgo (calcolato) si controlla a parte con la formula.
const NUOVE = {
  'Acqua di cocco': ['classe', 'giallo'], 'Cachi e loti': ['classe', 'rosso'], 'Cherimoya': ['classe', 'rosso'], 'Cho cho (chayote)': ['classe', 'rosso'],
  'Cioccolato al latte': ['porzione', 'giallo'], 'Cioccolato bianco': ['porzione', 'giallo'], 'Dragon fruit (pitaya)': ['classe', 'verde'], 'Gombo': ['classe', 'verde'],
  'Guava matura': ['classe', 'verde'], 'Guava poco matura': ['classe', 'rosso'], "Latte d'avena": ['porzione', 'verde'], 'Latte di quinoa': ['classe', 'rosso'],
  'Manioca': ['classe', 'verde'], 'Miso': ['classe', 'verde'], "Castagna d'acqua cinese": ['classe', 'verde'], 'Olivello spinoso': ['classe', 'rosso'],
  'Pinoli': ['classe', 'verde'], 'Ribes nero': ['classe', 'rosso'], 'Tamarindo': ['classe', 'verde'], 'Camomilla': ['classe', 'rosso']
};
const DEBOLI = { 'Bamboo': 'giallo', 'Olive': 'giallo', 'Finocchio': 'giallo', 'Oolong tea': 'rosso', 'Tisana al finocchio': 'rosso', 'Tè chai': 'giallo', 'Tè verde intenso': 'giallo', 'Vino': 'giallo' };
const NON_DEDUCIBILI_RESTANO = ['Caffè d\'orzo', 'Callaloo', 'Cicoria, foglie', 'Cotognata', 'Curry in polvere', 'Edamame', 'Feijoa', 'Fichi d\'india', 'Formaggio Cancoillotte', 'Kombucha', 'Limonata', 'More', 'Pane d\'avena', 'Proteine isolate', 'Whey concentrato', 'Whey idrolizzato', 'Proteine di riso in polvere', 'Ribes', 'Sorbetto', 'Tamarillo', 'Birra', 'Pawpaw'];

test('N4.1 27 dedotte diventano voci vere con il livello della fonte (classe Monash), con fonte Iacovou 2015', () => {
  for (const [lv, nomi] of Object.entries(DA_DEDOTTO)) for (const n of nomi) {
    const a = nome(n); assert.ok(a, n); assert.equal(a.tipo, 'classe', n); assert.equal(livelloStandard(a), lv, n); assert.equal(a.dedotto, undefined, n);
    assert.ok(a.fonti.some(f => /^S\d+$/.test(f) && /Iacovou/.test(guida.fonti[f].testo)), n); assert.match(a.nota, /Iacovou|2015/, n);
  }
  assert.equal(Object.values(DA_DEDOTTO).flat().length, 27);
});
test('N4.1/N2 Wasabi resta dedotta e grigia; Semi di finocchio resta dedotta con la fonte debole scritta', () => {
  assert.equal(nome('Wasabi').tipo, 'dedotto'); assert.equal(livelloStandard(nome('Wasabi')), 'grigio');
  const s = nome('Semi di finocchio'); assert.equal(s.tipo, 'dedotto'); assert.equal(livelloStandard(s), 'grigio'); assert.ok(s.fonti.some(f => /^W\d+$/.test(f)));
  assert.match(s.nota, /fonte debole|fonte secondaria/i);
});
test('N2 corrispondenze di nome: Cherimoya, Lime e «Scalogno, parte verde» dichiarate nella nota; Pawpaw non usata', () => {
  assert.match(nome('Cherimoya').nota, /custard apple/i); assert.match(nome('Lime').nota, /succo/i); assert.match(nome('Scalogno, parte verde').nota, /spring onion|cipollotto/i);
  assert.equal(nome('Pawpaw'), undefined);
  const c = guida.copertura.voci.find(x => x.nome === 'Pawpaw'); assert.equal(c.regola, 'R0'); assert.equal(c.voce, null);
});
test('N4.2 venti voci nuove con fonte forte: tipo e livello attesi, fonte con url, nota con citazione', () => {
  for (const [n, [tipo, lv]] of Object.entries(NUOVE)) {
    const a = nome(n); assert.ok(a, n); assert.equal(a.tipo, tipo, n); assert.equal(livelloStandard(a), lv, n);
    assert.ok(a.fonti.length >= 1 && a.fonti.every(f => guida.fonti[f]?.url && guida.fonti[f]?.letta), n); assert.ok(a.nota.length > 30, n); assert.match(a.rivista, /^2026-12-02$/);
    assert.ok(a.fonti.every(f => !/^W\d+$/.test(f)), n + ': fonte debole in voce forte');
  }
  assert.equal(Object.keys(NUOVE).length, 20);
});
test('N4.2 porzioni: cioccolati 30 g giallo; latte d’avena 104 ml verde e 250 ml rosso, in ml', () => {
  for (const n of ['Cioccolato al latte', 'Cioccolato bianco']) assert.deepEqual(nome(n).porzioni.map(p => [p.g, p.livello]), [[30, 'giallo']]);
  const l = nome("Latte d'avena"); assert.deepEqual(l.porzioni.map(p => [p.g, p.u, p.livello]), [[104, 'ml', 'verde'], [250, 'ml', 'rosso']]);
  assert.match(ui, /p\.u\b/); assert.ok(!/ml.*\(\$\{p\.g\} g\)/.test(ui));
});
test('N3 sorgo: calcolato con la formula (Alowo 2025), completo, livello = quello ricalcolato; nessun livello scelto a mano', () => {
  const a = nome('Sorgo'); assert.equal(a.tipo, 'calcolato'); const c = a.calcolo;
  assert.equal(c.completo, true); assert.equal(c.settore, 'cereali'); assert.equal(c.rif_g, 40);
  assert.deepEqual([c.contenuti.fruttani.v, c.contenuti.gos.v, c.contenuti.fruttosio.v, c.contenuti.sorbitolo.v, c.contenuti.mannitolo.v], [0.63, 0.22, 0.2, 0, 0]);
  const r = calcolaLivello(guida, c, 40); assert.equal(r.livello, 'rosso'); assert.equal(livelloStandard(a), r.livello);
  assert.ok(Math.abs(r.rapporti.oligosaccaridi - (0.63 + 0.22) * 0.4 / 0.3) < 1e-6);
  assert.ok(c.porzioni.every(p => p.livello === calcolaLivello(guida, c, p.g).livello)); assert.ok(a.fonti.some(f => /Alowo/.test(guida.fonti[f].testo)));
});
test('N1/N4.2 otto voci deboli o parziali: dedotte R8, grigie, stima mai verde, fonte con tipo debole o parziale scritto; mai «per te: ok»', () => {
  for (const [n, stima] of Object.entries(DEBOLI)) {
    const a = nome(n); assert.ok(a, n); assert.equal(a.tipo, 'dedotto', n); assert.equal(a.dedotto.regola, 'R8', n); assert.equal(livelloStandard(a), 'grigio', n);
    assert.equal(a.dedotto.stima, stima, n); assert.notEqual(a.dedotto.stima, 'verde', n); assert.equal(perTe(a, {}).stato, 'incerto', n); assert.match(a.nota, /fonte debole|parziale|preliminare|secondaria/i, n);
    assert.ok(a.fonti.length >= 1 && a.fonti.every(f => guida.fonti[f]?.url), n);
  }
  assert.match(guida.regole_deduzione.R8, /debole|parziale/i);
  const v = n => guida.copertura.voci.find(x => x.nome === n); for (const n of Object.keys(DEBOLI)) assert.deepEqual([v(n).regola, v(n).tipo], ['R8', 'dedotto'], n);
});
test('N1 fonti nuove: id S/F/W, quelle deboli (W) hanno tipo «debole» e sono usate solo da dedotte R8 o Semi di finocchio', () => {
  const W = Object.entries(guida.fonti).filter(([id]) => /^W\d+$/.test(id)); assert.equal(W.length, 2);
  for (const [id, f] of W) { assert.match(f.tipo, /debole/i, id); assert.ok(f.url && f.data && f.letta, id); }
  for (const a of guida.alimenti) if (a.fonti.some(f => /^W\d+$/.test(f))) assert.ok(a.tipo === 'dedotto' && (a.dedotto.regola === 'R8' || a.nome === 'Semi di finocchio'), a.nome);
  for (const [id, f] of Object.entries(guida.fonti)) assert.ok(/Monash/.test(f.testo) || /^F\d/.test(id) || /^W\d/.test(id), id);
  assert.ok(!/friendly/i.test(JSON.stringify(guida.fonti)));
  for (const [id, f] of Object.entries(guida.fonti)) assert.ok(f.testo && f.url && f.data && f.tipo && f.letta, id);
});
test('N4.4 nessun’altra voce cambia livello: le voci già presenti hanno il livello di partenza, salvo le attese; id nuovi non toccano quelli vecchi', () => {
  const attese = new Set([...Object.values(DA_DEDOTTO).flat()]);
  for (const [id, [, lv]] of Object.entries(vecchi)) {
    const a = guida.alimenti.find(x => x.id === id); assert.ok(a, id); const n = a.nome;
    if (attese.has(n)) continue;
    if (['Yogurt greco', 'Mozzarella di vacca', 'Mozzarella di bufala', 'Cavolfiore', 'Bacche di goji secche'].includes(n)) continue; // 13c; cavolfiore e goji D1403 (138 A)
    const ora = a.tipo === 'dedotto' ? a.dedotto.stima : livelloStandard(a);
    assert.equal(ora, lv, n);
  }
  const nuovi = guida.alimenti.filter(a => !(a.id in vecchi)); assert.equal(nuovi.length, 20 + 1 + 8, 'voci nuove');
  assert.equal(new Set(guida.alimenti.map(a => a.id)).size, guida.alimenti.length); assert.equal(guida.alimenti.length, 443 + 29);
});
test('N4.2 conteggi: dedotte 200 (219 meno 27 meno 0 plus 8), grigie = dedotte, non deducibili restano 22 con motivo', () => {
  const ded = guida.alimenti.filter(a => a.tipo === 'dedotto'); assert.equal(ded.length, 219 - 27 + 8);
  assert.equal(cerca(guida, { livello: 'grigio' }).length, ded.length); assert.ok(guida.alimenti.filter(a => a.tipo !== 'dedotto').every(a => livelloStandard(a) !== 'grigio'));
  const nd = guida.copertura.voci.filter(x => x.regola === 'R0'); assert.deepEqual(nd.map(x => x.nome).sort(), [...NON_DEDUCIBILI_RESTANO].sort());
  for (const x of nd) assert.ok(guida.non_coperte.some(y => y.alimento.toLowerCase() === x.nome.toLowerCase()), x.nome);
  assert.equal(guida.copertura.riassunto_confronto.non_confrontabili, 22);
});
test('N4.7 coerenza interna e con le regole del voto; copertura: ogni nome punta a una voce esistente o è non deducibile con motivo', () => {
  assert.deepEqual(verificaCalcoli(guida), []); const r = coerenzaConRegole(guida, regole); assert.deepEqual(r.contraddizioni, []);
  const ids = new Set(guida.alimenti.map(a => a.id));
  for (const x of guida.copertura.voci) { if (x.voce) assert.ok(ids.has(x.voce), x.nome); else assert.equal(x.regola, 'R0', x.nome); }
  const lac = new Set(guida.lacune_coperte.flatMap(x => x.voci)); for (const n of Object.keys(NUOVE)) assert.ok(lac.has(nome(n).id) || !guida.non_coperte.some(y => y.alimento.toLowerCase() === n.toLowerCase()), n);
  const norm = t => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '');
  const nomi = [...guida.lacune_coperte.map(x => x.lacuna), ...guida.non_coperte.map(x => x.alimento)]; assert.equal(new Set(nomi.map(norm)).size, nomi.length);
});
test('N4.7 la tabella dell’altra app non è nel repository (nessun file di livelli copiati)', () => {
  const tutto = JSON.stringify(guida); assert.ok(!/fom_norm|fom_raw/i.test(tutto));
  assert.ok(Array.isArray(guida.copertura.voci) && guida.copertura.voci.every(v => !('rif' in v) && !('livello' in v)));
});
test('Pagina e SW: unità ml nelle porzioni, regola R8 nella pagina, service worker v36', () => {
  assert.match(sw, /v(3[6-9]|4[0-9])/); assert.match(ui, /R8|dedotto/); assert.match(ui, /p\.u \?\? 'g'|u \?\? 'g'/);
});
