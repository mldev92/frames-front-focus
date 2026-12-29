import { useEffect, type RefObject } from "react";
import { useLocation } from "@tanstack/react-router";

/** Якорь блока «Варианты линейки»: на него ведут карточка каталога и страницы вариантов. */
export const LENS_LINE_VARIANTS_ID = "varianty";

const HOLD_MS = 15_000;
const USER_EVENTS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/**
 * Браузер прокручивает к якорю один раз, а блоки над ним догружаются и сдвигают его вниз.
 * Пока страница меняет высоту, возвращаем блок под шапку; первое действие посетителя это отменяет.
 */
export function useAnchorHold(ref: RefObject<HTMLElement | null>, id: string) {
  const hash = useLocation({ select: (location) => location.hash });

  useEffect(() => {
    if (hash !== id) return;
    const observer = new ResizeObserver(() => {
      ref.current?.scrollIntoView({ behavior: "instant", block: "start" });
    });
    const release = () => {
      observer.disconnect();
      window.clearTimeout(timer);
      for (const event of USER_EVENTS) window.removeEventListener(event, release, true);
    };
    const timer = window.setTimeout(release, HOLD_MS);
    for (const event of USER_EVENTS) window.addEventListener(event, release, { capture: true, passive: true });
    observer.observe(document.body);
    return release;
  }, [hash, id, ref]);
}
