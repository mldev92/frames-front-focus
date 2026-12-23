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
}

const isRegion = (value: unknown): value is RegionCode => value === "nvk" || value === "spb" || value === "all";

const CRAWLER =
  /bot|crawl|spider|slurp|yandex(?!search|browser)|google-|googleother|mediapartners|lighthouse|headless|facebookexternalhit|preview/i;

/** Поисковых роботов не переводим: новокузнецкие страницы должны оставаться в поиске. */
export const isCrawler = (userAgent: string) => CRAWLER.test(userAgent);

/** Что сделать с ответом: выбрать регион и, для каталога Новокузнецка, перейти в общий каталог. */
export function visitorRegionAction(
  pathname: string,
  { region, href }: VisitorRegion,
): { region: RegionCode; leaveNvkCatalog: boolean; href: string | null } | null {
  if (!isRegion(region)) return null;
  // Прямая ссылка на каталог СПб: регион меняет только ответ посетителя на плашке «Ваш город …?».
  if (pathname.startsWith("/catalog_s/")) return null;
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

/**
 * Плашка «Ваш город …?» при первом визите (дизайнер 14.12.2026, п. 2; владелец 23.12.2026: город
 * по геопозиции — Санкт-Петербург или Новокузнецк, иначе «Вся Россия»). Пока посетитель не ответил,
 * в хранилище лежит «pending:<регион>», после ответа или крестика — «done».
 */
export const REGION_PROMPT_KEY = "o100-region-prompt-v1";

export const regionPromptQuestion = (region: RegionCode) =>
  region === "nvk"
    ? "Ваш город — Новокузнецк?"
    : region === "spb"
      ? "Ваш город — Санкт-Петербург?"
      : "Ваш регион — Вся Россия?";

export const pendingRegionPrompt = (region: RegionCode) => `pending:${region}`;

/**
 * С чего начать визит: «lookup» — новый посетитель, узнаём город и спрашиваем; регион — вопрос уже
 * задан, но ответа не было (страницу перезагрузили); null — не спрашиваем. Посетителей, выбравших
 * регион до появления плашки, и роботов не трогаем.
 */
export function regionPromptStart(
  visit: Visit,
  saved: string | null,
): "lookup" | RegionCode | null {
  if (isCrawler(visit.userAgent) || saved === "done") return null;
  const pending = saved?.startsWith("pending:") ? saved.slice("pending:".length) : null;
  if (isRegion(pending)) return pending;
  return visit.hasSavedRegion ? null : "lookup";
}

/**
 * О каком регионе спросить после ответа сервера: о найденном, а без уверенного ответа — о том,
 * что показан сейчас («Вся Россия» по умолчанию).
 */
export const regionToAsk = (detected: unknown, shown: RegionCode): RegionCode =>
  isRegion(detected) ? detected : shown;
