import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  cheapestLensOffer,
  findLensLineBySlug,
  LENS_LINE_SECTION_PATH,
  lensLineCanonicalUrl,
  lensLineMetaDescription,
  lensLineMetaTitle,
  lensLinePath,
  lensLineSchemaScripts,
  lensLineSlug,
  lensLineSlugCollisions,
  visibleLensLineOffers,
} from "../../src/lib/lens-line-pages.ts";

const line = {
  id: "aslineis",
  title: "AS Lineis",
  supplier: "essilor",
  designs: ["single"],
  indexes: [1.6, 1.67],
  variantLabels: ["Прозрачные", "Фотохромные"],
  availability: "order",
  offerCount: 12,
  fromPriceRub: 10600,
};

test("адрес линейки: транслитерация названия под сегментом lineyka", () => {
  assert.equal(LENS_LINE_SECTION_PATH, "/catalog_s/linzy_dlya_ochkov/lineyka/");
  assert.equal(lensLineSlug("AS Day&Night Protection"), "as-day-night-protection");
  assert.equal(lensLineSlug("Рецептурные линзы MiYOSMART: бесцветные"), "retsepturnye-linzy-miyosmart-bestsvetnye");
  assert.equal(lensLineSlug("Crizal Eyezen Orma (0.4/ 0.6/ 0.85 add)"), "crizal-eyezen-orma-0-4-0-6-0-85-add");
  assert.equal(lensLineSlug("Orma Transitions XTRActive NG Supra***"), "orma-transitions-xtractive-ng-supra");
  assert.equal(lensLinePath(line), "/catalog_s/linzy_dlya_ochkov/lineyka/as-lineis/");
  assert.equal(lensLineCanonicalUrl(line), "https://optika100.com/catalog_s/linzy_dlya_ochkov/lineyka/as-lineis/");
  // Коды Битрикса пишутся через подчёркивание — в адресе линейки его нет.
  assert.doesNotMatch(lensLineSlug("ZEISS Single Vision ClearView"), /_/);
});

test("неизвестный и неточный адрес не находят линейку (страница 404)", () => {
  const lines = [line, { id: "orma", title: "Orma" }];
  assert.equal(findLensLineBySlug(lines, "as-lineis"), line);
  assert.equal(findLensLineBySlug(lines, "AS-Lineis"), undefined);
  assert.equal(findLensLineBySlug(lines, "aslineis"), undefined);
  assert.equal(findLensLineBySlug(lines, "net-takoy"), undefined);
});

test("совпадающие адреса разных линеек останавливают сборку", () => {
  assert.deepEqual(lensLineSlugCollisions([line, { id: "orma", title: "Orma" }]), []);
  assert.deepEqual(lensLineSlugCollisions([{ id: "a", title: "Orma BCT" }, { id: "b", title: "Orma  BCT!" }]), ["orma-bct: a, b"]);
  assert.deepEqual(lensLineSlugCollisions([{ id: "c", title: "***" }]), ["(пусто): c"]);
});

test("варианты линейки и кнопка «В корзину» — самый дешёвый из показанных", () => {
  const offers = [
    { id: "x", priceRub: 900 },
    { id: "y", priceRub: 500 },
    { id: "z", priceRub: null },
  ];
  assert.deepEqual(visibleLensLineOffers({}, offers), offers);
  const visible = visibleLensLineOffers({ filterVariants: [{ offerId: "x" }, { offerId: "z" }] }, offers);
  assert.deepEqual(visible.map(({ id }) => id), ["x", "z"]);
  assert.equal(cheapestLensOffer(visible).id, "x");
  assert.equal(cheapestLensOffer(offers).id, "y");
  assert.equal(cheapestLensOffer([]), undefined);
});

test("title, description и разметка Product/AggregateOffer с ценой за пару", () => {
  assert.equal(lensLineMetaTitle(line, "Essilor"), "Essilor AS Lineis — линзы для очков, цены · ОПТИКА 100%");
  assert.equal(lensLineMetaTitle({ title: "ZEISS MyoCare" }, "ZEISS"), "ZEISS MyoCare — линзы для очков, цены · ОПТИКА 100%");
  const description = lensLineMetaDescription(line, "Essilor");
  assert.match(description, /^AS Lineis \(Essilor\): однофокальные линзы для очков, индекс 1\.6–1\.67\./);
  assert.match(description, /Цена от 21\s200 ₽ за пару\./);

  const scripts = lensLineSchemaScripts(line, "Essilor", { brandImage: "/lens-brands/essilor.png" });
  assert.equal(scripts.length, 2);
  const [product, breadcrumbs] = scripts.map(({ type, children }) => {
    assert.equal(type, "application/ld+json");
    return JSON.parse(children);
  });
  assert.equal(product["@type"], "Product");
  assert.equal(product.url, "https://optika100.com/catalog_s/linzy_dlya_ochkov/lineyka/as-lineis/");
  assert.deepEqual(product.image, ["https://optika100.com/lens-brands/essilor.png"]);
  assert.equal(product.brand.name, "Essilor");
  assert.equal(product.offers["@type"], "AggregateOffer");
  assert.equal(product.offers.lowPrice, 21200);
  assert.equal(product.offers.priceCurrency, "RUB");
  assert.equal(product.offers.offerCount, 12);
  assert.equal(product.offers.availability, "https://schema.org/MadeToOrder");
  assert.equal("priceValidUntil" in product.offers, false);
  assert.equal(breadcrumbs["@type"], "BreadcrumbList");
  assert.deepEqual(breadcrumbs.itemListElement.map(({ name }) => name), ["Главная", "Линзы для очков", "AS Lineis"]);

  const noPrice = lensLineSchemaScripts({ ...line, fromPriceRub: null }, "Essilor");
  assert.equal(noPrice.length, 1);
  assert.equal(JSON.parse(noPrice[0].children)["@type"], "BreadcrumbList");
  assert.doesNotMatch(lensLineSchemaScripts({ ...line, title: "</script>" }, "Essilor")[0].children, /</);
});

test("карточка каталога: вся — ссылка, кнопки только «Варианты линейки» и «Подробнее»", async () => {
  const source = await readFile(new URL("../../src/components/LensLinesCatalog.tsx", import.meta.url), "utf8");
  const card = source.slice(source.indexOf("function LensLineCardView("));
  assert.match(card, /after:absolute after:inset-0/);
  assert.equal(card.match(/to="\/catalog_s\/linzy_dlya_ochkov\/lineyka\/\$line\/"/g)?.length, 3);
  assert.match(card, />\s*Подробнее\s*</);
  // Дизайнер 29.12.2026: линейка не кладётся в корзину, кнопка ведёт к списку её вариантов.
  assert.match(card, /hash=\{LENS_LINE_VARIANTS_ID\}[^>]*>\s*Варианты линейки\s*</);
  assert.doesNotMatch(source, /В корзину|addLens|useCart|fetchLensLine\b|cheapestLensOffer/);
  // Подписи кнопок, переехавших на страницу линейки, в разметке карточки не встречаются.
  for (const moved of ["Варианты", "Позвонить", "Консультация по телефону", "Заказать звонок", "Записаться к врачу"]) {
    assert.doesNotMatch(card, new RegExp(`>\\s*${moved}\\s*<`), moved);
  }
  assert.doesNotMatch(card, /LensSearchRow|open-callback|AppointmentModal|tel:|phoneHref/);
});

test("ссылка на варианты: блок удерживается под шапкой, пока страница догружается", async () => {
  const page = await readFile(new URL("../../src/components/LensLinePage.tsx", import.meta.url), "utf8");
  assert.match(page, /id=\{LENS_LINE_VARIANTS_ID\}/);
  assert.match(page, /scroll-mt-\[calc\(6rem\+var\(--o100-admin-panel-offset,0px\)\)\]/);
  assert.match(page, /useAnchorHold\(variantsRef, LENS_LINE_VARIANTS_ID\)/);
  const hook = await readFile(new URL("../../src/hooks/use-anchor-hold.ts", import.meta.url), "utf8");
  assert.match(hook, /export const LENS_LINE_VARIANTS_ID = "varianty"/);
  for (const event of ["wheel", "touchstart", "pointerdown", "keydown"]) assert.match(hook, new RegExp(`"${event}"`), event);
});

test("страница линейки: варианты и четыре кнопки, цены по городу посетителя", async () => {
  const page = await readFile(new URL("../../src/components/LensLinePage.tsx", import.meta.url), "utf8");
  for (const label of ["Варианты", "Позвонить", "Заказать звонок", "Записаться к врачу"]) {
    assert.match(page, new RegExp(label), label);
  }
  // Дизайнер, правка 10: в корзину кладут вариант, а не линейку, — верхней кнопки на странице нет.
  assert.doesNotMatch(page, /В корзину|addCheapest|useCart|cheapestLensOffer/);
  assert.match(page, /<LensSearchRow/);
  assert.match(page, /<LensSearchRow[^>]*\srowOpensDetail\s[^>]*onShowDetail=\{setDetailOffer\}/s);
  assert.match(page, /<LensDetailDialog/);
  assert.match(page, /fetchLensLine\(line\.id, ctl\.signal, city\)/);
  const route = await readFile(new URL("../../src/routes/catalog_s.linzy_dlya_ochkov.lineyka.$line.tsx", import.meta.url), "utf8");
  assert.match(route, /if \(!line\) throw notFound\(\)/);
  assert.match(route, /rel: "canonical"/);
});

test("строка варианта: цена за пару и за линзу — отдельными строками, без мелкого текста", async () => {
  const source = await readFile(new URL("../../src/components/LensSearch.tsx", import.meta.url), "utf8");
  const row = source.slice(source.indexOf("export function LensSearchRow("));
  // Правка дизайнера № 8: «за пару · … за линзу» в одну мелкую строку не возвращать.
  assert.doesNotMatch(row, /за пару ·/);
  assert.match(row, /formatPrice\(offer\.priceRub \* 2\)\}\s*<\/span>\{" "\}\s*<span[^>]*>за пару<\/span>/);
  assert.match(row, /\{formatPrice\(offer\.priceRub\)\}\{" "\}\s*<span[^>]*>за линзу<\/span>/);
  assert.equal(row.match(/whitespace-nowrap/g)?.length, 2);
  assert.doesNotMatch(row, /text-\[1[01]px\]|text-xs(?! font-medium uppercase)/);
});

test("строка варианта: клик по строке открывает справку, кнопки строки работают как раньше", async () => {
  const source = await readFile(new URL("../../src/components/LensSearch.tsx", import.meta.url), "utf8");
  const row = source.slice(source.indexOf("export function LensSearchRow("));
  // Дизайнер, правка 10: строка кликабельна только там, где это включено (страница линейки).
  assert.match(row, /rowOpensDetail && onShowDetail/);
  assert.match(row, /closest\("button, a"\)\) return;/);
  assert.match(row, /<li\s+onClick=\{openFromRow\}/);
  assert.match(row, /openFromRow && "cursor-pointer/);
  // Кнопки строки остаются: «В корзину», «Позвонить», «Записаться к врачу».
  assert.match(row, /onClick=\{\(\) => addLens\(offer\)\}[^>]*>В корзину</);
  assert.match(row, /href=\{phoneHref\}[^>]*>Позвонить</);
  assert.match(row, />Записаться к врачу</);
  // Поиск по базе на странице каталога строку кликабельной не делает.
  const search = source.slice(0, source.indexOf("export function LensSearchRow("));
  assert.doesNotMatch(search, /rowOpensDetail/);
});
