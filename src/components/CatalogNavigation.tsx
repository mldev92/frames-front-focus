import { ChevronRight } from "lucide-react";
import { catalogHomeHref, catalogHref, categories } from "@/data/categories";
import type { Category } from "@/data/types";
import type { CityCode } from "@/lib/store/city";

type Breadcrumb = { label: string; href?: string };

export function CatalogBreadcrumbs({
  city = "spb",
  items = [],
}: {
  city?: CityCode;
  items?: Breadcrumb[];
}) {
  const crumbs = [
    { label: "Главная", href: "/" },
    { label: "Каталог", href: catalogHomeHref(city) },
    ...items,
  ];

  return (
    <nav aria-label="Хлебные крошки" className="mb-4 text-xs text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {crumbs.map(({ label, href }, index) => (
          <li key={href ?? label} className="flex items-center gap-2">
            {index > 0 && <ChevronRight aria-hidden className="h-3 w-3 shrink-0" />}
            {index < crumbs.length - 1 && href ? (
              <a href={href} className="hover:text-foreground hover:underline">
                {label}
              </a>
            ) : (
              <span aria-current="page" className="text-foreground">
                {label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

export function CatalogCategoryNav({ city, category }: { city: CityCode; category: Category }) {
  return (
    <nav aria-label="Категории каталога" className="mb-6">
      <ul className="flex flex-wrap gap-2">
        {categories.map(({ slug, title }) => (
          <li key={slug}>
            <a
              href={catalogHref(slug, city)}
              aria-current={slug === category ? "true" : undefined}
              className="inline-flex min-h-10 items-center rounded-full border border-border px-4 py-2 text-sm transition-colors hover:border-brand hover:text-brand aria-[current=true]:border-brand aria-[current=true]:bg-surface aria-[current=true]:font-semibold aria-[current=true]:text-brand"
            >
              {title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
