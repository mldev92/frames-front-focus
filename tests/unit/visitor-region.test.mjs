import assert from "node:assert/strict";
import test from "node:test";
import { isCrawler, needsVisitorRegion, visitorChoseRegion, visitorRegionAction } from "../../src/lib/visitor-region.ts";

const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36";
const nvkFrame = "/catalog_n/muzhskie/oprava_john_lennon_jls_wheels_matt_gun/";
const twin = "/catalog_s/opravy/muzhskie/oprava_john_lennon_jls_wheels_matt_gun/";

test("only a new human visitor is looked up", () => {
  const visit = { hasSavedRegion: false, userAgent: chrome, pathname: nvkFrame };
  assert.equal(needsVisitorRegion(visit), true);
  assert.equal(needsVisitorRegion({ ...visit, pathname: "/" }), true);
  assert.equal(needsVisitorRegion({ ...visit, hasSavedRegion: true }), false);
  assert.equal(needsVisitorRegion({ ...visit, pathname: twin }), false);
  assert.equal(needsVisitorRegion({ ...visit, userAgent: "Mozilla/5.0 (compatible; YandexBot/3.0)" }), false);
});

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
