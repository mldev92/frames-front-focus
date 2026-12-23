import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { stellestOfferPagePath, stellestProductPath } from "../../src/lib/stellest-offer-pages.ts";

const published = JSON.parse(readFileSync(new URL("../../deploy/stellest-published-catalog.json", import.meta.url), "utf8"));
const lensLines = readFileSync(new URL("../../deploy/lens-line-published-catalog.json", import.meta.url), "utf8");
const plano = (offer) => offer.line.includes("Plano");

test("дизайнер 14.12, п. 8: у каждой карточки Stellest в СПб своя страница товара", () => {
  assert.equal(published.offers.length, 7);
  const paths = published.offers.filter((offer) => !plano(offer)).map((offer) => stellestOfferPagePath(offer, "spb"));
  assert.deepEqual(paths.sort(), [
    "/catalog_s/linzy_dlya_ochkov/detskie/as_stellest_2_0_crizal_prevencia/",
    "/catalog_s/linzy_dlya_ochkov/detskie/as_stellest_2_0_crizal_rock/",
    "/catalog_s/linzy_dlya_ochkov/detskie/as_stellest_2_0_crizal_sun_xprotect/",
    "/catalog_s/linzy_dlya_ochkov/detskie/as_stellest_crizal_prevencia/",
    "/catalog_s/linzy_dlya_ochkov/detskie/as_stellest_crizal_rock/",
    "/catalog_s/linzy_dlya_ochkov/detskie/as_stellest_crizal_sun_xprotect_/",
  ]);
});

test("Новокузнецк: страница линейки (цены города), и такая линейка опубликована", () => {
  const rock = { line: "AS Stellest Airwear", coating: "Crizal Rock" };
  assert.equal(stellestOfferPagePath(rock, "nvk"), "/catalog_s/linzy_dlya_ochkov/lineyka/as-stellest-airwear/");
  assert.equal(
    stellestOfferPagePath({ line: "AS Stellest 2.0 Airwear Tint", coating: "Crizal Sun Xprotect" }, "nvk"),
    "/catalog_s/linzy_dlya_ochkov/lineyka/as-stellest-2-0-airwear-tint/",
  );
  for (const offer of published.offers.filter((offer) => !plano(offer))) {
    assert.ok(stellestOfferPagePath(offer, "nvk"), offer.line);
    assert.ok(lensLines.includes(JSON.stringify(offer.line)), `нет страницы линейки: ${offer.line}`);
  }
});

test("у Plano своей страницы нет ни в одном городе — остаётся окно", () => {
  const offer = published.offers.find(plano);
  assert.equal(stellestProductPath(offer), undefined);
  assert.equal(stellestOfferPagePath(offer, "spb"), undefined);
  assert.equal(stellestOfferPagePath(offer, "nvk"), undefined);
  assert.equal(stellestOfferPagePath({ line: "Varilux", coating: "Crizal Rock" }, "spb"), undefined);
});
