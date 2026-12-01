import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { costruisciScheda, nomeProdotto, fotoProdotto, normalizzaRisultato, nomeAllergene, nomeLingua } from '../motore.js';

const H = 'https://images.openfoodfacts.org/images/products/1/';
const off = product => ({ status: 1, product: { code: '123', product_name: 'X', ingredients_text_it: 'sale', ...product } });

test('F1a foto frontale', () => assert.equal(costruisciScheda(off({ image_front_url: H + 'a.400.jpg' }), []).foto_url, H + 'a.400.jpg'));
test('F1b ripiego selected_images, italiano prima', () => {
  const p = { selected_images: { front: { display: { en: H + 'en.jpg', it: H + 'it.jpg' } } } };
  assert.equal(fotoProdotto(p), H + 'it.jpg');
  assert.equal(fotoProdotto({ selected_images: { front: { display: { fr: H + 'fr.jpg' } } } }), H + 'fr.jpg');
});
test('F1c ripiego foto ingredienti, poi image_url', () => {
  assert.equal(fotoProdotto({ image_ingredients_url: H + 'i.jpg' }), H + 'i.jpg');
  assert.equal(fotoProdotto({ image_url: H + 'u.jpg' }), H + 'u.jpg');
});
test('F1d senza foto: stringa vuota, nessun errore', () => {
  assert.equal(fotoProdotto({}), '');
  assert.equal(fotoProdotto(null), '');
  assert.equal(costruisciScheda(off({}), []).foto_url, '');
});
test('F1e solo https di images.openfoodfacts.org', () => {
  assert.equal(fotoProdotto({ image_front_url: 'http://images.openfoodfacts.org/a.jpg' }), '');
  assert.equal(fotoProdotto({ image_front_url: 'https://evil.example/a.jpg' }), '');
  assert.equal(fotoProdotto({ image_front_url: 'https://images.openfoodfacts.org.evil.example/a.jpg' }), '');
  assert.equal(fotoProdotto({ image_front_url: 'javascript:alert(1)' }), '');
});
test('F2 risultato ricerca con miniatura', () => {
  const r = normalizzaRisultato({ code: 80177173, product_name: 'Nutella', product_name_it: '', generic_name_it: 'Crema alle nocciole', brands: ['xx:Ferrero'], image_front_small_url: H + 's.200.jpg' });
  assert.deepEqual(r, { codice: '80177173', nome: 'Crema alle nocciole', marca: 'Ferrero', miniatura: H + 's.200.jpg' });
  assert.equal(normalizzaRisultato({ code: '1' }).miniatura, '');
  assert.equal(normalizzaRisultato({ code: '1', image_front_small_url: 'https://x.example/a.jpg' }).miniatura, '');
});
test('F3 nome italiano con priorità', () => {
  assert.equal(nomeProdotto({ product_name_it: 'Crema', generic_name_it: 'G', product_name: 'Cream', generic_name: 'g' }), 'Crema');
  assert.equal(nomeProdotto({ generic_name_it: 'Generico it', product_name: 'Cream' }), 'Generico it');
  assert.equal(nomeProdotto({ product_name: 'Cream', generic_name: 'g' }), 'Cream');
  assert.equal(nomeProdotto({ generic_name: 'Generico' }), 'Generico');
  assert.equal(nomeProdotto({}), '');
  assert.equal(costruisciScheda(off({ product_name: 'Cream', product_name_it: 'Crema' }), []).nome, 'Crema');
});
test('F4a allergeni in italiano', () => {
  assert.equal(nomeAllergene('en:milk'), 'latte');
  assert.equal(nomeAllergene('en:gluten'), 'glutine');
  assert.equal(nomeAllergene('en:nuts'), 'frutta a guscio');
  assert.equal(nomeAllergene('en:sulphur-dioxide-and-sulphites'), 'anidride solforosa e solfiti');
  assert.equal(nomeAllergene('en:something-new'), 'something new');
  assert.deepEqual(costruisciScheda(off({ allergens_tags: ['en:milk', 'en:soybeans'] }), []).allergeni.elenco, ['latte', 'soia']);
});
test('F4b nome della lingua', () => {
  assert.equal(nomeLingua('nl'), 'olandese');
  assert.equal(nomeLingua('pt'), 'portoghese');
  assert.equal(nomeLingua('zz'), 'zz');
  const s = costruisciScheda({ status: 1, product: { code: '1', lang: 'nl', ingredients_text: 'water, suiker' } }, []);
  assert.match(s.fodmap.messaggio, /olandese/);
  assert.doesNotMatch(s.fodmap.messaggio, /«nl»/);
});
test('F4c testi visibili senza inglese', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ');
  for (const w of ['Search', 'Scan', 'Save', 'Profile', 'Settings', 'Loading', 'Error']) assert.doesNotMatch(html, new RegExp(`\\b${w}\\b`));
  const m = JSON.parse(readFileSync(new URL('../manifest.webmanifest', import.meta.url), 'utf8'));
  assert.equal(m.lang, 'it');
  assert.ok(m.description && /cibo|prodott/i.test(m.description));
  assert.match(readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /<title>[^<]*[Cc]ibo/);
});
