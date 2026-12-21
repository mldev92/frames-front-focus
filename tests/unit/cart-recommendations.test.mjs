import assert from "node:assert/strict";
import test from "node:test";
import { cartRecommendationQuery, visibleRecommendations, wantsContactLenses } from "../../src/lib/cart-recommendations.ts";

const line = (productId, category, namespace = "catalog_s") => ({ productId, category, catalogNamespace: namespace });
const cart = (lines = [], lensSelections = [], frameLensBundles = []) => ({ lines, lensSelections, frameLensBundles });

test("the query describes the whole cart of the current city", () => {
  const query = cartRecommendationQuery(cart([
    line(7, "opravy"), line(3, "kontaktnye-linzy"), line(3, "kontaktnye-linzy"), line(9, "opravy", "catalog_n"),
  ]), "spb");
  assert.deepEqual(query, { categories: ["kontaktnye-linzy", "opravy"], ids: [3, 7] });
  assert.deepEqual(cartRecommendationQuery(cart([line(9, "opravy", "catalog_n")]), "nvk"), { categories: ["opravy"], ids: [9] });
});

test("eyeglass lens selections and frame bundles count without product lines", () => {
  assert.deepEqual(cartRecommendationQuery(cart([], [{ qty: 2 }]), "spb"), { categories: ["linzy-dlya-ochkov"], ids: [] });
  assert.deepEqual(cartRecommendationQuery(cart([], [], [{ id: "b" }]), "spb"), { categories: ["opravy"], ids: [] });
});

test("an empty cart, or one holding only the other city's goods, asks nothing", () => {
  assert.equal(cartRecommendationQuery(cart(), "spb"), null);
  assert.equal(cartRecommendationQuery(cart([line(9, "opravy", "catalog_n")]), "spb"), null);
});

test("goods already in the cart are not offered and the list is capped", () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ id: i + 1, category: "aksessuary", price: 100, simplePurchase: true, inStock: true }));
  const shown = visibleRecommendations(items, [line(1, "aksessuary"), line(2, "aksessuary", "catalog_n")], "spb");
  assert.deepEqual(shown.map((p) => p.id), [2, 3, 4, 5, 6, 7, 8, 9]);
});

test("contact lenses are offered to eyewear buyers who have none yet", () => {
  assert.equal(wantsContactLenses(["opravy"]), true);
  assert.equal(wantsContactLenses(["solntsezashchitnye", "aksessuary"]), true);
  assert.equal(wantsContactLenses(["opravy", "kontaktnye-linzy"]), false);
  assert.equal(wantsContactLenses(["aksessuary"]), false);
});
