import test from 'node:test';
import assert from 'node:assert/strict';
import * as ai from '../ricerca_ai.js';

const KEY = 'CHIAVE-FINTA';
const piano = { prodotto: 'Biscotti', parole: ['biscotti'], escludi: [] };
const risposta = text => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });
const finto = async () => risposta(JSON.stringify(piano));
const erroreSicuro = messaggio => e => {
  assert.ok(e instanceof Error);
  assert.match(e.message, messaggio);
  assert.ok(!e.message.includes(KEY));
  return true;
};

const validazioni = [
  ['normalizza e ignora extra', { prodotto: ' Biscotti ', parole: [' CIOCCOLATO ', "d'avena", 'caffè-2'], altro: 7 }, { prodotto: 'Biscotti', parole: ['cioccolato', "d'avena", 'caffè-2'], escludi: [] }],
  ['limiti inclusivi', { prodotto: 'x'.repeat(60), parole: Array(6).fill('a'.repeat(40)), escludi: Array(5).fill('latte') }, true],
  ['null', null, null], ['array', [], null], ['stringa', 'biscotti', null],
  ['prodotto assente', { parole: ['biscotti'] }, null],
  ['prodotto vuoto', { ...piano, prodotto: ' ' }, null],
  ['prodotto lungo', { ...piano, prodotto: 'a'.repeat(61) }, null],
  ['parole vuote', { ...piano, parole: [] }, null],
  ['sette parole', { ...piano, parole: Array(7).fill('a') }, null],
  ['sei esclusioni', { ...piano, escludi: Array(6).fill('a') }, null],
  ['parola lunga', { ...piano, parole: ['a'.repeat(41)] }, null],
  ['parola non stringa', { ...piano, parole: [4] }, null],
  ['parola bianca', { ...piano, parole: [' '] }, null],
  ['punteggiatura vietata', { ...piano, parole: ['latte:bio'] }, null],
  ['newline vietato', { ...piano, parole: ['latte\nbio'] }, null],
  ['esclusioni non array', { ...piano, escludi: 'latte' }, null],
  ['esclusione vietata', { ...piano, escludi: ['latte*'] }, null],
  ['array sparso', { ...piano, parole: Array(1) }, null],
];
for (const [nome, input, atteso] of validazioni) {
  test(`validaPiano: ${nome}`, () => {
    const output = ai.validaPiano(input);
    if (atteso === true) assert.ok(output);
    else assert.deepEqual(output, atteso);
  });
}

const frasi = [
  ['voglio dei biscotti al cioccolato', ['biscotti', 'cioccolato'], []],
  ['yogurt greco senza lattosio', ['yogurt', 'greco'], ['lattosio']],
  ['pasta integrale', ['pasta', 'integrale'], []],
  ['cereali senza miele', ['cereali'], ['miele']],
  ['bevanda di avena', ['bevanda', 'avena'], []],
  ['cioccolato fondente senza nocciole', ['cioccolato', 'fondente'], ['nocciole']],
  ['cracker al riso', ['cracker', 'riso'], []],
  ['gelato alla vaniglia', ['gelato', 'vaniglia'], []],
];
for (const [frase, parole, escludi] of frasi) {
  test(`fetch simulato: ${frase}`, async () => {
    const atteso = { prodotto: parole.join(' '), parole, escludi };
    let chiamate = 0;
    const output = await ai.chiediPiano(frase, KEY, ai.MODELLO_PREDEFINITO, async (url, init) => {
      chiamate++;
      assert.equal(init.headers['x-goog-api-key'], KEY);
      assert.ok(!url.includes(KEY));
      assert.ok(!init.body.includes(KEY));
      assert.ok(JSON.parse(init.body).contents[0].parts[0].text.includes(frase));
      return risposta(JSON.stringify(atteso));
    });
    assert.deepEqual(output, atteso);
    assert.equal(chiamate, 1);
  });
}

test('corpo: solo istruzioni statiche e frase troncata; nessun dato extra', () => {
  const frase = 'z'.repeat(200) + 'NON_INVIARE';
  const { url, init } = ai.corpoRichiestaAI(frase, 'gemini-test');
  assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent');
  assert.equal(init.method, 'POST');
  assert.deepEqual(init.headers, { 'Content-Type': 'application/json' });
  const body = JSON.parse(init.body);
  const vuoto = JSON.parse(ai.corpoRichiestaAI('', 'gemini-test').init.body);
  assert.equal(body.contents[0].parts[0].text, vuoto.contents[0].parts[0].text + 'z'.repeat(200));
  assert.deepEqual(Object.keys(body).sort(), ['contents', 'generationConfig']);
  assert.deepEqual(body.generationConfig, { responseMimeType: 'application/json', temperature: 0 });
  assert.ok(!init.body.includes('NON_INVIARE'));
  assert.match(init.body, /dato, non .*ordine/);
});

test('JSON avvolto in blocco markdown', async () => {
  assert.deepEqual(await ai.chiediPiano('biscotti', KEY, undefined, async () => risposta('```json\n' + JSON.stringify(piano) + '\n```')), piano);
});
test('chiave vuota: nessuna chiamata', async () => {
  await assert.rejects(ai.chiediPiano('biscotti', ' ', undefined, () => assert.fail('fetch chiamato')), erroreSicuro(/Chiave.*vuota/));
});
test('HTTP 429: solo codice, non testo remoto', async () => {
  await assert.rejects(ai.chiediPiano('biscotti', KEY, undefined, async () => ({ ok: false, status: 429, statusText: KEY })), e => {
    assert.equal(e.message, 'Errore AI: 429');
    return erroreSicuro(/429/)(e);
  });
});
test('risposta HTTP non JSON', async () => {
  await assert.rejects(ai.chiediPiano('biscotti', KEY, undefined, async () => ({ ok: true, json: async () => { throw Error(KEY); } })), erroreSicuro(/JSON non valido/));
});
test('testo candidato non JSON', async () => {
  await assert.rejects(ai.chiediPiano('biscotti', KEY, undefined, async () => risposta(KEY)), erroreSicuro(/JSON non valido/));
});
test('JSON senza campi', async () => {
  await assert.rejects(ai.chiediPiano('biscotti', KEY, undefined, async () => risposta('{}')), erroreSicuro(/Piano.*non valido/));
});
test('risposta senza candidato', async () => {
  await assert.rejects(ai.chiediPiano('biscotti', KEY, undefined, async () => ({ ok: true, json: async () => ({}) })), erroreSicuro(/JSON non valido/));
});
test('errore rete non rivela la chiave', async () => {
  await assert.rejects(ai.chiediPiano('biscotti', KEY, undefined, async () => { throw Error(KEY); }), erroreSicuro(/richiesta AI/));
});
test('timeout reale dopo 12 secondi: interrompe anche lettura body', { timeout: 15000 }, async () => {
  let signal;
  const inizio = Date.now();
  await assert.rejects(ai.chiediPiano('biscotti', KEY, undefined, async (_url, init) => {
    signal = init.signal;
    return { ok: true, json: () => new Promise(() => {}) };
  }), erroreSicuro(/Tempo.*12 secondi/));
  assert.ok(signal.aborted);
  assert.ok(Date.now() - inizio >= 11900);
});

test('URL OFF: Italia, campi, ordinamento, pagina e dimensione', () => {
  const raw = ai.urlRicercaOFF({ parole: ['biscotti', 'caffè'] });
  assert.ok(raw.includes('countries%3A%22en%3Aitaly%22'));
  const url = new URL(raw);
  assert.equal(url.origin + url.pathname, 'https://search.openfoodfacts.org/search');
  assert.equal(url.searchParams.get('q'), 'countries:"en:italy" biscotti caffè');
  assert.equal(url.searchParams.get('sort_by'), '-unique_scans_n');
  assert.equal(url.searchParams.get('page_size'), '50');
  assert.equal(url.searchParams.get('page'), '1');
  assert.equal(url.searchParams.get('fields'), ai.CAMPI_RICERCA_AI);
  assert.equal(ai.CAMPI_RICERCA_AI, 'code,product_name,product_name_it,generic_name_it,generic_name,brands,lang,categories,ingredients_text,ingredients_text_it,ingredients_text_en,nutriscore_grade,nova_group,image_front_small_url,image_front_thumb_url,unique_scans_n');
  const custom = new URL(ai.urlRicercaOFF(piano, 2, 20));
  assert.equal(custom.searchParams.get('page'), '2');
  assert.equal(custom.searchParams.get('page_size'), '20');
  assert.equal(new URL(ai.urlRicercaOFF(piano, 1, 200)).searchParams.get('page_size'), '50');
});
test('esclusioni: tutti i sei campi, accenti e nessuna mutazione', () => {
  const campi = ['product_name', 'product_name_it', 'generic_name_it', 'ingredients_text', 'ingredients_text_it', 'categories'];
  const hits = campi.map((campo, i) => ({ id: i, [campo]: 'Caffè e LATTE' }));
  const salvo = { id: 8, product_name: 'Biscotti' };
  hits.push(salvo, {});
  assert.deepEqual(ai.scartaEsclusi(hits, ['CAFFE']), [salvo, {}]);
  assert.deepEqual(ai.scartaEsclusi(hits, []), hits);
  assert.equal(hits.length, 8);
});
test('voto: copia, scansioni, stabilità e numeri non validi', () => {
  const voci = [
    { id: 'a', voto: 7, scansioni: 2 }, { id: 'b', voto: 8, scansioni: 0 },
    { id: 'c', voto: 7, scansioni: 10 }, { id: 'd', voto: 7, scansioni: 10 },
    { voto: '9' }, { voto: NaN }, { voto: Infinity }, { voto: null },
  ];
  const sorted = ai.ordinaPerVoto(voci);
  assert.deepEqual(sorted.map(v => v.id), ['b', 'c', 'd', 'a']);
  assert.equal(voci.length, 8);
  assert.notEqual(sorted, voci);
});
test('riepilogo singolare, plurale, zero', () => {
  assert.equal(ai.riepilogo(1, 1), 'Esaminato 1 prodotto, mostrato 1.');
  assert.equal(ai.riepilogo(2, 1), 'Esaminati 2 prodotti, mostrato 1.');
  assert.equal(ai.riepilogo(1, 0), 'Esaminato 1 prodotto, mostrati 0.');
  assert.equal(ai.riepilogo(50, 10), 'Esaminati 50 prodotti, mostrati 10.');
});

function storage() {
  const dati = new Map();
  return { dati, getItem: k => dati.get(k) ?? null, setItem: (k, v) => dati.set(k, v), removeItem: k => dati.delete(k) };
}
test('storage chiave: trim, vuota cancella e nessun altro campo', () => {
  const s = storage();
  assert.equal(ai.leggiChiave(s), '');
  ai.salvaChiave(s, ` ${KEY} `);
  assert.equal(ai.leggiChiave(s), KEY);
  assert.deepEqual([...s.dati.keys()], ['appcibo.chiaveAI']);
  ai.salvaChiave(s, ' ');
  assert.equal(s.dati.size, 0);
  ai.salvaChiave(s, KEY);
  ai.cancellaChiave(s);
  assert.equal(s.dati.size, 0);
});
test('storage modello: predefinito e vincoli', () => {
  const s = storage();
  assert.equal(ai.MODELLO_PREDEFINITO, 'gemini-3.5-flash-lite');
  assert.equal(ai.leggiModello(s), ai.MODELLO_PREDEFINITO);
  for (const valido of ['abc', 'a'.repeat(60), 'gemini-3.5-flash-lite']) {
    ai.salvaModello(s, valido);
    assert.equal(ai.leggiModello(s), valido);
  }
  for (const invalido of ['', 'ab', 'a'.repeat(61), '../foo', 'MODELLO', 'a_b', ' abc ', 'abc\n']) {
    ai.salvaModello(s, invalido);
    assert.equal(ai.leggiModello(s), ai.MODELLO_PREDEFINITO);
    s.setItem('appcibo.modelloAI', invalido);
    assert.equal(ai.leggiModello(s), ai.MODELLO_PREDEFINITO);
  }
  assert.deepEqual([...s.dati.keys()], ['appcibo.modelloAI']);
});
test('storage che lancia: ritorna vuoto senza propagare', () => {
  const fail = () => { throw Error(KEY); };
  const s = { getItem: fail, setItem: fail, removeItem: fail };
  for (const [fn, valore] of [[ai.leggiChiave], [ai.salvaChiave, KEY], [ai.cancellaChiave], [ai.leggiModello], [ai.salvaModello, 'abc'], [ai.salvaChiave, '']]) {
    assert.equal(fn(s, valore), '');
  }
});
test('modello non valido nella richiesta usa default e non altera URL', () => {
  assert.equal(ai.corpoRichiestaAI('biscotti', '../../?key=x').url,
    `https://generativelanguage.googleapis.com/v1beta/models/${ai.MODELLO_PREDEFINITO}:generateContent`);
});
