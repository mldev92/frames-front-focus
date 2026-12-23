import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { apiFetch } from "@/lib/api/security";
import { regionalLocationHref } from "@/lib/city-routing";
import { Button } from "@/components/ui/button";
import { REGION_LABELS, useCityStore, type RegionCode } from "@/lib/store/city";
import {
  REGION_PROMPT_KEY,
  pendingRegionPrompt,
  regionPromptQuestion,
  regionPromptStart,
  regionToAsk,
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

/** Ответ сервера о городе посетителя; ошибка или молчание дольше LOOKUP_TIMEOUT_MS — «не знаем». */
async function lookUpRegion(pathname: string): Promise<Detected | null> {
  try {
    const query = pathname.startsWith("/catalog_n/") ? `?${new URLSearchParams({ path: pathname })}` : "";
    const response = await apiFetch(`${BASE}/api/store/visitor_region.php${query}`, {
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    });
    return response.ok ? ((await response.json()) as Detected) : null;
  } catch {
    return null;
  }
}

/**
 * Выбирает регион нового посетителя по его городу и возвращает регион, о котором спросить на плашке.
 * null — спрашивать не нужно: посетитель уже выбрал сам или переведён с новокузнецкой страницы
 * (там вопрос задаёт полоса со ссылкой обратно).
 */
async function applyVisitorRegion(): Promise<RegionCode | null> {
  const { pathname } = window.location;
  const before = useCityStore.getState().region;
  const detected = await lookUpRegion(pathname);
  // Посетитель успел выбрать регион сам — его выбор главнее.
  if (visitorChoseRegion(pathname, before, useCityStore.getState().region)) return null;
  // Успел уйти со страницы — регион не меняем, только спрашиваем.
  const action = detected && window.location.pathname === pathname ? visitorRegionAction(pathname, detected) : null;
  if (action) {
    const { search, hash } = window.location;
    useCityStore.getState().setRegion(action.region);
    if (action.leaveNvkCatalog) {
      window.sessionStorage.setItem(
        RETURN_KEY,
        JSON.stringify({ href: `${pathname}${search}${hash}`, region: action.region }),
      );
      window.location.replace(
        action.href ? `${action.href}${search}${hash}` : regionalLocationHref(window.location, "spb"),
      );
      return null;
    }
  }
  return regionToAsk(detected?.region, useCityStore.getState().region);
}

function rememberPrompt(value: string) {
  try {
    window.localStorage.setItem(REGION_PROMPT_KEY, value);
  } catch {
    // Хранилище закрыто: плашка скрыта до перезагрузки страницы.
  }
}

const REGIONS: RegionCode[] = ["spb", "nvk", "all"];

/**
 * Регион нового посетителя: выбирает его по городу и спрашивает «Ваш город …?» (дизайнер 14.12.2026,
 * п. 2). Ошибки и сомнения регион не меняют — тогда спрашиваем про «Вся Россия».
 */
export function VisitorRegion() {
  const [returnHref, setReturnHref] = useState<string | null>(null);
  const [ask, setAsk] = useState<RegionCode | null>(null);
  const [choosing, setChoosing] = useState(false);
  const hydrated = useCityStore((state) => state.hydrated);

  useEffect(() => {
    if (started) return;
    started = true;
    try {
      setReturnHref(takeReturnHref());
      const start = regionPromptStart(
        { hasSavedRegion, userAgent: navigator.userAgent },
        window.localStorage.getItem(REGION_PROMPT_KEY),
      );
      if (start === null) return;
      if (start !== "lookup") return setAsk(start);
      void applyVisitorRegion()
        .then((region) => {
          rememberPrompt(region ? pendingRegionPrompt(region) : "done");
          setAsk(region);
        })
        .catch(() => undefined);
    } catch {
      // Хранилище браузера закрыто: остаёмся в регионе по умолчанию.
    }
  }, []);

  const close = () => {
    setAsk(null);
    rememberPrompt("done");
  };

  // Посетитель выбрал регион в шапке, пока плашка открыта, — вопрос больше не нужен.
  useEffect(() => {
    if (!ask || !hydrated) return;
    const shown = useCityStore.getState().region;
    return useCityStore.subscribe((state) => {
      if (!visitorChoseRegion(window.location.pathname, shown, state.region)) return;
      setAsk(null);
      rememberPrompt("done");
    });
  }, [ask, hydrated]);

  const choose = (code: RegionCode) => {
    close();
    const store = useCityStore.getState();
    if (code === store.region) return;
    const { pathname, search, hash } = window.location;
    store.setRegion(code);
    // Как выбор города в шапке: из каталога одного города переходим в тот же раздел другого.
    if (!/^\/catalog_[sn]\//.test(pathname)) return;
    const next = regionalLocationHref(window.location, code === "nvk" ? "nvk" : "spb");
    if (next !== `${pathname}${search}${hash}`) window.location.assign(next);
  };

  return (
    <>
      {returnHref && (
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
      )}
      {ask && (
        <section
          aria-label="Выбор региона"
          className="fixed inset-x-3 top-[4.75rem] z-[45] mx-auto max-w-sm rounded-2xl border border-border bg-background p-4 pe-12 text-foreground shadow-xl sm:inset-x-auto sm:left-6 sm:w-[22rem] xl:top-32"
        >
          <button
            type="button"
            aria-label="Закрыть"
            onClick={close}
            className="absolute end-1 top-1 inline-flex size-10 items-center justify-center rounded-full hover:bg-surface"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
          <p className="font-serif text-lg leading-snug">
            {choosing ? "Выберите регион" : regionPromptQuestion(ask)}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {choosing ? (
              REGIONS.filter((code) => code !== ask).map((code) => (
                <Button key={code} type="button" variant="outline" className="min-h-11 px-5" onClick={() => choose(code)}>
                  {REGION_LABELS[code]}
                </Button>
              ))
            ) : (
              <>
                <Button type="button" className="min-h-11 px-7" onClick={() => choose(ask)}>
                  Да
                </Button>
                <Button type="button" variant="outline" className="min-h-11 px-7" onClick={() => setChoosing(true)}>
                  Нет
                </Button>
              </>
            )}
          </div>
        </section>
      )}
    </>
  );
}
