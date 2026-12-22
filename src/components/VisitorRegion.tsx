import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { apiFetch } from "@/lib/api/security";
import { regionalLocationHref } from "@/lib/city-routing";
import { useCityStore, type RegionCode } from "@/lib/store/city";
import {
  needsVisitorRegion,
  visitorChoseRegion,
  visitorRegionAction,
  type VisitorRegion as Detected,
} from "@/lib/visitor-region";

const BASE = (import.meta.env.VITE_BITRIX_API as string | undefined)?.replace(/\/$/, "") ?? "";
const RETURN_KEY = "o100-nvk-return";
/** Позже этого страницу не меняем: посетитель уже читает её. */
const LOOKUP_TIMEOUT_MS = 3_000;

// Читаем до первых эффектов: страница каталога сама записывает свой город в это хранилище.
const hasSavedRegion = (() => {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem("o100-city-v2") !== null;
  } catch {
    return true;
  }
})();

let started = false;

/** Новокузнецкая страница, с которой посетителя только что перевели; показываем один раз. */
function takeReturnHref() {
  const saved = window.sessionStorage.getItem(RETURN_KEY);
  if (!saved) return null;
  window.sessionStorage.removeItem(RETURN_KEY);
  const { href, region } = JSON.parse(saved) as { href: string; region: RegionCode };
  // Прежняя страница могла записать свой город уже после выбора региона — возвращаем выбранный.
  useCityStore.getState().setRegion(region);
  return href.startsWith("/catalog_n/") ? href : null;
}

async function applyVisitorRegion() {
  const { pathname } = window.location;
  const before = useCityStore.getState().region;
  const query = pathname.startsWith("/catalog_n/") ? `?${new URLSearchParams({ path: pathname })}` : "";
  const response = await apiFetch(`${BASE}/api/store/visitor_region.php${query}`, {
    signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
  });
  if (!response.ok) return;
  const action = visitorRegionAction(pathname, (await response.json()) as Detected);
  // Посетитель успел уйти со страницы или выбрать регион сам — его выбор главнее.
  if (!action || window.location.pathname !== pathname) return;
  if (visitorChoseRegion(pathname, before, useCityStore.getState().region)) return;
  const { search, hash } = window.location;
  useCityStore.getState().setRegion(action.region);
  if (!action.leaveNvkCatalog) return;
  window.sessionStorage.setItem(
    RETURN_KEY,
    JSON.stringify({ href: `${pathname}${search}${hash}`, region: action.region }),
  );
  window.location.replace(action.href ? `${action.href}${search}${hash}` : regionalLocationHref(window.location, "spb"));
}

/** Выбирает регион нового посетителя по его городу; ошибки и сомнения ничего не меняют. */
export function VisitorRegion() {
  const [returnHref, setReturnHref] = useState<string | null>(null);

  useEffect(() => {
    if (started) return;
    started = true;
    try {
      setReturnHref(takeReturnHref());
      const visit = { hasSavedRegion, userAgent: navigator.userAgent, pathname: window.location.pathname };
      if (needsVisitorRegion(visit)) void applyVisitorRegion().catch(() => undefined);
    } catch {
      // Хранилище браузера закрыто: остаёмся в регионе по умолчанию.
    }
  }, []);

  if (!returnHref) return null;
  return (
    <div role="status" className="flex items-start gap-3 border-b border-border bg-amber-50 px-4 py-3 text-sm">
      <p className="min-w-0 flex-1">
        Показываем каталог для всей России. Вы в Новокузнецке?{" "}
        <button
          type="button"
          className="underline underline-offset-2"
          onClick={() => {
            useCityStore.getState().setRegion("nvk");
            window.location.assign(returnHref);
          }}
        >
          Открыть каталог Новокузнецка
        </button>
      </p>
      <button type="button" aria-label="Закрыть" className="-m-2 p-2" onClick={() => setReturnHref(null)}>
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
