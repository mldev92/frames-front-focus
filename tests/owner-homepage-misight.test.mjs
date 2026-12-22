import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("homepage lens block shows only catalogue prices, no invented −10%", async () => {
  const home = await read("../src/routes/index.tsx");
  const card = await read("../src/components/ProductCard.tsx");
  assert.doesNotMatch(home, /−10% на контактные линзы/);
  assert.doesNotMatch(home, /discountPercent: 10/);
  // цена карточки — цена товара, а не «цена минус процент акции»
  assert.match(home, /<ProductCard product=\{product\} city=\{city\} compactLensPreview showPurchase/);
  assert.match(card, /formatProductPrice\(product\.price\)/);
  assert.doesNotMatch(home, /strike \* \(1 - /);
});

test("footer keeps VK and Instagram news links with the Meta note in both cities", async () => {
  const footer = await read("../src/components/layout/Footer.tsx");
  const contact = await read("../src/data/contact.ts");
  assert.doesNotMatch(footer, /Читать в MAX/);
  assert.doesNotMatch(footer, /Читать в Telegram/);
  assert.match(footer, /NEWS_CHANNELS\.vk\.href/);
  assert.match(footer, /NEWS_CHANNELS\.instagram\.href/);
  assert.match(footer, /\{META_EXTREMIST_NOTE\}/);
  assert.match(contact, /https:\/\/vk\.ru\/optika100/);
  assert.match(contact, /https:\/\/www\.instagram\.com\/optika100ru\//);
  assert.match(contact, /признанной экстремистской организацией/);
  // мессенджер MAX остаётся в контактах — убран только «новостной канал»
  assert.match(contact, /max\.ru/);
});

test("homepage promo block takes button and end date from the admin", async () => {
  const home = await read("../src/routes/index.tsx");
  assert.match(home, /activePromo\.ctaHref/);
  assert.match(home, /activePromo\.ctaNote/);
  assert.match(home, /isPromoExpired\(promo\?\.endsAt/);
  assert.match(home, /T23:59:59\+03:00/);
});

test("«Акция» badge follows the product everywhere, not the admin promo record (audit № 56)", async () => {
  const home = await read("../src/routes/index.tsx");
  const card = await read("../src/components/ProductCard.tsx");
  const page = await read("../src/routes/catalog_s.$category.$slug.tsx");
  const basket = await read("../src/routes/basket.tsx");
  const drawer = await read("../src/components/layout/CartDrawer.tsx");
  const badge = await read("../src/components/PromoBadge.tsx");
  // запись акции в админке бывает пустой или просроченной: значок от неё не зависит
  assert.doesNotMatch(home, /showPromotion|productPromoHref/);
  assert.doesNotMatch(card, /showPromotion/);
  for (const source of [card, page]) {
    assert.match(source, /<PromoBadge product=\{product\} city=\{city\}/);
  }
  for (const source of [basket, drawer]) {
    assert.match(source, /<PromoBadge product=\{l\} city=\{l\.catalogNamespace === "catalog_n" \? "nvk" : "spb"\}/);
  }
  assert.match(badge, /productOfferLabel\(product, city\)/);

  const { productOfferLabel } = await import("../src/data/promotions.ts").catch(() => ({}));
  if (!productOfferLabel) return; // node без strip-types — достаточно проверок по тексту
  const misight = { slug: "misight_1_day_90sht_", name: "MiSight 1 day (90шт.)" };
  assert.equal(productOfferLabel(misight, "spb"), "Акция");
  // акция только в Санкт-Петербурге
  assert.equal(productOfferLabel({ ...misight, slug: "misight_1_day_90sht_8359" }, "nvk"), undefined);
});

test("SEED 1 DAY Pure EDOF (32шт.) carries «Выгодное предложение» wherever it is shown", async () => {
  for (const path of [
    "../src/components/CartRecommendations.tsx",
    "../src/routes/stellest-katalog-s-linzami.tsx",
    "../src/components/pages/MyopiaLensPage.tsx",
  ]) {
    assert.match(await read(path), /<PromoBadge /, path);
  }

  const { productOfferLabel } = await import("../src/data/promotions.ts").catch(() => ({}));
  if (!productOfferLabel) return;
  const name = "SEED 1 DAY Pure EDOF (32шт.)";
  assert.equal(productOfferLabel({ slug: "seed_1_day_pure_edof_32sht_1", name }, "spb"), "Выгодное предложение");
  assert.equal(productOfferLabel({ slug: "seed_1_day_pure_edof_32sht_", name }, "nvk"), "Выгодное предложение");
  // мультифокальные SEED — другой товар с почти тем же названием
  for (const [slug, city] of [["seed_1_day_pure_edof_multifocal_32sht_1", "spb"], ["seed_1_day_pure_edof_multifocal_32sht_1413", "nvk"]]) {
    assert.equal(productOfferLabel({ slug, name: "SEED 1 DAY Pure EDOF Multifocal (32шт.)" }, city), undefined);
  }
  assert.equal(productOfferLabel({ slug: "acuvue_oasys_1_day_30sht_", name: "Acuvue Oasys 1-Day (30шт.)" }, "spb"), undefined);
});

test("checkout sends only an applied promo code and shows the discount", async () => {
  const checkout = await read("../src/routes/checkout.tsx");
  const api = await read("../src/lib/api/bitrix.ts");
  assert.match(api, /securePost\("order_coupon\.php"/);
  assert.match(checkout, /coupon: coupon\?\.code,/);
  assert.match(checkout, /<CouponField/);
  assert.match(checkout, /Скидка по промокоду/);
});

test("MiSight 90 card keeps the CooperVision «Участвовать в акции» button", async () => {
  const promotions = await read("../src/data/promotions.ts");
  const page = await read("../src/routes/catalog_s.$category.$slug.tsx");
  assert.match(promotions, /bts90\.coopervision-pro\.ru\/\?id=4ddc2edc-afa3-40d3-aeb5-f3f736a33524/);
  // ссылка CooperVision — салона СПб: в каталоге Новокузнецка кнопки нет
  assert.match(page, /isLens && city === "spb" && isMisightPromoProduct\(product\)/);
  assert.match(page, /MISIGHT_PROMO\.ctaHref/);

  const { isMisightPromoProduct } = await import("../src/data/promotions.ts").catch(() => ({}));
  if (!isMisightPromoProduct) return; // node без strip-types — достаточно проверок по тексту
  assert.equal(isMisightPromoProduct({ slug: "misight_1_day_90sht_", name: "MiSight 1 day (90шт.)" }), true);
  assert.equal(isMisightPromoProduct({ slug: "misight_1_day_90sht_8359", name: "MiSight 1 day (90шт.)" }), true);
  assert.equal(isMisightPromoProduct({ slug: "misight_1_day_30sht_670", name: "MiSight 1 day (30шт.)" }), false);
  assert.equal(isMisightPromoProduct({ slug: "ultra_flex_premier_3_sht_", name: "Ultra Flex (90шт.)" }), false);
});

test("header heart opens the favorites page and the route ships to production", async () => {
  const header = await read("../src/components/layout/Header.tsx");
  const manifest = await read("../scripts/generate-production-manifest.mjs");
  const cart = await read("../src/lib/store/cart.ts");
  assert.match(header, /to="\/personal\/favorites"/);
  assert.match(manifest, /"\/personal\/favorites\/"/);
  // отложенный товар помнит город каталога
  assert.match(cart, /savedCities: \{ \.\.\.savedCities, \[slug\]: useCityStore\.getState\(\)\.city \}/);
});

test("MiSight: ссылки с акции открывают карточку с двумя упаковками, выбор до 20", async () => {
  const { MISIGHT_PROMO, PACK_CHOICES, packLabel, requestedPackQty } = await import("../src/data/promotions.ts");
  const page = await read("../src/routes/catalog_s.$category.$slug.tsx");

  assert.equal(MISIGHT_PROMO.promoHref, `${MISIGHT_PROMO.productHref}?packs=2`);
  const { specials } = JSON.parse(await read("../public/storefront-content-defaults.json"));
  assert.ok(specials.cards.some((card) => card.href === MISIGHT_PROMO.promoHref));

  // верхняя граница та же, что в корзине
  assert.deepEqual(PACK_CHOICES, Array.from({ length: 20 }, (_, i) => i + 1));
  assert.equal(requestedPackQty("?packs=2"), 2);
  assert.equal(requestedPackQty(""), undefined);
  assert.equal(requestedPackQty("?packs=0"), undefined);
  assert.equal(requestedPackQty("?packs=21"), undefined);
  assert.equal(requestedPackQty("?packs=2.5"), undefined);

  assert.deepEqual([1, 2, 5, 11, 20].map(packLabel),
    ["1 упаковка", "2 упаковки", "5 упаковок", "11 упаковок", "20 упаковок"]);
  assert.match(page, /PACK_CHOICES\.map/);
  assert.match(page, /requestedPackQty\(search\)/);
  assert.doesNotMatch(page, /× 2 упаковки/);
});

test("MiSight: при «Разные параметры» выбор упаковок на каждый глаз (решение 08.12)", async () => {
  const { PACK_CHOICES, PER_EYE_PACK_CHOICES, perEyePackLabel, perEyePackQty } =
    await import("../src/data/promotions.ts");
  const page = await read("../src/routes/catalog_s.$category.$slug.tsx");

  // на два глаза — не больше предела корзины
  assert.deepEqual(PER_EYE_PACK_CHOICES, Array.from({ length: 10 }, (_, i) => i + 1));
  assert.equal(PER_EYE_PACK_CHOICES.at(-1) * 2, PACK_CHOICES.at(-1));
  assert.deepEqual([1, 2, 5, 10].map(perEyePackLabel),
    ["1 упаковка (всего 2)", "2 упаковки (всего 4)", "5 упаковок (всего 10)", "10 упаковок (всего 20)"]);
  // ссылка с акции (?packs=2) при разных глазах = по одной на глаз
  assert.deepEqual([1, 2, 3, 4, 20].map(perEyePackQty), [1, 1, 2, 2, 10]);

  assert.match(page, /Упаковок на каждый глаз/);
  assert.match(page, /PER_EYE_PACK_CHOICES\.map/);
  assert.match(page, /lensEyeMode === "different" \? 2 \* perEyePacks/);
  assert.doesNotMatch(page, /lensEyeMode === "different" \? 2 :/);
});

test("MiSight: шаги получения QR и кнопки мессенджеров в блоке акции (№ 54)", async () => {
  const { MISIGHT_PROMO } = await import("../src/data/promotions.ts");
  const page = await read("../src/routes/catalog_s.$category.$slug.tsx");

  // QR рисует производитель после «Участвовать в акции», сайт его не создаёт: клиент получает QR и присылает нам
  assert.equal(MISIGHT_PROMO.steps.length, 3);
  assert.match(MISIGHT_PROMO.steps[0], /«Участвовать в акции»/);
  assert.match(MISIGHT_PROMO.steps[1], /QR-код/);
  assert.match(MISIGHT_PROMO.steps[2], /Telegram или MAX/);
  assert.match(MISIGHT_PROMO.steps[2], /купон/);
  // порядок: кнопка производителя, текст, мессенджеры
  const block = page.slice(page.indexOf("{isMisightPromo && ("), page.indexOf("Получение и обслуживание"));
  const order = ["MISIGHT_PROMO.ctaHref", "MISIGHT_PROMO.steps.map", "contact.telegram.href", "contact.max.href"]
    .map((part) => block.indexOf(part));
  assert.ok(order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1])), String(order));
  // текст крупнее и чёрный (не text-sm / text-foreground)
  assert.match(block, /text-lg[^"]*text-black/);
  assert.doesNotMatch(block, /text-sm leading-snug text-foreground/);
});
