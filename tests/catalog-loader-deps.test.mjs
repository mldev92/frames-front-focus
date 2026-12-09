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
