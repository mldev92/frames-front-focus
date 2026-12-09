import assert from "node:assert/strict";
import test from "node:test";
import { readFile, readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import ts from "typescript";

const require = createRequire(import.meta.url);

async function loadCatalogRoute() {
  const mocks = {
    "@/lib/api/bitrix": { IndexNotReadyError: class extends Error {} },
    "@/lib/frame-landing": {},
    "@/lib/api/lens-recommend": {},
    "@/lib/lens-lines-filter": {},
    "@/lib/progressive-lenses": {},
  };
  const source = (await readFile(new URL("../src/lib/catalog-route.ts", import.meta.url), "utf8"))
    .replaceAll("import.meta.env", JSON.stringify({ SSR: false }));
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const module = { exports: {} };
  new Function("require", "exports", "module", outputText)(
    (name) => (name in mocks ? mocks[name] : require(name)),
    module.exports,
    module,
  );
  return module.exports;
}

// Так роутер собирает идентификатор страницы: параметры адреса, поверх них проверенные,
// затем JSON от loaderDeps. Готовая разметка собрана для адреса без параметров.
function matchKey(route, rawSearch) {
  const validated = route.normalizeCatalogSearch(route.catalogSearchSchema.parse(rawSearch));
  return JSON.stringify(route.catalogLoaderDeps({ ...rawSearch, ...validated }));
}

test("посторонние параметры адреса не меняют идентификатор страницы каталога", async () => {
  const route = await loadCatalogRoute();
  const prerendered = matchKey(route, {});

  assert.equal(prerendered, "{}");
  for (const search of [
    { packs: 2 },
    { utm_source: "yandex", utm_campaign: "frames" },
    { yclid: "123456789" },
    { offer: 501 },
    { fbclid: "abc", gclid: "def" },
  ]) {
    assert.equal(matchKey(route, search), prerendered, JSON.stringify(search));
  }
  // «color» остаётся фильтром каталога: на адресе раздела он меняет выдачу.
  assert.equal(matchKey(route, { color: "Черный", utm_source: "yandex" }), '{"color":"Черный"}');
});

test("параметры каталога остаются в ключе загрузчика", async () => {
  const route = await loadCatalogRoute();

  assert.deepEqual(
    JSON.parse(matchKey(route, { brand: "Vogue", discount: "15", utm_source: "yandex" })),
    { brand: "Vogue", discount: 15 },
  );
  assert.deepEqual(JSON.parse(matchKey(route, { priceFrom: 1000, page: 2, packs: 2 })), {
    page: 2,
    priceMin: 1000,
  });
  // Разные фильтры по-прежнему дают разные запросы.
  assert.notEqual(matchKey(route, { brand: "Vogue" }), matchKey(route, { brand: "Guess" }));
});

// Готовая страница товара собрана для адреса без параметров, а загрузчик товара их не читает.
test("на готовой странице товара параметры адреса не входят в ключ загрузчика", async (t) => {
  const product = "/catalog_s/opravy/zhenskie/oprava_vogue_vo5714_i_w44_f/";
  const section = "/catalog_s/opravy/zhenskie/";
  // Так сервер передаёт браузеру свои идентификаторы страниц и данные загрузчиков.
  const served = (pathname, deps, kind) => {
    globalThis.window = {
      location: { pathname },
      $_TSR: { router: { matches: [{ i: "__root__" }, { i: "/catalog_s/$" + pathname + deps, l: { kind } }] } },
    };
  };
  t.after(() => Reflect.deleteProperty(globalThis, "window"));

  served(product, "{}", "product");
  const route = await loadCatalogRoute();
  route.rememberPrerenderedProduct();
  for (const search of [{ color: "Черный" }, { color: "Черный", utm_source: "yandex" }, { brand: "Vogue", page: 2 }]) {
    assert.equal(matchKey(route, search), "{}", JSON.stringify(search));
  }
  // После перехода в раздел параметры каталога снова участвуют в ключе.
  globalThis.window.location.pathname = section;
  assert.equal(matchKey(route, { color: "Черный" }), '{"color":"Черный"}');
  globalThis.window.location.pathname = product;
  assert.equal(matchKey(route, { color: "Черный" }), "{}");

  // Раздел каталога, пришедший готовой разметкой, остаётся с фильтрами в ключе.
  served(section, "{}", "catalog");
  const listing = await loadCatalogRoute();
  listing.rememberPrerenderedProduct();
  assert.equal(matchKey(listing, { color: "Черный" }), '{"color":"Черный"}');

  // Сервер разработки собирает товар для полного адреса: его ключ уже с параметрами.
  served(product, '{"color":"Черный"}', "product");
  const dev = await loadCatalogRoute();
  dev.rememberPrerenderedProduct();
  assert.equal(matchKey(dev, { color: "Черный" }), '{"color":"Черный"}');

  // Страница без данных сервера (оболочка) и сборка на сервере.
  globalThis.window = { location: { pathname: product } };
  const shell = await loadCatalogRoute();
  shell.rememberPrerenderedProduct();
  assert.equal(matchKey(shell, { color: "Черный" }), '{"color":"Черный"}');
  Reflect.deleteProperty(globalThis, "window");
  const server = await loadCatalogRoute();
  server.rememberPrerenderedProduct();
  assert.equal(matchKey(server, { color: "Черный" }), '{"color":"Черный"}');
});

test("все маршруты каталога строят ключ загрузчика одной функцией", async () => {
  const dir = new URL("../src/routes/", import.meta.url);
  const routes = (await readdir(dir)).filter((name) => /^catalog_[sn]\..+\.tsx$/.test(name));
  const withDeps = [];
  for (const name of routes) {
    const source = await readFile(new URL(name, dir), "utf8");
    if (!source.includes("loaderDeps")) continue;
    withDeps.push(name);
    assert.match(source, /loaderDeps: \(\{ search \}\) => catalogLoaderDeps\(search\)/, name);
  }
  assert.equal(withDeps.length, 6);
});
