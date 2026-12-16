import assert from "node:assert/strict";
import test from "node:test";

import { isMissingCatalogPage, NOT_FOUND_TITLE } from "../../src/lib/not-found.ts";

test("неизвестный раздел каталога — страница 404, сбой связи — нет", () => {
  assert.equal(NOT_FOUND_TITLE, "Страница не найдена · ОПТИКА 100%");
  assert.equal(isMissingCatalogPage({ state: "error", message: "Bitrix API 404 for catalog page" }), true);
  assert.equal(isMissingCatalogPage({ state: "error", message: "Bitrix API 500 for catalog page" }), false);
  assert.equal(isMissingCatalogPage({ state: "error", message: "Failed to fetch" }), false);
  assert.equal(isMissingCatalogPage({ state: "index_not_ready" }), false);
  assert.equal(isMissingCatalogPage({ state: "lens_lines" }), false);
});
