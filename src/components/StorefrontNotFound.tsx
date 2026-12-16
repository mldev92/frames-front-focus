import { Link } from "@tanstack/react-router";
import { useEffect } from "react";
import { catalogHref } from "@/data/categories";
import { NOT_FOUND_TITLE } from "@/lib/not-found";
import { useCityStore } from "@/lib/store/city";

/** Оформленная страница 404 нового сайта (аудит № 39): общая для неизвестных адресов и каталога. */
export function StorefrontNotFound() {
  const city = useCityStore((state) => state.city);
  // Пока данные маршрута не загружены, заголовок общий; ненайденная страница называет себя сама.
  useEffect(() => {
    document.title = NOT_FOUND_TITLE;
  }, []);
  return (
    <div className="storefront-container py-16 sm:py-24" data-storefront-not-found>
      <div className="mx-auto max-w-xl rounded-2xl bg-cream px-6 py-10 text-center sm:px-12 sm:py-14">
        <p className="text-sm font-semibold text-brand">404</p>
        <h1 className="mt-3 font-serif text-4xl sm:text-5xl">Страница не найдена</h1>
        <p className="mt-4 text-base text-muted-foreground">
          Проверьте адрес или выберите нужный раздел каталога.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
          >
            На главную
          </Link>
          <a
            href={catalogHref("opravy", city)}
            className="inline-flex items-center justify-center rounded-full border border-foreground px-5 py-2.5 text-sm font-semibold hover:bg-background"
          >
            В каталог
          </a>
        </div>
      </div>
    </div>
  );
}
