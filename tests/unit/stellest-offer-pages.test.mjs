import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { stellestOfferPagePath, stellestProductLine, stellestProductPath } from "../../src/lib/stellest-offer-pages.ts";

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

test("Новокузнецк: страница варианта линейки (цены города), и такая линейка опубликована", () => {
  const rock = { line: "AS Stellest Airwear", coating: "Crizal Rock", index: 1.59, treatment: "Прозрачные" };
  assert.equal(
    stellestOfferPagePath(rock, "nvk"),
    "/catalog_s/linzy_dlya_ochkov/lineyka/as-stellest-airwear/1-59-crizal-rock-prozrachnye/",
  );
  // Без индекса и обработки адрес варианта не построить: остаётся страница линейки.
  assert.equal(
    stellestOfferPagePath({ line: "AS Stellest 2.0 Airwear Tint", coating: "Crizal Sun Xprotect" }, "nvk"),
    "/catalog_s/linzy_dlya_ochkov/lineyka/as-stellest-2-0-airwear-tint/",
  );
  for (const offer of published.offers.filter((offer) => !plano(offer))) {
    assert.match(stellestOfferPagePath(offer, "nvk"), /\/lineyka\/as-stellest-[a-z0-9-]+\/1-59-crizal-[a-z-]+\/$/, offer.line);
    assert.ok(lensLines.includes(JSON.stringify(offer.line)), `нет страницы линейки: ${offer.line}`);
  }
});

test("правка 10: у Plano карточки товара нет, в обоих городах открывается его страница варианта", () => {
  const offer = published.offers.find(plano);
  const page = "/catalog_s/linzy_dlya_ochkov/lineyka/as-stellest-airwear-plano/1-59-crizal-prevencia-prozrachnye/";
  assert.equal(stellestProductPath(offer), undefined);
  assert.equal(stellestOfferPagePath(offer, "spb"), page);
  assert.equal(stellestOfferPagePath(offer, "nvk"), page);
  assert.equal(stellestOfferPagePath({ line: "Varilux", coating: "Crizal Rock" }, "spb"), undefined);
});

test("дизайнер, п. 7: карточка товара знает свою линейку — по ней условия, гарантия и запись на приём", () => {
  for (const offer of published.offers.filter((offer) => !plano(offer))) {
    const canonicalPath = stellestProductPath(offer);
    const slug = canonicalPath.split("/").at(-2);
    assert.equal(stellestProductLine({ slug, canonicalPath }), offer.line);
  }
  // Тот же символьный код в другом разделе или городе — уже другая карточка.
  assert.equal(
    stellestProductLine({ slug: "as_stellest_crizal_rock", canonicalPath: "/catalog_n/linzy_dlya_ochkov/as_stellest_crizal_rock/" }),
    undefined,
  );
  assert.equal(stellestProductLine({ slug: "as_stellest_crizal_rock" }), undefined);
  assert.equal(
    stellestProductLine({ slug: "varilux_comfort", canonicalPath: "/catalog_s/linzy_dlya_ochkov/detskie/varilux_comfort/" }),
    undefined,
  );
});
