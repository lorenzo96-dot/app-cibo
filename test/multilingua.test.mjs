// Criteri C1-C4 di fase3/CRITERI.md, scritti PRIMA del codice (30/11/2026). Non modificare dopo il risultato.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { costruisciScheda } from '../motore.js';
const regole = JSON.parse(fs.readFileSync(new URL('../regole_fodmap.json', import.meta.url), 'utf8')).regole;
const corpus = JSON.parse(fs.readFileSync(new URL('./corpus_off.json', import.meta.url), 'utf8'));
const off = p => ({ status: 1, product: { code: '1', product_name: 'x', ...p } });
const stato = (testo, lang) => costruisciScheda(off({ ingredients_text: testo, lang }), regole).fodmap.stato;

const ESCLUSI = ['2050001123817', '7613032316815'];
const ATTESO = {
  '20093709': 'arancione', '0628110146113': 'rosso', '2183838005350': 'arancione', '8436039434998': 'arancione',
  '0063211214420': 'rosso', '3497911105127': 'arancione', '6134602000190': 'arancione', '5400101260269': 'grigio',
  '7804630010285': 'grigio', '7798116166507': 'grigio', '2406681048849': 'rosso', '8437014839432': 'arancione',
  '8402001017896': 'rosso', '8410199380111': 'grigio', '7792260000052': 'arancione',
  '4750271400028': 'arancione', '0054047439071': 'grigio', '4337256994682': 'rosso', '4104420235472': 'arancione',
  '4003586105660': 'rosso', '4009249023227': 'arancione', '4002575311129': 'grigio'
};
test('C1 22 prodotti veri: colore atteso 22 su 22', () => {
  const usati = corpus.filter(p => !ESCLUSI.includes(p.code));
  assert.equal(usati.length, 22);
  const sbagliati = usati.filter(p => stato(p.ingredients_text, p.lang) !== ATTESO[p.code])
    .map(p => `${p.code}: atteso ${ATTESO[p.code]}, dato ${stato(p.ingredients_text, p.lang)}`);
  assert.deepEqual(sbagliati, []);
});
test('C2 nessun avviso «lingua» per fr, es, de', () => {
  for (const p of corpus.filter(p => !ESCLUSI.includes(p.code)))
    assert.ok(!/lingua/i.test(costruisciScheda(off({ ingredients_text: p.ingredients_text, lang: p.lang }), regole).fodmap.messaggio), p.code);
});

// C3: un termine per regola e per lingua (testo di una riga, prodotto in quella lingua).
const SINTETICI = [
  ['R01', 'rosso', { fr: 'sel, ail, eau', es: 'sal, ajo, agua', de: 'Salz, Knoblauch, Wasser' }],
  ['R01', 'rosso', { fr: 'sel, oignons, eau', es: 'sal, cebolla en polvo', de: 'Salz, Zwiebelpulver' }],
  ['R02', 'rosso', { fr: 'eau, inuline', es: 'agua, inulina', de: 'Wasser, Inulin' }],
  ['R02', 'rosso', { fr: 'eau, racine de chicorée', es: 'agua, raíz de achicoria', de: 'Wasser, Chicorée-Wurzel' }],
  ['R03', 'rosso', { fr: 'eau, galacto-oligosaccharides', es: 'agua, galactooligosacáridos', de: 'Wasser, Galactooligosaccharide' }],
  ['R04', 'arancione', { fr: 'eau, farine de blé', es: 'agua, harina de trigo', de: 'Wasser, Weizenmehl' }],
  ['R04', 'arancione', { fr: 'eau, seigle, orge', es: 'agua, centeno, cebada', de: 'Wasser, Roggen, Gerste' }],
  ['R05', 'arancione', { fr: 'eau, pois chiches, lentilles', es: 'agua, garbanzos, lentejas', de: 'Wasser, Kichererbsen, Linsen' }],
  ['R05', 'arancione', { fr: 'eau, soja', es: 'agua, soja', de: 'Wasser, Sojabohnen' }],
  ['R06', 'arancione', { fr: 'eau, légumes déshydratés', es: 'agua, verduras deshidratadas', de: 'Wasser, Gemüsepulver' }],
  ['R07', 'arancione', { fr: 'eau, arômes naturels', es: 'agua, aromas naturales', de: 'Wasser, natürliche Aromen' }],
  ['R08', 'rosso', { fr: 'eau, miel', es: 'agua, miel', de: 'Wasser, Honig' }],
  ['R08', 'rosso', { fr: 'eau, sirop de glucose-fructose', es: 'agua, jarabe de glucosa-fructosa', de: 'Wasser, Glukose-Fruktose-Sirup' }],
  ['R08', 'rosso', { fr: 'eau, jus de pomme', es: 'agua, zumo de manzana', de: 'Wasser, Apfelsaft' }],
  ['R09', 'rosso', { fr: 'eau, sorbitol', es: 'agua, sorbitol', de: 'Wasser, Sorbit' }],
  ['R09', 'rosso', { fr: 'eau, xylitol', es: 'agua, xilitol', de: 'Wasser, Xylit' }],
  ['R09', 'rosso', { fr: 'eau, maltitol', es: 'agua, maltitol', de: 'Wasser, Maltit' }],
  ['R10', 'arancione', { fr: 'eau, lait écrémé en poudre', es: 'agua, leche desnatada en polvo', de: 'Wasser, Magermilchpulver' }],
  ['R10', 'arancione', { fr: 'eau, crème', es: 'agua, nata', de: 'Wasser, Sahne' }],
  ['R10', 'arancione', { fr: 'eau, lactose', es: 'agua, lactosa', de: 'Wasser, Laktose' }],
  ['R10b', 'arancione', { fr: 'eau, fromage frais', es: 'agua, queso fresco', de: 'Wasser, Frischkäse' }],
  ['R10c', 'arancione', { fr: 'eau, lactosérum', es: 'agua, suero de leche', de: 'Wasser, Molke' }],
  ['R11', 'arancione', { fr: 'eau, pomme, poire', es: 'agua, manzana, pera', de: 'Wasser, Apfel, Birne' }],
  ['R11', 'arancione', { fr: 'eau, pêches', es: 'agua, melocotón', de: 'Wasser, Pfirsich' }],
  ['R11b', 'arancione', { fr: 'eau, abricots', es: 'agua, albaricoque', de: 'Wasser, Aprikosen' }],
  ['R12', 'arancione', { fr: 'eau, champignons', es: 'agua, setas', de: 'Wasser, Pilze' }]
];
for (const [id, atteso, per] of SINTETICI) for (const [lang, testo] of Object.entries(per))
  test(`C3 ${id} ${lang}: «${testo}» → ${atteso}`, () => assert.equal(stato(testo, lang), atteso));

test('C3 esclusioni: latte vegetale, senza lattosio, acido lattico non attivano le regole del lattosio (la soia resta R05, come in italiano)', () => {
  for (const [lang, t] of [['fr', 'eau, lait de coco, acide lactique'], ['fr', 'eau, boisson au soja, sans lactose'],
    ['es', 'agua, leche de almendra, ácido láctico'], ['es', 'agua, bebida de soja, sin lactosa'],
    ['de', 'Wasser, Kokosmilch, Milchsäure'], ['de', 'Wasser, Hafermilch, Mandelmilch, laktosefrei'], ['de', 'Wasser, Sojadrink']]) {
    const m = costruisciScheda(off({ ingredients_text: t, lang }), regole).fodmap.motivi;
    assert.deepEqual(m.filter(x => x.regola.startsWith('R10')), [], t);
  }
});
test('C3 lecitina di soia neutra anche in francese, spagnolo e tedesco', () => {
  assert.equal(stato('sucre, lécithine de soja', 'fr'), 'grigio');
  assert.equal(stato('azúcar, lecitina de soja', 'es'), 'grigio');
  assert.equal(stato('Zucker, Sojalecithin', 'de'), 'grigio');
});

test('C4 lingua ancora non coperta (olandese): grigio diventa arancione con avviso, rosso resta rosso', () => {
  const g = costruisciScheda(off({ ingredients_text: 'suiker, water, zout', lang: 'nl' }), regole).fodmap;
  assert.equal(g.stato, 'arancione'); assert.ok(/lingua/i.test(g.messaggio));
  assert.equal(stato('water, sorbitol', 'nl'), 'rosso');
});
test('C4 testo inglese con lang francese (etichetta sbagliata) viene analizzato lo stesso', () => {
  assert.equal(stato('tomatoes, garlic, onions', 'fr'), 'rosso');
});

// Aggiunto dopo il controllo a campione su altri prodotti veri (falsi allarmi trovati: «Lecithine (aus Soja)», «Lecithine (enthält Soja)»).
test('C3b lecitina di soia tedesca con «aus» e «enthält» resta neutra', () => {
  assert.equal(stato('Zucker, Emulgator: Lecithine (aus Soja), Vanillin', 'de'), 'grigio');
  assert.equal(stato('Zucker, Emulgator: Lecithine (enthält Soja)', 'de'), 'grigio');
  assert.equal(stato('Zucker, Sojamehl, Lecithine (aus Soja)', 'de'), 'arancione');
});

// Aggiunti dopo il parere di ChatGPT sulle traduzioni (PARERE.md, parte 1): falsi allarmi e mancanze.
test('C3c parere: falsi allarmi dei termini con ~ e termini brevi', () => {
  for (const [lang, t] of [['de', 'Mangold, Wasser'], ['de', 'Kakaobohnen, Zucker'], ['de', 'Honigmelone, Wasser'], ['de', 'Apfelpektin, Zucker'],
    ['de', 'Buchweizen, Wasser'], ['fr', 'blé noir, eau'], ['es', 'trigo sarraceno, agua'], ['es', 'nata de coco, agua'],
    ['fr', 'noix de pomme de cajou, crème de tartre'], ['fr', 'semoule de maïs, eau'], ['es', 'sémola de maíz, agua'], ['fr', 'fruits secs, eau']])
    assert.equal(stato(t, lang), 'grigio', t);
  assert.equal(stato('getrocknetes Gemüse, Wasser', 'de'), 'arancione');
  assert.equal(stato('semoule de blé dur, eau', 'fr'), 'arancione');
});
