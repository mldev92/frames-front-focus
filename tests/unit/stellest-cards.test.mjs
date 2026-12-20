import test from 'node:test';
import assert from 'node:assert/strict';
import { productMetaDescription, productOgTitle, productPageTitle, productSchemaScripts } from '../../src/lib/product-seo.ts';
import { hidesStellestSpec, stellestCardHeading, stellestCardIntro, stellestCardLinks } from '../../src/lib/stellest-cards.ts';

const base = '/catalog_s/linzy_dlya_ochkov/detskie/';
const card = (slug, name, price, canonicalPath = `${base}${slug}/`) => ({
  id: 56366, slug, name, brand: 'Ессилор (Франция)', category: 'linzy-dlya-ochkov', price, inStock: true,
  description: '', descriptionHtml: `<p>Линза ${name} - новое решение от Essilor</p>`, images: [], specs: [], canonicalPath,
});
const rock = card('as_stellest_crizal_rock', 'AS Stellest Crizal Rock', 8760);
const prevencia = card('as_stellest_crizal_prevencia', 'AS Stellest Crizal Prevencia', 12450);
const rock2 = card('as_stellest_2_0_crizal_rock', 'AS Stellest 2.0 Crizal Rock', 14175);

test('карточка первого поколения получает свои заголовок, title и описание', () => {
  assert.equal(stellestCardHeading(rock), 'Линзы Stellest Airwear Crizal Rock 1.59');
  assert.equal(productPageTitle(rock), 'Линзы Stellest Airwear Crizal Rock 1.59 — купить в Санкт-Петербурге · ОПТИКА 100%');
  assert.equal(productOgTitle(prevencia), 'Линзы Stellest Airwear Crizal Prevencia 1.59');
  assert.match(productMetaDescription(rock), /первого поколения с покрытием Crizal Rock/);
  assert.notEqual(productMetaDescription(rock), productMetaDescription(prevencia));
  const schema = JSON.parse(productSchemaScripts(rock, `https://optika100.com${base}as_stellest_crizal_rock/`)[0].children);
  assert.equal(schema.name, 'Линзы Stellest Airwear Crizal Rock 1.59');
  assert.equal(schema.offers.price, 8760);
});

test('Stellest 2.0, Новокузнецк и остальные товары остаются с именем из каталога', () => {
  assert.equal(stellestCardHeading(rock2), 'AS Stellest 2.0 Crizal Rock');
  assert.equal(productPageTitle(rock2), 'Ессилор (Франция) AS Stellest 2.0 Crizal Rock — купить · ОПТИКА 100%');
  assert.equal(productOgTitle(rock2), 'Ессилор (Франция) AS Stellest 2.0 Crizal Rock');
  assert.match(productMetaDescription(rock2), /^Линза AS Stellest 2\.0/);
  const nvk = card('as_stellest_crizal_rock', 'AS Stellest Crizal Rock', 10350, '/catalog_n/linzy_dlya_ochkov/detskie/as_stellest_crizal_rock/');
  assert.equal(stellestCardHeading(nvk), 'AS Stellest Crizal Rock');
  assert.equal(stellestCardIntro(nvk), undefined);
  assert.deepEqual(stellestCardLinks(nvk), []);
  assert.equal(hidesStellestSpec(nvk, 'Межзрачковое расстояние / PD'), false);
});

test('вводный текст считает цену пары и различает покрытия', () => {
  const intro = stellestCardIntro(rock);
  assert.match(intro.paragraphs.at(-1), /Пара линз стоит 17 520 ₽/);
  assert.match(intro.paragraphs[2], /^Crizal Rock/);
  assert.match(stellestCardIntro(prevencia).paragraphs[2], /^Crizal Prevencia/);
  assert.equal(stellestCardIntro(rock2), undefined);
});

test('ссылки связывают поколения, покрытия и страницу линейки', () => {
  assert.deepEqual(stellestCardLinks(rock).map((link) => link.href), [
    `${base}as_stellest_2_0_crizal_rock/`, `${base}as_stellest_crizal_prevencia/`, '/stellest-katalog-s-linzami/',
  ]);
  assert.deepEqual(stellestCardLinks(rock2).map((link) => link.href), [
    `${base}as_stellest_crizal_rock/`, '/stellest-katalog-s-linzami/',
  ]);
});

test('списки межзрачковых расстояний скрыты только на карточках Stellest', () => {
  assert.equal(hidesStellestSpec(rock, 'Межзрачковое расстояние / PD 2'), true);
  assert.equal(hidesStellestSpec(rock2, 'Межзрачковое расстояние / PD'), true);
  assert.equal(hidesStellestSpec(rock, 'Диаметр, мм'), false);
  assert.equal(hidesStellestSpec(rock, 'Цена для НЗК'), true);
  assert.equal(hidesStellestSpec(prevencia, 'Цена для НЗК'), true);
});
