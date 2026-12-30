import { readFileSync } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { publishedMatches, routeFile } from "./published-page.mjs";
import { readPriceFile, refreshPrices } from "./price-refresh.mjs";
import { amendStellestMatches, loadStellestCatalog } from "./stellest-published-catalog.mjs";
import { amendProgressiveMatches, loadProgressiveCatalog } from "./progressive-published-catalog.mjs";
import { isLensLinePath, lensLineLoaderData, lensLineRouteId, loadLensLineCatalog } from "./lens-line-published-catalog.mjs";
import { isNewProductRoute, loadNewProductCatalog } from "./new-product-published-catalog.mjs";
import { loadBrandPages } from "./brand-landing-pages.mjs";
import { isLensVariantPath, lensVariantLoaderData, lensVariantRouteId, publishedLensLine } from "./lens-variant-published-pages.mjs";
import { amendVariluxMatches, publishedVariluxLines } from "./varilux-landing-published-page.mjs";

const parent = process.env.O100_PUBLISHED_DIR;
const manifest = JSON.parse(readFileSync(path.join(parent, "release-manifest.json")));
const cache = new Map();
const stellest = loadStellestCatalog(process.env.O100_BACKEND_SHA);
const progressive = loadProgressiveCatalog(process.env.O100_BACKEND_SHA, manifest.frontendSha);
const lensLines = loadLensLineCatalog(process.env.O100_BACKEND_SHA, manifest.frontendSha);
const newProducts = loadNewProductCatalog(process.env.O100_BACKEND_SHA, manifest.frontendSha);
const brandPages = loadBrandPages(process.env.O100_BACKEND_SHA, manifest.frontendSha);
const prices = readPriceFile(process.env.O100_PRICE_FILE);
function page(pathname) {
  if (cache.has(pathname)) return cache.get(pathname);
  const file = routeFile(pathname);
  const bytes = readFileSync(path.join(parent, file));
  if (createHash("sha256").update(bytes).digest("hex") !== manifest.files[file])
    throw Error("Published page changed: " + file);
  const matches = amendVariluxMatches(
    amendProgressiveMatches(
      amendStellestMatches(publishedMatches(bytes.toString("utf8")), pathname, stellest),
      pathname,
      progressive,
    ),
    pathname,
    () => publishedVariluxLines(parent, manifest),
  );
  refreshPrices(matches, prices);
  if (cache.size >= 32) cache.delete(cache.keys().next().value);
  cache.set(pathname, matches);
  return matches;
}

// Роутер создаётся на каждый запрос, а объекты маршрутов общие на весь процесс: обёртка
// ставится на исходный загрузчик, а не поверх прежней, иначе слои копятся до переполнения стека.
const originalLoaders = new WeakMap();

globalThis.o100PublishedLoaders = (router) => {
  for (const route of Object.values(router.looseRoutesById)) {
    if (!route.options.loader) continue;
    if (!originalLoaders.has(route)) originalLoaders.set(route, route.options.loader);
    const loader = originalLoaders.get(route);
    route.options.loader = (context) => {
      const { location } = context;
      // Новые страницы линеек ещё не опубликованы: их данные — из проверенного файла.
      if (lensLines && route.id === lensLineRouteId && isLensLinePath(location.pathname))
        return lensLineLoaderData(location.pathname, lensLines);
      // Новая страница варианта линейки: карточка линейки из её опубликованной страницы
      // (с ценами этого выпуска). Опубликованная страница варианта идёт общим путём ниже.
      if (route.id === lensVariantRouteId && isLensVariantPath(location.pathname)
        && !manifest.files[routeFile(location.pathname)])
        return lensVariantLoaderData(location.pathname, (linePath) => publishedLensLine(page(linePath)));
      // Новые карточки: настоящий загрузчик на записанных ответах API (их подставляет
      // published-render), цены — как у опубликованных страниц, из файла ночного обновления.
      if (newProducts && newProducts.has(location.pathname) && isNewProductRoute(route.id, location.pathname)) {
        return Promise.resolve(loader(context)).then((data) => {
          refreshPrices([{ data }], prices);
          return data;
        });
      }
      // Страницы брендов: настоящий загрузчик на списке моделей, записанном перед сборкой.
      // Макет $category данных магазина не читает, его загрузчик выполняется как есть.
      if (brandPages.has(location.pathname)) {
        return Promise.resolve(loader(context)).then((data) => {
          refreshPrices([{ data }], prices);
          return data;
        });
      }
      const id = router
        .matchRoutes(location.pathname, location.search)
        .find((m) => m.routeId === route.id)?.id;
      const match = page(location.pathname).find((m) => m.id === id);
      if (!match) throw Error("No published loader for " + location.pathname + " " + route.id);
      return match.data;
    };
  }
};
