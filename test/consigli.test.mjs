// D1369: «Consigli per me» a tendina chiusa e alternative nella stessa famiglia d'uso (biscotti mai con crackers).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cercaAlternative, famigliaUso, stessaFamiglia } from '../alternative.js';

const regole = JSON.parse(readFileSync(new URL('../regole_fodmap.json', import.meta.url))).regole;
const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../style.css', import.meta.url), 'utf8');
const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const p = (code, categories, extra = {}) => ({ code, product_name: extra.nome ?? 'P' + code, ingredients_text_it: 'riso, acqua', lang: 'it', nutriscore_grade: 'a', nova_group: 1, nutriments: { 'energy-kcal_100g': 350, fat_100g: 3, 'saturated-fat_100g': 1, carbohydrates_100g: 70, sugars_100g: 2, proteins_100g: 6, salt_100g: 0.5 }, categories, countries: ['en:italy'], brands: ['X'], ...extra });
const finto = hits => { const f = async () => ({ ok: true, json: async () => ({ hits }) }); return f; };
// caso reale: biscotti con categorie povere, l'ultima e quella larga che contiene anche i crackers
const biscotti = { codice: '8999', nome: 'Biscotti frollini', categorie: ['en:snacks', 'en:biscuits-and-crackers'], fodmap: { stato: 'rosso' }, nutriscore: 'E', nova: 4, ingredienti: 'farina di frumento, zucchero' };

test('C1 biscotti: i crackers non sono alternative, i biscotti si', async () => {
  const hits = [
    p('1001', ['en:snacks', 'en:salty-snacks', 'en:appetizers', 'en:biscuits-and-crackers', 'en:crackers-appetizers', 'en:crackers'], { nome: 'Crackers integrali' }),
    p('1002', ['en:snacks', 'en:salty-snacks', 'en:biscuits-and-crackers'], { nome: 'Cracker salati' }),
    p('1004', ['en:snacks', 'en:sweet-snacks', 'en:biscuits-and-cakes', 'en:biscuits-and-crackers', 'en:biscuits', 'en:crackers-breakfast', 'en:gluten-free-biscuits'], { nome: 'Crackers Bio di Grano Saraceno' }), // caso reale OFF 8057741688297: nome cracker, categorie biscotti
    p('1003', ['en:snacks', 'en:sweet-snacks', 'en:biscuits-and-cakes', 'en:biscuits-and-crackers', 'en:biscuits'], { nome: 'Frollini di riso' }),
  ];
  const alt = await cercaAlternative(biscotti, regole, finto(hits));
  assert.deepEqual(alt.map(a => a.codice), ['1003']);
});
test('C1 il nome aiuta se le categorie sono troppo larghe', () => {
  assert.equal(famigliaUso(['en:snacks', 'en:biscuits-and-crackers'], 'Biscotti frollini'), 'dolce');
  assert.equal(famigliaUso(['en:snacks', 'en:biscuits-and-crackers'], 'Crackers'), 'salato');
  assert.equal(stessaFamiglia({ tags: ['en:crackers'], nome: '' }, { tags: ['en:biscuits'], nome: '' }), false);
  assert.equal(stessaFamiglia({ tags: ['en:yogurts'], nome: '' }, { tags: ['en:milks'], nome: '' }), true);
  assert.equal(stessaFamiglia({ tags: ['en:biscuits'], nome: '' }, { tags: ['en:fruit-juices'], nome: '' }), false);
});
test('C2 tendina «Consigli per me»: pulsante con aria-expanded chiuso, contenuto nascosto, apertura al tocco', () => {
  assert.match(app, /id="consigli-btn"[^>]*aria-expanded="false"[^>]*aria-controls="alternative"/);
  assert.match(app, /id="alternative" hidden/);
  assert.match(app, /setAttribute\('aria-expanded', String\(apri\)\); \$\('alternative'\)\.hidden = !apri/);
  assert.ok(css.includes('.consigli-btn'));
});
test('C2 La mia spesa: il blocco delle alternative parte chiuso', () => {
  const ui = readFileSync(new URL('../miaspesa_ui.js', import.meta.url), 'utf8');
  assert.ok(!/chiave === 'alternative'\) det\.open = true/.test(ui)); assert.match(ui, /if \(chiave === 'ok'\) det\.open = true/);
});
test('C3 service worker v48', () => assert.match(sw, /app-cibo-static-v48/));
