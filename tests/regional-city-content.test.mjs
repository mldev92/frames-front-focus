import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("regional routing preserves the explicit SPb lens landing", async () => {
  const source = await read("../src/lib/city-routing.ts");
  const store = await read("../src/lib/store/city.ts");
  const root = await read("../src/routes/__root.tsx");
  const lenses = await read("../src/routes/linzy-spb.tsx");
  const expectedMappings = [
    '["/optika-spb/", "/contacts/"]',
    '["/tsvetnye-linzy-s-dioptriyami/", "/catalog_n/kontaktnye_linzy/tsvetnye/"]',
    '["/biometriya-glaza/", "/kabinet-diagnostiki-nk/"]',
  ];

  for (const mapping of expectedMappings) assert.ok(source.includes(mapping));
  assert.doesNotMatch(source, /\["\/linzy-spb\/?", "\/catalog_n\/kontaktnye_linzy_\/"\]/);
  assert.doesNotMatch(root, /"\/linzy-spb\/":"\/catalog_n\/kontaktnye_linzy_\/"/);
  assert.match(lenses, /if \(cityHydrated && city !== "spb"\) setCity\("spb"\)/);
  assert.match(source, /city === "nvk"/);
  assert.match(source, /NVK_ROUTE_FALLBACKS\.get\(href\)/);
  assert.match(store, /skipHydration: true/);
  assert.match(root, /useCityStore\.persist\.rehydrate\(\)/);
  assert.match(root, /REGIONAL_REDIRECT_BOOTSTRAP/);
  assert.match(root, /localStorage\.getItem\(\"o100-city-v2\"\)/);
  assert.match(root, /if\(target\)location\.replace/);
});

test("product prices are not retained across SSR requests and expire in the browser", async () => {
  const api = await read("../src/lib/api/bitrix.ts");

  assert.match(api, /const PRODUCT_CACHE_TTL_MS = 60_000/);
  assert.match(api, /if \(import\.meta\.env\.SSR\) return undefined/);
  assert.match(api, /cached\.expiresAt <= Date\.now\(\)/);
  assert.match(api, /expiresAt: Date\.now\(\) \+ PRODUCT_CACHE_TTL_MS/);
});

test("shared navigation suppresses SPb-only links and contacts for Novokuznetsk", async () => {
  const footer = await read("../src/components/layout/Footer.tsx");
  const header = await read("../src/components/layout/Header.tsx");
  const megaMenu = await read("../src/components/layout/HeaderMegaMenu.tsx");
  const defaults = JSON.parse(await read("../public/storefront-content-defaults.json"));

  for (const href of ["/linzy-spb/", "/biometriya-glaza/", "/optika-spb/"]) {
    assert.ok(footer.includes(href));
  }
  assert.match(footer, /city === "spb"\s*\|\|\s*!\[/);
  assert.match(footer, /content\.legal\[city\]/);
  assert.equal(defaults.legal.spb, "ул. Кирочная, 17, СПб");
  assert.equal(defaults.legal.nvk, "Новокузнецк");
  assert.match(header, /cityCode === "nvk" \? NK_SALONS\[0\] : PRIMARY_SALON/);
  assert.match(header, /if \(!mounted \|\| !cityHydrated\) return/);
  assert.match(header, /setTimeout\(\(\) => window\.location\.assign\(nextHref\), 0\)/);
  assert.match(header, /cityCode !== "nvk" \|\| item\.mega\?\.kind !== "glasses"/);
  assert.match(header, /cityCode !== "nvk" && \(/);
  assert.match(header, /href=\{regionalHref\("\/#promotions"\)\}/);
  // «Все Акции» ведёт к общему блоку, предложения отбираются по региону.
  const routing = await read("../src/lib/city-routing.ts");
  const homepageRoute = await read("../src/routes/index.tsx");
  assert.doesNotMatch(header, /NVK_PROMOS/);
  assert.match(header, /href=\{currentPromo\[1\]\}/);
  assert.doesNotMatch(routing, /"\/#promotions"/);
  const promoBlock = homepageRoute.slice(homepageRoute.indexOf("function MainV2PromoBlock"));
  assert.match(promoBlock, /city === "nvk" \? "specials_nvk" : "specials"/);
  assert.doesNotMatch(promoBlock.slice(0, promoBlock.indexOf("return (")), /return null/);
  assert.match(megaMenu, /city === "spb" \? contactGuide : novokuznetskSalons/);
  assert.match(megaMenu, /label: "Салоны в Новокузнецке", href: "\/contacts\/"/);
  assert.match(megaMenu, /Доставка и самовывоз/);
});

test("Novokuznetsk uses its verified contacts and disables unavailable actions", async () => {
  const contacts = await read("../src/data/contact.ts");
  const messenger = await read("../src/components/MessengerFAB.tsx");
  const checkout = await read("../src/routes/checkout.tsx");
  const homepage = await read("../src/routes/index.tsx");
  const installment = await read("../src/routes/tinkoff.tsx");
  const product = await read("../src/routes/catalog_s.$category.$slug.tsx");
  const defaults = JSON.parse(await read("../public/storefront-content-defaults.json"));

  assert.match(contacts, /label: "sale@optika100\.com"/);
  assert.match(contacts, /domain=optica_100/);
  assert.match(contacts, /f9LHodD0cOI9mxgb1lKx2s5xbbX2Psd4fGNop-GbIAElZQq-ARajInTU6GA/);
  assert.equal(defaults.contact_nvk.email, "sale@optika100.com");
  assert.equal(defaults.contact_nvk.telegram, "optica_100");
  assert.match(messenger, /useStorefrontContact\(city\)/);
  assert.match(messenger, /if \(city === "nvk"\) return/);
  assert.match(messenger, /city !== "nvk" && \(/);
  assert.match(checkout, /option\.code !== "t_installment" \|\| city !== "Новокузнецк"/);
  assert.match(homepage, /city !== "nvk" && \(/);
  assert.match(installment, /if \(city === "nvk"\) return <Navigate to="\/" replace \/>/);
  assert.match(product, /const showInstallment =\s*city === "spb" &&/);
});

test("region selector restores All Russia while retaining the SPb catalog contract", async () => {
  const store = await read("../src/lib/store/city.ts");
  const header = await read("../src/components/layout/Header.tsx");

  assert.match(store, /export type RegionCode = CityCode \| "all"/);
  assert.match(store, /all: "Вся Россия"/);
  assert.match(store, /region === "nvk" \? "nvk" : "spb"/);
  assert.match(header, /\{ code: "all", label: "Вся Россия" \}/);
  assert.doesNotMatch(header, /АКЦИИ В САЛОНАХ НОВОКУЗНЕЦКА/);
});

// Аудит № 51: на главной и в корзине с оправой стоит текст дизайнера об акции.
test("homepage and eyewear basket share the designer's repeat-order offer", async () => {
  const basket = await read("../src/routes/basket.tsx");
  const homepage = await read("../src/routes/index.tsx");
  const { specials_main: offer } = JSON.parse(await read("../public/storefront-content-defaults.json"));

  assert.match(homepage, /main\.title[\s\S]*?main\.text[\s\S]*?main\.note[\s\S]*?main\.extra/);
  assert.equal(offer.title, "Покупайте вместе и экономьте");
  assert.match(offer.text, /Дарим скидку 20% на следующие очки!/);
  assert.match(offer.note, /Подробности акции уточняйте у консультанта\./);
  assert.match(basket, /\{hasEyewear && \([\s\S]*?offer\.title[\s\S]*?offer\.text[\s\S]*?offer\.note/);
});

test("shared pages derive regional text and links from the selected city", async () => {
  const homepage = await read("../src/routes/index.tsx");
  const footer = await read("../src/components/layout/Footer.tsx");
  const repair = await read("../src/components/pages/RepairPage.tsx");
  const productInfo = await read("../src/components/ProductInfoSections.tsx");
  const product = await read("../src/routes/catalog_s.$category.$slug.tsx");
  const appointment = await read("../src/components/AppointmentModal.tsx");
  const checkout = await read("../src/routes/checkout.tsx");

  assert.match(footer, /Салоны в Новокузнецке/);
  assert.match(homepage, /catalogHref\("opravy", city\)/);
  assert.match(homepage, /href=\{serviceHref\(slug, city\)\}/);
  assert.match(homepage, /region === "spb" && \(\s*<section id="lens-selection"/);
  assert.match(homepage, /id=\{EYEWEAR_PROMO\.id\}[\s\S]*?main\.note[\s\S]*?href=\{main\.link\}/);
  assert.match(repair, /city === "nvk" \? NK_SALONS\[0\] : SPB_SALONS\[0\]/);
  assert.match(productInfo, /serviceHref\("diagnostika", city\)/);
  assert.match(product, /Город каталога: \{city === "nvk" \? "Новокузнецк" : "Санкт-Петербург"\}/);
  assert.match(product, /Способы и стоимость доставки или самовывоза уточняются при оформлении/);
  // аудит № 62: крупные чёрные строки; у товаров «только бронь» доставку не обещаем
  assert.match(product, /text-base font-medium text-black[\s\S]*?!reserveOnly && \([\s\S]*?Доставка во все города России[\s\S]*?Гарантия качества/);
  assert.match(appointment, /chosenSalon\s*\?\?\s*APPOINTMENT_SALONS\.find/);
  // По умолчанию форма предлагает все салоны; один город — только по явному onlyCity.
  assert.match(appointment, /const salonOptions = onlyCity \? [^\n]*? : APPOINTMENT_SALONS;/);
  assert.match(appointment, /salonOptions\.map\(\(salon\) => \(/);
  assert.match(appointment, /if \(!open \|\| \(step !== 1 && step !== 2\)\) \{/);
  assert.match(appointment, /slotsRefreshSequence/);
  assert.match(appointment, /window\.addEventListener\("focus", refreshVisibleSlots\)/);
  assert.match(
    appointment,
    /document\.addEventListener\("visibilitychange", refreshVisibleSlots\)/,
  );
  assert.match(appointment, /window\.setInterval\(refreshVisibleSlots, 60_000\)/);
  assert.match(
    appointment,
    /import \{ Calendar as DateCalendar \} from "@\/components\/ui\/calendar"/,
  );
  assert.match(appointment, /setAvailableDateKeyList\(availability\.availableDates\)/);
  assert.match(appointment, /compact: true/);
  assert.match(appointment, /date: requestedDateKey/);
  assert.match(
    appointment,
    /disabled=\{\(date\) =>\s*!availableDateKeys\.has\(formatAppointmentDateKey\(date\)\)/,
  );
  assert.match(appointment, /startMonth=\{firstAvailableDate\}/);
  assert.match(appointment, /endMonth=\{lastAvailableDate\}/);
  assert.match(appointment, /h-\[calc\(100dvh-32px\)\].*w-full min-w-0/);
  assert.match(appointment, /parseAppointmentLocalDate/);
  assert.match(appointment, /Доступные дни выделены\. Между месяцами можно переключаться/);
  assert.match(checkout, /regionalCity === "nvk" \? "Новокузнецк" : SPB_CITY/);
});

test("Novokuznetsk search filters SPb-only pages and regionalizes result links", async () => {
  const index = await read("../src/data/site-search.ts");
  const route = await read("../src/routes/search.tsx");

  assert.match(index, /region\?: "spb"/);
  assert.match(route, /city === "spb" \|\| page\.region !== "spb"/);
  assert.match(route, /regionalSiteHref\(page\.href, city\)/);
  assert.match(route, /product=\{p\}\s+city=\{city\}/);
  assert.match(route, /productHref=\{searchProductHref\(p, city\)\}/);
});

test("shared route metadata stays city-neutral", async () => {
  for (const path of [
    "../src/routes/index.tsx",
    "../src/routes/main-v2.tsx",
    "../src/routes/remont-ochkov.tsx",
    "../src/routes/uslugi.tsx",
  ]) {
    const source = await read(path);
    const headBlock = source.slice(source.indexOf("head:"), source.indexOf("component:"));
    assert.doesNotMatch(headBlock, /Санкт-Петербург|Петербург|СПб/);
  }
});

test("catalog banners regionalize their catalog and service links", async () => {
  const source = await read("../src/components/CatalogBanner.tsx");

  assert.match(source, /regionalSiteHref\(banner\.href, city\)/);
});

test("frame-lens menu links installation into an existing frame to services", async () => {
  const source = await read("../src/components/layout/HeaderMegaMenu.tsx");

  assert.match(source, /label: "Установка линз в свою оправу",\s+href: "\/#services"/);
});

test("frame-lens menu omits the production-time utility without a destination", async () => {
  const source = await read("../src/components/layout/HeaderMegaMenu.tsx");

  assert.doesNotMatch(source, /Срок изготовления от 1 часа/);
});

test("contact-lens menu hides subscription promo and links its guide to the lens landing", async () => {
  const source = await read("../src/components/layout/HeaderMegaMenu.tsx");

  assert.doesNotMatch(source, /Подписка на линзы −15%/);
  assert.match(source, /label: "Гид по подбору", href: "\/linzy-spb\/"/);
});

test("about page uses current company figures and footer exposes one about link", async () => {
  const about = await read("../src/routes/o-nas.tsx");
  const footer = await read("../src/components/layout/Footer.tsx");

  assert.doesNotMatch(about, /2005|50 000\+/);
  assert.match(about, /с 2006 года/);
  assert.match(about, /90 000\+/);
  assert.match(about, /5 салонов/);
  assert.match(about, /1 в СПБ и 4 в Новокузнецке/);
  assert.doesNotMatch(footer, /Почему мы\?|\/o-nas\/#pochemu-my/);
});

test("footer and homepage list catalogs of both cities in every region", async () => {
  const footer = await read("../src/components/layout/Footer.tsx");
  const homepage = await read("../src/routes/index.tsx");
  const nav = await read("../src/components/NovokuznetskCatalogNav.tsx");

  assert.match(footer, /<CityCatalogNav\b/);
  assert.match(homepage, /<CityCatalogNav\b/);
  assert.match(nav, /Каталог по городам/);
  assert.doesNotMatch(nav, />Каталог в Новокузнецке</);
  assert.match(nav, /\["spb", "nvk"\]/);
  // Блок не зависит от выбранного региона: робот получает ссылки обоих городов в готовом HTML.
  assert.doesNotMatch(nav, /useCityStore/);
});
