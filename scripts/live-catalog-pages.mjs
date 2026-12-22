// Новые карточки публикуются вместе с обычным выпуском. Раньше их записывали вручную
// (capture-new-product-pages.mjs) и закрепляли хешами: оправы, заведённые в Bitrix после
// снимка 17.11.2026, неделями отдавали поисковикам пустую оболочку.
//
// Списки берём из файлов, которые сервер раз в час строит из всего каталога: поиск новых
// карточек стоит магазину трёх запросов, а не обхода разделов. Фиды Яндекса дают адреса, но
// пропускают товары без фото; их находим в store-state.json по id и коду.
import { setTimeout as delay } from "node:timers/promises";
import {
  expectedResponseKeys,
  galleryRequests,
  isNewProductPath,
  productRequests,
  validateNewProductCatalog,
} from "./new-product-published-catalog.mjs";

const ORIGIN = "https://optika100.com";
export const FEEDS = { spb: "/feeds/yandex-spb.yml", nvk: "/feeds/yandex-nvk.yml" };
const prefixes = { spb: "/catalog_s/", nvk: "/catalog_n/" };
const STATE_FILE = "/feeds/store-state.json";
const FEED_MAX_AGE_MS = 6 * 3600_000;
// Обрезанный или пустой фид не должен выглядеть как исчезнувший каталог.
const MIN_OFFERS = 500;
const MIN_STATE = 5000;
// Около четырёх минут запросов. Остальные карточки выйдут со следующим выпуском.
export const NEW_PAGE_LIMIT = 150;

const unescapeXml = (text) =>
  text.replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&quot;", '"').replaceAll("&apos;", "'").replaceAll("&amp;", "&");

/** Адреса товаров одного фида: путь карточки → id товара в Bitrix. */
export function feedProducts(xml, city, now = Date.now()) {
  const date = xml.match(/<yml_catalog\b[^>]*\bdate="([^"]+)"/)?.[1];
  const age = now - Date.parse(date);
  if (!xml.trimEnd().endsWith("</yml_catalog>")) throw Error(`фид ${city} оборван`);
  if (!(age > -FEED_MAX_AGE_MS && age < FEED_MAX_AGE_MS)) throw Error(`фид ${city} устарел: ${date}`);
  const products = new Map();
  for (const [, attributes, body] of xml.matchAll(/<offer\b([^>]*)>([\s\S]*?)<\/offer>/g)) {
    const id = Number(attributes.match(/\bid="(\d+)"/)?.[1]);
    const address = body.match(/<url>([^<]+)<\/url>/)?.[1];
    if (!Number.isSafeInteger(id) || id <= 0 || !address) throw Error(`фид ${city}: предложение без id или адреса`);
    const url = new URL(unescapeXml(address));
    const path = decodeURI(url.pathname);
    if (url.origin !== ORIGIN || !path.startsWith(prefixes[city])) throw Error(`фид ${city}: чужой адрес ${url.href}`);
    products.set(path, id);
  }
  if (products.size < MIN_OFFERS) throw Error(`фид ${city}: только ${products.size} товаров`);
  return products;
}

/** id → код и продаётся ли товар сейчас; проданные и выключенные тоже есть в файле. */
export function stateProducts(state, now = Date.now()) {
  if (state?.version !== 1 || !Array.isArray(state.products)) throw Error("store-state.json: неизвестный формат");
  const age = now - Date.parse(state.generatedAt);
  if (!(age > -FEED_MAX_AGE_MS && age < FEED_MAX_AGE_MS)) throw Error("store-state.json устарел: " + state.generatedAt);
  if (state.products.length < MIN_STATE) throw Error(`store-state.json: только ${state.products.length} товаров`);
  return new Map(
    state.products.map(([id, slug, price, , , inStock]) => [id, { slug, selling: inStock === true && price > 0 }]),
  );
}

export async function readLiveCatalog({ fetch = globalThis.fetch, origin = ORIGIN } = {}) {
  const get = async (file) => {
    const response = await fetch(new URL(file, origin), {
      headers: { "User-Agent": "o100-new-pages" },
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw Error(`${file}: HTTP ${response.status}`);
    return response;
  };
  const products = new Map();
  for (const [city, file] of Object.entries(FEEDS))
    for (const [path, id] of feedProducts(await (await get(file)).text(), city)) products.set(path, id);
  return { products, state: stateProducts(await (await get(STATE_FILE)).json()) };
}

const sectionOf = (path) => path.slice(0, path.lastIndexOf("/", path.length - 2) + 1);

/** Новую страницу можно добавить только внутрь опубликованного раздела и не поверх редиректа. */
export function canPublish(path, { routes, retired = [], redirects = new Set() }) {
  const section = sectionOf(path);
  return (
    isNewProductPath(path) &&
    !routes.includes(path) &&
    !redirects.has(path) &&
    !retired.includes(path) &&
    routes.includes(section) &&
    !retired.includes(section)
  );
}

/**
 * Товары в продаже без своей страницы: { id, slug, path }. Адрес товара без фото
 * неизвестен (path = null): его даёт карточка API. pages — опубликованные карточки: адрес → id.
 */
export function missingProducts({ products, state }, { pages, routes }) {
  const published = new Set(routes);
  const pageIds = new Set(pages.values());
  const feedIds = new Set(products.values());
  const missing = [];
  for (const [path, id] of products)
    if (!published.has(path)) missing.push({ id, slug: path.split("/").at(-2), path });
  for (const [id, { slug, selling }] of state)
    if (selling && !pageIds.has(id) && !feedIds.has(id)) missing.push({ id, slug, path: null });
  return missing.sort((a, b) => a.id - b.id);
}

/**
 * Ответы API для новых карточек: ровно те запросы, что делает загрузчик маршрута.
 * Не чаще одного запроса в секунду; карточка с неожиданным ответом пропускается.
 */
export async function captureLivePages(
  missing,
  { parent, backend, site, fetch = globalThis.fetch, pause = delay, limit = NEW_PAGE_LIMIT, report = console.warn },
) {
  const cache = new Map();
  let started = 0;
  async function read(key) {
    if (cache.has(key)) return cache.get(key);
    if (started) await pause(Math.max(1, started + 1000 - Date.now()));
    started = Date.now();
    const response = await fetch(`${ORIGIN}/api/store/${key}`, {
      headers: { accept: "application/json", "User-Agent": "o100-new-pages" },
      redirect: "error",
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) throw Error(`HTTP ${response.status} для ${key}`);
    const value = await response.json();
    cache.set(key, value);
    return value;
  }

  // Код без адреса ищем в обоих каталогах; решает совпадение id.
  async function resolvePath({ id, slug }) {
    for (const city of ["spb", "nvk"]) {
      const key = `product.php?slug=${encodeURIComponent(slug)}&city=${city}`;
      const product = await read(key).catch((error) => {
        if (/^HTTP 404 /.test(error.message)) return null;
        throw error;
      });
      if (product?.id === id && typeof product.canonicalPath === "string") return product.canonicalPath;
    }
    throw Error("карточка не найдена ни в одном каталоге");
  }

  const capturedAt = new Date().toISOString();
  const pages = [];
  const seen = new Set();
  for (const item of missing.slice(0, limit)) {
    try {
      const path = item.path ?? (await resolvePath(item));
      if (!canPublish(path, site)) throw Error("раздел не опубликован или адрес занят: " + path);
      if (seen.has(path)) throw Error("адрес уже занят другим товаром: " + path);
      const requests = productRequests(path);
      const responses = { [requests.product]: await read(requests.product), [requests.related]: await read(requests.related) };
      for (const key of galleryRequests(responses[requests.related].products ?? [], requests.city))
        responses[key] = await read(key);
      const page = {
        path,
        productId: item.id,
        responses: Object.fromEntries(expectedResponseKeys(path, responses).map((key) => [key, responses[key]])),
      };
      // Та же проверка, что у записи вручную: id, адрес, название и цена на месте.
      validateNewProductCatalog({ parent, backend, capturedAt, pages: [page] }, backend, parent);
      seen.add(path);
      pages.push(page);
    } catch (error) {
      report(`Новая карточка пропущена: ${item.id} ${item.slug}: ${error.message}`);
    }
  }
  if (missing.length > limit)
    report(`Новых карточек ${missing.length}, в этот выпуск входят ${limit}; остальные выйдут со следующим.`);
  return { parent, backend, capturedAt, pages };
}

/**
 * Готовая страница не должна ссылаться на карточку без страницы. Убираем карточки, чьи
 * ссылки ведут на пропущенные, пока список не перестанет меняться.
 */
export function linkClosure(links, allowed) {
  const kept = new Map(links);
  for (let changed = true; changed; ) {
    changed = false;
    for (const [path, targets] of kept) {
      if (targets.every((target) => allowed.has(target) || kept.has(target))) continue;
      kept.delete(path);
      changed = true;
    }
  }
  return [...kept.keys()].sort();
}
