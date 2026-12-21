import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import { lensLineSchemaName, lensLineSeoDescription, lensLineSeoScripts } from "../../src/lib/lens-line-seo.ts";

const line = {
  id: "variluxliberty30",
  title: "VARILUX LIBERTY 3.0",
  designs: ["progressive"],
  indexes: [1.5, 1.6],
  variantLabels: ["Прозрачные", "Фотохромные"],
  availability: "order",
  offerCount: 24,
  fromPriceRub: 11650,
};

test("description называет цену за 1 линзу и за пару", () => {
  const description = lensLineSeoDescription(line, "Essilor");
  assert.match(description, /^VARILUX LIBERTY 3\.0 \(Essilor\): прогрессивные линзы для очков, индекс 1\.5–1\.6\./);
  assert.match(description, /Цена от 11\s650 ₽ за 1 линзу \(от 23\s300 ₽ за пару\)\./);
  assert.doesNotMatch(lensLineSeoDescription({ ...line, fromPriceRub: null }, "Essilor"), /Цена/);
});

test("разметка Product: цена одной линзы и подпись в названии, как в фидах", () => {
  const [product, breadcrumbs] = lensLineSeoScripts(line, "Essilor", { brandImage: "/lens-brands/essilor.png" }).map(
    ({ type, children }) => {
      assert.equal(type, "application/ld+json");
      return JSON.parse(children);
    },
  );
  assert.equal(product["@type"], "Product");
  assert.equal(product.name, "VARILUX LIBERTY 3.0 (за 1 линзу)");
  assert.equal(product.name, lensLineSchemaName(line));
  assert.equal(product.offers["@type"], "AggregateOffer");
  assert.equal(product.offers.lowPrice, 11650);
  assert.equal(product.offers.priceCurrency, "RUB");
  assert.equal(product.offers.offerCount, 24);
  assert.equal(product.offers.availability, "https://schema.org/MadeToOrder");
  assert.equal("priceValidUntil" in product.offers, false);
  assert.equal(product.url, "https://optika100.com/catalog_s/linzy_dlya_ochkov/lineyka/varilux-liberty-3-0/");
  assert.deepEqual(product.image, ["https://optika100.com/lens-brands/essilor.png"]);
  // В хлебных крошках — название линейки без подписи про цену.
  assert.deepEqual(breadcrumbs.itemListElement.map(({ name }) => name), ["Главная", "Линзы для очков", "VARILUX LIBERTY 3.0"]);
});

test("без цены разметки Product нет; название не ломает script", () => {
  const noPrice = lensLineSeoScripts({ ...line, fromPriceRub: null }, "Essilor");
  assert.equal(noPrice.length, 1);
  assert.equal(JSON.parse(noPrice[0].children)["@type"], "BreadcrumbList");
  assert.doesNotMatch(lensLineSeoScripts({ ...line, title: "</script>" }, "Essilor")[0].children, /</);
});

test("страница линейки берёт description и разметку из lens-line-seo", async () => {
  const route = await readFile(new URL("../../src/routes/catalog_s.linzy_dlya_ochkov.lineyka.$line.tsx", import.meta.url), "utf8");
  assert.match(route, /lensLineSeoScripts\(line, brand/);
  assert.match(route, /lensLineSeoDescription\(line, brand\)/);
  assert.doesNotMatch(route, /lensLineSchemaScripts|lensLineMetaDescription/);
});
