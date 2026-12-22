import { readFileSync } from "node:fs";

// Первая публикация карточек товаров, появившихся в Bitrix после последнего снимка API
// (ZEISS MyoCare и MyoCare S, ТЗ SEO-специалиста 18.12.2026; оправы обоих городов из
// проверки объявлений 21.12.2026). Их пока отдаёт
// /local/tools/o100-product-fallback.php — оболочка без H1, цены и разметки Product.
// Снимок для полной сборки не собирается с 18.11, поэтому страница рендерится офлайн
// настоящим загрузчиком маршрута /catalog_s/$ или /catalog_n/$ на проверенных ответах API, записанных
// не раньше чем за сутки и привязанных к опубликованным frontend и backend.
// Последующие выпуски берут данные этих страниц из уже опубликованного HTML.
export const newProductDataFile = "deploy/new-product-published-catalog.json";
export const newProductRouteId = "/catalog_s/$";
/** Маршрут карточки по городу: адрес /catalog_n/… — каталог Новокузнецка. */
export const newProductRouteIds = { spb: "/catalog_s/$", nvk: "/catalog_n/$" };
export const apiOrigin = "https://optika100.com";
const apiPrefix = "/api/store/";
const pathPattern = /^\/catalog_[sn]\/(?:[a-z0-9_]+\/){2,}$/;

export function isNewProductPath(route) {
  return typeof route === "string" && pathPattern.test(route) && !route.includes("/lineyka/");
}

/** Город каталога по адресу карточки. */
export function newProductCity(route) {
  if (!isNewProductPath(route)) throw Error("Not a catalog product path: " + route);
  return route.startsWith("/catalog_n/") ? "nvk" : "spb";
}

// Товар прямо в категории (/catalog_s/futlyary/<код>/) открывает маршрут $category/$slug внутри
// макета $category; товар в подразделе — общий маршрут $.
const isShortPath = (route) => route.split("/").filter(Boolean).length === 3;

/** Загрузчик этого маршрута рендерит карточку по этому адресу. */
export function isNewProductRoute(routeId, route) {
  if (!isNewProductPath(route)) return false;
  const splat = newProductRouteIds[newProductCity(route)];
  return isShortPath(route) ? [splat + "category", splat + "category/$slug"].includes(routeId) : routeId === splat;
}

/** Те же запросы, что делает загрузчик /catalog_s/$ или /catalog_n/$ для карточки (getProduct + getRelated). */
export function productRequests(route) {
  const city = newProductCity(route);
  const segments = route.split("/").filter(Boolean).slice(1);
  const slug = segments.at(-1);
  const section = segments.at(-2);
  return {
    slug,
    section,
    city,
    sectionPath: segments.slice(0, -1).join("/"),
    product: `product.php?slug=${encodeURIComponent(slug)}&city=${city}&section=${encodeURIComponent(section)}`,
    // getRelated(section, slug, 4, city) → getProducts(section, { limit: 8, city }).
    related: "products.php?" + new URLSearchParams({ category: section, limit: "8", city }),
  };
}

/** Догрузка галерей похожих товаров с одной фотографией, как в hydrateProductGalleries. */
export function galleryRequests(products, city = "spb") {
  const missing = products.filter((product) => {
    const images = Array.isArray(product?.images)
      ? product.images.filter((image) => typeof image === "string" && image.trim())
      : [];
    return images.length < 2;
  });
  const requests = [];
  for (let index = 0; index < missing.length; index += 40) {
    const slugs = missing.slice(index, index + 40).map((product) => product.slug).join(",");
    requests.push("galleries.php?" + new URLSearchParams({ slugs, city }));
  }
  return requests;
}

/** Ключи ответов, которые должна содержать запись страницы, в порядке запросов. */
export function expectedResponseKeys(route, responses) {
  const { product, related, city } = productRequests(route);
  const products = responses?.[related]?.products;
  return [product, related, ...(Array.isArray(products) ? galleryRequests(products, city) : [])];
}

function validPage(page) {
  if (!page || typeof page !== "object" || !isNewProductPath(page.path)) return false;
  const { slug, product, related } = productRequests(page.path);
  const responses = page.responses;
  if (!responses || typeof responses !== "object" || Array.isArray(responses)) return false;
  const keys = expectedResponseKeys(page.path, responses);
  if (Object.keys(responses).sort().join("\n") !== [...keys].sort().join("\n")) return false;
  const item = responses[product];
  return Number.isInteger(page.productId) && page.productId > 0
    && item && typeof item === "object" && !("error" in item)
    && item.id === page.productId && item.slug === slug && item.canonicalPath === page.path
    && typeof item.name === "string" && item.name.trim()
    && Number.isFinite(item.price) && item.price > 0
    && Array.isArray(responses[related]?.products)
    && keys.slice(2).every((key) => responses[key] && typeof responses[key].galleries === "object");
}

export function validateNewProductCatalog(data, backendSha, parentSha, now = Date.now()) {
  const { backend, parent, capturedAt, pages } = data ?? {};
  const age = now - Date.parse(capturedAt);
  if (backend !== backendSha || parent !== parentSha || !(age >= 0 && age < 24 * 3600000)
    || !Array.isArray(pages) || !pages.length || !pages.every(validPage)
    || new Set(pages.map(({ path }) => path)).size !== pages.length
    || new Set(pages.map(({ productId }) => productId)).size !== pages.length) {
    throw Error("Invalid reviewed new product data");
  }
  return new Map(pages.map((page) => [page.path, page]));
}

export function loadNewProductCatalog(backendSha, parentSha, enabled = process.env.O100_NEW_PRODUCT_CATALOG === "1") {
  if (!enabled) return null;
  // Сборка кладёт в отдельный файл записанные вручную и найденные автоматически карточки.
  const file = process.env.O100_NEW_PRODUCT_FILE || newProductDataFile;
  return validateNewProductCatalog(JSON.parse(readFileSync(file, "utf8")), backendSha, parentSha);
}

export function newProductPaths(pages) {
  return pages ? [...pages.keys()].sort() : [];
}

/** Ответы API только из записи этой страницы; любой другой запрос — ошибка рендера. */
export function newProductReplay(page) {
  const unexpected = [];
  const fetch = async (input, init) => {
    const request = new Request(input, init);
    const target = new URL(request.url);
    const key = target.pathname.startsWith(apiPrefix) ? target.pathname.slice(apiPrefix.length) + target.search : null;
    if (target.origin !== apiOrigin || request.method !== "GET" || key === null
      || !Object.hasOwn(page.responses, key)) {
      unexpected.push(request.method + " " + target.href);
      throw Error("Network request during offline rendering");
    }
    return new Response(JSON.stringify(page.responses[key]), {
      status: 200,
      headers: { "content-type": "application/json; charset=utf-8" },
    });
  };
  return { fetch, unexpected };
}

/** Отрисован маршрут каталога своего города с карточкой именно этого товара. */
export function matchesNewProductRoute(matches, route, page) {
  const leaf = matches.at(-1);
  const product = leaf?.data?.data?.product;
  const splat = newProductRouteIds[newProductCity(route)];
  const nested = isShortPath(route);
  return matches.length === (nested ? 3 : 2)
    && matches[0].id === "__root__/" && matches[0].data === undefined
    && (!nested || matches[1].id.startsWith(splat + "category/"))
    && typeof leaf.id === "string" && leaf.id.startsWith(splat + (nested ? "category/$slug/" : "/"))
    && leaf.data.kind === "product"
    && leaf.data.sectionPath === productRequests(route).sectionPath
    && product?.id === page.productId && product.canonicalPath === route
    && Array.isArray(leaf.data.data.related);
}

const ldJson = /<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;

/** Что SEO-специалист проверяет в серверном HTML: H1, цена, разметка Product/Offer. */
export function newProductHtmlProblems(html, page) {
  const problems = [];
  if (html.match(/data-catalog-product-id=["'](\d+)["']/)?.[1] !== String(page.productId)) problems.push("product identity");
  if (!/<h1\b/i.test(html)) problems.push("h1");
  const offers = [];
  for (const [, body] of html.matchAll(ldJson)) {
    try {
      const nodes = [JSON.parse(body)].flat().flatMap((node) => node?.["@graph"] ?? [node]);
      for (const node of nodes) if (node?.["@type"] === "Product") offers.push(...[node.offers].flat());
    } catch {
      problems.push("invalid JSON-LD");
    }
  }
  if (!offers.some((offer) => offer?.["@type"] === "Offer" && Number(offer.price) > 0)) problems.push("Product/Offer JSON-LD");
  return problems;
}
