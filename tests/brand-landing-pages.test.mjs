import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { brandPageProblems, brandRequest, captureBrandPages, frameBrandPaths, loadBrandPages, reviewBrandData } from "../scripts/brand-landing-pages.mjs";
import { brandPageReview, brandRoutingEdit } from "../scripts/storefront-release-mode.mjs";

const vogue = { path: "/catalog_n/opravy/vogue/", city: "nvk", brand: "VOGUE" };
const card = (slug, brand = "VOGUE") => ({ id: 1, slug, brand, price: 100, canonicalPath: `/catalog_n/opravy/zhenskie/${slug}/` });

test("запрос страницы бренда совпадает с загрузчиком каталога", async () => {
  assert.equal(brandRequest(vogue), "products.php?category=opravy&v2=1&facets=1&page=1&limit=24&city=nvk&brand=VOGUE");
  assert.equal(brandRequest({ city: "spb", brand: "LION`S HEART" }), "products.php?category=opravy&v2=1&facets=1&page=1&limit=24&brand=LION%60S+HEART");
  const source = readFileSync("src/lib/api/bitrix.ts", "utf8");
  const order = [...source.slice(source.indexOf("async function getCatalogPage(")).matchAll(/params\.set\("(\w+)"/g)].map(([, key]) => key).slice(0, 8);
  assert.deepEqual(order, ["v2", "facets", "page", "limit", "sort", "priceMin", "priceMax", "city"]);
});

test("в список попадают только модели этого бренда со своей страницей", () => {
  const published = new Set(["/catalog_n/opravy/zhenskie/a/"]);
  assert.deepEqual(reviewBrandData({ total: 2, products: [card("a"), card("b")] }, vogue, published).products.map(({ slug }) => slug), ["a"]);
  assert.throws(() => reviewBrandData({ total: 0, products: [] }, vogue, published), /пустой/);
  assert.throws(() => reviewBrandData({ total: 1, products: [card("a", "GUESS")] }, vogue, published), /другой бренд/);
  assert.throws(() => reviewBrandData({ total: 1, products: [card("b")] }, vogue, published), /нет страницы/);
});

test("сбой магазина: опубликованная страница сохраняет список, новую собрать нельзя", async () => {
  const failing = { parent: "a", backend: "b", published: new Set(), fetch: async () => new Response("", { status: 500 }), pause: async () => {} };
  const messages = [];
  const all = frameBrandPaths().map(({ path: route }) => route);
  assert.deepEqual((await captureBrandPages({ ...failing, routes: all, report: (m) => messages.push(m) })).pages, []);
  assert.equal(messages.length, all.length);
  await assert.rejects(captureBrandPages({ ...failing, routes: [] }), /не собрана: HTTP 500/);
});

test("записанные данные действуют сутки и только для своего выпуска", (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "o100-brand-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "brands.json");
  const write = (change = {}) => writeFileSync(file, JSON.stringify({ parent: "p", backend: "b", capturedAt: new Date().toISOString(), pages: [{ path: vogue.path, responses: { [brandRequest(vogue)]: {} } }], ...change }));
  write();
  assert.deepEqual([...loadBrandPages("b", "p", file).keys()], [vogue.path]);
  assert.throws(() => loadBrandPages("b", "other", file), /Invalid brand page data/);
  write({ capturedAt: new Date(Date.now() - 25 * 3600_000).toISOString() });
  assert.throws(() => loadBrandPages("b", "p", file), /Invalid brand page data/);
  write({ pages: [{ path: "/catalog_n/opravy/zhenskie/", responses: {} }] });
  assert.throws(() => loadBrandPages("b", "p", file), /Invalid brand page data/);
  assert.equal(loadBrandPages("b", "p", "").size, 0);
});

test("требования SEO проверяются по готовому HTML", () => {
  const ld = (value) => `<script type="application/ld+json">${JSON.stringify(value)}</script>`;
  const html = `<title>x</title><meta name="robots" content="index, follow"/><link rel="canonical" href="https://optika100.com${vogue.path}"/>`
    + ld({ "@type": "BreadcrumbList", itemListElement: [1, 2, 3] }) + ld({ "@type": "ItemList", itemListElement: [1] }) + "<h1>Оправы VOGUE</h1>";
  const matches = [{ id: "__root__/" }, { id: "/catalog_n/$category/catalog_n/opravy" }, { id: "/catalog_n/$category/$slug/catalog_n/opravy/vogue", data: { kind: "catalog", sectionPath: "opravy/vogue", result: { state: "ok" } } }];
  assert.deepEqual(brandPageProblems(html, matches, vogue.path), []);
  assert.deepEqual(brandPageProblems(html.replace("index, follow", "noindex, follow"), matches, vogue.path), ["robots"]);
  assert.deepEqual(brandPageProblems(html.replace("ItemList", "Thing"), matches, vogue.path), ["ItemList"]);
  assert.deepEqual(brandPageProblems(html.replace("/vogue/", "/guess/"), matches, vogue.path), ["canonical"]);
  assert.deepEqual(brandPageProblems(html, [matches[0], matches[1], { ...matches[2], data: { ...matches[2].data, result: { state: "error" } } }], vogue.path), ["маршрут"]);
});

test("строка отборов: шаблон, проверка выпуска и сервер меняют её одинаково", (t) => {
  const dir = mkdtempSync(path.join(tmpdir(), "o100-brand-routing-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const live = `Options -Indexes\r\n${brandRoutingEdit.before}\r\n# END\r\n`;
  const [baseline, output, manifest] = ["live", "next", "manifest.json"].map((name) => path.join(dir, name));
  writeFileSync(baseline, live);
  writeFileSync(manifest, JSON.stringify({ codeOnly: { brandRouting: true }, files: {}, retiredPaths: [] }));
  const hash = execFileSync("php", ["-r", 'echo hash_file("sha256", $argv[1]);', baseline], { encoding: "utf8" });
  const run = () => spawnSync("php", ["deploy/merge-routing.php", baseline, "deploy", hash, output, manifest], { encoding: "utf8" });
  assert.equal(run().status, 0);
  assert.equal(readFileSync(output, "utf8"), live.replace(brandRoutingEdit.before, brandRoutingEdit.after));
  writeFileSync(manifest, JSON.stringify({ codeOnly: { brandRouting: true, routingRedirects: ["x"] }, files: {}, retiredPaths: [] }));
  assert.notEqual(run().status, 0);

  const rule = new RegExp(brandRoutingEdit.after.match(/^RewriteRule (\S+) /)[1]);
  const previous = new RegExp(brandRoutingEdit.before.match(/^RewriteRule (\S+) /)[1]);
  for (const { path: route } of frameBrandPaths()) assert.ok(rule.test(route.slice(1)), route);
  for (const route of ["catalog_s/opravy/", "catalog_s/opravy/zhenskie/", "catalog_s/opravy/detskie_1/", "catalog_s/opravy/hugo/", "catalog_n/kontaktnye_linzy/tsvetnye/"])
    assert.ok(previous.test(route) && rule.test(route), route);
  for (const route of ["catalog_s/opravy/zhenskie/oprava_x_1/", "catalog_s/opravy/oprava_guess_1/", "catalog_n/opravy/zhenskie/", "catalog_s/opravy/net/", "catalog_s/linzy_dlya_ochkov/progressivnye/"])
    assert.ok(!rule.test(route), route);
});

test("закрепление: просмотрены текущие версии файлов", () => {
  for (const [file, [before, after]] of brandPageReview) {
    assert.match(before, /^[a-f0-9]{40}$/);
    assert.equal(spawnSync("git", ["hash-object", file], { encoding: "utf8" }).stdout.trim(), after, "обновите хеш " + file);
  }
});
