import { catalogHref, categoryToSegment } from "@/data/categories";
import type { Category } from "@/data/types";
import { CITY_LABELS, type CityCode } from "@/lib/store/city";

const categories = [
  ["opravy", "Оправы"],
  ["solntsezashchitnye", "Солнцезащитные очки"],
  ["kontaktnye-linzy", "Контактные линзы"],
  ["linzy-dlya-ochkov", "Линзы для очков"],
] as const satisfies ReadonlyArray<readonly [Category, string]>;

const cityLinks = (city: CityCode) => [
  ...categories.map(([category, label]) => ({
    section: categoryToSegment[category],
    href: catalogHref(category, city),
    label,
  })),
  {
    section: "opravy/detskie_1",
    // Код раздела детских оправ в двух городах разный.
    href: `${catalogHref("opravy", city)}${city === "nvk" ? "detskie" : "detskie_1"}/`,
    label: "Детские оправы",
  },
];

const cities = ["spb", "nvk"] as const;
const links = cityLinks("nvk");

// Оба города во всех регионах: ссылки на Новокузнецк нужны поисковым роботам на каждой странице.
export function CityCatalogNav({ className }: { className?: string }) {
  return (
    <nav aria-label="Каталог по городам" className={className}>
      <p className="text-sm font-semibold text-foreground">Каталог по городам</p>
      {cities.map((city) => (
        <div key={city} className="mt-1 sm:flex sm:items-baseline sm:gap-x-5">
          <p className="text-sm font-medium text-foreground sm:w-36 sm:shrink-0">
            {CITY_LABELS[city]}
          </p>
          <ul aria-label={CITY_LABELS[city]} className="flex flex-wrap gap-x-5 text-sm text-brand">
            {cityLinks(city).map(({ href, label }) => (
              <li key={href}>
                <a href={href} className="inline-flex min-h-11 items-center hover:underline">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function NovokuznetskCatalogLink({ section }: { section: string }) {
  const link = links.find((entry) => entry.section === section);
  if (!link) return null;
  return (
    <a
      href={link.href}
      className="mb-3 inline-flex min-h-11 items-center text-sm font-medium text-brand hover:underline"
    >
      {link.label} в Новокузнецке
    </a>
  );
}
