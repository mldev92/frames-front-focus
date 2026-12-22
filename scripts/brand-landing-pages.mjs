// Страницы брендов оправ (/catalog_[sn]/opravy/<бренд>/): новые адреса публикуются с обычным
// выпуском, а список моделей на всех таких страницах каждый раз берётся из магазина, поэтому
// в HTML попадают новые модели и актуальное число позиций. Состав задаёт
// src/data/frame-brand-landings.ts.
import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { frameBrandPaths } from "../src/data/frame-brand-landings.ts";

const ORIGIN = "https://optika100.com";
export { frameBrandPaths };

/** Запрос загрузчика страницы бренда без отборов (getCatalogPage: порядок параметров тот же). */
export function brandRequest({ city, brand }) {
  const params = new URLSearchParams({ category: "opravy", v2: "1", facets: "1", page: "1", limit: "24" });
  if (city !== "spb") params.set("city", city);
  params.set("brand", brand);
  return "products.php?" + params;
}

/** Данные страницы: только товары этого бренда со своей страницей. Пустой ответ — ошибка. */
export function reviewBrandData(data, { brand, path }, published) {
  if (!data || !Array.isArray(data.products) || !Number.isInteger(data.total) || data.total < 1)
    throw Error("пустой список моделей");
  if (data.products.some((product) => product.brand !== brand)) throw Error("в списке другой бренд");
  const prefix = path.slice(0, "/catalog_s/".length);
  const products = data.products.filter(
    ({ canonicalPath, price }) => canonicalPath?.startsWith(prefix) && published.has(canonicalPath) && price > 0,
  );
  if (!products.length) throw Error("ни у одной модели нет страницы");
  return { ...data, products };
}

export async function captureBrandPages({ parent, backend, published, routes, fetch = globalThis.fetch, pause = delay, report = console.warn }) {
  const pages = [];
  for (const entry of frameBrandPaths()) {
    if (pages.length) await pause(1000);
    const key = brandRequest(entry);
    try {
      const response = await fetch(`${ORIGIN}/api/store/${key}`, {
        headers: { accept: "application/json", "User-Agent": "o100-brand-pages" },
        redirect: "error",
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) throw Error("HTTP " + response.status);
      pages.push({ path: entry.path, responses: { [key]: reviewBrandData(await response.json(), entry, published) } });
    } catch (error) {
      // Опубликованная страница сохранит прежний список; новую без данных собрать нельзя.
      if (!routes.includes(entry.path)) throw Error(`Страница бренда ${entry.path} не собрана: ${error.message}`);
      report(`Список моделей на странице бренда не обновлён: ${entry.path}: ${error.message}`);
    }
  }
  return { parent, backend, capturedAt: new Date().toISOString(), pages };
}

export function loadBrandPages(backend, parent, file = process.env.O100_BRAND_PAGES_FILE, now = Date.now()) {
  if (!file) return new Map();
  const data = JSON.parse(readFileSync(file, "utf8"));
  const age = now - Date.parse(data.capturedAt);
  const known = new Map(frameBrandPaths().map((entry) => [entry.path, entry]));
  if (data.parent !== parent || data.backend !== backend || !(age >= 0 && age < 24 * 3600_000)
    || !data.pages.every(({ path, responses }) => known.has(path) && Object.keys(responses).join() === brandRequest(known.get(path))))
    throw Error("Invalid brand page data");
  return new Map(data.pages.map((page) => [page.path, page]));
}

/** Адрес открывает маршрут $category/$slug внутри макета $category. */
export const brandRouteId = (path) => path.slice(0, "/catalog_s/".length) + "$category/$slug";

const json = /<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/gi;

/** Требования SEO к серверному HTML страницы бренда. */
export function brandPageProblems(html, matches, path) {
  const problems = [];
  const leaf = matches.at(-1);
  if (matches.length !== 3 || !leaf.id.startsWith(brandRouteId(path) + "/") || leaf.data?.kind !== "catalog"
    || leaf.data.result?.state !== "ok" || `/${path.split("/")[1]}/${leaf.data.sectionPath}/` !== path) problems.push("маршрут");
  const canonicals = [...html.matchAll(/<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"/gi)].map(([, href]) => href);
  if (canonicals.length !== 1 || canonicals[0] !== "https://optika100.com" + path) problems.push("canonical");
  const robots = [...html.matchAll(/<meta\b[^>]*name="robots"[^>]*content="([^"]*)"/gi)].map(([, content]) => content);
  if (robots.join() !== "index, follow") problems.push("robots");
  if ((html.match(/<h1\b/gi) ?? []).length !== 1) problems.push("h1");
  const schemas = [...html.matchAll(json)].map(([, body]) => JSON.parse(body));
  if (schemas.find((item) => item["@type"] === "BreadcrumbList")?.itemListElement?.length !== 3) problems.push("BreadcrumbList");
  if (!schemas.find((item) => item["@type"] === "ItemList")?.itemListElement?.length) problems.push("ItemList");
  return problems;
}
