import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { lensLinePath } from "../../src/lib/lens-line-pages.ts";
import {
  findLensVariant,
  lensLineHasVariantPages,
  lensOfferPagePath,
  lensVariantBaseSlug,
  lensVariantCanonicalPath,
  lensVariantPath,
  lensVariantPaths,
  lensVariantSlugs,
  lensVariantTitle,
  parseLensVariantPath,
  STELLEST_PLANO_PATH,
} from "../../src/lib/lens-variant-pages.ts";
import { lensVariantSeo } from "../../src/lib/lens-variant-seo.ts";
import { stellestOfferPagePath, stellestProductPath } from "../../src/lib/stellest-offer-pages.ts";

const { cards } = JSON.parse(readFileSync(new URL("../../deploy/lens-line-published-catalog.json", import.meta.url), "utf8"));
const line = (title) => cards.find((card) => card.title === title);
const comfort = line("VARILUX COMFORT MAX");
const variant = (index, coating, treatment, extra = {}) => ({
  offerId: `${index}${coating}${treatment}${extra.offerId ?? ""}`,
  index,
  coating,
  treatment,
  design: "office",
  priceRub: 6200,
  priceBeforeDiscountRub: 7250,
  discountPercent: 15,
  filterData: { availability: ["order"] },
  ...extra,
});

test("адрес варианта — из индекса, покрытия и обработки, без id и цены", () => {
  assert.equal(
    lensVariantBaseSlug({ index: 1.6, coating: "Crizal Rock", treatment: "Transitions Gen S" }),
    "1-6-crizal-rock-transitions-gen-s",
  );
  // «Prevenсia» в базе записана с кириллической «с».
  assert.equal(
    lensVariantBaseSlug({ index: 1.5, coating: "Crizal Prevenсia", treatment: "Прозрачные" }),
    "1-5-crizal-prevencia-prozrachnye",
  );
  const first = comfort.filterVariants[0];
  assert.equal(
    lensVariantPath(comfort, first.offerId),
    "/catalog_s/linzy_dlya_ochkov/lineyka/varilux-comfort-max/1-5-crizal-easy-pro-prozrachnye/",
  );
  // Новая цена даёт варианту новый id, а адрес остаётся прежним.
  const repriced = { ...comfort, filterVariants: comfort.filterVariants.map((item) => ({ ...item, offerId: "x" + item.offerId, priceRub: item.priceRub + 100 })) };
  assert.deepEqual(lensVariantPaths(repriced), lensVariantPaths(comfort));
});

test("страницы вариантов есть у всех вариантов Varilux и Stellest и только у них", () => {
  const withPages = cards.filter(lensLineHasVariantPages);
  assert.deepEqual(
    withPages.map((card) => card.title.split(" - ")[0]).sort(),
    [
      "AS Stellest 2.0 Airwear", "AS Stellest 2.0 Airwear Tint", "AS Stellest Airwear", "AS Stellest Airwear Tint",
      "VARILUX COMFORT MAX", "VARILUX COMFORT MAX F-360", "VARILUX LIBERTY 3.0", "VARILUX PHYSIO EXTENSEE",
      "VARILUX X Orma", "Varilux Start Orma (0.8/1.3 Deg)",
    ],
  );
  const paths = withPages.flatMap((card) => {
    assert.equal(lensVariantPaths(card).length, card.filterVariants.length, card.title);
    return lensVariantPaths(card);
  });
  assert.equal(new Set(paths).size, paths.length);
  for (const path of paths) {
    const parsed = parseLensVariantPath(path);
    assert.ok(parsed, path);
    const owner = withPages.find((card) => lensLinePath(card) === parsed.linePath);
    assert.ok(findLensVariant(owner, parsed.variant), path);
  }
  const other = cards.find((card) => !lensLineHasVariantPages(card));
  assert.deepEqual(lensVariantPaths(other), []);
  assert.equal(lensVariantPath(other, other.filterVariants[0].offerId), undefined);
  assert.equal(findLensVariant(other, lensVariantBaseSlug(other.filterVariants[0])), undefined);
});

test("складская и рецептурная линза с одинаковыми индексом и покрытием получают разные адреса", () => {
  const start = {
    title: "Varilux Start Orma (0.8/1.3 Deg)",
    filterVariants: [
      variant(1.5, "Crizal Easy Pro", "Прозрачные", { offerId: "a", filterData: { availability: ["warehouse"] } }),
      variant(1.5, "Crizal Easy Pro", "Прозрачные", { offerId: "b" }),
      variant(1.5, "Crizal Rock", "Прозрачные"),
    ],
  };
  assert.deepEqual([...lensVariantSlugs(start).values()], [
    "1-5-crizal-easy-pro-prozrachnye-so-sklada",
    "1-5-crizal-easy-pro-prozrachnye",
    "1-5-crizal-rock-prozrachnye",
  ]);
  // Два неразличимых варианта страницы не получают: у них остаётся окно.
  const twins = { ...start, filterVariants: [start.filterVariants[1], { ...start.filterVariants[1], offerId: "c" }, start.filterVariants[2]] };
  assert.deepEqual([...lensVariantSlugs(twins).values()], ["1-5-crizal-rock-prozrachnye"]);
  assert.equal(lensVariantPath(twins, "c"), undefined);
});

test("название и canonical варианта", () => {
  const first = comfort.filterVariants.find((item) => item.treatment !== "Прозрачные");
  assert.equal(lensVariantTitle(comfort, first), `VARILUX COMFORT MAX ${first.index} ${first.coating} ${first.treatment}`);
  const f360 = cards.find((card) => card.title.startsWith("VARILUX COMFORT MAX F-360"));
  assert.match(lensVariantTitle(f360, f360.filterVariants[0]), /^VARILUX COMFORT MAX F-360 1\.5 Crizal Easy Pro$/);
  const path = lensVariantPath(comfort, first.offerId);
  assert.equal(lensVariantCanonicalPath(path), "/catalog_s/linzy_dlya_ochkov/lineyka/varilux-comfort-max/");
  assert.equal(lensVariantCanonicalPath(STELLEST_PLANO_PATH), "/stellest-katalog-s-linzami/");
  assert.equal(parseLensVariantPath("/catalog_s/linzy_dlya_ochkov/lineyka/varilux-comfort-max/"), undefined);
  assert.equal(parseLensVariantPath("/catalog_s/linzy_dlya_ochkov/detskie/as_stellest_crizal_rock/"), undefined);
});

test("поисковик: canonical — страница линейки, цена пары и линзы в описании, без разметки товара", () => {
  const item = comfort.filterVariants[0];
  const seo = lensVariantSeo(comfort, lensVariantBaseSlug(item), "Essilor");
  assert.equal(seo.canonical, "https://optika100.com/catalog_s/linzy_dlya_ochkov/lineyka/varilux-comfort-max/");
  assert.equal(seo.noindex, false);
  assert.match(seo.title, /^Essilor VARILUX COMFORT MAX 1\.5 Crizal Easy Pro — /);
  const rub = (value) => new Intl.NumberFormat("ru-RU").format(value);
  assert.ok(seo.description.includes(`${rub(item.priceRub * 2)} ₽ за пару (${rub(item.priceRub)} ₽ за 1 линзу)`));
  assert.equal(seo.scripts.length, 1);
  assert.equal(JSON.parse(seo.scripts[0].children)["@type"], "BreadcrumbList");
  // Готовая страница пережила вариант: canonical тот же, в поиск она не идёт.
  const gone = lensVariantSeo(comfort, "1-9-net-takogo", "Essilor");
  assert.equal(gone.canonical, seo.canonical);
  assert.equal(gone.noindex, true);
  const plano = lensVariantSeo(null, "", "Essilor");
  assert.equal(plano.canonical, "https://optika100.com/stellest-katalog-s-linzami/");
  assert.equal(plano.noindex, false);
});

test("куда ведёт строка: Stellest в СПб — карточка товара, в Новокузнецке — страница варианта", () => {
  const stellest = line("AS Stellest Airwear");
  const rock = stellest.filterVariants.find((item) => item.coating === "Crizal Rock");
  const offer = { id: rock.offerId, coating: rock.coating };
  assert.equal(
    lensOfferPagePath(stellest, offer, "spb", stellestProductPath),
    "/catalog_s/linzy_dlya_ochkov/detskie/as_stellest_crizal_rock/",
  );
  const nvk = lensOfferPagePath(stellest, offer, "nvk", stellestProductPath);
  assert.equal(nvk, "/catalog_s/linzy_dlya_ochkov/lineyka/as-stellest-airwear/1-59-crizal-rock-prozrachnye/");
  // Каталог Stellest строит тот же адрес без списка линеек.
  assert.equal(stellestOfferPagePath({ line: stellest.title, ...rock }, "nvk"), nvk);
  for (const card of cards.filter((item) => /stellest/i.test(item.title)))
    for (const item of card.filterVariants)
      assert.equal(stellestOfferPagePath({ line: card.title, ...item }, "nvk"), lensVariantPath(card, item.offerId));
  // Varilux: страница варианта в обоих городах.
  const first = comfort.filterVariants[0];
  for (const city of ["spb", "nvk"])
    assert.equal(lensOfferPagePath(comfort, { id: first.offerId, coating: first.coating }, city, stellestProductPath), lensVariantPath(comfort, first.offerId));
});
