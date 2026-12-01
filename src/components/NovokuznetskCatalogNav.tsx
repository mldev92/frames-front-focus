import { catalogHref, categoryToSegment } from "@/data/categories";
import type { Category } from "@/data/types";

const categories = [
  ["opravy", "Оправы"],
  ["solntsezashchitnye", "Солнцезащитные очки"],
  ["kontaktnye-linzy", "Контактные линзы"],
  ["linzy-dlya-ochkov", "Линзы для очков"],
] as const satisfies ReadonlyArray<readonly [Category, string]>;

const links = [
  ...categories.map(([category, label]) => ({
    section: categoryToSegment[category],
    href: catalogHref(category, "nvk"),
    label,
  })),
  {
    section: "opravy/detskie_1",
    href: `${catalogHref("opravy", "nvk")}detskie/`,
    label: "Детские оправы",
  },
];

export function NovokuznetskCatalogNav({ className }: { className?: string }) {
  return (
    <nav aria-label="Каталог в Новокузнецке" className={className}>
      <p className="text-sm font-semibold text-foreground">Каталог в Новокузнецке</p>
      <ul className="flex flex-wrap gap-x-5 text-sm text-brand">
        {links.map(({ href, label }) => (
          <li key={href}>
            <a href={href} className="inline-flex min-h-11 items-center hover:underline">
              {label}
            </a>
          </li>
        ))}
      </ul>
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
