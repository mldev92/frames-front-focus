import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import path from "node:path";
import server from "../dist/server/server.js";
import { matchesStandaloneRoute, publishedMatches, routeFile } from "./published-page.mjs";
import { readPriceFile, refreshPrices } from "./price-refresh.mjs";
import { catalogHtmlProblems } from "./catalog-html-validation.mjs";
import { catalogLinks, redirectPaths } from "./catalog-link-check.mjs";
import { amendStellestMatches, loadStellestCatalog } from "./stellest-published-catalog.mjs";
import { amendProgressiveMatches, loadProgressiveCatalog, progressivePage } from "./progressive-published-catalog.mjs";
import { loadLensLineCatalog, matchesLensLineRoute } from "./lens-line-published-catalog.mjs";
import {
  loadNewProductCatalog,
  matchesNewProductRoute,
  newProductHtmlProblems,
  newProductReplay,
} from "./new-product-published-catalog.mjs";
import { brandPageProblems, loadBrandPages } from "./brand-landing-pages.mjs";
import {
  lensVariantHtmlProblems,
  lensVariantLoaderData,
  matchesLensVariantRoute,
  publishedLensLine,
} from "./lens-variant-published-pages.mjs";
import { amendVariluxMatches, needsVariluxLines, publishedVariluxLines } from "./varilux-landing-published-page.mjs";

const [index, count] = process.argv.slice(2).map(Number);
const { routes, standalonePaths = [], lensLinePaths = [], newProductPaths = [], automaticPaths = [], brandPaths = [], lensVariantPaths = [] } = JSON.parse(
  await readFile("generated/production-routes.json"),
);
const standalone = new Set(standalonePaths);
const lensLinePages = new Set(lensLinePaths);
const lensVariantPages = new Set(lensVariantPaths);
const newProductPages = new Set(newProductPaths);
const automaticPages = new Set(automaticPaths);
const changedRoutes = [];
const automaticLinks = [];
const skippedPages = [];
const parent = process.env.O100_PUBLISHED_DIR;
const manifest = JSON.parse(await readFile(path.join(parent, "release-manifest.json")));
const stellest = loadStellestCatalog(process.env.O100_BACKEND_SHA);
const progressive = loadProgressiveCatalog(process.env.O100_BACKEND_SHA, manifest.frontendSha);
const lensLines = loadLensLineCatalog(process.env.O100_BACKEND_SHA, manifest.frontendSha);
if (lensLinePages.size && !lensLines) throw Error("Lens line pages require the reviewed catalog");
const newProducts = loadNewProductCatalog(process.env.O100_BACKEND_SHA, manifest.frontendSha);
if (newProductPages.size && (!newProducts || [...newProductPages].some((route) => !newProducts.has(route))))
  throw Error("New product pages require the reviewed data");
const brandPages = loadBrandPages(process.env.O100_BACKEND_SHA, manifest.frontendSha);
const newBrandPages = new Set(brandPaths);
if (brandPaths.some((route) => !brandPages.has(route))) throw Error("Brand pages require recorded data");
const prices = readPriceFile(process.env.O100_PRICE_FILE);
const priceChanges = new Map();
const allowed = new Set([
  ...routes,
  ...redirectPaths(await readFile("deploy/redirects.production.txt", "utf8")),
]);
const identity = /data-catalog-product-id=["'](\d+)["']/;
const canonical = /<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"[^>]*>/gi;
const canonicals = (html) => Array.from(html.matchAll(canonical), (m) => m[1]);
let networkRequest = false;
const offlineFetch = () => {
  networkRequest = true;
  throw Error("Network request during offline rendering");
};
globalThis.fetch = offlineFetch;

// Карточка линейки для новой страницы варианта: из опубликованной страницы линейки,
// с теми же ценами выпуска, что подставляет загрузчик.
async function publishedLine(linePath) {
  const file = routeFile(linePath);
  const bytes = await readFile(path.join(parent, file));
  if (createHash("sha256").update(bytes).digest("hex") !== manifest.files[file])
    throw Error("Published checksum mismatch");
  const matches = publishedMatches(bytes.toString("utf8"));
  refreshPrices(matches, prices);
  return publishedLensLine(matches);
}

async function render(route) {
  let url = new URL(route, "http://localhost");
  const pathname = url.pathname;
  const seen = new Set();
  while (seen.size < 5 && !seen.has(url.href)) {
    seen.add(url.href);
    const response = await server.fetch(new Request(url));
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    const location = response.headers.get("location");
    if (!location) break;
    url = new URL(location, url);
    // Загрузчик поиска нормализует query перед рендером того же маршрута.
    if (url.origin !== "http://localhost" || url.pathname !== pathname) break;
  }
  throw Error("Unexpected redirect while rendering " + route);
}

for (let i = index; i < routes.length; i += count) {
  const route = routes[i],
    file = routeFile(route);
  try {
    let source;
    if (!standalone.has(route) && !lensLinePages.has(route) && !newProductPages.has(route) && !newBrandPages.has(route) && !lensVariantPages.has(route)) {
      const bytes = await readFile(path.join(parent, file));
      if (createHash("sha256").update(bytes).digest("hex") !== manifest.files[file])
        throw Error("Published checksum mismatch");
      source = bytes.toString("utf8");
    }
    // Новая карточка видит только записанные ответы API своей страницы.
    const recorded = newProductPages.has(route) ? newProducts.get(route) : brandPages.get(route);
    const replay = recorded ? newProductReplay(recorded) : null;
    let html;
    try {
      if (replay) globalThis.fetch = replay.fetch;
      const response = await render(route);
      if (response.status !== 200 || !response.headers.get("content-type")?.includes("text/html"))
        throw Error("Unexpected SSR response " + response.status);
      html = await response.text();
    } finally {
      globalThis.fetch = offlineFetch;
    }
    if (replay?.unexpected.length)
      throw Error("Page requested unrecorded API data: " + replay.unexpected.join(", "));
    if (networkRequest) throw Error("Unexpected network dependency");
    const matches = publishedMatches(html);
    if (newProductPages.has(route)) {
      const page = newProducts.get(route);
      if (!matchesNewProductRoute(matches, route, page)) {
        throw Error("New product page rendered a different route or product");
      }
      const problems = newProductHtmlProblems(html, page);
      if (problems.length) throw Error("New product page lacks server HTML: " + problems.join(", "));
      if (!isDeepStrictEqual(canonicals(html), ["https://optika100.com" + route])) {
        throw Error("New product page must have one matching canonical");
      }
    } else if (brandPages.has(route)) {
      const problems = brandPageProblems(html, matches, route);
      if (problems.length) throw Error("Brand page lacks server HTML: " + problems.join(", "));
      if (!source || !isDeepStrictEqual(publishedMatches(source), matches)) changedRoutes.push(route);
    } else if (lensVariantPages.has(route)) {
      // У Plano страницы линейки нет: его загрузчик данных магазина не читает.
      const linePath = route.slice(0, route.lastIndexOf("/", route.length - 2) + 1);
      const line = manifest.files[routeFile(linePath)] ? await publishedLine(linePath) : null;
      const expected = lensVariantLoaderData(route, () => line);
      if (!matchesLensVariantRoute(matches, expected)) {
        throw Error("Lens variant page rendered a different route or data");
      }
      const problems = lensVariantHtmlProblems(html, route);
      if (problems.length) throw Error("Lens variant page lacks server HTML: " + problems.join(", "));
    } else if (lensLinePages.has(route)) {
      if (!matchesLensLineRoute(matches, route, lensLines)) {
        throw Error("Lens line page rendered a different route or data");
      }
      if (identity.test(html) || !isDeepStrictEqual(canonicals(html), ["https://optika100.com" + route])) {
        throw Error("Lens line page must have one matching canonical and no product identity");
      }
    } else if (source === undefined) {
      if (!matchesStandaloneRoute(matches, route)) {
        throw Error("Standalone page rendered a different route or has loader data");
      }
      if (
        identity.test(html) ||
        !isDeepStrictEqual(canonicals(html), ["https://optika100.com" + route])
      ) {
        throw Error("Standalone page must have one matching canonical and no product identity");
      }
    } else {
      const published = amendProgressiveMatches(
        amendStellestMatches(publishedMatches(source), route, stellest),
        route,
        progressive,
      );
      const newLanding = needsVariluxLines(published, route);
      const expected = amendVariluxMatches(published, route, () => publishedVariluxLines(parent, manifest));
      const changes = refreshPrices(expected, prices);
      for (const change of changes) priceChanges.set(change.id, { ...priceChanges.get(change.id), ...change });
      // Дата в карте сайта: у карточки — изменения её товара, у списка — любого из показанных.
      const own = Number(source.match(identity)?.[1]);
      if (own ? changes.some(({ id }) => id === own) : changes.length || newLanding) changedRoutes.push(route);
      if (!isDeepStrictEqual(expected, matches))
        throw Error("Route or catalog data changed");
      if (source.match(identity)?.[1] !== html.match(identity)?.[1])
        throw Error("Product identity changed");
      if (!isDeepStrictEqual(canonicals(source), canonicals(html)))
        throw Error("Canonical route changed");
    }
    if (route.startsWith("/catalog_") && catalogHtmlProblems(html).length)
      throw Error("Invalid catalog HTML");
    if (progressive && route === progressivePage
      && (!html.includes('id="progressive-guide"') || !html.includes("data-lens-line-id="))) {
      throw Error("Progressive guide or lens families missing from initial HTML");
    }
    if (!html.includes('type="module"') || !html.includes('id="$tsr-stream-barrier"'))
      throw Error("Missing hydration assets");
    const links = catalogLinks(html);
    for (const link of links)
      if (!allowed.has(link)) throw Error("Unknown catalog link: " + link);
    if (automaticPages.has(route)) automaticLinks.push([route, links]);
    const output = path.join("dist/client", file);
    await mkdir(path.dirname(output), { recursive: true });
    await writeFile(output, html);
    if (i % (count * 500) === 0)
      console.log("Rendering published routes:", i + 1, "/", routes.length);
  } catch (error) {
    if (!automaticPages.has(route)) throw Error("Offline render failed at " + route, { cause: error });
    skippedPages.push({ route, message: error.message });
    networkRequest = false;
  }
}
await writeFile(
  `generated/route-changes-${index}.json`,
  JSON.stringify({ changed: changedRoutes, links: automaticLinks, skipped: skippedPages }),
);
await writeFile(`generated/price-changes-${index}.json`, JSON.stringify([...priceChanges.values()]));
