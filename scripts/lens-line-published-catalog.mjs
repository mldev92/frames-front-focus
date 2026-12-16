import { readFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import {
  LENS_LINE_SECTION_PATH,
  lensLinePath,
  lensLineSlugCollisions,
} from "../src/lib/lens-line-pages.ts";

// Первая публикация страниц линеек очковых линз (дизайнер 16.12.2026) без снимка API:
// проверенный список lens_lines.php?city=spb, привязанный к опубликованным frontend и backend.
// Последующие выпуски берут данные этих страниц из уже опубликованного HTML.
export const lensLineDataFile = "deploy/lens-line-published-catalog.json";
export const lensLineRouteId = "/catalog_s/linzy_dlya_ochkov/lineyka/$line";
export const lensLineListing = "/catalog_s/linzy_dlya_ochkov/";
const pathPattern = /^\/catalog_s\/linzy_dlya_ochkov\/lineyka\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/;

function validCard(card) {
  return card && typeof card === "object"
    && typeof card.id === "string" && card.id
    && typeof card.title === "string" && card.title.trim()
    && typeof card.supplier === "string"
    && (card.fromPriceRub === null || (Number.isFinite(card.fromPriceRub) && card.fromPriceRub > 0))
    && Array.isArray(card.indexes) && Array.isArray(card.designs) && Array.isArray(card.variantLabels)
    && ["warehouse", "order"].includes(card.availability);
}

export function validateLensLineCatalog(data, backendSha, parentSha, now = Date.now()) {
  const { backend, parent, capturedAt, cards } = data ?? {};
  const age = now - Date.parse(capturedAt);
  if (backend !== backendSha || parent !== parentSha || !(age >= 0 && age < 24 * 3600000)
    || !Array.isArray(cards) || !cards.length || !cards.every(validCard)
    || new Set(cards.map(({ id }) => id)).size !== cards.length
    || lensLineSlugCollisions(cards).length
    || !cards.every((card) => pathPattern.test(lensLinePath(card)))) {
    throw Error("Invalid reviewed lens line catalog data");
  }
  return cards;
}

export function loadLensLineCatalog(backendSha, parentSha, enabled = process.env.O100_LENS_LINE_CATALOG === "1") {
  if (!enabled) return null;
  return validateLensLineCatalog(JSON.parse(readFileSync(lensLineDataFile, "utf8")), backendSha, parentSha);
}

export function lensLinePaths(cards) {
  return cards ? cards.map(lensLinePath).sort() : [];
}

export function isLensLinePath(route) {
  return pathPattern.test(route) && route.startsWith(LENS_LINE_SECTION_PATH);
}

/** Данные загрузчика страницы линейки, как их отдаёт маршрут на сервере. */
export function lensLineLoaderData(route, cards) {
  const line = cards?.find((card) => lensLinePath(card) === route);
  if (!line) throw Error("No reviewed lens line for " + route);
  return { line, city: "spb" };
}

/** Новая страница: корень без данных и одна страница линейки с проверенными данными. */
export function matchesLensLineRoute(matches, route, cards) {
  const leaf = matches.at(-1);
  return matches.length === 2
    && matches[0].id === "__root__/" && matches[0].data === undefined
    && typeof leaf.id === "string" && leaf.id.startsWith(lensLineRouteId + "/")
    && isDeepStrictEqual(leaf.data, lensLineLoaderData(route, cards));
}
