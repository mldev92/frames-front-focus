import assert from "node:assert/strict";
import test from "node:test";
import { isReserveOnlyProduct, reservePrescriptionText } from "../../src/lib/reserve-only.ts";

test("MiSight обоих городов и всех упаковок — только бронь", () => {
  for (const [slug, name] of [
    ["misight_1_day_90sht_", "MiSight 1 day (90шт.)"],
    ["misight_1_day_30sht_", "MiSight 1 day (30шт.)"],
    ["misight_1_day_90sht_8359", "MiSight 1 day (90шт.)"],
    ["misight_1_day_200sht_", "MiSight 1 day (200шт.)"],
    ["something", "Cooper Vision MiSight 1 day (30шт.)"],
  ]) assert.equal(isReserveOnlyProduct({ slug, name }), true, slug);
});

test("карточка оплаты акции и другие линзы продаются как раньше", () => {
  assert.equal(isReserveOnlyProduct({ slug: "ms_1_day_90sht_", name: "MS 1 day (90шт.)" }), false);
  assert.equal(isReserveOnlyProduct({ slug: "seed_1_day_pure_edof_32sht_1", name: "SEED 1 DAY Pure EDOF (32шт.)" }), false);
});

test("параметры попадают в заявку", () => {
  const product = { lensOptions: { sphere: { options: [{ label: "-2.00" }] }, curvatureRadius: { options: [{ label: "8.7" }] } } };
  const rx = { right: { sphere: "-2.00", bc: "8.7" }, left: { sphere: "-3.00", bc: "8.7" } };
  assert.equal(reservePrescriptionText(product, rx, "same"), "Параметры (оба глаза): сфера -2.00, радиус 8.7");
  assert.equal(reservePrescriptionText(product, rx, "different"), "Параметры: OD сфера -2.00, радиус 8.7; OS сфера -3.00, радиус 8.7");
});
