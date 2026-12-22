import type { RegionCode } from "@/lib/store/city";

/**
 * Регион нового посетителя (владелец 22.12.2026): кто не из Санкт-Петербурга и не из Новокузнецка,
 * видит «Вся Россия», каталог Новокузнецка открывается только в своём регионе.
 * Отдельный файл: city.ts и bitrix.ts входят в закреплённые данные выпуска витрины.
 */
export interface VisitorRegion {
  /** null — уверенности нет: оставляем посетителя там, где он есть. */
  region: RegionCode | null;
  /** Та же карточка в общем каталоге, если посетитель открыл товар Новокузнецка. */
  href: string | null;
}

interface Visit {
  hasSavedRegion: boolean;
  userAgent: string;
  pathname: string;
}

const CRAWLER =
  /bot|crawl|spider|slurp|yandex(?!search|browser)|google-|googleother|mediapartners|lighthouse|headless|facebookexternalhit|preview/i;

/** Поисковых роботов не переводим: новокузнецкие страницы должны оставаться в поиске. */
export const isCrawler = (userAgent: string) => CRAWLER.test(userAgent);

/** Регион узнаём один раз — у нового посетителя. Прямая ссылка на каталог СПб в подсказке не нуждается. */
export const needsVisitorRegion = ({ hasSavedRegion, userAgent, pathname }: Visit) =>
  !hasSavedRegion && !isCrawler(userAgent) && !pathname.startsWith("/catalog_s/");

/** Что сделать с ответом: выбрать регион и, для каталога Новокузнецка, перейти в общий каталог. */
export function visitorRegionAction(
  pathname: string,
  { region, href }: VisitorRegion,
): { region: RegionCode; leaveNvkCatalog: boolean; href: string | null } | null {
  if (region !== "nvk" && region !== "spb" && region !== "all") return null;
  if (!pathname.startsWith("/catalog_n/")) return { region, leaveNvkCatalog: false, href: null };
  if (region === "nvk") return null;
  return { region, leaveNvkCatalog: true, href: href?.startsWith("/catalog_s/") ? href : null };
}

/**
 * Выбрал ли посетитель регион сам, пока ждали ответа. Страница каталога Новокузнецка
 * записывает город «nvk» при открытии — это не выбор посетителя.
 */
export const visitorChoseRegion = (pathname: string, before: RegionCode, now: RegionCode) =>
  now !== before && !(now === "nvk" && pathname.startsWith("/catalog_n/"));
