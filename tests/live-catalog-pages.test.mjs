import assert from "node:assert/strict";
import test from "node:test";
import {
  canPublish,
  captureLivePages,
  feedProducts,
  linkClosure,
  missingProducts,
  readLiveCatalog,
  stateProducts,
} from "../scripts/live-catalog-pages.mjs";

const now = Date.now();
const iso = (shift = 0) => new Date(now + shift).toISOString();
const offers = (prefix, from, count = 500) =>
  Array.from({ length: count }, (_, i) => `<offer id="${from + i}" available="true"><url>https://optika100.com${prefix}opravy/zhenskie/o_${from + i}/</url></offer>`).join("\n");
const feed = (body, date = iso()) => `<?xml version="1.0"?>\n<yml_catalog date="${date}"><shop><offers>${body}</offers></shop></yml_catalog>\n`;
const site = {
  routes: ["/catalog_s/opravy/", "/catalog_s/opravy/zhenskie/", "/catalog_n/opravy/zhenskie/", "/catalog_s/opravy/zhenskie/old/"],
  retired: ["/catalog_s/opravy/zhenskie/retired/"],
  redirects: new Set(["/catalog_s/opravy/zhenskie/moved/"]),
};

test("фид: адреса и id; оборванный, старый, короткий и чужой не принимаются", () => {
  const products = feedProducts(feed(offers("/catalog_s/", 1000)), "spb", now);
  assert.equal(products.size, 500);
  assert.equal(products.get("/catalog_s/opravy/zhenskie/o_1000/"), 1000);
  assert.throws(() => feedProducts(feed(offers("/catalog_s/", 1000)).slice(0, -20), "spb", now), /оборван/);
  assert.throws(() => feedProducts(feed(offers("/catalog_s/", 1000), iso(-7 * 3600_000)), "spb", now), /устарел/);
  assert.throws(() => feedProducts(feed(offers("/catalog_s/", 1000, 499)), "spb", now), /только 499/);
  assert.throws(() => feedProducts(feed(offers("/catalog_s/", 1000)), "nvk", now), /чужой адрес/);
});

test("товары без страницы: из фида по адресу, без фото — по id из файла наличия", () => {
  const products = new Map([["/catalog_s/opravy/zhenskie/old/", 1], ["/catalog_s/opravy/zhenskie/new/", 2]]);
  const state = stateProducts({
    version: 1,
    generatedAt: iso(),
    products: [
      [1, "old", 100, null, null, true],
      [2, "new", 100, null, null, true],
      [3, "no_photo", 100, null, null, true],
      [4, "sold", null, null, null, false],
      [5, "no_price", null, null, null, true],
      ...Array.from({ length: 5000 }, (_, i) => [100 + i, "x" + i, null, null, null, false]),
    ],
  }, now);
  const pages = new Map([["/catalog_s/opravy/zhenskie/old/", 1]]);
  assert.deepEqual(missingProducts({ products, state }, { pages, routes: site.routes }), [
    { id: 2, slug: "new", path: "/catalog_s/opravy/zhenskie/new/" },
    { id: 3, slug: "no_photo", path: null },
  ]);
  assert.throws(() => stateProducts({ version: 1, generatedAt: iso(), products: [] }, now), /только 0/);
});

test("страница добавляется только в опубликованный раздел и на свободный адрес", () => {
  assert.equal(canPublish("/catalog_s/opravy/zhenskie/new/", site), true);
  for (const path of ["/catalog_s/opravy/zhenskie/old/", "/catalog_s/opravy/zhenskie/retired/", "/catalog_s/opravy/zhenskie/moved/", "/catalog_s/opravy/muzhskie/new/", "/blog/new/"])
    assert.equal(canPublish(path, site), false, path);
});

const parent = "a".repeat(40);
const backend = "b".repeat(40);
const product = (id, slug, path, extra = {}) => ({ id, slug, name: "Оправа " + slug, price: 100, canonicalPath: path, images: ["/1.jpg", "/2.jpg"], ...extra });

function api(cards) {
  const calls = [];
  const fetch = async (address) => {
    const url = new URL(address);
    calls.push(url.pathname + url.search);
    if (url.pathname.endsWith("/products.php"))
      return Response.json({ products: [{ id: 1, slug: "old", images: ["/a.jpg", "/b.jpg"] }], total: 1 });
    const card = cards[url.searchParams.get("city") + ":" + url.searchParams.get("slug")];
    return card ? Response.json(card) : new Response("{}", { status: 404 });
  };
  return { fetch, calls };
}

test("запись карточек: адрес без фото находится по городу, чужая карточка пропускается, лимит действует", async () => {
  const pathN = "/catalog_n/opravy/zhenskie/no_photo/";
  const { fetch, calls } = api({
    "spb:new": product(2, "new", "/catalog_s/opravy/zhenskie/new/"),
    "spb:no_photo": product(77, "no_photo", "/catalog_s/opravy/zhenskie/no_photo/"),
    "nvk:no_photo": product(3, "no_photo", pathN, { images: [] }),
    "spb:wrong": product(999, "wrong", "/catalog_s/opravy/zhenskie/wrong/"),
  });
  const pauses = [];
  const messages = [];
  const missing = [
    { id: 2, slug: "new", path: "/catalog_s/opravy/zhenskie/new/" },
    { id: 3, slug: "no_photo", path: null },
    { id: 4, slug: "wrong", path: "/catalog_s/opravy/zhenskie/wrong/" },
    { id: 5, slug: "later", path: "/catalog_s/opravy/zhenskie/later/" },
  ];
  const data = await captureLivePages(missing, { parent, backend, site, fetch, pause: async (ms) => pauses.push(ms), limit: 3, report: (m) => messages.push(m) });
  assert.deepEqual(data.pages.map(({ path, productId }) => [path, productId]), [["/catalog_s/opravy/zhenskie/new/", 2], [pathN, 3]]);
  assert.equal(calls.some((call) => call.includes("later")), false);
  // Между запросами — секунда; одинаковый список «Похожих» запрашивается один раз на город.
  assert.equal(pauses.length, calls.length - 1);
  assert.ok(pauses.every((ms) => ms > 500 && ms <= 1000));
  assert.equal(calls.filter((call) => call.includes("products.php") && call.includes("city=spb")).length, 1);
  assert.match(messages.join("\n"), /пропущена: 4 wrong/);
  assert.match(messages.join("\n"), /Новых карточек 4, в этот выпуск входят 3/);
});

test("сбой магазина виден целиком, а не как пустой каталог", async () => {
  await assert.rejects(readLiveCatalog({ fetch: async () => new Response("", { status: 503 }) }), /HTTP 503/);
});

test("карточка со ссылкой на пропущенную тоже ждёт следующего выпуска", () => {
  const allowed = new Set(["/s/"]);
  const links = [["/a/", ["/s/", "/b/"]], ["/b/", ["/c/"]], ["/d/", ["/s/", "/e/"]], ["/e/", ["/d/"]]];
  assert.deepEqual(linkClosure(links, allowed), ["/d/", "/e/"]);
});
