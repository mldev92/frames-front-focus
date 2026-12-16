import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

// Отметка, что посетитель закрыл уведомление (прежние значения «necessary»/«analytics»
// тоже считаются закрытием).
const noticeKey = "o100-cookie-consent-preview-v1";

/**
 * Уведомление о cookie при первом визите (текст дизайнера 16.12.2026). Аналитика
 * работает у всех посетителей, кнопка «Хорошо» только скрывает уведомление.
 */
export function CookieConsentPreview() {
  const [dismissed, setDismissed] = useState<boolean>();

  useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(noticeKey) !== null);
    } catch {
      setDismissed(false);
    }
  }, []);

  if (dismissed !== false) return null;

  function dismiss() {
    try {
      window.localStorage.setItem(noticeKey, "accepted");
    } catch {
      // Если хранилище недоступно, уведомление скрыто до перезагрузки страницы.
    }
    setDismissed(true);
  }

  return (
    <section
      aria-label="Уведомление о cookie"
      className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[45] mx-auto max-w-5xl rounded-2xl border border-border bg-background p-4 text-foreground shadow-xl sm:inset-x-6 sm:bottom-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-5"
    >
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
        <Button type="button" className="min-h-11 shrink-0 px-8" onClick={dismiss}>
          Хорошо
        </Button>
      </div>
    </section>
  );
}
