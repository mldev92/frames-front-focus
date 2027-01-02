import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToString } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(relative, mocks = {}) {
  const source = readFileSync(new URL(relative, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } });
  const module = { exports: {} };
  new Function('require', 'exports', 'module', outputText)(name => name in mocks ? mocks[name] : require(name), module.exports, module);
  return module.exports;
}

const saved = { id: 'old-1', name: 'Varilux', brand: 'ESSILOR', index: 1.6, coating: 'Crizal', treatment: '',
  pricePerLens: 7000, priceBeforeDiscountPerLens: 8000, discountPercent: 12, qty: 2 };
const offer = (id, extra = {}) => ({ id, supplier: 'essilor', line: 'Varilux', index: 1.6, coating: 'Crizal', treatment: '',
  priceRub: 7000, priceBeforeDiscountRub: 8750, discountPercent: 20, ...extra });
const tick = () => new Promise(resolve => setImmediate(resolve));

const cartPersistence = load('../src/lib/cart-persistence.ts');
const loadStore = () => load('../src/lib/store/cart.ts', {
  '@/lib/cart-migration': {}, '@/lib/cart-persistence': cartPersistence, '@/lib/order-repeat': {},
  '@/lib/cart-totals': {}, '@/lib/cart-prices': load('../src/lib/cart-prices.ts'), '@/lib/product-price': {}, '@/data/categories': {},
  '@/lib/store/city': {},
});

test('заявка менеджеру не называет цену, которая не подтверждена', () => {
  const { lensCartDraft } = load('../src/lib/lens-cart.ts');
  for (const priceStatus of ['unconfirmed', 'checking']) {
    const text = lensCartDraft([{ ...saved, priceStatus }]).selection.chosenOffer;
    assert.doesNotMatch(text, /7000/);
    assert.match(text, /Varilux.*цена требует подтверждения$/);
  }
  assert.match(lensCartDraft([{ ...saved, priceStatus: 'confirmed' }]).selection.chosenOffer, /7000 ₽ за линзу$/);
});

test('сохранённое предложение ищется по id на всех страницах поиска', async () => {
  const { findLensOffers } = load('../src/lib/lens-prices.ts');
  const calls = [];
  const search = async (query, offset) => {
    calls.push([query, offset]);
    return offset === 0
      ? { total: 101, matches: Array.from({ length: 100 }, (_, n) => offer(`other-${n}`)) }
      : { total: 101, matches: [offer('old-1')] };
  };
  const [result] = await findLensOffers([saved], search);
  assert.equal(result.offer.id, 'old-1');
  assert.deepEqual(calls, [['Varilux', 0], ['Varilux', 100]]);
});

test('без совпадения по id или при ошибке цена не подбирается по похожей позиции', async () => {
  const { findLensOffers } = load('../src/lib/lens-prices.ts');
  const results = await findLensOffers(
    [{ ...saved, id: 'gone' }, { ...saved, id: 'broken', name: 'Broken' }, saved],
    async (query) => {
      if (query === 'Broken') throw new Error('lens_search 503');
      return { total: 2, matches: [offer('new-price', { priceRub: 7500 }), offer('old-1')] };
    },
  );
  assert.deepEqual(results.map(item => [item.id, item.offer?.id ?? null]), [['gone', null], ['broken', null], ['old-1', 'old-1']]);
});

test('проверка обновляет три поля цены, а неподтверждённая строка остаётся в корзине', () => {
  const { useCart } = loadStore();
  const { withPriceStatus } = load('../src/lib/lens-prices.ts');
  useCart.setState({ lensSelections: [saved, { ...saved, id: 'gone', qty: 3 }] });
  useCart.getState().applyLensPriceChecks('spb', [{ id: 'old-1', offer: offer('old-1') }, { id: 'gone', offer: null }]);
  const { lensSelections, lensPriceChecks } = useCart.getState();
  assert.deepEqual(lensSelections, [
    { ...saved, priceBeforeDiscountPerLens: 8750, discountPercent: 20 },
    { ...saved, id: 'gone', qty: 3 },
  ]);
  assert.deepEqual(withPriceStatus(lensSelections, lensPriceChecks, 'spb').map(item => item.priceStatus), ['confirmed', 'unconfirmed']);
  // Смена города: прежняя проверка к новому городу не относится.
  assert.deepEqual(withPriceStatus(lensSelections, lensPriceChecks, 'nvk').map(item => item.priceStatus), ['checking', 'checking']);

  // Повторная проверка без изменений не переписывает строки корзины.
  useCart.getState().applyLensPriceChecks('spb', [{ id: 'old-1', offer: offer('old-1') }]);
  assert.equal(useCart.getState().lensSelections, lensSelections);
});

test('отметки о проверке цен не переживают перезагрузку страницы', () => {
  const stored = cartPersistence.persistedCartState({ lensSelections: [saved], lensPriceChecks: { 'old-1': { city: 'spb', found: true } } });
  assert.deepEqual(stored, { lensSelections: [saved] });
});

test('цены линз проверяются после загрузки и после смены города', async () => {
  const lensPrices = load('../src/lib/lens-prices.ts');
  const searches = [], applied = [], keyed = [];
  let city = 'spb', hydrated = false, effect, deps, cleanup;
  const cart = { lensSelections: [saved, { ...saved, id: 'old-2', key: 'k2' }], isOpen: false,
    applyLensPriceChecks: (...args) => applied.push(args) };
  const useCart = select => select(cart);
  useCart.getState = () => cart;
  globalThis.window = { setInterval: () => 1, clearInterval: () => {}, addEventListener: () => {}, removeEventListener: () => {} };
  globalThis.document = { visibilityState: 'visible', addEventListener: () => {}, removeEventListener: () => {} };
  try {
    const { LensPriceRefresh } = load('../src/components/LensPriceRefresh.tsx', {
      react: { useEffect: (fn, list) => { effect = fn; deps = list; } },
      '@tanstack/react-router': { useRouterState: ({ select }) => select({ location: { pathname: '/' } }) },
      '@/lib/store/cart': { useCart },
      '@/lib/store/city': { useCityStore: select => select({ city, hydrated }) },
      '@/lib/lens-prices': lensPrices,
      '@/lib/api/lens-recommend': {
        fetchLensSearch: async (query, options) => {
          searches.push([query, options.city]);
          return { total: 1, matches: [offer('old-1')] };
        },
      },
      '@/lib/api/lens-offers': {
        fetchLensOffersByKey: async (keys, where) => {
          keyed.push([keys, where]);
          return [offer('new-2', { key: 'k2' })];
        },
      },
    });
    const render = async () => {
      LensPriceRefresh();
      cleanup?.();
      cleanup = effect();
      await tick();
    };
    await render();
    assert.deepEqual(searches, [], 'До восстановления выбранного города запрос не отправляется');
    hydrated = true;
    await render();
    assert.deepEqual(searches, [['Varilux', 'spb']]);
    assert.deepEqual(keyed, [[['k2'], 'spb']]);
    assert.equal(applied[0][1][1].offer.id, 'new-2');
    assert.equal(applied[0][0], 'spb');
    assert.equal(applied[0][1][0].offer.id, 'old-1');
    const before = deps;
    city = 'nvk';
    await render();
    assert.notDeepEqual(deps, before, 'Город входит в зависимости эффекта');
    assert.deepEqual(searches.at(-1), ['Varilux', 'nvk']);
    assert.deepEqual(keyed.at(-1), [['k2'], 'nvk']);
    cleanup();
  } finally { delete globalThis.window; delete globalThis.document; }
});

test('неподтверждённая строка помечена и не обещает скидку', () => {
  const state = { setLensQty: () => {}, removeLens: () => {}, lensPriceChecks: { 'old-1': { city: 'spb', found: false } } };
  const { LensCartLine } = load('../src/components/LensCartLine.tsx', {
    '@/components/PriceSavings': { PriceSavings: () => React.createElement('span', null, 'ЭКОНОМИЯ') },
    '@/components/StellestTintNotice': { StellestTintWarning: () => React.createElement('span', null, 'УСЛОВИЕ') },
    '@/lib/store/cart': { useCart: select => select(state), formatPrice: value => `${value} ₽` },
    '@/lib/store/city': { useCityStore: select => select({ city: 'spb' }) },
    '@/lib/lens-prices': load('../src/lib/lens-prices.ts'),
  });
  const html = () => renderToString(React.createElement(LensCartLine, { item: saved })).replaceAll('<!-- -->', '');
  assert.match(html(), /Цена требует подтверждения/);
  assert.match(html(), /Раньше: 14000 ₽/);
  assert.doesNotMatch(html(), /ЭКОНОМИЯ|Ориентир|УСЛОВИЕ/);
  state.lensPriceChecks = { 'old-1': { city: 'spb', found: true } };
  assert.match(html(), /Ориентир: 14000 ₽/);
  assert.match(html(), /ЭКОНОМИЯ/);
  assert.match(html(), /УСЛОВИЕ/);
});

const keyed = { ...saved, key: 'k1' };
const noSearch = async () => assert.fail('Строка с ключом не ищется по названию');
const found = (results) => results.map(item => item.offer?.id ?? null);

test('строка с ключом получает новую цену после её изменения', async () => {
  const { findLensOffers } = load('../src/lib/lens-prices.ts');
  const results = await findLensOffers([keyed], noSearch,
    async () => [offer('new-1', { key: 'k1', priceRub: 7600 })]);
  assert.deepEqual(results.map(item => [item.id, item.offer.id, item.offer.priceRub]), [['old-1', 'new-1', 7600]]);
});

test('из нескольких цен под одним ключом берётся только совпавшая по id', async () => {
  const { findLensOffers } = load('../src/lib/lens-prices.ts');
  const bands = async () => [offer('band-a', { key: 'k1', priceRub: 7600 }), offer('old-1', { key: 'k1', priceRub: 8200 })];
  assert.deepEqual(found(await findLensOffers([keyed], noSearch, bands)), ['old-1']);
  assert.deepEqual(found(await findLensOffers([{ ...keyed, id: 'gone' }], noSearch, bands)), [null]);
  // Id этого города запомнен в offerId, исходный id строки тоже годится.
  assert.deepEqual(found(await findLensOffers([{ ...keyed, id: 'gone', offerId: 'band-a' }], noSearch, bands)), ['band-a']);
  assert.deepEqual(found(await findLensOffers([{ ...keyed, offerId: 'nvk-id' }], noSearch, bands)), ['old-1']);
  const samePrice = async () => [offer('x', { key: 'k1' }), offer('y', { key: 'k1' })];
  assert.deepEqual(found(await findLensOffers([{ ...keyed, id: 'gone' }], noSearch, samePrice)), ['x']);
});

test('ключ, которого больше нет в каталоге, не подменяется поиском', async () => {
  const { findLensOffers } = load('../src/lib/lens-prices.ts');
  let searched = 0;
  const search = async () => { searched++; return { total: 1, matches: [offer('old-1')] }; };
  assert.deepEqual(found(await findLensOffers([keyed], search, async () => [])), [null]);
  assert.equal(searched, 0);
});

test('без ответа lens_offers строка ищется по id, как раньше', async () => {
  const { findLensOffers } = load('../src/lib/lens-prices.ts');
  const results = await findLensOffers([{ ...keyed, offerId: 'current' }],
    async () => ({ total: 1, matches: [offer('current')] }),
    async () => { throw new Error('lens_offers 404'); });
  assert.deepEqual(found(results), ['current']);
});

test('ключи запрашиваются без повторов, не больше 50 за раз', async () => {
  const { findLensOffers } = load('../src/lib/lens-prices.ts');
  const items = Array.from({ length: 60 }, (_, n) => ({ ...saved, id: `id-${n}`, key: `k${n % 55}` }));
  const batches = [];
  const results = await findLensOffers(items, noSearch, async (keys) => {
    batches.push(keys.length);
    return keys.map(key => offer(`o-${key}`, { key }));
  });
  assert.deepEqual(batches, [50, 5]);
  assert.equal(results[59].offer.id, 'o-k4');
});

test('новое предложение не меняет id строки, а повторное добавление не создаёт дубль', () => {
  const { useCart } = loadStore();
  useCart.setState({ lensSelections: [saved] });
  const fresh = offer('new-1', { key: 'k1', priceRub: 7600 });
  useCart.getState().applyLensPriceChecks('spb', [{ id: 'old-1', offer: fresh }]);
  assert.deepEqual(useCart.getState().lensSelections, [{ ...saved, key: 'k1', offerId: 'new-1',
    pricePerLens: 7600, priceBeforeDiscountPerLens: 8750, discountPercent: 20 }]);
  useCart.getState().addLens(fresh);
  assert.deepEqual(useCart.getState().lensSelections.map(item => [item.id, item.offerId, item.qty]), [['old-1', 'new-1', 4]]);
  // Цена вернулась: предложение снова с исходным id, и строка остаётся одна.
  useCart.getState().addLens(offer('old-1', { key: 'k1' }));
  assert.deepEqual(useCart.getState().lensSelections.map(item => [item.id, item.offerId, item.qty, item.pricePerLens]), [['old-1', 'old-1', 6, 7000]]);
});

test('ключ дописывается строке из корзины и сохраняется при добавлении', () => {
  const { useCart } = loadStore();
  useCart.setState({ lensSelections: [saved] });
  useCart.getState().applyLensPriceChecks('spb', [{ id: 'old-1',
    offer: offer('old-1', { key: 'k1', priceBeforeDiscountRub: 8000, discountPercent: 12 }) }]);
  assert.deepEqual(useCart.getState().lensSelections, [{ ...saved, key: 'k1' }]);
  useCart.getState().addLens(offer('other', { key: 'k9' }));
  assert.equal(useCart.getState().lensSelections[1].key, 'k9');
});

test('предложения по ключам запрашиваются для города корзины', async () => {
  const urls = [];
  const { fetchLensOffersByKey } = load('../src/lib/api/lens-offers.ts', {
    '@/lib/api/bitrix': { getStoreApiUrl: path => path },
    '@/lib/api/security': { apiFetch: async url => {
      urls.push(url);
      return { ok: true, json: async () => ({ offers: [offer('a', { key: 'k1' })], missingKeys: ['k2'] }) };
    } },
    '@/lib/store/city': {},
  });
  const offers = await fetchLensOffersByKey(['k1', 'k2'], 'nvk');
  assert.deepEqual(urls, ['lens_offers.php?city=nvk&keys=k1%2Ck2']);
  assert.deepEqual(offers.map(item => item.id), ['a']);
});
