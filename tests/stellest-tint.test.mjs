import assert from "node:assert/strict";
import test from "node:test";
import { stellestTintCondition, stellestTintWarning } from "../src/lib/stellest-tint.ts";

const TINT = "AS Stellest Airwear Tint";
const TINT2 = "AS Stellest 2.0 Airwear Tint";
const cart = (names = [], { bundles = [], lines = [] } = {}) => ({
  lensSelections: names.map((name) => ({ name })),
  frameLensBundles: bundles.map((chosenOffer) => ({ draft: { selection: { chosenOffer } } })),
  lines,
});
const product = (slug) => ({ slug, canonicalPath: `/catalog_s/linzy_dlya_ochkov/detskie/${slug}/` });

test("условие показано только у тонированных Stellest со скидкой", () => {
  assert.equal(stellestTintCondition(TINT, 90), "Скидка 90% при покупке прозрачных линз Stellest");
  assert.equal(stellestTintCondition(TINT2, 50), "Скидка 50% при покупке прозрачных линз Stellest 2.0");
  assert.equal(stellestTintCondition(TINT, null), undefined);
  for (const line of ["AS Stellest Airwear", "AS Stellest Airwear Plano", "AS Stellest 2.0 Airwear", "Orma Tint"]) {
    assert.equal(stellestTintCondition(line, 35), undefined, line);
  }
});

test("корзина предупреждает о тонированных без прозрачных того же поколения", () => {
  assert.equal(
    stellestTintWarning(TINT, 90, cart([TINT])),
    "Скидка 90% на тонированные Stellest действует при покупке прозрачных линз Stellest. "
      + "В корзине их нет — стоимость уточнит специалист.",
  );
  assert.equal(
    stellestTintWarning(TINT2, 50, cart([TINT2])),
    "Скидка 50% на тонированные Stellest 2.0 действует при покупке прозрачных линз Stellest 2.0. "
      + "В корзине их нет — стоимость уточнит специалист.",
  );
  assert.ok(stellestTintWarning(TINT, 90, cart([TINT, "AS Stellest 2.0 Airwear"])), "2.0 не заменяет первое поколение");
  assert.ok(stellestTintWarning(TINT2, 50, cart([TINT2, "AS Stellest Airwear", "AS Stellest Airwear Plano"])));
  assert.ok(stellestTintWarning(TINT, 90, cart([TINT, TINT2])), "вторые тонированные — не прозрачные");
});

test("прозрачные того же поколения снимают предупреждение", () => {
  assert.equal(stellestTintWarning(TINT, 90, cart([TINT, "AS Stellest Airwear"])), undefined);
  assert.equal(stellestTintWarning(TINT, 90, cart([TINT, "AS Stellest Airwear Plano"])), undefined, "Plano — прозрачные");
  assert.equal(stellestTintWarning(TINT2, 50, cart([TINT2, "AS Stellest 2.0 Airwear"])), undefined);
  assert.equal(
    stellestTintWarning(TINT, 90, cart([TINT], { bundles: ["ESSILOR AS Stellest Airwear · индекс 1.59 · Crizal Rock"] })),
    undefined,
    "комплект с оправой",
  );
  assert.equal(stellestTintWarning(TINT, 90, cart([TINT], { lines: [product("as_stellest_crizal_rock")] })), undefined);
  assert.equal(stellestTintWarning(TINT2, 50, cart([TINT2], { lines: [product("as_stellest_2_0_crizal_prevencia")] })), undefined);
});

test("карточка тонированных и чужие товары прозрачными не считаются", () => {
  assert.ok(stellestTintWarning(TINT, 90, cart([TINT], { lines: [product("as_stellest_crizal_sun_xprotect_")] })));
  assert.ok(stellestTintWarning(TINT, 90, cart([TINT], { lines: [{ slug: "as_stellest_crizal_rock", canonicalPath: "/other/" }] })));
});

test("без скидки и у других линз предупреждения нет; процент комплекта неизвестен", () => {
  assert.equal(stellestTintWarning(TINT, null, cart([TINT])), undefined);
  assert.equal(stellestTintWarning("AS Stellest Airwear", 35, cart(["AS Stellest Airwear"])), undefined);
  assert.match(stellestTintWarning(TINT, undefined, cart([TINT])), /^Скидка на тонированные Stellest действует/);
});
