import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import {
  galleryRequests,
  isNewProductPath,
  isNewProductRoute,
  matchesNewProductRoute,
  newProductCity,
  newProductHtmlProblems,
  newProductPaths,
  newProductReplay,
  newProductRouteId,
  productRequests,
  validateNewProductCatalog,
} from "../scripts/new-product-published-catalog.mjs";
import { appendStandaloneSitemap } from "../scripts/standalone-pages.mjs";
import { applySitemapUpdate } from "../scripts/release-sitemap.mjs";
import { newProductParent, newProductSource } from "../scripts/storefront-release-mode.mjs";

const parentSha = "a".repeat(40);
const backendSha = "b".repeat(40);
const section = "/catalog_s/linzy_dlya_ochkov/detskie/";
const myocare = section + "zeiss_myocare_1_59_dv_kids_uv_do10let/";
const myocareS = section + "zeiss_myocare_s_1_59_duravision_kids_uv_ot_10_let/";
const productKey = (path) => productRequests(path).product;
const relatedKey = "products.php?category=detskie&limit=8&city=spb";
const related = [
  { id: 56365, slug: "as_stellest_crizal_prevencia", images: ["/upload/a.jpg", "/upload/b.jpg"], price: 8760 },
  { id: 777, slug: "one_photo", images: ["/upload/c.jpg", " "], price: 5000 },
];
const galleryKey = "galleries.php?slugs=one_photo&city=spb";
const page = (path, id, name) => ({
  path,
  productId: id,
  responses: {
    [productKey(path)]: {
      id,
      slug: path.split("/").at(-2),
      name,
      brand: "ZEISS",
      price: 8400,
      oldPrice: 9850,
      canonicalPath: path,
      images: ["/upload/m.jpg"],
    },
    [relatedKey]: { products: related, total: 2 },
    [galleryKey]: { galleries: { one_photo: ["/upload/c.jpg", "/upload/d.jpg"] } },
  },
});
const pages = [page(myocare, 91001, "MyoCare 1,59 DuraVision Kids UV (до 10 лет)"), page(myocareS, 91002, "MyoCare S 1,59 DuraVision Kids UV (от 10 лет)")];
const data = (overrides = {}) => ({
  parent: parentSha,
  backend: backendSha,
  capturedAt: new Date(Date.now() - 3600_000).toISOString(),
  pages,
  ...overrides,
});

test("запросы карточки совпадают с загрузчиком /catalog_s/$", () => {
  assert.deepEqual(productRequests(myocare), {
    slug: "zeiss_myocare_1_59_dv_kids_uv_do10let",
    section: "detskie",
    city: "spb",
    sectionPath: "linzy_dlya_ochkov/detskie",
    product: "product.php?slug=zeiss_myocare_1_59_dv_kids_uv_do10let&city=spb&section=detskie",
    related: relatedKey,
  });
  assert.deepEqual(galleryRequests(related), [galleryKey]);
  assert.deepEqual(galleryRequests(related.slice(0, 1)), []);
  assert.equal(isNewProductPath(myocare), true);
  assert.equal(isNewProductPath("/catalog_n/linzy_dlya_ochkov/detskie/x/"), true);
  assert.equal(isNewProductPath("/catalog_x/linzy_dlya_ochkov/detskie/x/"), false);
  assert.equal(isNewProductPath("/catalog_s/linzy_dlya_ochkov/"), false);
  assert.equal(isNewProductPath("/catalog_s/linzy_dlya_ochkov/lineyka/orma/"), false);
  assert.equal(isNewProductPath("/catalog_s/linzy_dlya_ochkov/detskie/MyoCare/"), false);
});

test("карточка Новокузнецка: запросы города nvk и маршрут /catalog_n/$", () => {
  const frame = "/catalog_n/opravy/zhenskie/oprava_bulget_6432m_t01/";
  assert.equal(newProductCity(frame), "nvk");
  assert.equal(newProductCity(myocare), "spb");
  assert.deepEqual(productRequests(frame), {
    slug: "oprava_bulget_6432m_t01",
    section: "zhenskie",
    city: "nvk",
    sectionPath: "opravy/zhenskie",
    product: "product.php?slug=oprava_bulget_6432m_t01&city=nvk&section=zhenskie",
    related: "products.php?category=zhenskie&limit=8&city=nvk",
  });
  assert.deepEqual(galleryRequests(related, "nvk"), ["galleries.php?slugs=one_photo&city=nvk"]);
  // Загрузчик другого города не подменяется записанными ответами.
  assert.equal(isNewProductRoute("/catalog_n/$", frame), true);
  assert.equal(isNewProductRoute("/catalog_s/$", frame), false);
  assert.equal(isNewProductRoute("/catalog_s/$", myocare), true);
  assert.equal(isNewProductRoute("/catalog_n/$", myocare), false);

  const item = { id: 64620, slug: "oprava_bulget_6432m_t01", name: "Оправа: BULGET 6432M-T01", brand: "BULGET", price: 6840, canonicalPath: frame, images: ["/upload/f.jpg"] };
  const nvkPage = {
    path: frame,
    productId: 64620,
    responses: {
      [productRequests(frame).product]: item,
      [productRequests(frame).related]: { products: related, total: 2 },
      "galleries.php?slugs=one_photo&city=nvk": { galleries: { one_photo: ["/upload/c.jpg"] } },
    },
  };
  const catalog = validateNewProductCatalog(data({ pages: [...pages, nvkPage] }), backendSha, parentSha);
  assert.deepEqual(newProductPaths(catalog), [frame, myocare, myocareS]);
  // Ответы другого города к странице не подходят.
  const wrongCity = { ...nvkPage, responses: { ...nvkPage.responses } };
  wrongCity.responses["galleries.php?slugs=one_photo&city=spb"] = wrongCity.responses["galleries.php?slugs=one_photo&city=nvk"];
  delete wrongCity.responses["galleries.php?slugs=one_photo&city=nvk"];
  assert.throws(() => validateNewProductCatalog(data({ pages: [wrongCity] }), backendSha, parentSha), /Invalid reviewed new product data/);

  const leaf = { kind: "product", sectionPath: "opravy/zhenskie", data: { product: item, related: [] } };
  const matches = (routeId) => [{ id: "__root__/" }, { id: routeId + "/opravy/zhenskie/oprava_bulget_6432m_t01", data: leaf }];
  assert.equal(matchesNewProductRoute(matches("/catalog_n/$"), frame, nvkPage), true);
  assert.equal(matchesNewProductRoute(matches("/catalog_s/$"), frame, nvkPage), false);
});

test("товар прямо в категории открывает маршрут $category/$slug", () => {
  const route = "/catalog_s/futlyary/ei_264_siniy/";
  assert.equal(isNewProductRoute("/catalog_s/$category", route), true);
  assert.equal(isNewProductRoute("/catalog_s/$category/$slug", route), true);
  assert.equal(isNewProductRoute("/catalog_s/$", route), false);
  assert.equal(isNewProductRoute("/catalog_n/$category/$slug", route), false);
  assert.equal(isNewProductRoute("/catalog_s/$category/$slug", myocare), false);
  const page = { path: route, productId: 7 };
  const leaf = { kind: "product", sectionPath: "futlyary", data: { product: { id: 7, canonicalPath: route }, related: [] } };
  const matches = [{ id: "__root__/" }, { id: "/catalog_s/$category/catalog_s/futlyary", data: { category: "futlyary" } }, { id: "/catalog_s/$category/$slug/catalog_s/futlyary/ei_264_siniy", data: leaf }];
  assert.equal(matchesNewProductRoute(matches, route, page), true);
  assert.equal(matchesNewProductRoute([matches[0], matches[2]], route, page), false);
  assert.equal(matchesNewProductRoute([matches[0], { id: "/catalog_n/$category/x" }, matches[2]], route, page), false);
});

test("файл карточек принимается только для своего выпуска, свежим и полным", () => {
  assert.deepEqual(newProductPaths(validateNewProductCatalog(data(), backendSha, parentSha)), [myocare, myocareS]);
  assert.deepEqual(newProductPaths(null), []);
  const invalid = (value, backend = backendSha, parent = parentSha) =>
    assert.throws(() => validateNewProductCatalog(value, backend, parent), /Invalid reviewed new product/);
  invalid(data(), backendSha, "c".repeat(40));
  invalid(data(), "c".repeat(40));
  invalid(data({ capturedAt: new Date(Date.now() - 25 * 3600_000).toISOString() }));
  invalid(data({ capturedAt: new Date(Date.now() + 3600_000).toISOString() }));
  invalid(data({ pages: [] }));
  invalid(data({ pages: [pages[0], pages[0]] }));
  invalid(data({ pages: [pages[0], { ...pages[1], productId: pages[0].productId }] }));
  const withoutGallery = page(myocare, 91001, "MyoCare");
  delete withoutGallery.responses[galleryKey];
  invalid(data({ pages: [withoutGallery] }));
  const extra = page(myocare, 91001, "MyoCare");
  extra.responses["menu_counts.php?city=spb"] = {};
  invalid(data({ pages: [extra] }));
  const foreign = page(myocare, 91001, "MyoCare");
  foreign.responses[productKey(myocare)].canonicalPath = myocareS;
  invalid(data({ pages: [foreign] }));
  const noPrice = page(myocare, 91001, "MyoCare");
  noPrice.responses[productKey(myocare)].price = null;
  invalid(data({ pages: [noPrice] }));
  const missing = page(myocare, 91001, "MyoCare");
  missing.responses[productKey(myocare)] = { error: "not found" };
  invalid(data({ pages: [missing] }));
});

test("при рендере доступны только записанные ответы своей страницы", async () => {
  const replay = newProductReplay(pages[0]);
  const response = await replay.fetch("https://optika100.com/api/store/" + productKey(myocare));
  assert.equal((await response.json()).id, 91001);
  assert.equal((await (await replay.fetch("https://optika100.com/api/store/" + relatedKey)).json()).total, 2);
  assert.deepEqual(replay.unexpected, []);
  await assert.rejects(replay.fetch("https://optika100.com/api/store/" + productKey(myocareS)), /Network request/);
  await assert.rejects(replay.fetch("https://optika100.com/api/store/csrf.php"), /Network request/);
  await assert.rejects(replay.fetch("https://example.com/api/store/" + relatedKey), /Network request/);
  await assert.rejects(replay.fetch("https://optika100.com/api/store/" + relatedKey, { method: "POST", body: "{}" }), /Network request/);
  assert.equal(replay.unexpected.length, 4);
});

test("отрисован маршрут с карточкой этого товара и серверным HTML для поисковиков", () => {
  const product = { id: 91001, canonicalPath: myocare, price: 8400 };
  const rendered = (data, root = undefined) => [
    { id: "__root__/", data: root },
    { id: newProductRouteId + myocare.slice("/catalog_s/".length - 1, -1), data },
  ];
  const ok = { kind: "product", sectionPath: "linzy_dlya_ochkov/detskie", data: { product, related: [] } };
  assert.equal(matchesNewProductRoute(rendered(ok), myocare, pages[0]), true);
  assert.equal(matchesNewProductRoute(rendered(ok), myocare, pages[1]), false);
  assert.equal(matchesNewProductRoute(rendered({ ...ok, kind: "catalog" }), myocare, pages[0]), false);
  assert.equal(matchesNewProductRoute(rendered({ ...ok, sectionPath: "linzy_dlya_ochkov" }), myocare, pages[0]), false);
  assert.equal(matchesNewProductRoute(rendered(ok, {}), myocare, pages[0]), false);
  assert.equal(
    matchesNewProductRoute(rendered({ ...ok, data: { product: { ...product, canonicalPath: myocareS }, related: [] } }), myocare, pages[0]),
    false,
  );

  const schema = { "@context": "https://schema.org", "@type": "Product", name: "MyoCare", offers: { "@type": "Offer", price: 8400 } };
  const html = `<head><script type="application/ld+json">${JSON.stringify(schema)}</script></head>`
    + `<main data-catalog-product-id="91001"><h1>ZEISS MyoCare</h1><span>8 400 ₽</span></main>`;
  assert.deepEqual(newProductHtmlProblems(html, pages[0]), []);
  assert.deepEqual(newProductHtmlProblems(html, pages[1]), ["product identity"]);
  assert.deepEqual(newProductHtmlProblems(html.replace(/<h1>.*<\/h1>/, ""), pages[0]), ["h1"]);
  assert.deepEqual(newProductHtmlProblems(html.replace(/<script.*<\/script>/, ""), pages[0]), ["Product/Offer JSON-LD"]);
});

// Каждый запрос создаёт новый роутер на общих объектах маршрутов. Раньше загрузчик
// оборачивался заново на каждом, и новая карточка после тысяч страниц переполняла стек.
test("новая карточка загружается после тысяч других страниц того же процесса", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "o100-loaders-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const html = '<script>$_TSR.router=($R=>$R[0]={matches:[$R[1]={i:"/catalog_s/old",s:"success",l:{id:1}}]})($R["tsr"])</script>';
  mkdirSync(join(directory, "deploy"));
  mkdirSync(join(directory, "old"));
  writeFileSync(join(directory, "old", "index.html"), html);
  writeFileSync(join(directory, "release-manifest.json"), JSON.stringify({
    frontendSha: parentSha,
    files: { "old/index.html": createHash("sha256").update(html).digest("hex") },
  }));
  writeFileSync(join(directory, "deploy", "new-product-published-catalog.json"), JSON.stringify(data()));
  const slug = pages[0].responses[productKey(myocare)].slug;
  writeFileSync(join(directory, "live-prices.json"), JSON.stringify({
    version: 1,
    origin: "https://optika100.com",
    fetchedAt: new Date().toISOString(),
    products: [[91001, slug, 8370, 9850, 15]],
  }));
  writeFileSync(join(directory, "probe.mjs"), `
    let calls = 0;
    const route = { id: "/catalog_s/$", options: { loader: async () => {
      calls++;
      return { kind: "product", data: { product: { id: 91001, slug: "${slug}", price: 8400, oldPrice: 9850, category: "linzy-dlya-ochkov" } } };
    } } };
    const request = (pathname) => {
      let matched = 0;
      globalThis.o100PublishedLoaders({
        looseRoutesById: { route },
        matchRoutes: () => (matched++, [{ routeId: route.id, id: "/catalog_s/old" }]),
      });
      const result = route.options.loader({ location: { pathname, search: {} } });
      return { result, matched };
    };
    for (let i = 0; i < 20000; i++) {
      const { result, matched } = request("/old/");
      // Опубликованная страница разбирается роутером своего запроса.
      if (result.id !== 1 || matched !== 1) throw Error("Published page changed");
    }
    const { data } = await request("${myocare}").result;
    console.log(JSON.stringify({ price: data.product.price, calls }));
  `);
  const result = spawnSync(
    process.execPath,
    ["--import", pathToFileURL(resolve("scripts/published-loaders.mjs")).href, "probe.mjs"],
    {
      cwd: directory,
      encoding: "utf8",
      env: {
        ...process.env,
        O100_PUBLISHED_DIR: directory,
        O100_PRICE_FILE: join(directory, "live-prices.json"),
        O100_BACKEND_SHA: backendSha,
        O100_NEW_PRODUCT_CATALOG: "1",
      },
    },
  );
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), { price: 8370, calls: 1 });
});

test("закрепление: опубликованный выпуск и просмотренные версии файлов", () => {
  assert.match(newProductParent, /^[a-f0-9]{40}$/);
  for (const file of [
    "scripts/new-product-published-catalog.mjs",
    "scripts/capture-new-product-pages.mjs",
    "src/lib/api/bitrix.ts",
    "src/lib/catalog-route.ts",
    "src/routes/catalog_n.$.tsx",
    "src/routes/catalog_s.$.tsx",
  ]) {
    assert.ok(newProductSource.has(file), file);
    const blob = spawnSync("git", ["hash-object", file], { encoding: "utf8" }).stdout.trim();
    assert.equal(newProductSource.get(file), blob, "обновите хеш " + file);
  }
});

test("проверка PHP принимает ровно новые карточки внутри опубликованного раздела", (t) => {
  const fixture = mkdtempSync(join(tmpdir(), "o100-new-product-verify-"));
  t.after(() => {
    assert.ok(resolve(fixture).startsWith(resolve(tmpdir()) + sep + "o100-new-product-verify-"));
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
  const sitemap = `<urlset>\n  <url><loc>https://optika100.com${section}</loc></url>\n</urlset>\n`;
  const listing = "<main><h1>Детские линзы</h1></main>";
  const sectionFile = section.slice(1) + "index.html";
  const parent = {
    frontendSha: parentSha,
    backendSha,
    backendFiles: { "api/store/product.php": "c".repeat(64) },
    catalogFingerprint: "d".repeat(64),
    inventorySha256: "e".repeat(64),
    inventoryGeneratedAt: "2026-12-18",
    settings: {},
    retiredPaths: [],
    queryAcceptancePaths: [],
    routeCount: 1,
    acceptancePaths: [section],
    files: { "robots.txt": digest(robots), "sitemap.xml": digest(sitemap), [sectionFile]: digest(listing) },
  };
  const manifest = JSON.stringify(parent);
  write(join(fixture, ".o100-backend-release.json"), JSON.stringify({ sha: backendSha, files: parent.backendFiles }));
  write(join(published, ".release-sha"), parentSha);
  write(join(published, "release-manifest.json"), manifest);
  write(join(published, "robots.txt"), robots);
  write(join(published, "sitemap.xml"), sitemap);
  write(join(published, sectionFile), listing);
  const verify = (candidate) => {
    write(join(stage, "release-manifest.json"), JSON.stringify(candidate));
    return spawnSync("php", ["-d", "display_errors=stderr", "deploy/verify-code-only.php", stage, root], { encoding: "utf8" });
  };
  const paths = [myocare, myocareS];
  const candidate = (codeOnly = {}) => {
    const routes = codeOnly.newProductPaths ?? paths;
    const sitemapPaths = codeOnly.newProductSitemapPaths ?? routes;
    return {
      ...parent,
      routeCount: parent.routeCount + routes.length,
      acceptancePaths: [...parent.acceptancePaths, ...routes],
      codeOnly: {
        parentSha,
        parentManifestSha256: digest(manifest),
        newProductPaths: routes,
        newProductSitemapPaths: sitemapPaths,
        newProductCatalogSha256: "f".repeat(64),
        ...codeOnly,
      },
      files: {
        ...parent.files,
        ...Object.fromEntries(routes.map((path) => [path.slice(1) + "index.html", "0".repeat(64)])),
        "sitemap.xml": digest(appendStandaloneSitemap(sitemap, [], sitemapPaths)),
      },
    };
  };
  const rejected = (value, message) => {
    const result = verify(value);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, message);
  };

  const accepted = verify(candidate());
  assert.equal(accepted.status, 0, accepted.stderr);
  rejected(candidate({ newProductCatalogSha256: undefined }), /lack the reviewed data/);
  rejected(candidate({ newProductSitemapPaths: [myocareS, myocare] }), /Invalid new product sitemap list/);
  rejected(candidate({ newProductSitemapPaths: [myocare, "/unrelated/"] }), /Invalid new product sitemap list/);
  // Раздел Новокузнецка в этом наборе не опубликован: адрес допустим, но карточку некуда добавить.
  rejected(candidate({ newProductPaths: [...paths, "/catalog_n/linzy_dlya_ochkov/detskie/x/"] }), /New product section is not published/);
  rejected(candidate({ newProductPaths: [...paths, "/catalog_x/linzy_dlya_ochkov/detskie/x/"] }), /Invalid new product page path/);
  rejected(candidate({ newProductPaths: [...paths, "/catalog_s/linzy_dlya_ochkov/lineyka/orma/"] }), /Invalid new product page path/);
  rejected(candidate({ newProductPaths: [...paths, "/catalog_s/opravy/detskie/x/"] }), /New product section is not published/);

  const unlisted = candidate({ newProductPaths: [myocare] });
  unlisted.files[myocareS.slice(1) + "index.html"] = "0".repeat(64);
  rejected(unlisted, /Changed published routes outside the reviewed update/);
  const extraSitemap = candidate();
  extraSitemap.files["sitemap.xml"] = digest(appendStandaloneSitemap(sitemap, [], [...paths, "/unrelated/"]));
  rejected(extraSitemap, /Unexpected published sitemap change/);

  // Даты и состав карты сайта: PHP получает из опубликованной карты ровно те же байты, что сборка.
  const updated = (sitemapUpdate, bytes = applySitemapUpdate(appendStandaloneSitemap(sitemap, [], paths), sitemapUpdate)) => {
    const value = candidate({ sitemapUpdate });
    value.files["sitemap.xml"] = digest(bytes);
    return value;
  };
  const update = { date: "2026-12-23", updated: [myocare, section], removed: [], added: [] };
  const dated = verify(updated(update));
  assert.equal(dated.status, 0, dated.stderr);
  const removal = verify(updated({ ...update, updated: [myocare], removed: [section] }));
  assert.equal(removal.status, 0, removal.stderr);
  const plain = appendStandaloneSitemap(sitemap, [], paths);
  rejected(updated(update, plain), /Unexpected published sitemap change/);
  rejected(updated({ ...update, updated: ["/net/"] }, plain), /names an unknown page/);
  rejected(updated({ ...update, removed: ["/uslugi/"] }, plain), /Only catalog pages may leave/);
  rejected(updated({ ...update, added: ["/catalog_s/a/b/"] }, plain), /Added sitemap page is not published/);
  rejected(updated({ ...update, date: "сегодня" }, plain), /Invalid sitemap update/);
  rejected(updated({ ...update, removed: Array.from({ length: 501 }, (_, i) => `/catalog_s/a/${i}/`) }, plain), /Too many removed/);
});
