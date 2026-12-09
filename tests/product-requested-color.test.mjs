import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import ts from "typescript";

async function loadProductCard() {
  const source = await readFile(new URL("../src/lib/product-card.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const module = { exports: {} };
  new Function("require", "exports", "module", outputText)(
    () => ({ hasProductPrice: (value) => typeof value === "number" && Number.isFinite(value) && value > 0 }),
    module.exports,
    module,
  );
  return module.exports;
}

test("цвет из адреса товара выбирается по названию или по номеру предложения", async () => {
  const { requestedProductColor } = await loadProductCard();
  const colors = [{ name: "Черный", hex: "" }, { name: "Синий", hex: "" }, { name: "Серый", hex: "", inStock: false }];

  assert.equal(requestedProductColor(colors, "?color=%D0%A1%D0%B8%D0%BD%D0%B8%D0%B9")?.name, "Синий");
  assert.equal(requestedProductColor(colors, "?color=%D0%A1%D0%B5%D1%80%D1%8B%D0%B9"), undefined);
  assert.equal(requestedProductColor(colors, "?color=%D0%9A%D1%80%D0%B0%D1%81%D0%BD%D1%8B%D0%B9"), undefined);
  assert.equal(requestedProductColor(colors, ""), undefined);

  const offers = [
    { name: "Черный", hex: "", offerId: 501, inStock: true, price: 4900 },
    { name: "Синий", hex: "", offerId: 502, inStock: true, price: 0 },
    { name: "Серый", hex: "", offerId: 503, inStock: false, price: 4900 },
  ];
  assert.equal(requestedProductColor(offers, "?offer=501")?.offerId, 501);
  assert.equal(requestedProductColor(offers, "?offer=502"), undefined);
  assert.equal(requestedProductColor(offers, "?offer=503"), undefined);
  // Предложение выбирается только по номеру: одноимённый цвет его не заменяет.
  assert.equal(requestedProductColor(offers, "?color=%D0%A7%D0%B5%D1%80%D0%BD%D1%8B%D0%B9"), undefined);
});

// В готовой разметке параметров адреса нет: первый рендер в браузере обязан с ней совпасть.
test("страница товара применяет цвет из адреса только после монтирования", async () => {
  const source = await readFile(new URL("../src/routes/catalog_s.$category.$slug.tsx", import.meta.url), "utf8");
  const states = source.match(/useState\((?:[^()]|\([^()]*\))*\)/g) ?? [];

  assert.ok(states.length >= 5);
  for (const state of states) assert.doesNotMatch(state, /requested/, state);
  assert.match(source, /useEffect\(\(\) => \{\s*if \(requestedName === undefined\) return;/);
});
