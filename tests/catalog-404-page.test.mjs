import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { notFoundPage } from "../scripts/published-page.mjs";

const shell = '<!DOCTYPE html><html lang="ru"><head><meta charSet="utf-8"/><title>ОПТИКА 100% — оправы</title>' +
  '<meta name="description" content="Главная"/><meta property="og:title" content="Главная"/>' +
  '<link rel="canonical" href="https://optika100.com/"/><script type="module" src="/assets/main.js"></script></head>' +
  '<body><script id="$tsr-stream-barrier"></script></body></html>';

test("404.html — оболочка приложения с заголовком «Страница не найдена» и noindex", () => {
  const page = notFoundPage(shell);
  assert.match(page, /<title>Страница не найдена · ОПТИКА 100%<\/title><meta name="robots" content="noindex, nofollow">/);
  assert.doesNotMatch(page, /rel="canonical"|name="description"|og:title|ОПТИКА 100% — оправы/);
  assert.match(page, /src="\/assets\/main\.js"/);
  assert.match(page, /id="\$tsr-stream-barrier"/);
  assert.throws(() => notFoundPage("<html><body></body></html>"), /Unexpected shell/);
});

test("каталог показывает общую оформленную страницу 404", async () => {
  for (const file of [
    "catalog_s.$category.$slug.tsx",
    "catalog_n.$category.$slug.tsx",
    "catalog_s.linzy_dlya_ochkov.lineyka.$line.tsx",
    "__root.tsx",
  ]) {
    const source = await readFile(new URL(`../src/routes/${file}`, import.meta.url), "utf8");
    assert.match(source, /notFoundComponent: StorefrontNotFound/, file);
    assert.doesNotMatch(source, /Товар не найден|Линейка линз не найдена/, file);
  }
  for (const file of ["catalog_s.$.tsx", "catalog_n.$.tsx", "catalog_s.$category.$slug.tsx", "catalog_n.$category.$slug.tsx"]) {
    const source = await readFile(new URL(`../src/routes/${file}`, import.meta.url), "utf8");
    // Ни товара, ни раздела — заголовок «Страница не найдена»; пока данные грузятся, заголовок прежний.
    assert.match(source, /if \(isMissingCatalogPage\(loaderData\.result\)\) return \{ meta: \[\{ title: NOT_FOUND_TITLE \}\] \}/, file);
    assert.doesNotMatch(source, /if \(!loaderData\) return \{ meta: \[\{ title: NOT_FOUND_TITLE/, file);
  }
  const view = await readFile(new URL("../src/components/StorefrontNotFound.tsx", import.meta.url), "utf8");
  assert.match(view, /document\.title = NOT_FOUND_TITLE/);
  const build = await readFile(new URL("../scripts/build-code-only.mjs", import.meta.url), "utf8");
  assert.match(build, /writeFile\(path\.join\(client, "404\.html"\), notFoundPage\(/);
});
