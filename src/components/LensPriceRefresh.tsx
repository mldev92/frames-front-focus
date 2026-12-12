import { useEffect } from "react";
import { useRouterState } from "@tanstack/react-router";
import { fetchLensOffersByKey } from "@/lib/api/lens-offers";
import { fetchLensSearch } from "@/lib/api/lens-recommend";
import { findLensOffers } from "@/lib/lens-prices";
import { useCart } from "@/lib/store/cart";
import { useCityStore } from "@/lib/store/city";

const REFRESH_MS = 60_000;

// Проверяет цены линз в корзине для выбранного города: после загрузки, при
// открытии корзины, смене города или состава и пока вкладка открыта.
export function LensPriceRefresh() {
  const city = useCityStore((state) => state.city);
  // До восстановления выбранного города city ещё равен значению по умолчанию.
  const hydrated = useCityStore((state) => state.hydrated);
  const isOpen = useCart((state) => state.isOpen);
  const ids = useCart((state) => JSON.stringify(state.lensSelections.map((item) => item.id)));
  const inBasket = useRouterState({ select: (state) => state.location.pathname.startsWith("/basket") });

  useEffect(() => {
    if (!hydrated) return;
    let active = true;
    let pending = false;
    const controller = new AbortController();
    const refresh = async () => {
      if (document.visibilityState === "hidden" || pending) return;
      const items = useCart.getState().lensSelections;
      if (!items.length) return;
      pending = true;
      try {
        const results = await findLensOffers(items,
          (query, offset) => fetchLensSearch(query, { city, offset, limit: 100 }, controller.signal),
          (keys) => fetchLensOffersByKey(keys, city, controller.signal));
        // Ответ для прежнего города или состава корзины не применяем.
        if (active) useCart.getState().applyLensPriceChecks(city, results);
      } finally { pending = false; }
    };
    const trigger = () => { void refresh(); };
    trigger();
    const timer = window.setInterval(trigger, REFRESH_MS);
    window.addEventListener("focus", trigger);
    window.addEventListener("online", trigger);
    document.addEventListener("visibilitychange", trigger);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", trigger);
      window.removeEventListener("online", trigger);
      document.removeEventListener("visibilitychange", trigger);
    };
  }, [city, hydrated, ids, isOpen, inBasket]);

  return null;
}
