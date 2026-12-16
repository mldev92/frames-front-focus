import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { spawnSync } from "node:child_process";
import {
  isLensLinePath,
  lensLineLoaderData,
  lensLinePaths,
  lensLineRouteId,
  matchesLensLineRoute,
  validateLensLineCatalog,
} from "../scripts/lens-line-published-catalog.mjs";
import { appendStandaloneSitemap } from "../scripts/standalone-pages.mjs";

const parentSha = "a".repeat(40);
const backendSha = "b".repeat(40);
const card = (id, title) => ({
  id,
  title,
  supplier: "essilor",
  order: 1,
  fromPriceRub: 1700,
  fromPriceBeforeDiscountRub: 2000,
  fromDiscountPercent: 15,
  indexes: [1.6],
  treatments: ["Прозрачные"],
  variantLabels: ["Прозрачные"],
  designs: ["single"],
  availability: "warehouse",
  offerCount: 2,
  filterData: {},
});
const cards = [card("aslineis", "AS Lineis"), card("orma", "Orma")];
const data = (overrides = {}) => ({
  parent: parentSha,
  backend: backendSha,
  capturedAt: new Date(Date.now() - 3600_000).toISOString(),
  cards,
  ...overrides,
});

test("файл линеек принимается только для своего выпуска, свежим и без совпадающих адресов", () => {
  assert.equal(validateLensLineCatalog(data(), backendSha, parentSha), cards);
  assert.throws(() => validateLensLineCatalog(data(), backendSha, "c".repeat(40)), /Invalid reviewed/);
  assert.throws(() => validateLensLineCatalog(data(), "c".repeat(40), parentSha), /Invalid reviewed/);
  const stale = new Date(Date.now() - 25 * 3600_000).toISOString();
  assert.throws(() => validateLensLineCatalog(data({ capturedAt: stale }), backendSha, parentSha), /Invalid reviewed/);
  const future = new Date(Date.now() + 3600_000).toISOString();
  assert.throws(() => validateLensLineCatalog(data({ capturedAt: future }), backendSha, parentSha), /Invalid reviewed/);
  assert.throws(() => validateLensLineCatalog(data({ cards: [] }), backendSha, parentSha), /Invalid reviewed/);
  const twin = [...cards, card("orma2", "ORMA")];
  assert.throws(() => validateLensLineCatalog(data({ cards: twin }), backendSha, parentSha), /Invalid reviewed/);
  const duplicateId = [...cards, card("orma", "Orma BCT")];
  assert.throws(() => validateLensLineCatalog(data({ cards: duplicateId }), backendSha, parentSha), /Invalid reviewed/);
  const broken = [{ ...cards[0], availability: "maybe" }];
  assert.throws(() => validateLensLineCatalog(data({ cards: broken }), backendSha, parentSha), /Invalid reviewed/);
});

test("адреса и данные загрузчика новых страниц", () => {
  assert.deepEqual(lensLinePaths(cards), [
    "/catalog_s/linzy_dlya_ochkov/lineyka/as-lineis/",
    "/catalog_s/linzy_dlya_ochkov/lineyka/orma/",
  ]);
  assert.deepEqual(lensLinePaths(null), []);
  assert.equal(isLensLinePath("/catalog_s/linzy_dlya_ochkov/lineyka/as-lineis/"), true);
  assert.equal(isLensLinePath("/catalog_s/linzy_dlya_ochkov/progressivnye/"), false);
  assert.equal(isLensLinePath("/catalog_s/linzy_dlya_ochkov/lineyka/as_lineis/"), false);
  assert.equal(isLensLinePath("/catalog_n/linzy_dlya_ochkov/lineyka/as-lineis/"), false);
  const route = "/catalog_s/linzy_dlya_ochkov/lineyka/as-lineis/";
  assert.deepEqual(lensLineLoaderData(route, cards), { line: cards[0], city: "spb" });
  assert.throws(() => lensLineLoaderData("/catalog_s/linzy_dlya_ochkov/lineyka/net/", cards), /No reviewed lens line/);

  const rendered = [
    { id: "__root__/", data: undefined },
    { id: lensLineRouteId + route.slice(0, -1), data: { line: cards[0], city: "spb" } },
  ];
  assert.equal(matchesLensLineRoute(rendered, route, cards), true);
  assert.equal(matchesLensLineRoute([rendered[0], { ...rendered[1], data: { line: cards[1], city: "spb" } }], route, cards), false);
  assert.equal(matchesLensLineRoute([rendered[0], { ...rendered[1], data: { line: cards[0], city: "nvk" } }], route, cards), false);
  assert.equal(matchesLensLineRoute([{ id: "__root__/", data: {} }, rendered[1]], route, cards), false);
  assert.equal(matchesLensLineRoute([rendered[0], { id: "/catalog_s/$" + route, data: rendered[1].data }], route, cards), false);
});

test("проверка PHP принимает ровно новые страницы линеек", (t) => {
  const fixture = mkdtempSync(join(tmpdir(), "o100-lens-line-verify-"));
  t.after(() => {
    assert.ok(resolve(fixture).startsWith(resolve(tmpdir()) + sep + "o100-lens-line-verify-"));
    rmSync(fixture, { recursive: true, force: true });
  });
  const root = join(fixture, "public_html");
  const published = join(root, "o100_frontend_current");
  const stage = join(fixture, "candidate");
  const write = (file, value) => {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, value);
  };
  const digest = (value) => createHash("sha256").update(value).digest("hex");
  const robots = "User-agent: *\nDisallow: */?*\n";
  const sitemap = "<urlset>\n  <url><loc>https://optika100.com/catalog_s/linzy_dlya_ochkov/</loc></url>\n</urlset>\n";
  const listing = "<main><h1>Линзы для очков</h1></main>";
  const parent = {
    frontendSha: parentSha,
    backendSha,
    backendFiles: { "api/store/lens_lines.php": "c".repeat(64) },
    catalogFingerprint: "d".repeat(64),
    inventorySha256: "e".repeat(64),
    inventoryGeneratedAt: "2026-12-16",
    settings: {},
    retiredPaths: [],
    queryAcceptancePaths: [],
    routeCount: 1,
    acceptancePaths: ["/catalog_s/linzy_dlya_ochkov/"],
    files: {
      "robots.txt": digest(robots),
      "sitemap.xml": digest(sitemap),
      "catalog_s/linzy_dlya_ochkov/index.html": digest(listing),
    },
  };
  const manifest = JSON.stringify(parent);
  write(join(fixture, ".o100-backend-release.json"), JSON.stringify({ sha: backendSha, files: parent.backendFiles }));
  write(join(published, ".release-sha"), parentSha);
  write(join(published, "release-manifest.json"), manifest);
  write(join(published, "robots.txt"), robots);
  write(join(published, "sitemap.xml"), sitemap);
  write(join(published, "catalog_s/linzy_dlya_ochkov/index.html"), listing);
  const verify = (candidate) => {
    write(join(stage, "release-manifest.json"), JSON.stringify(candidate));
    return spawnSync("php", ["-d", "display_errors=stderr", "deploy/verify-code-only.php", stage, root], { encoding: "utf8" });
  };
  const pages = lensLinePaths(cards);
  const candidate = (overrides = {}, codeOnly = {}) => {
    const paths = codeOnly.lensLinePaths ?? pages;
    const sitemapPaths = codeOnly.lensLineSitemapPaths ?? paths;
    return {
      ...parent,
      routeCount: parent.routeCount + paths.length,
      acceptancePaths: [...parent.acceptancePaths, ...paths],
      codeOnly: {
        parentSha,
        parentManifestSha256: digest(manifest),
        lensLinePaths: pages,
        lensLineSitemapPaths: sitemapPaths,
        lensLineCatalogSha256: "f".repeat(64),
        ...codeOnly,
      },
      files: {
        ...parent.files,
        ...Object.fromEntries(paths.map((path) => [path.slice(1) + "index.html", "0".repeat(64)])),
        "sitemap.xml": digest(appendStandaloneSitemap(sitemap, [], sitemapPaths)),
      },
      ...overrides,
    };
  };

  const accepted = verify(candidate());
  assert.equal(accepted.status, 0, accepted.stderr);

  // Страница, закрытая robots.txt, публикуется без записи в sitemap.
  const robotsBlocked = verify(candidate({}, { lensLineSitemapPaths: [pages[1]] }));
  assert.equal(robotsBlocked.status, 0, robotsBlocked.stderr);
  const foreignSitemap = verify(candidate({}, { lensLineSitemapPaths: [pages[0], "/unrelated/"] }));
  assert.notEqual(foreignSitemap.status, 0);
  assert.match(foreignSitemap.stderr, /Invalid lens line sitemap list/);
  const reordered = verify(candidate({}, { lensLineSitemapPaths: [pages[1], pages[0]] }));
  assert.notEqual(reordered.status, 0);
  assert.match(reordered.stderr, /Invalid lens line sitemap list/);

  const outside = "/catalog_s/linzy_dlya_ochkov/progressivnye/new/";
  const wrongPath = verify(candidate({}, { lensLinePaths: [...pages, outside] }));
  assert.notEqual(wrongPath.status, 0);
  assert.match(wrongPath.stderr, /Invalid lens line page path/);

  const noCatalog = verify(candidate({}, { lensLineCatalogSha256: undefined }));
  assert.notEqual(noCatalog.status, 0);
  assert.match(noCatalog.stderr, /lack the published lens catalog/);

  const extraSitemap = candidate();
  extraSitemap.files["sitemap.xml"] = digest(appendStandaloneSitemap(sitemap, [], [...pages, "/unrelated/"]));
  const rejectedSitemap = verify(extraSitemap);
  assert.notEqual(rejectedSitemap.status, 0);
  assert.match(rejectedSitemap.stderr, /Unexpected published sitemap change/);

  const unlisted = candidate({}, { lensLinePaths: [pages[0]] });
  unlisted.files[pages[1].slice(1) + "index.html"] = "0".repeat(64);
  const rejectedRoutes = verify(unlisted);
  assert.notEqual(rejectedRoutes.status, 0);
  assert.match(rejectedRoutes.stderr, /Changed published routes outside the reviewed update/);
});
