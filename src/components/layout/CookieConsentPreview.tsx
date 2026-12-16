import { Link } from "@tanstack/react-router";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { COOKIE_CHOICE_KEY } from "@/lib/google-analytics";

// «analytics» — «Принять все»; «necessary» — закрыт крестиком (согласия на аналитику нет).
// Прежняя отметка «accepted» от уведомления с «Хорошо» выбором не считается: баннер покажется снова.
type CookieChoice = "necessary" | "analytics";

const bannerId = "cookie-consent-preview";

declare global {
  interface Window {
    o100LoadAnalytics?: () => void;
  }
}

/**
 * Баннер cookie при первом визите (ответ дизайнера 16.12: «Принять все» и крестик).
 * Текст и ссылка на политику — прежние. «Настройки cookie» в подвале открывают баннер снова.
 */
export function CookieConsentPreview() {
  const [choice, setChoice] = useState<CookieChoice | null>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const banner = useRef<HTMLElement>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(COOKIE_CHOICE_KEY);
      setChoice(saved === "necessary" || saved === "analytics" ? saved : null);
    } catch {
      setChoice(null);
    }
  }, []);

  useEffect(() => {
    if (settingsOpen) banner.current?.focus({ preventScroll: true });
  }, [settingsOpen]);

  if (choice === undefined) return null;

  const bannerOpen = choice === null || settingsOpen;

  function closeSettings() {
    setSettingsOpen(false);
    settingsButton.current?.focus({ preventScroll: true });
  }

  function saveChoice(nextChoice: CookieChoice) {
    try {
      window.localStorage.setItem(COOKIE_CHOICE_KEY, nextChoice);
    } catch {
      // Если хранилище недоступно, выбор действует до перезагрузки страницы.
    }
    setChoice(nextChoice);
    // Аналитика включается только после согласия; отказ действует со следующей загрузки страницы.
    if (nextChoice === "analytics") window.o100LoadAnalytics?.();
    if (settingsOpen) closeSettings();
  }

  return (
    <>
      {choice !== null && (
        <button
          ref={settingsButton}
          type="button"
          aria-controls={bannerOpen ? bannerId : undefined}
          aria-expanded={bannerOpen}
          onClick={() => (settingsOpen ? closeSettings() : setSettingsOpen(true))}
          className="ms-3 inline-block py-2 underline underline-offset-2 hover:text-foreground"
        >
          Настройки cookie
        </button>
      )}
      {bannerOpen && (
        <section
          ref={banner}
          id={bannerId}
          tabIndex={-1}
          aria-label="Файлы cookie"
          onKeyDown={(event) => {
            if (event.key === "Escape" && settingsOpen) closeSettings();
          }}
          className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[45] mx-auto max-w-5xl rounded-2xl border border-border bg-background p-4 pe-12 text-foreground shadow-xl outline-none sm:inset-x-6 sm:bottom-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-5 sm:pe-14"
        >
          <button
            type="button"
            aria-label="Закрыть"
            onClick={() => saveChoice("necessary")}
            className="absolute end-2 top-2 inline-flex size-10 items-center justify-center rounded-full text-foreground hover:bg-surface sm:end-3 sm:top-3"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <p className="text-sm leading-relaxed">
              Мы используем cookies для работы сайта и сбора статистики.
              <br />
              Используя сайт, вы принимаете{" "}
              <Link
                to="/politika-konfidentsialnosti"
                className="font-medium underline underline-offset-2 hover:text-brand"
              >
                политику конфиденциальности и обработки персональных данных
              </Link>
            </p>
            <Button type="button" className="min-h-11 shrink-0 px-6" onClick={() => saveChoice("analytics")}>
              Принять все
            </Button>
          </div>
        </section>
      )}
    </>
  );
}
