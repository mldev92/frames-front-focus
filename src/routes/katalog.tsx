import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { useEffect } from "react";
import { CatalogBreadcrumbs } from "@/components/CatalogNavigation";
import { CATALOG_HOME, catalogHref, categories } from "@/data/categories";
import { useCityStore } from "@/lib/store/city";

export const Route = createFileRoute("/katalog")({
  validateSearch: (search: Record<string, unknown>) => ({
    city: search.city === "nvk" ? ("nvk" as const) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Каталог · ОПТИКА 100%" },
      {
        name: "description",
        content: "Оправы, солнцезащитные очки, контактные линзы, линзы для очков и аксессуары.",
      },
    ],
  }),
  component: CatalogHome,
});

function CatalogHome() {
  const { city: linkedCity } = Route.useSearch();
  const navigate = Route.useNavigate();
  const city = useCityStore((state) => state.city);
  const hydrated = useCityStore((state) => state.hydrated);
  const setCity = useCityStore((state) => state.setCity);

  // Прямая ссылка из каталога города сохраняет его до восстановления настроек.
  useEffect(() => {
    if (!linkedCity || !hydrated) return;
    setCity(linkedCity);
    void navigate({
      to: CATALOG_HOME,
      search: { city: undefined },
      replace: true,
      resetScroll: false,
    });
  }, [hydrated, linkedCity, navigate, setCity]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
      <CatalogBreadcrumbs />
      <h1 className="mb-6 font-serif text-4xl lg:mb-8 lg:text-5xl">Каталог</h1>
      <nav aria-label="Категории каталога">
        <ul className="grid gap-3 sm:grid-cols-2">
          {categories.map(({ slug, title, short, image }) => (
            <li key={slug}>
              <a
                href={catalogHref(slug, linkedCity ?? city)}
                className="group flex h-full min-h-24 overflow-hidden rounded-2xl border border-border bg-card transition-colors hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-28"
              >
                {image && (
                  <img src={image} alt="" className="w-20 shrink-0 bg-surface object-cover sm:w-32" />
                )}
                <div className="flex min-w-0 flex-1 items-center justify-between gap-2 p-3 sm:gap-3 sm:p-5">
                  <div className="min-w-0">
                    <h2 className="font-serif text-xl group-hover:text-brand sm:text-2xl">
                      {title}
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">{short}</p>
                  </div>
                  <ArrowRight aria-hidden className="h-5 w-5 shrink-0 text-brand" />
                </div>
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
