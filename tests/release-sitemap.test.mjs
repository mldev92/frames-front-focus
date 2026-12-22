import assert from "node:assert/strict";
import test from "node:test";
import { applySitemapUpdate, planSitemapUpdate, sitemapPaths } from "../scripts/release-sitemap.mjs";

const url = (path, rest = "") => `  <url><loc>https://optika100.com${path}</loc>${rest}</url>\n`;
const map = (...lines) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${lines.join("")}</urlset>\n`;
const xml = map(
  url("/"),
  url("/uslugi/", "<changefreq>monthly</changefreq><priority>0.6</priority>"),
  url("/catalog_s/a/one/", "<lastmod>2026-12-01</lastmod>"),
  url("/catalog_s/a/VX%20two/"),
  url("/catalog_s/a/gone/"),
);

test("дата ставится изменённым страницам, порядок и остальные поля сохраняются", () => {
  const next = applySitemapUpdate(xml, {
    date: "2026-12-23",
    updated: ["/uslugi/", "/catalog_s/a/one/", "/catalog_s/a/VX two/"],
    removed: ["/catalog_s/a/gone/"],
    added: ["/catalog_n/b/new/"],
  });
  assert.equal(next, map(
    url("/"),
    url("/uslugi/", "<lastmod>2026-12-23</lastmod><changefreq>monthly</changefreq><priority>0.6</priority>"),
    url("/catalog_s/a/one/", "<lastmod>2026-12-23</lastmod>"),
    url("/catalog_s/a/VX%20two/", "<lastmod>2026-12-23</lastmod>"),
    url("/catalog_n/b/new/", "<lastmod>2026-12-23</lastmod>"),
  ));
  assert.deepEqual(sitemapPaths(xml), ["/", "/uslugi/", "/catalog_s/a/one/", "/catalog_s/a/VX two/", "/catalog_s/a/gone/"]);
  const same = { date: "2026-12-23", updated: [], removed: [], added: [] };
  assert.equal(applySitemapUpdate(xml, same), xml);
});

test("неизвестный, повторный и противоречивый адрес останавливают сборку", () => {
  const update = (change) => () => applySitemapUpdate(xml, { date: "2026-12-23", updated: [], removed: [], added: [], ...change });
  assert.throws(update({ updated: ["/net/"] }), /Not in the published sitemap/);
  assert.throws(update({ added: ["/uslugi/"] }), /Already in/);
  assert.throws(update({ updated: ["/uslugi/"], removed: ["/uslugi/"] }), /both/);
  assert.throws(update({ date: "23.12.2026" }), /Invalid sitemap date/);
  assert.throws(() => applySitemapUpdate(xml.replace(url("/"), "<url><loc>https://optika100.com/</loc></url>"), { date: "2026-12-23", updated: [], removed: [], added: [] }), /unexpected entries/);
});

test("план: переехавшая и удалённая карточки уходят, проданная остаётся, товар фида добавляется", () => {
  const paths = ["/catalog_s/a/old/", "/catalog_s/b/old/", "/catalog_s/a/deleted/", "/catalog_s/a/sold/", "/catalog_s/a/one/"];
  const plan = planSitemapUpdate({
    paths,
    date: "2026-12-23",
    changed: ["/catalog_s/a/one/", "/catalog_s/a/old/", "/catalog_s/closed/"],
    pages: new Map([["/catalog_s/a/old/", 1], ["/catalog_s/a/deleted/", 2], ["/catalog_s/a/sold/", 3], ["/catalog_s/a/one/", 4]]),
    products: new Map([["/catalog_s/b/old/", 1], ["/catalog_s/a/one/", 4], ["/catalog_s/a/fresh/", 5], ["/catalog_s/a/hidden/", 6], ["/catalog_s/a/unpublished/", 7]]),
    known: new Set([1, 3, 4, 5, 6, 7]),
    routes: [...paths, "/catalog_s/a/fresh/", "/catalog_s/a/hidden/"],
    allows: (path) => !path.includes("hidden"),
  });
  assert.deepEqual(plan, {
    date: "2026-12-23",
    updated: ["/catalog_s/a/one/"],
    removed: ["/catalog_s/a/deleted/", "/catalog_s/a/old/"],
    added: ["/catalog_s/a/fresh/"],
  });
});

test("массовое исчезновение карточек не опустошает карту сайта", () => {
  const paths = Array.from({ length: 501 }, (_, i) => `/catalog_s/a/p${i}/`);
  const messages = [];
  const plan = planSitemapUpdate({
    paths, date: "2026-12-23", changed: [], pages: new Map(paths.map((path, i) => [path, i + 1])),
    products: new Map(), known: new Set(), routes: paths, allows: () => true, report: (m) => messages.push(m),
  });
  assert.deepEqual(plan.removed, []);
  assert.match(messages[0], /не убраны 501/);
});
