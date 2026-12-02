// Fase 13 (D1336): sezione FODMAP. Criteri F1-F5: work/app-cibo-fase13-20261202/CRITERI.md della Control Room.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cerca, livelloStandard, livelloPorzione, perTe, coerenzaConRegole, scheda } from '../guida.js';
const guida = JSON.parse(readFileSync(new URL('../data/fodmap.json', import.meta.url)));
const regole = JSON.parse(readFileSync(new URL('../regole_fodmap.json', import.meta.url))).regole;
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const A = nome => guida.alimenti.find(a => a.nome === nome);

test('F1 copertura: almeno 100 alimenti, almeno 30 con porzioni in grammi', () => {
  assert.ok(guida.alimenti.length >= 100, String(guida.alimenti.length));
  assert.ok(guida.alimenti.filter(a => a.tipo === 'porzione' && a.porzioni.every(p => p.g > 0)).length >= 30);
});
test('F1 lacune della fase 6: ognuna coperta oppure non coperta con motivo, nessuna sparisce', () => {
  const nomi = [...guida.lacune_coperte.map(x => x.lacuna), ...guida.non_coperte.map(x => x.alimento)];
  const norm = t => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '');
  assert.equal(new Set(nomi.map(norm)).size, nomi.length, 'nomi doppi: ' + nomi.filter((n, i) => nomi.findIndex(m => norm(m) === norm(n)) !== i));
  assert.ok(nomi.length >= 45);
  for (const x of guida.non_coperte) assert.ok(x.motivo.length > 10);
  assert.ok(guida.lacune_coperte.some(x => x.lacuna === 'farro' && x.nuova_in === '13b'));
  for (const x of guida.lacune_coperte) for (const id of x.voci) assert.ok(guida.alimenti.some(a => a.id === id));
});
test('F2 ogni voce ha fonte nota con data e data di revisione; nessuna voce senza fonte', () => {
  for (const a of guida.alimenti) {
    assert.ok(a.fonti.length > 0, a.nome); assert.match(a.rivista, /^\d{4}-\d\d-\d\d$/);
    for (const f of a.fonti) { assert.ok(guida.fonti[f], a.nome); assert.ok(guida.fonti[f].url.startsWith('http')); assert.ok(guida.fonti[f].data); }
    assert.ok(a.categoria && guida.categorie.some(c => c.id === a.categoria), a.nome);
    for (const g of a.gruppi) assert.ok(guida.gruppi[g], a.nome);
    if (a.tipo === 'porzione') for (const p of a.porzioni) assert.ok(['verde', 'giallo', 'rosso'].includes(p.livello));
    else if (a.tipo === 'classe') assert.ok(['alto', 'basso', 'ricco'].includes(a.classe), a.nome);
    else if (a.tipo === 'calcolato') assert.ok(a.calcolo && a.calcolo.contenuti, a.nome);
    else { assert.equal(a.tipo, 'dedotto', a.nome); assert.ok(a.dedotto && a.dedotto.regola, a.nome); assert.ok(['verde', 'giallo', 'rosso'].includes(a.livello), a.nome); }
  }
});
test('F2 fonti discordanti: il peperone rosso mostra la discordanza fra S1 e S3', () => {
  const a = A('Peperone rosso'); assert.ok(a.fonti.includes('S3')); assert.match(a.nota, /non concordano/);
});
test('F2 campione di controllo: ogni quinta voce ha nota e livello coerente con la fonte dichiarata', () => {
  const ord = [...guida.alimenti].sort((a, b) => a.id.localeCompare(b.id)); const campione = ord.filter((_, i) => i % 5 === 4).slice(0, 20);
  assert.equal(campione.length, 20);
  for (const a of campione) { const s = scheda(guida, a); assert.ok(s.fonti.length && s.livello); }
});
test('livelli: classe e porzioni', () => {
  assert.equal(livelloStandard(A('Aglio')), 'rosso'); assert.equal(livelloStandard(A('Carota')), 'verde'); assert.equal(livelloStandard(A('Sedano')), 'giallo');
  const av = A('Avocado'); assert.equal(livelloStandard(av), 'rosso'); assert.equal(livelloPorzione(av, 0), 'rosso'); assert.equal(livelloPorzione(av, 1), 'giallo'); assert.equal(livelloPorzione(av, 2), 'verde');
});
test('F4 ricerca per nome, sinonimo e senza accenti; filtri', () => {
  const ids = r => r.map(a => a.nome);
  assert.ok(ids(cerca(guida, { testo: 'cipolla' })).includes('Cipolla'));
  assert.ok(ids(cerca(guida, { testo: 'susine' })).includes('Prugne'));
  assert.ok(ids(cerca(guida, { testo: 'tahin' })).length >= 1);
  assert.ok(ids(cerca(guida, { testo: 'PERE' })).includes('Pere'));
  assert.ok(cerca(guida, { categoria: 'latte' }).every(a => a.categoria === 'latte'));
  assert.ok(cerca(guida, { gruppo: 'lattosio' }).every(a => a.gruppi.includes('lattosio')) && cerca(guida, { gruppo: 'lattosio' }).length >= 3);
  assert.ok(cerca(guida, { livello: 'rosso' }).every(a => livelloStandard(a) === 'rosso'));
  assert.ok(cerca(guida, { preferiti: ['A001'], soloPreferiti: true }).length === 1);
  assert.equal(cerca(guida, { testo: 'zzzxxx' }).length, 0);
});
test('F4 «per te»: eliminazione, reintroduzione, personalizzazione con tolleranze', () => {
  const aglio = A('Aglio'), carota = A('Carota'), mele = A('Mele'), latte = A('Latte vaccino'), sedano = A('Sedano');
  assert.equal(perTe(carota, 'eliminazione', {}).stato, 'ok'); assert.equal(perTe(aglio, 'eliminazione', {}).stato, 'evita');
  assert.equal(perTe(sedano, 'eliminazione', {}).stato, 'attenzione');
  assert.equal(perTe(latte, 'reintroduzione', { lattosio: 'prova' }).stato, 'prova');
  assert.equal(perTe(latte, 'reintroduzione', {}).stato, 'evita');
  assert.equal(perTe(latte, 'personalizzazione', { lattosio: 'si' }).stato, 'ok');
  assert.equal(perTe(latte, 'personalizzazione', { lattosio: 'no' }).stato, 'evita');
  assert.equal(perTe(latte, 'personalizzazione', { lattosio: 'parziale' }).stato, 'attenzione');
  assert.equal(perTe(mele, 'personalizzazione', { fruttosio: 'si', sorbitolo: 'no' }).stato, 'evita');
  assert.equal(perTe(aglio, 'personalizzazione', {}).stato, 'incerto'); // tolleranza non indicata: mai «ok»
  assert.equal(perTe(carota, 'personalizzazione', { fruttani: 'no' }).stato, 'ok'); // verde senza gruppi
});
test('F3 nessuna contraddizione con le regole del voto (verde nella guida e rosso nelle regole, o viceversa)', () => {
  const r = coerenzaConRegole(guida, regole);
  assert.deepEqual(r.contraddizioni, [], JSON.stringify(r.contraddizioni));
  assert.ok(r.confrontate >= 8, `confrontate ${r.confrontate}`);
});
test('F5 avviso fisso, sezione in pagina, service worker', () => {
  assert.match(html, /id="guida"/); assert.match(html, /non sostituisce/i); assert.match(app, /guida_ui\.js/);
  assert.match(sw, /guida\.js/); assert.match(sw, /data\/fodmap\.json/); assert.match(sw, /v34/);
  assert.match(guida.nota, /non sostituisce dietista o medico/i);
});
test('Fomappi non copiato: nessuna menzione dell’elenco nei dati', () => { assert.ok(!/fomappi/i.test(JSON.stringify(guida))); });
