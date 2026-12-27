import assert from "node:assert/strict";
import test from "node:test";
import { adminPanelReload } from "../../src/lib/admin-panel-navigation.ts";

const product = "/catalog_s/soputstvuyushchie_tovary/aksessuary/ms_1_day_90sht_/";

test("the panel stays while the visitor is on the page it was loaded for", () => {
  assert.deepEqual(adminPanelReload(product, { pathname: product, href: product }, product), { kind: "none" });
});

// 27.12.2026: роутер уже показывал /checkout, а адрес в браузере ещё был адресом товара
// (pushState откладывается), поэтому reload() возвращал администратора на карточку.
test("a checkout click loads checkout even when the browser address is still the product page", () => {
  assert.deepEqual(
    adminPanelReload(product, { pathname: "/checkout", href: "/checkout" }, product),
    { kind: "assign", href: "/checkout" },
  );
});

test("a cart click keeps its section anchor", () => {
  assert.deepEqual(
    adminPanelReload(product, { pathname: "/basket", href: "/basket#lens-order" }, product),
    { kind: "assign", href: "/basket#lens-order" },
  );
});

test("the page is reloaded in place once the browser address already matches", () => {
  // assign() на тот же адрес с якорем не перезагружает документ.
  assert.deepEqual(
    adminPanelReload(product, { pathname: "/basket", href: "/basket#lens-order" }, "/basket#lens-order"),
    { kind: "reload" },
  );
});

test("the Bitrix panel opens the address the router reports", async () => {
  const { readFile } = await import("node:fs/promises");
  const source = await readFile(new URL("../../src/components/layout/NativeBitrixPanel.tsx", import.meta.url), "utf8");
  assert.match(source, /adminPanelReload\(initialContext\.page, \{ pathname: page, href \}/);
  assert.match(source, /window\.location\.assign\(next\.href\)/);
});
