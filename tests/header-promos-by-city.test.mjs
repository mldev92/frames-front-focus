import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("акции в шапке: у каждого города свой список без фильтров в коде", async () => {
  const defaults = JSON.parse(await read("../public/storefront-content-defaults.json"));
  const { MISIGHT_PROMO } = await import("../src/data/promotions.ts");
  const header = await read("../src/components/layout/Header.tsx");

  assert.deepEqual(defaults.header_promos_nvk, { links: [] });
  // Санкт-Петербург видит те же три ссылки, что и раньше: подмена MiSight перенесена в данные.
  assert.equal(defaults.header_promos.links.length, 3);
  assert.deepEqual(defaults.header_promos.links[2], [
    "Санкт-Петербург · MiSight 1 Day 90: 20 линз в подарок и скидка 2 000 ₽",
    MISIGHT_PROMO.promoHref,
  ]);

  assert.match(header, /const promoBlock = cityCode === "nvk" \? "header_promos_nvk" : "header_promos";/);
  assert.match(header, /const cityPromos = content\[promoBlock\]\.links;/);
  assert.match(header, /siteContentEditor\(promoBlock\)/);
});

test("мобильное меню показывает акции выбранного города списком", async () => {
  const header = await read("../src/components/layout/Header.tsx");
  const menu = header.slice(header.indexOf('id="mobile-storefront-menu"'));

  assert.match(menu, /cityPromos\.length > 0 && \(/);
  assert.match(menu, /cityPromos\.map\(\(\[label, href\]\)/);
});
