import { useEffect } from "react";
import { useRouter } from "@tanstack/react-router";
import { canReloadInPlace, isOutdatedRelease, releaseEntry } from "@/lib/release-freshness";

const CHECK_MS = 5 * 60_000;
const AWAY_MS = 5 * 60_000;
const RELOADED_FOR = "o100-release-reload";

/** Одна загрузка на выпуск: если новая страница почему-то не пришла, вкладка не зациклится. */
function claimReload(entry: string) {
  try {
    if (sessionStorage.getItem(RELOADED_FOR) === entry) return false;
    sessionStorage.setItem(RELOADED_FOR, entry);
    return true;
  } catch {
    return false;
  }
}

/**
 * После выпуска открытая вкладка получает новую версию: следующий переход внутри сайта
 * становится полной загрузкой страницы, а вкладка, к которой вернулись после перерыва,
 * обновляется сама, если на ней нечего терять. Корзина, избранное и вход не затрагиваются.
 */
export function ReleaseFreshness() {
  const router = useRouter();

  useEffect(() => {
    const running = releaseEntry(
      document.querySelector('script[type="module"][src^="/assets/index-"]')?.outerHTML ?? "",
    );
    if (!running) return; // Локальная разработка: собранного скрипта нет.

    let published: string | null = null;
    let pending = false;
    let checkedAt = Date.now();
    let hiddenAt = document.visibilityState === "hidden" ? Date.now() : 0;
    let edited = false;

    const check = async () => {
      if (pending || document.visibilityState === "hidden" || Date.now() - checkedAt < CHECK_MS) return;
      pending = true;
      checkedAt = Date.now();
      try {
        const response = await fetch("/_shell.html", { cache: "no-store" });
        if (response.ok) published = releaseEntry(await response.text()) ?? published;
      } catch {
        // Нет сети: проверим при следующем случае.
      } finally {
        pending = false;
      }
    };

    const onVisibility = async () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }
      const away = hiddenAt ? Date.now() - hiddenAt : 0;
      hiddenAt = 0;
      await check();
      if (away < AWAY_MS || !isOutdatedRelease(running, published)) return;
      const page = {
        pathname: window.location.pathname,
        edited,
        dialogOpen: Boolean(document.querySelector('[role="dialog"], [role="alertdialog"]')),
      };
      if (canReloadInPlace(page) && claimReload(published!)) window.location.reload();
    };

    const onInput = () => { edited = true; };
    const timer = window.setInterval(() => void check(), CHECK_MS);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("input", onInput, true);

    const unsubscribe = router.subscribe("onBeforeNavigate", ({ pathChanged }) => {
      if (!pathChanged) return;
      edited = false;
      if (!isOutdatedRelease(running, published) || !claimReload(published!)) return;
      // Роутер откладывает pushState: сначала записываем новый адрес, затем загружаем именно его.
      router.history.flush();
      window.location.reload();
    });

    return () => {
      unsubscribe();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("input", onInput, true);
    };
  }, [router]);

  return null;
}
