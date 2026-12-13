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
  new Function("require", "exports", "module", outputText)(() => ({}), module.exports, module);
  return module.exports;
}

const none = new Set();

test("основное фото берётся из списка, ховер только при втором фото", async () => {
  const { productCardPhotos } = await loadProductCard();
  assert.deepEqual(productCardPhotos(["a.jpg"], [], none), { primary: "a.jpg", hover: undefined });
  assert.deepEqual(productCardPhotos(["a.jpg"], ["a.jpg", "b.jpg"], none), { primary: "a.jpg", hover: "b.jpg" });
  assert.deepEqual(productCardPhotos(["a.jpg", "a.jpg"], [], none), { primary: "a.jpg", hover: undefined });
});

test("не открывшееся фото из списка заменяется действующим из галереи", async () => {
  const { productCardPhotos } = await loadProductCard();
  const failed = new Set(["old.jpg"]);
  assert.deepEqual(productCardPhotos(["old.jpg"], [], failed), { primary: undefined, hover: undefined });
  assert.deepEqual(productCardPhotos(["old.jpg"], ["new.jpg"], failed), { primary: "new.jpg", hover: undefined });
  assert.deepEqual(productCardPhotos(["old.jpg"], ["new.jpg", "side.jpg"], failed), { primary: "new.jpg", hover: "side.jpg" });
});

test("без фото карточка остаётся без ховера, фото из галереи становится основным", async () => {
  const { productCardPhotos } = await loadProductCard();
  assert.deepEqual(productCardPhotos([], [], none), { primary: undefined, hover: undefined });
  assert.deepEqual(productCardPhotos([], ["new.jpg"], none), { primary: "new.jpg", hover: undefined });
});
