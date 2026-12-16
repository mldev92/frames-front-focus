import test from 'node:test';
import assert from 'node:assert/strict';
import { productSchemaScripts, stellestRockProductPath } from '../../src/lib/product-seo.ts';

const url = 'https://optika100.com/catalog_s/kontaktnye_linzy_/dlya_kontrolya_miopii/misight_1_day_30sht_/';
const misight = {
  id: 50253,
  slug: 'misight_1_day_30sht_',
  name: 'MiSight 1 day (30шт.)',
  brand: 'Cooper Vision',
  category: 'kontaktnye-linzy',
  price: 3450,
  inStock: true,
  description: '',
  descriptionHtml: '<p>Мягкие однодневные линзы</p>',
  images: ['https://optika100.com/upload/iblock/b68/misight.jpg', '/upload/second.jpg'],
  specs: [{ label: 'Артикул', value: 'MS-30' }],
};
const schemaOf = (product, canonical = url) => {
  const [script] = productSchemaScripts(product, canonical);
  assert.equal(script.type, 'application/ld+json');
  return JSON.parse(script.children);
};

test('карточка отдаёт Product с предложением по цене, которую видит покупатель', () => {
  assert.deepEqual(schemaOf(misight, url), {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: 'MiSight 1 day (30шт.)',
    url,
    image: ['https://optika100.com/upload/iblock/b68/misight.jpg', 'https://optika100.com/upload/second.jpg'],
    description: 'Мягкие однодневные линзы',
    sku: 'MS-30',
    brand: { '@type': 'Brand', name: 'Cooper Vision' },
    offers: {
      '@type': 'Offer',
      url,
      price: 3450,
      priceCurrency: 'RUB',
      availability: 'https://schema.org/InStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: { '@type': 'Organization', name: 'ОПТИКА 100%' },
    },
  });
});

test('обычная цена не получает срок действия и признаков акции', () => {
  // GSC Merchant listings, 11.12.2026: «Missing field validFrom (in offers)» из-за придуманного priceValidUntil.
  const { offers } = schemaOf(misight);
  for (const field of ['priceValidUntil', 'validFrom', 'validThrough', 'priceSpecification']) {
    assert.equal(field in offers, false, field);
  }
});

test('рейтинг магазина не выдаётся за рейтинг товара', () => {
  const schema = schemaOf(misight);
  assert.equal(schema.aggregateRating, undefined);
  assert.equal(schema.review, undefined);
});

test('наличие в разметке повторяет карточку и не выдумывается', () => {
  assert.equal(schemaOf({ ...misight, inStock: false }).offers.availability, 'https://schema.org/OutOfStock');
  assert.equal(schemaOf({ ...misight, inStock: undefined }).offers.availability, undefined);
});

test('без артикула, бренда и фото остаются только известные поля', () => {
  const schema = schemaOf({ ...misight, specs: [], brand: ' ', images: [] });
  assert.equal(schema.sku, '50253');
  assert.equal('brand' in schema, false);
  assert.equal('image' in schema, false);
});

test('товар без цены не получает разметку', () => {
  // 500 000 ₽ — старая заглушка вместо цены, в фид она тоже не попадает.
  for (const price of [0, Number.NaN, null, 500000]) assert.deepEqual(productSchemaScripts({ ...misight, price }, url), []);
});

test('текст товара не может закрыть тег скрипта', () => {
  const [script] = productSchemaScripts({ ...misight, name: 'Линзы </script><b>' }, url);
  assert.doesNotMatch(script.children, /</);
  assert.equal(JSON.parse(script.children).name, 'Линзы </script><b>');
});

test('карточки Stellest сохраняют бренд и подтверждённый срок цены Rock', () => {
  const rock = { ...misight, id: 56366, slug: 'as_stellest_crizal_rock', brand: '', price: 8760,
    canonicalPath: stellestRockProductPath };
  const canonical = 'https://optika100.com' + stellestRockProductPath;
  const schema = schemaOf(rock, canonical);
  assert.equal(schema.brand.name, 'Essilor');
  assert.equal(schema.offers.priceValidUntil, '2027-12-31');
  assert.equal('priceValidUntil' in schemaOf({ ...rock, price: 9000 }, canonical).offers, false);
});
