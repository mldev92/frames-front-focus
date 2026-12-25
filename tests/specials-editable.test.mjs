import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("«Специальные предложения»: карточки берутся из админки, по городу", async () => {
  const defaults = JSON.parse(await read("../public/storefront-content-defaults.json"));
  const { MISIGHT_PROMO } = await import("../src/data/promotions.ts");
  const homepage = await read("../src/routes/index.tsx");
  const basket = await read("../src/routes/basket.tsx");

  // Значения по умолчанию повторяют прежний сайт.
  assert.equal(defaults.specials_main.discount, "−20%");
  assert.equal(defaults.specials_main.title, "Покупайте вместе и экономьте");
  assert.equal(defaults.specials_main.link, "/contacts/");
  assert.deepEqual(defaults.specials.cards.map((card) => card.title), [
    "25% на прогрессивные линзы Varilux",
    "До 90% на линзы Stellest",
    "От 30% на солнцезащитные очки",
    "Оправы со скидкой 15%",
    "MiSight 1 Day 90: подарок и скидка",
  ]);
  assert.equal(defaults.specials.cards[4].href, MISIGHT_PROMO.promoHref);
  assert.equal(defaults.specials.cards[4].button, MISIGHT_PROMO.ctaLabel);
  assert.deepEqual(defaults.specials_nvk, { cards: [] });

  // Лимит настройки в админке: 16 000 байт на блок.
  for (const block of ["specials_main", "specials", "specials_nvk"]) {
    assert.ok(Buffer.byteLength(JSON.stringify(defaults[block])) < 16000, block);
  }

  assert.match(homepage, /const specialsBlock = city === "nvk" \? "specials_nvk" : "specials";/);
  assert.match(homepage, /siteContentEditor\(specialsBlock\)/);
  assert.match(homepage, /siteContentEditor\("specials_main"\)/);
  assert.match(basket, /useStorefrontContent\(\)\.specials_main/);
});

test("акция с наушниками видна только в регионе «Санкт-Петербург», «−20%» остаётся в списке", async () => {
  const homepage = await read("../src/routes/index.tsx");
  const { HEADPHONES_PROMO } = await import("../src/data/promotions.ts");
  const block = homepage.slice(homepage.indexOf("function MainV2PromoBlock"));

  assert.match(block, /const showHeadphones = useCityStore\(\(state\) => state\.region\) === "spb";/);
  assert.match(block, /showHeadphones \? <HeadphonesPromoCard/);
  // Ссылка из корзины «Условия скидки» ведёт на карточку «−20%» и во время акции.
  assert.match(block, /\{showHeadphones && \(\s*<a id=\{EYEWEAR_PROMO\.id\}[\s\S]*?main\.discount[\s\S]*?main\.text[\s\S]*?main\.extra/);
  await readFile(new URL(`../public${HEADPHONES_PROMO.image}`, import.meta.url));
});

test("акция с наушниками ведёт только в петербургские салоны, остальные ссылки — на обычную страницу", async () => {
  const homepage = await read("../src/routes/index.tsx");
  const contacts = await read("../src/routes/contacts.tsx");
  const modal = await read("../src/components/AppointmentModal.tsx");
  const card = homepage.slice(homepage.indexOf("function HeadphonesPromoCard"), homepage.indexOf("function MainV2PromoBlock"));

  assert.match(card, /to="\/contacts\/"\s+search=\{HEADPHONES_PROMO\.salonsSearch\}/);
  assert.match(contacts, /const spbOnly = regionalCityHydrated && fromSpbPromo && regionalCity === "spb";/);
  assert.match(contacts, /\{!spbOnly && <div className="flex"/);
  assert.match(contacts, /onlyCity=\{spbOnly \? "spb" : undefined\}/);
  assert.match(modal, /salonOptions = onlyCity \? APPOINTMENT_SALONS\.filter\(\(salon\) => salon\.city === onlyCity\) : APPOINTMENT_SALONS;/);
});
