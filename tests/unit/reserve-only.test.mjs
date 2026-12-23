import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { CONSULTATION_LABEL, isReserveOnlyProduct } from "../../src/lib/reserve-only.ts";

const read = (path) => readFile(new URL(`../../${path}`, import.meta.url), "utf8");

test("MiSight в обоих городах без корзины, карточка оплаты и другие линзы продаются", () => {
  for (const [slug, name] of [
    ["misight_1_day_90sht_", "MiSight 1 day (90шт.)"],
    ["misight_1_day_90sht_8359", "MiSight 1 day (90шт.)"],
    ["misight_1_day_30sht_", "MiSight 1 day (30 шт.)"],
    ["misight_1_day_200sht_", "MiSight 1 day (200шт.)"],
    ["something", "Cooper Vision MiSight 1 day (30шт.)"],
  ]) assert.equal(isReserveOnlyProduct({ slug, name }), true, slug);

  assert.equal(isReserveOnlyProduct({ slug: "ms_1_day_90sht_", name: "MS 1 day (90шт.)" }), false);
  assert.equal(isReserveOnlyProduct({ slug: "seed_1_day_pure_edof_32sht_1", name: "SEED 1 DAY Pure EDOF" }), false);
});

test("MiSight: «Записаться на консультацию» звонит в салон (требование производителя)", async () => {
  assert.equal(CONSULTATION_LABEL, "Записаться на консультацию");
  const page = await read("src/routes/catalog_s.$category.$slug.tsx");
  const block = page.slice(page.search(/\{reserveOnly \? \(\r?\n/), page.indexOf(") : canBuy ||"));
  assert.match(block, /<a\s+href=\{contact\.phone\.href\}[^>]*>\s*\{CONSULTATION_LABEL\}/);
  assert.match(block, /\{contact\.phone\.label\}/);
  assert.doesNotMatch(block, /addToCart|CallbackModal/);
});

test("MiSight: акция и описание — одним размером, крупно и чёрным", async () => {
  const page = await read("src/routes/catalog_s.$category.$slug.tsx");
  const info = await read("src/components/ProductInfoSections.tsx");
  const promo = page.slice(page.indexOf("{isMisightPromo && ("), page.indexOf("Получение и обслуживание"));
  assert.match(promo, /text-lg[^"]*text-black/);
  assert.match(info, /isReserveOnlyProduct\(product\) \|\| isSeedEdofProduct\(product\)\s*\? "text-lg leading-8 text-black"/);
});
