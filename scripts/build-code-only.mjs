import { execFileSync, spawn } from "node:child_process";
import { availableParallelism } from "node:os";
import { createHash } from "node:crypto";
import { appendFileSync } from "node:fs";
import { mkdir, readFile, rm, writeFile, readdir } from "node:fs/promises";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { neutralShell, notFoundPage, publishedMatches } from "./published-page.mjs";
import { preparePriceRefresh, readDescriptionList, readPriceFile, refreshPrices } from "./price-refresh.mjs";
import { exactRedirectConflict, exactReleaseRedirect, multifocalSource, multifocalTarget, releaseMode } from "./storefront-release-mode.mjs";
import { appendStandaloneSitemap } from "./standalone-pages.mjs";
import { redirectPaths } from "./catalog-link-check.mjs";
import { robotsAllows } from "./seo-inventory.mjs";
import { allowStellestCanonical, loadStellestCatalog, stellestCanonical, stellestPage, stellestRock } from "./stellest-published-catalog.mjs";
import { loadProgressiveCatalog, progressiveDataFile, progressivePage } from "./progressive-published-catalog.mjs";
import { isLensLinePath, lensLineDataFile, lensLineListing, lensLinePaths, loadLensLineCatalog } from "./lens-line-published-catalog.mjs";
import { isNewProductPath, loadNewProductCatalog, newProductDataFile, newProductPaths } from "./new-product-published-catalog.mjs";
import { captureLivePages, linkClosure, missingProducts, NEW_PAGE_LIMIT, readLiveCatalog } from "./live-catalog-pages.mjs";
import { captureBrandPages } from "./brand-landing-pages.mjs";
import { isLensVariantPath, LENS_VARIANT_LIMIT, missingLensVariantPaths, publishedLensLine } from "./lens-variant-published-pages.mjs";
import { applySitemapUpdate, planSitemapUpdate, sitemapPaths } from "./release-sitemap.mjs";

const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const parent = path.resolve(process.env.O100_PUBLISHED_DIR || process.argv[2] || "");
const manifestBytes = await readFile(path.join(parent, "release-manifest.json"));
if (digest(manifestBytes) !== process.env.O100_PARENT_MANIFEST_SHA256)
  throw Error("Published manifest checksum mismatch");
const baseline = JSON.parse(manifestBytes);
const sha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
if (
  execFileSync("git", ["status", "--porcelain", "--", ".", ":!src/routeTree.gen.ts"], {
    encoding: "utf8",
  }).trim()
)
  throw Error("Commit the build source before preparing a code-only release");
const decision = releaseMode(baseline.frontendSha);
if (decision.mode !== "code-only")
  throw Error("Full catalog build required: " + decision.reasons.join(", "));
if (
  !baseline.catalogFingerprint ||
  !/^[a-f0-9]{64}$/.test(process.env.O100_ROUTING_SHA256 || "") ||
  Object.values(baseline.settings).some(Boolean)
)
  throw Error("Invalid production baseline");
const backendSha = process.env.O100_BACKEND_SHA;
let backendFiles = baseline.backendFiles;
if (process.env.O100_BACKEND_MANIFEST) {
  const backend = JSON.parse(await readFile(process.env.O100_BACKEND_MANIFEST, "utf8"));
  backendFiles = Object.fromEntries(
    Object.entries(backend.files).map(([name, entry]) => [name, entry.sha256 ?? entry]),
  );
  if (backend.sha !== backendSha) throw Error("Backend manifest SHA differs from release input");
  if (backendSha !== baseline.backendSha) {
    const previous = backend.codeOnlyCompatibleFrom;
    const changed = Object.fromEntries(
      Object.entries(backendFiles)
        .filter(([name, hash]) => baseline.backendFiles[name] !== hash)
        .map(([name]) => [name, baseline.backendFiles[name] ?? null]),
    );
    if (
      !Object.keys(changed).length ||
      previous?.sha !== baseline.backendSha ||
      !isDeepStrictEqual(previous.changedFiles, changed) ||
      Object.keys(baseline.backendFiles).some((name) => !Object.hasOwn(backendFiles, name))
    )
      throw Error("Backend changes lack a matching compatibility declaration");
  }
}
if (backendSha === baseline.backendSha) {
  if (!isDeepStrictEqual(backendFiles, baseline.backendFiles))
    throw Error("Published backend contract changed");
} else if (!process.env.O100_BACKEND_MANIFEST) {
  throw Error("A changed backend requires its verified manifest");
}

async function readPublished(name) {
  const bytes = await readFile(path.join(parent, name));
  if (digest(bytes) !== baseline.files[name]) throw Error("Published file changed: " + name);
  return bytes;
}
const pageFiles = Object.keys(baseline.files).filter(
  (f) => f === "index.html" || f.endsWith("/index.html"),
);
if (pageFiles.length !== baseline.routeCount || !pageFiles.includes("index.html"))
  throw Error("Published route count mismatch");
const routes = pageFiles.map((f) => "/" + f.slice(0, -"index.html".length));
const { standalonePaths, routingRedirects = [] } = decision;
let sitemap = (await readPublished("sitemap.xml")).toString();
const removedPage = decision.seoRouting ? multifocalSource.slice(1) + "index.html" : null;
if (removedPage) {
  const sourceEntry = `  <url><loc>https://optika100.com${multifocalSource}</loc></url>\n`;
  if (!routes.includes(multifocalSource) || !routes.includes(multifocalTarget) ||
    sitemap.split(sourceEntry).length !== 2 ||
    !sitemap.includes(`<loc>https://optika100.com${multifocalTarget}</loc>`)) {
    throw Error("Published multifocal routes differ from the reviewed pair");
  }
  const productIds = async (route) =>
    [...new Set([...(await readPublished(route.slice(1) + "index.html")).toString()
      .matchAll(/data-product-id="(\d+)"/g)].map((match) => match[1]))].sort();
  const sourceIds = await productIds(multifocalSource);
  if (!sourceIds.length || !isDeepStrictEqual(sourceIds, await productIds(multifocalTarget))) {
    throw Error("Published multifocal pages have different products");
  }
  routes.splice(routes.indexOf(multifocalSource), 1);
  sitemap = sitemap.replace(sourceEntry, "");
}
let robots = (await readPublished("robots.txt")).toString();
const additionalCatalogPaths = [];
async function checkPublishedStellest({ id, path }) {
  if (!routes.includes(path) || baseline.retiredPaths.includes(path)) {
    throw Error("Stellest product was not published: " + path);
  }
  const html = (await readPublished(path.slice(1) + "index.html")).toString();
  if (!html.includes(`data-catalog-product-id="${id}"`)
    || !html.includes(`rel="canonical" href="https://optika100.com${path}"`)) {
    throw Error("Unexpected published Stellest product identity: " + path);
  }
}
if (decision.progressiveCatalog) {
  loadProgressiveCatalog(backendSha, baseline.frontendSha, true);
  const sitemap = (await readPublished("sitemap.xml")).toString();
  if (!routes.includes(progressivePage) || baseline.retiredPaths.includes(progressivePage)
    || !sitemap.includes("<loc>https://optika100.com" + progressivePage + "</loc>")) {
    throw Error("Progressive lens page missing from the published catalog");
  }
}
if (decision.stellestCatalog) {
  process.env.O100_STELLEST_CATALOG = "1";
  const { products } = loadStellestCatalog(backendSha);
  if (!routes.includes(stellestPage)) throw Error("Stellest landing page was not published");
  for (const product of products.values()) await checkPublishedStellest(product);
  robots = allowStellestCanonical(robots);
  additionalCatalogPaths.push(stellestCanonical);
}
if (decision.stellestRockIndexing) {
  await checkPublishedStellest(stellestRock);
  robots = allowStellestCanonical(robots, stellestRock);
  additionalCatalogPaths.push(stellestRock.path);
}
// Страницы линеек: только новые адреса раздела lineyka внутри опубликованного каталога линз.
const lensLinePages = decision.lensLineCatalog
  ? lensLinePaths(loadLensLineCatalog(backendSha, baseline.frontendSha, true))
  : [];
const lensLineSitemapPaths = [];
const redirects = redirectPaths(await readFile("deploy/redirects.production.txt", "utf8"));
for (const route of standalonePaths) {
  if (
    routes.includes(route) ||
    redirects.has(route) ||
    baseline.retiredPaths.includes(route) ||
    !robotsAllows(robots, route)
  ) {
    throw Error("Standalone page conflicts with published routing: " + route);
  }
  routes.push(route);
}
for (const route of standalonePaths) {
  // Вложенная страница допустима только внутри опубликованного или добавляемого раздела.
  const section = route.slice(0, route.lastIndexOf("/", route.length - 2) + 1);
  if (section !== "/" && !routes.includes(section))
    throw Error("Standalone parent route missing: " + route);
}
if (lensLinePages.length && (!routes.includes(lensLineListing) || baseline.retiredPaths.includes(lensLineListing)))
  throw Error("Lens catalog listing is not published");
for (const route of lensLinePages) {
  if (
    !isLensLinePath(route) ||
    routes.includes(route) ||
    redirects.has(route) ||
    baseline.retiredPaths.includes(route)
  ) {
    throw Error("Lens line page conflicts with published routing: " + route);
  }
  routes.push(route);
  // Страница открыта всем; в sitemap — только адреса, разрешённые robots.txt
  // (старое правило «Disallow: *clear*» закрывает, например, ZEISS ClearView).
  if (robotsAllows(robots, route)) {
    additionalCatalogPaths.push(route);
    lensLineSitemapPaths.push(route);
  }
}
// Новые карточки товаров: адрес внутри опубликованного раздела, ещё не опубликован и не перенаправлен.
const reviewedProducts = decision.newProductCatalog
  ? loadNewProductCatalog(backendSha, baseline.frontendSha, true)
  : null;
let newProductPages = newProductPaths(reviewedProducts);
let newProductSitemapPaths = [];
for (const route of newProductPages) {
  const section = route.slice(0, route.lastIndexOf("/", route.length - 2) + 1);
  if (
    !isNewProductPath(route) ||
    routes.includes(route) ||
    redirects.has(route) ||
    baseline.retiredPaths.includes(route) ||
    !routes.includes(section) ||
    baseline.retiredPaths.includes(section)
  ) {
    throw Error("New product page conflicts with published routing: " + route);
  }
  routes.push(route);
  if (robotsAllows(robots, route)) newProductSitemapPaths.push(route);
}
for (const line of routingRedirects) {
  const redirect = exactReleaseRedirect(line);
  if (exactRedirectConflict(redirect, {
    routes,
    listed: redirects,
    retired: baseline.retiredPaths,
    seoRouting: decision.seoRouting,
  })) {
    throw Error("Exact redirect conflicts with the published route list: " + redirect.source);
  }
}
await mkdir("generated", { recursive: true });
const report = (message) => {
  console.warn(message);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, message + "\n");
};
// Опубликованные карточки: адрес → id товара из HTML. По ним видно, у каких товаров нет
// страницы и какие карточки переехали или удалены.
const productPages = new Map();
const productFiles = pageFiles.filter((file) => /^catalog_[sn]\/(?:[^/]+\/){2,}index\.html$/.test(file));
for (let index = 0; index < productFiles.length; index += 32) {
  await Promise.all(productFiles.slice(index, index + 32).map(async (file) => {
    const id = (await readPublished(file)).toString().match(/data-catalog-product-id=["'](\d+)["']/)?.[1];
    if (id) productPages.set("/" + file.slice(0, -"index.html".length), Number(id));
  }));
}
// Новые товары публикуются с любым выпуском. Если магазин не отвечает, выходит только код,
// а карта сайта сохраняет прежний состав.
let liveCatalog = null;
let livePages = null;
let missingCount = 0;
const automaticPages = new Set();
if (process.env.O100_NEW_PAGES !== "off") {
  try {
    liveCatalog = await readLiveCatalog();
    const missing = missingProducts(liveCatalog, { pages: productPages, routes });
    missingCount = missing.length;
    livePages = await captureLivePages(missing, {
      parent: baseline.frontendSha,
      backend: backendSha,
      site: { routes, retired: baseline.retiredPaths, redirects },
      report,
    });
  } catch (error) {
    report("Новые карточки не добавлены, карта сайта не обновлена. " + error.message);
    liveCatalog = null;
    livePages = null;
  }
}
for (const { path: route } of livePages?.pages ?? []) {
  automaticPages.add(route);
  routes.push(route);
  newProductPages.push(route);
  if (robotsAllows(robots, route)) newProductSitemapPaths.push(route);
}
newProductPages.sort();
newProductSitemapPaths.sort();
const newProductFile = path.resolve("generated/new-products.json");
if (newProductPages.length) {
  const reviewed = reviewedProducts ? JSON.parse(await readFile(newProductDataFile, "utf8")) : null;
  await writeFile(newProductFile, JSON.stringify({
    parent: baseline.frontendSha,
    backend: backendSha,
    capturedAt: reviewed?.capturedAt ?? livePages.capturedAt,
    pages: [...(reviewed?.pages ?? []), ...(livePages?.pages ?? [])],
  }));
}
const brandData = await captureBrandPages({
  parent: baseline.frontendSha,
  backend: backendSha,
  published: new Set(routes),
  routes,
  report,
});
const brandPages = brandData.pages.map(({ path: route }) => route).filter((route) => !routes.includes(route)).sort();
for (const route of brandPages) {
  if (redirects.has(route) || baseline.retiredPaths.includes(route) || !robotsAllows(robots, route)
    || !routes.includes(route.slice(0, route.lastIndexOf("/", route.length - 2) + 1)))
    throw Error("Brand page conflicts with published routing: " + route);
  routes.push(route);
}
const brandFile = path.resolve("generated/brand-pages.json");
await writeFile(brandFile, JSON.stringify(brandData));
const priceRefresh = await preparePriceRefresh(path.resolve("generated/live-prices.json"), {
  descriptionList: readDescriptionList(),
});
// Страницы вариантов линеек (дизайнер, правка 10): адреса — по карточкам опубликованных страниц
// линеек с ценами этого выпуска. Добавляются только те, которых ещё нет.
const lensVariantPages = [];
{
  const livePrices = readPriceFile(priceRefresh?.file);
  const lines = [];
  for (const route of routes.filter(isLensLinePath)) {
    // Страницы линеек, которые выходят этим же выпуском, получат варианты со следующим.
    if (lensLinePages.includes(route)) continue;
    const matches = publishedMatches((await readPublished(route.slice(1) + "index.html")).toString());
    refreshPrices(matches, livePrices);
    lines.push(publishedLensLine(matches));
  }
  const missing = missingLensVariantPaths(lines, routes);
  if (missing.length > LENS_VARIANT_LIMIT) {
    report(`Страницы вариантов линз не добавлены: ${missing.length} новых адресов за выпуск. Проверьте список линеек.`);
  } else {
    for (const route of missing) {
      if (!isLensVariantPath(route) || redirects.has(route) || baseline.retiredPaths.includes(route))
        throw Error("Lens variant page conflicts with published routing: " + route);
      routes.push(route);
      lensVariantPages.push(route);
    }
  }
}
await writeFile(
  "generated/production-routes.json",
  JSON.stringify({
    routes,
    count: routes.length,
    retiredProductPaths: baseline.retiredPaths,
    standalonePaths,
    lensLinePaths: lensLinePages,
    newProductPaths: newProductPages,
    automaticPaths: [...automaticPages],
    brandPaths: brandPages,
    lensVariantPaths: lensVariantPages,
  }),
);
const preload = (name) => new URL(name, import.meta.url).href;
const env = {
  ...process.env,
  O100_PROGRESSIVE_CATALOG: decision.progressiveCatalog ? "1" : "",
  O100_LENS_LINE_CATALOG: decision.lensLineCatalog ? "1" : "",
  O100_NEW_PRODUCT_CATALOG: newProductPages.length ? "1" : "",
  O100_NEW_PRODUCT_FILE: newProductPages.length ? newProductFile : "",
  O100_BRAND_PAGES_FILE: brandFile,
  O100_PUBLISHED_DIR: parent,
  O100_PRICE_FILE: priceRefresh?.file ?? "",
  VITE_RELEASE_SHA: sha,
  VITE_BITRIX_API: "https://optika100.com",
  O100_BUILD_ORIGIN: "https://optika100.com",
  O100_BUILD_MODE: "replay",
  O100_BUILD_GATEWAY: "http://127.0.0.1:9",
  NODE_OPTIONS:
    "--import=" +
    preload("./build-network-guard.mjs") +
    " --import=" +
    preload("./published-loaders.mjs"),
};
execFileSync(
  process.execPath,
  ["node_modules/vite/bin/vite.js", "build", "--config", "vite.config.code-only.ts"],
  { env, stdio: "inherit" },
);
const client = "dist/client";
await writeFile(path.join(client, "robots.txt"), robots);
// Страница 404 (аудит № 39): /local/tools/o100-frontend-404.php отдаёт этот файл с кодом 404
// и noindex. Это оболочка приложения, как у карточек из запасного обработчика: браузер
// рисует оформленную страницу «Страница не найдена» с шапкой и подвалом.
await writeFile(path.join(client, "404.html"), notFoundPage(await readFile(path.join(client, "_shell.html"), "utf8")));

const files = {};
async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(full);
    else if (entry.isFile())
      files[path.relative(client, full).split(path.sep).join("/")] = digest(await readFile(full));
    else throw Error("Unexpected build output: " + full);
  }
}
// Оболочка снята со страницы корзины, а открывает и отборы каталога (?brand=…): заголовок
// «Корзина» и canonical на /basket/ к ним не относятся. Свои ставит страница в браузере.
await writeFile(path.join(client, "_shell.html"), neutralShell(await readFile(path.join(client, "_shell.html"), "utf8")));
const shell = await readFile(path.join(client, "_shell.html"), "utf8");
const publishedShell = publishedMatches((await readPublished("_shell.html")).toString());
refreshPrices(publishedShell, readPriceFile(env.O100_PRICE_FILE));
if (!isDeepStrictEqual(publishedShell, publishedMatches(shell)))
  throw Error("Shell route data changed");
const count = Math.max(1, Math.min(6, availableParallelism() - 1, routes.length));
const controller = new AbortController();
try {
  await Promise.all(
    Array.from(
      { length: count },
      (_, index) =>
        new Promise((resolve, reject) => {
          const worker = spawn(
            process.execPath,
            ["scripts/published-render.mjs", String(index), String(count)],
            {
              env: { ...env, TSS_PRERENDERING: "true", NODE_ENV: "production" },
              stdio: "inherit",
              signal: controller.signal,
              windowsHide: true,
            },
          );
          worker.once("error", reject);
          worker.once("exit", (code) =>
            code === 0 ? resolve() : reject(Error("Published route worker exited " + code)),
          );
        }),
    ),
  );
} finally {
  controller.abort();
}
// Счётчик цен держит порог ночной задачи, поэтому смена наличия считается отдельно.
const priceChanges = new Map();
const stockChanges = new Map();
const descriptionChanges = new Map();
for (let index = 0; index < count; index++) {
  const file = `generated/price-changes-${index}.json`;
  for (const change of JSON.parse(await readFile(file))) {
    // Карточка линейки считается и тогда, когда цена «от» прежняя, а изменился другой вариант:
    // его цена стоит в готовом HTML страницы варианта, и ночная задача должна выпустить её.
    if ("to" in change || change.lensLine) priceChanges.set(change.id, { ...priceChanges.get(change.id), ...change });
    if ("inStock" in change) stockChanges.set(change.id, change);
    if (change.description) descriptionChanges.set(change.id, change);
  }
}
await writeFile("generated/price-changes.json", JSON.stringify([...priceChanges.values()]));
// Карточка, которая не собралась или ссылается на такую, не останавливает выпуск: она выйдет
// со следующим. Записанные вручную карточки проверяются строго, как раньше.
const changedRoutes = [];
const automaticLinks = [];
for (let index = 0; index < count; index++) {
  const { changed, links, skipped } = JSON.parse(await readFile(`generated/route-changes-${index}.json`));
  changedRoutes.push(...changed);
  automaticLinks.push(...links);
  for (const { route, message } of skipped) report(`Новая карточка пропущена: ${route}: ${message}`);
}
if (automaticPages.size) {
  const kept = new Set(
    linkClosure(automaticLinks, new Set([...routes.filter((route) => !automaticPages.has(route)), ...redirects])),
  );
  for (const [route] of automaticLinks) {
    if (kept.has(route)) continue;
    report(`Новая карточка пропущена: ${route}: ссылается на карточку без страницы`);
    await rm(path.join(client, route), { recursive: true });
  }
  const published = (route) => !automaticPages.has(route) || kept.has(route);
  newProductPages = newProductPages.filter(published);
  newProductSitemapPaths = newProductSitemapPaths.filter(published);
  const final = routes.filter(published);
  routes.splice(0, routes.length, ...final);
  report(`Новых карточек в продаже без страницы: ${missingCount}, добавлено: ${kept.size}.`);
}
additionalCatalogPaths.push(...newProductSitemapPaths, ...brandPages);
const assembledSitemap = appendStandaloneSitemap(sitemap, standalonePaths, additionalCatalogPaths);
const sitemapUpdate = liveCatalog && planSitemapUpdate({
  paths: sitemapPaths(assembledSitemap),
  date: new Date().toISOString().slice(0, 10),
  changed: [...changedRoutes, ...standalonePaths, ...additionalCatalogPaths],
  pages: productPages,
  products: liveCatalog.products,
  known: liveCatalog.state,
  routes,
  allows: (route) => robotsAllows(robots, route),
  report,
});
await writeFile(
  path.join(client, "sitemap.xml"),
  sitemapUpdate ? applySitemapUpdate(assembledSitemap, sitemapUpdate) : assembledSitemap,
);
if (sitemapUpdate)
  report(`Карта сайта: изменено ${sitemapUpdate.updated.length}, добавлено из фидов ${sitemapUpdate.added.length}, убрано ${sitemapUpdate.removed.length}.`);
if (priceRefresh) {
  console.log("Prices refreshed in published pages:", priceChanges.size, "products");
  console.log("Stock refreshed in published pages:", stockChanges.size, "products");
  console.log(
    "Descriptions refreshed in published pages:",
    [...descriptionChanges.values()].map(({ id, slug }) => id + " " + slug).join(", ") || "none",
  );
  for (const { id, slug, from, to } of [...priceChanges.values()].slice(0, 100))
    console.log("  ", id, slug, ...(to === undefined ? ["варианты линейки"] : [from, "->", to]));
}
await writeFile(path.join(client, ".release-sha"), sha + "\n");
await walk(client);
const outputPages = Object.keys(files).filter(
  (f) => f === "index.html" || f.endsWith("/index.html"),
);
const expectedPages = new Set([
  ...pageFiles.filter((file) => file !== removedPage),
  ...standalonePaths.map((route) => route.slice(1) + "index.html"),
  ...lensLinePages.map((route) => route.slice(1) + "index.html"),
  ...newProductPages.map((route) => route.slice(1) + "index.html"),
  ...brandPages.map((route) => route.slice(1) + "index.html"),
  ...lensVariantPages.map((route) => route.slice(1) + "index.html"),
]);
if (outputPages.length !== expectedPages.size || outputPages.some((f) => !expectedPages.has(f)))
  throw Error("Code-only release changed routes");
for (const name of ["404.html", "robots.txt", "sitemap.xml", "_shell.html"])
  if (!files[name]) throw Error("Missing " + name);
const templateFiles = {};
for (const name of [
  "release.sh",
  "verify-release.php",
  "verify-code-only.php",
  "accept-catalog-release.php",
  "production.htaccess",
  "redirects.production.txt",
  "merge-routing.php",
  "link-unchanged.php",
  "tar-extract.sh",
]) {
  templateFiles["deploy/" + name] = digest(await readFile("deploy/" + name));
}
const manifest = {
  ...baseline,
  frontendSha: sha,
  backendSha,
  backendFiles,
  routingBaseline: process.env.O100_ROUTING_SHA256,
  routeCount: routes.length,
  acceptancePaths: [
    ...baseline.acceptancePaths.filter((route) => !removedPage || route !== multifocalSource),
    ...standalonePaths,
    ...lensLinePages,
    ...newProductPages,
    ...brandPages,
    ...lensVariantPages,
  ],
  files,
  templateFiles,
  builtAt: new Date().toISOString(),
  codeOnly: {
    parentSha: baseline.frontendSha,
    parentManifestSha256: digest(manifestBytes),
    standalonePaths,
    ...(priceRefresh
      ? {
          priceRefresh: {
            sha256: priceRefresh.sha256,
            fetchedAt: priceRefresh.fetchedAt,
            products: priceRefresh.products,
            // По этому числу ночная задача видит, что линейки очковых линз перечитаны.
            lensLines: priceRefresh.lensLines,
            lensLinesChanged: [...priceChanges.values()].filter((change) => change.lensLine).length,
            changed: priceChanges.size,
            stockChanged: stockChanges.size,
            descriptionsChanged: descriptionChanges.size,
          },
        }
      : {}),
    ...(decision.stellestCatalog ? { stellestCatalog: true } : {}),
    ...(decision.stellestRockIndexing ? { stellestRockIndexing: true } : {}),
    ...(decision.progressiveCatalog ? { progressiveCatalogSha256: digest(await readFile(progressiveDataFile)) } : {}),
    ...(lensLinePages.length
      ? {
          lensLinePaths: lensLinePages,
          lensLineSitemapPaths,
          lensLineCatalogSha256: digest(await readFile(lensLineDataFile)),
        }
      : {}),
    ...(newProductPages.length
      ? {
          newProductPaths: newProductPages,
          newProductSitemapPaths,
          newProductCatalogSha256: digest(await readFile(newProductFile)),
        }
      : {}),
    // По этому числу ночная задача решает, публиковать ли выпуск без изменения цен.
    ...(automaticPages.size ? { automaticPages: newProductPages.filter((route) => automaticPages.has(route)).length } : {}),
    ...(missingCount > NEW_PAGE_LIMIT ? { automaticPagesLeft: missingCount - NEW_PAGE_LIMIT } : {}),
    ...(sitemapUpdate ? { sitemapUpdate } : {}),
    ...(routingRedirects.length ? { routingRedirects } : {}),
    ...(decision.seoRouting ? { seoRouting: true } : {}),
    ...(decision.uxRouting ? { uxRouting: true } : {}),
    ...(decision.brandRouting ? { brandRouting: true } : {}),
    ...(brandPages.length ? { brandPages, brandPagesSha256: digest(await readFile(brandFile)) } : {}),
    // Новые страницы вариантов линеек; в карту сайта они не входят (canonical — страница линейки).
    ...(lensVariantPages.length ? { lensVariantPaths: lensVariantPages } : {}),
  },
};
// Панель из React-компонента теперь входит в обычный бандл.
delete manifest.adminToolbar;
await writeFile(
  path.join(client, "release-manifest.json"),
  JSON.stringify(manifest, null, 2) + "\n",
);
console.log(
  "Verified offline release:",
  sha,
  "routes:",
  routes.length,
  "catalog:",
  manifest.catalogFingerprint,
);
