import type { LoaderResult } from "@/lib/catalog-route";

export const NOT_FOUND_TITLE = "Страница не найдена · ОПТИКА 100%";

/**
 * Адрес вида /catalog_s/<раздел>/<что-то>/: товара нет, и как раздел API отвечает 404
 * («Bitrix API 404 for catalog page»). Это ненайденная страница, а не сбой связи.
 */
export function isMissingCatalogPage(result: LoaderResult): boolean {
  return result.state === "error" && /^Bitrix API 404\b/.test(result.message);
}
