import { isDeepStrictEqual } from "node:util";
import {
  lensVariantCanonicalPath,
  lensVariantPaths,
  parseLensVariantPath,
  STELLEST_PLANO_PATH,
} from "../src/lib/lens-variant-pages.ts";

// Страницы вариантов линеек очковых линз (дизайнер, правка 10, 28.12.2026):
// /catalog_s/linzy_dlya_ochkov/lineyka/<линейка>/<вариант>/. Данные страницы — карточка линейки
// из уже опубликованной страницы этой линейки (с ценами ночного обновления), отдельного файла
// данных нет. Любой офлайн-выпуск добавляет страницы вариантов, которых ещё нет: и первые 88,
// и те, что позже появятся в базе. Исчезнувший вариант страницу не удаляет: она сообщает,
// что вариант не заказывается, и ведёт на линейку.
export const lensVariantRouteId = "/catalog_s/linzy_dlya_ochkov/lineyka/$line_/$variant";
export const stellestListing = "/stellest-katalog-s-linzami/";
/** Столько новых страниц вариантов за выпуск — уже похоже на сбой списка линеек. */
export const LENS_VARIANT_LIMIT = 200;

export const isLensVariantPath = (route) => Boolean(parseLensVariantPath(route));

/** Карточка линейки из данных её опубликованной страницы. */
export function publishedLensLine(matches) {
  const line = matches.at(-1)?.data?.line;
  if (!line || typeof line.id !== "string" || typeof line.title !== "string" || !Array.isArray(line.filterVariants))
    throw Error("Published lens line page has no line card");
  return line;
}

/** Страницы вариантов, которых ещё нет среди опубликованных адресов. */
export function missingLensVariantPaths(lines, routes) {
  const published = new Set(routes);
  const wanted = lines.flatMap((line) => lensVariantPaths(line));
  if (published.has(stellestListing)) wanted.push(STELLEST_PLANO_PATH);
  if (new Set(wanted).size !== wanted.length) throw Error("Lens variant pages share an address");
  return wanted.filter((route) => !published.has(route)).sort();
}

/** Данные загрузчика новой страницы варианта, как их отдаёт маршрут на сервере. */
export function lensVariantLoaderData(route, readLine) {
  if (route === STELLEST_PLANO_PATH) return { line: null, city: "spb" };
  const parsed = parseLensVariantPath(route);
  const line = parsed && readLine(parsed.linePath);
  if (!line || !lensVariantPaths(line).includes(route)) throw Error("No published lens line for " + route);
  return { line, city: "spb" };
}

/** Новая страница: корень без данных и одна страница варианта с карточкой своей линейки. */
export function matchesLensVariantRoute(matches, data) {
  const leaf = matches.at(-1);
  return matches.length === 2
    && matches[0].id === "__root__/" && matches[0].data === undefined
    && typeof leaf.id === "string" && leaf.id.startsWith(lensVariantRouteId + "/")
    && isDeepStrictEqual(leaf.data, data);
}

/** Требования к серверному HTML новой страницы варианта. */
export function lensVariantHtmlProblems(html, route) {
  const problems = [];
  const canonicals = [...html.matchAll(/<link\b[^>]*rel="canonical"[^>]*href="([^"]+)"/gi)].map(([, href]) => href);
  if (canonicals.length !== 1 || canonicals[0] !== "https://optika100.com" + lensVariantCanonicalPath(route))
    problems.push("canonical");
  if (/<meta\b[^>]*name="robots"/i.test(html)) problems.push("robots");
  if ((html.match(/<h1\b/gi) ?? []).length !== 1) problems.push("h1");
  if (/data-catalog-product-id=/.test(html)) problems.push("product identity");
  // У варианта из списка линеек цена стоит в готовом HTML; Plano читает её в браузере.
  if (route !== STELLEST_PLANO_PATH && !/data-lens-variant-price[^>]*>(?:(?!<\/div>)[\s\S])*₽/.test(html)) problems.push("price");
  return problems;
}
