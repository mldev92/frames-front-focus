import { Link } from "@tanstack/react-router";
import { Cookie } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { COOKIE_CHOICE_KEY } from "@/lib/google-analytics";

type CookieChoice = "necessary" | "analytics";

const choiceKey = COOKIE_CHOICE_KEY;
const bannerId = "cookie-consent-preview";

declare global {
  interface Window {
    o100LoadAnalytics?: () => void;
  }
}

export function CookieConsentPreview() {
  const [choice, setChoice] = useState<CookieChoice | null>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // Баннер показывается при первом визите на рабочем сайте и локально (решение 16.12).
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(choiceKey);
      setChoice(saved === "necessary" || saved === "analytics" ? saved : null);
    } catch {
      setChoice(null);
    }
  }, []);

  useEffect(() => {
    if (settingsOpen) heading.current?.focus({ preventScroll: true });
  }, [settingsOpen]);

  if (choice === undefined) return null;

  const bannerOpen = choice === null || settingsOpen;

  function closeSettings() {
    setSettingsOpen(false);
    settingsButton.current?.focus({ preventScroll: true });
  }

  function saveChoice(nextChoice: CookieChoice) {
    try {
      window.localStorage.setItem(choiceKey, nextChoice);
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
          id={bannerId}
          aria-labelledby={`${bannerId}-title`}
          onKeyDown={(event) => {
            if (event.key === "Escape" && settingsOpen) closeSettings();
          }}
          className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[45] mx-auto max-h-[calc(100dvh-1.5rem)] max-w-5xl overflow-y-auto rounded-2xl border border-border bg-background p-4 text-foreground shadow-xl sm:inset-x-6 sm:bottom-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6"
        >
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-6">
            <div className="flex gap-3 sm:gap-4">
              <span className="hidden size-10 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand sm:flex">
                <Cookie aria-hidden="true" className="size-5" />
              </span>
              <div>
                <h2
                  ref={heading}
                  id={`${bannerId}-title`}
                  tabIndex={-1}
                  className="font-serif text-xl leading-tight font-semibold sm:text-2xl"
                >
                  Файлы cookie
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  Необходимые cookie помогают сайту работать. С вашего согласия мы также используем
                  аналитические cookie, чтобы улучшать сайт.
                </p>
                <Link
                  to="/politika-konfidentsialnosti"
                  className="mt-1.5 inline-block text-sm font-medium underline underline-offset-2 hover:text-brand"
                >
                  Политика конфиденциальности
                </Link>
              </div>
            </div>
            <div className="grid gap-2 min-[420px]:grid-cols-2 md:shrink-0">
              <Button
                type="button"
                variant="outline"
                className="min-h-11"
                onClick={() => saveChoice("necessary")}
              >
                Только необходимые
              </Button>
              <Button type="button" className="min-h-11" onClick={() => saveChoice("analytics")}>
                Принять все
              </Button>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
