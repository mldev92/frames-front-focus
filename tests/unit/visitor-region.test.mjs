import assert from "node:assert/strict";
import test from "node:test";
import {
  isCrawler, pendingRegionPrompt, regionPromptQuestion, regionPromptStart, regionToAsk,
  visitorChoseRegion, visitorRegionAction,
} from "../../src/lib/visitor-region.ts";

const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36";
const nvkFrame = "/catalog_n/muzhskie/oprava_john_lennon_jls_wheels_matt_gun/";
const twin = "/catalog_s/opravy/muzhskie/oprava_john_lennon_jls_wheels_matt_gun/";

test("search crawlers stay on Novokuznetsk pages, Yandex browser and app users do not count as crawlers", () => {
  for (const agent of ["Mozilla/5.0 (compatible; Googlebot/2.1)", "Mozilla/5.0 (compatible; YandexRenderResourcesBot/1.0)",
    "Mozilla/5.0 (compatible; YandexMetrika/2.0)", "Mozilla/5.0 (compatible; Google-InspectionTool/1.0)",
    "Mozilla/5.0 (compatible; bingbot/2.0)"]) assert.equal(isCrawler(agent), true, agent);
  for (const agent of [chrome, chrome + " YaBrowser/25.10", "Mozilla/5.0 (Linux; Android 15) YandexSearch/25.1",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) Safari/604.1"]) assert.equal(isCrawler(agent), false, agent);
});

test("order 6830: a Moscow visitor on a Novokuznetsk frame gets the same frame for all of Russia", () => {
  assert.deepEqual(visitorRegionAction(nvkFrame, { region: "all", href: twin }),
    { region: "all", leaveNvkCatalog: true, href: twin });
  assert.deepEqual(visitorRegionAction(nvkFrame, { region: "spb", href: null }),
    { region: "spb", leaveNvkCatalog: true, href: null });
});

test("a Novokuznetsk visitor stays, and an unsure answer changes nothing", () => {
  assert.equal(visitorRegionAction(nvkFrame, { region: "nvk", href: null }), null);
  assert.equal(visitorRegionAction(nvkFrame, { region: null, href: null }), null);
  assert.equal(visitorRegionAction("/", { region: null, href: null }), null);
  assert.equal(visitorRegionAction("/", { region: "mars", href: null }), null);
});

test("other pages only get their region; the link never leaves the site", () => {
  assert.deepEqual(visitorRegionAction("/", { region: "nvk", href: null }), { region: "nvk", leaveNvkCatalog: false, href: null });
  assert.deepEqual(visitorRegionAction("/contacts/", { region: "all", href: null }), { region: "all", leaveNvkCatalog: false, href: null });
  assert.equal(visitorRegionAction(nvkFrame, { region: "all", href: "https://evil.test/" }).href, null);
});

test("город, который записала сама страница Новокузнецка, не считается выбором посетителя", () => {
  const nvkPage = "/catalog_n/opravy/muzhskie/oprava/";
  assert.equal(visitorChoseRegion(nvkPage, "all", "nvk"), false);
  assert.equal(visitorChoseRegion(nvkPage, "nvk", "nvk"), false);
  assert.equal(visitorChoseRegion(nvkPage, "all", "all"), false);
  assert.equal(visitorChoseRegion(nvkPage, "all", "spb"), true);
  assert.equal(visitorChoseRegion("/", "all", "nvk"), true);
  assert.equal(visitorChoseRegion("/", "all", "all"), false);
});

test("плашка: прямая ссылка на каталог СПб только спрашивает, регион сама не меняет", () => {
  assert.equal(visitorRegionAction(twin, { region: "nvk", href: null }), null);
  assert.equal(visitorRegionAction(twin, { region: "spb", href: null }), null);
  assert.equal(visitorRegionAction("/catalog_s/linzy_dlya_ochkov/", { region: "all", href: null }), null);
});

test("плашка: вопрос по найденному городу, иначе «Вся Россия»", () => {
  assert.equal(regionPromptQuestion("nvk"), "Ваш город — Новокузнецк?");
  assert.equal(regionPromptQuestion("spb"), "Ваш город — Санкт-Петербург?");
  assert.equal(regionPromptQuestion("all"), "Ваш регион — Вся Россия?");
  assert.equal(regionToAsk("nvk", "all"), "nvk");
  assert.equal(regionToAsk("spb", "all"), "spb");
  assert.equal(regionToAsk(null, "all"), "all");
  assert.equal(regionToAsk(undefined, "all"), "all");
  assert.equal(regionToAsk("mars", "all"), "all");
  assert.equal(regionToAsk(null, "nvk"), "nvk");
});

test("плашка: только новому посетителю, один раз, до ответа — и после перезагрузки", () => {
  const fresh = { hasSavedRegion: false, userAgent: chrome };
  assert.equal(regionPromptStart(fresh, null), "lookup");
  assert.equal(regionPromptStart({ ...fresh, hasSavedRegion: true }, null), null);
  assert.equal(regionPromptStart({ ...fresh, hasSavedRegion: true }, pendingRegionPrompt("nvk")), "nvk");
  assert.equal(regionPromptStart({ ...fresh, hasSavedRegion: true }, pendingRegionPrompt("all")), "all");
  assert.equal(regionPromptStart({ ...fresh, hasSavedRegion: true }, "done"), null);
  assert.equal(regionPromptStart(fresh, "done"), null);
  assert.equal(regionPromptStart(fresh, "pending:mars"), "lookup");
  assert.equal(regionPromptStart({ ...fresh, userAgent: "Mozilla/5.0 (compatible; YandexBot/3.0)" }, null), null);
  assert.equal(regionPromptStart({ hasSavedRegion: true, userAgent: "Googlebot/2.1" }, pendingRegionPrompt("nvk")), null);
});
