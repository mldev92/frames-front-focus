import type { LensLineCard } from "@/lib/api/lens-recommend";
import type { CityCode } from "@/lib/store/city";

/**
 * Последний загруженный список линеек в браузере. Возврат со страницы линейки
 * в каталог рисует карточки сразу (фильтры и прокрутка не теряются). Пишется
 * только из эффектов браузера, поэтому сервер и первая гидратация его не видят.
 */
const cache = new Map<CityCode, LensLineCard[]>();

export function cachedLensLines(city: CityCode): LensLineCard[] | undefined {
  return typeof window === "undefined" ? undefined : cache.get(city);
}

export function rememberLensLines(city: CityCode, lines: LensLineCard[]): void {
  if (typeof window !== "undefined") cache.set(city, lines);
}
