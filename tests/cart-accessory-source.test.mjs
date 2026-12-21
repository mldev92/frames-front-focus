import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(relative, mocks = {}) {
  const source = readFileSync(new URL(relative, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
  const module = { exports: {} };
  new Function('require', 'exports', 'module', outputText)(name => name in mocks ? mocks[name] : require(name), module.exports, module);
  return module.exports;
}

const values = new Map();
globalThis.localStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
globalThis.window = { localStorage: globalThis.localStorage };
const { useCart } = load('../src/lib/store/cart.ts', {
  '@/lib/cart-migration': {}, '@/lib/accessory-suggestions': load('../src/lib/accessory-suggestions.ts'),
  '@/lib/cart-persistence': load('../src/lib/cart-persistence.ts'), '@/lib/order-repeat': {},
  '@/lib/cart-totals': {}, '@/lib/cart-prices': {}, '@/lib/product-price': { hasProductPrice: price => price > 0 },
  '@/data/categories': { productCardHref: product => `/catalog_s/${product.section}/${product.slug}/` }, '@/lib/store/city': {},
});
const product = (id, category, section) => ({ id, slug: `p${id}`, name: `Товар ${id}`, brand: 'B', category, section, price: 1000, images: [] });

test('предложения к корзине запускаются для оправ, солнцезащитных и контактных линз', () => {
  for (const [category, section] of [['opravy', 'zhenskie'], ['solntsezashchitnye', 'muzhskie_'], ['kontaktnye-linzy', 'prozrachnye']]) {
    useCart.setState({ lines: [], accessorySource: null });
    useCart.getState().add(product(1, category, section), { city: 'spb', recommendAccessories: true });
    const source = useCart.getState().accessorySource;
    assert.equal(source?.category, category, category);
    assert.equal(source?.section, section, category);
    assert.equal(source?.slug, 'p1', category);
  }
});

test('остальным товарам и без запроса предложения не запускаются', () => {
  useCart.setState({ lines: [], accessorySource: null });
  useCart.getState().add(product(2, 'aksessuary', 'x'), { city: 'spb', recommendAccessories: true });
  assert.equal(useCart.getState().accessorySource, null);
  useCart.getState().add(product(3, 'opravy', 'zhenskie'), { city: 'spb' });
  assert.equal(useCart.getState().accessorySource, null);
  useCart.getState().add(product(4, 'opravy', 'zhenskie'), { city: 'spb', recommendAccessories: true, openDrawer: false });
  assert.equal(useCart.getState().accessorySource, null);
});

test('добавление из блока предложений не закрывает блок, обычное добавление закрывает', () => {
  useCart.setState({ lines: [], accessorySource: null });
  useCart.getState().add(product(5, 'kontaktnye-linzy', 'prozrachnye'), { city: 'spb', recommendAccessories: true });
  const source = useCart.getState().accessorySource;
  useCart.getState().add(product(6, 'aksessuary', 'x'), { city: 'spb', ensureInCart: true, keepAccessories: true });
  assert.equal(useCart.getState().accessorySource, source);
  assert.equal(useCart.getState().lines.length, 2);
  useCart.getState().add(product(7, 'aksessuary', 'x'), { city: 'spb', ensureInCart: true });
  assert.equal(useCart.getState().accessorySource, null);
});
