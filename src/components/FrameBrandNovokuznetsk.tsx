import { NK_SALONS } from "@/data/contact";
import { frameBrandForPath, frameBrandPath, frameBrandsForCity } from "@/data/frame-brand-landings";
import type { CatalogPage } from "@/lib/api/bitrix";
import { framePriceRange } from "@/lib/frame-landing";
import { useStorefrontContact } from "@/lib/storefront-content";

const linkClass = "text-brand underline-offset-4 hover:underline";
const sunglasses = ["GUESS", "CARRERA", "POLAROID"];

function BrandLinks({ except }: { except?: string }) {
  return (
    <ul className="flex flex-wrap gap-x-6 text-sm">
      {frameBrandsForCity("nvk")
        .filter(({ slug }) => slug !== except)
        .map(({ slug, name }) => (
          <li key={slug}>
            <a
              className={`${linkClass} inline-flex min-h-11 items-center`}
              href={frameBrandPath(slug, "nvk")}
            >
              Оправы {name}
            </a>
          </li>
        ))}
    </ul>
  );
}

/** Ссылки на страницы брендов из каталога оправ Новокузнецка: без них страницы никуда не вписаны. */
export function NovokuznetskFrameBrands() {
  return (
    <section aria-labelledby="nvk-frame-brands" className="storefront-container space-y-3 py-10">
      <h2 id="nvk-frame-brands" className="font-serif text-3xl">
        Бренды оправ в Новокузнецке
      </h2>
      <BrandLinks />
    </section>
  );
}

/** Нижняя часть страницы бренда в каталоге Новокузнецка: отборы, вопросы, салоны города. */
export function FrameBrandFooterNvk({ path, data }: { path: string; data?: CatalogPage }) {
  const contact = useStorefrontContact("nvk");
  const brand = frameBrandForPath(path, "nvk");
  if (!brand) return null;
  const price = data && framePriceRange(data);
  const href = frameBrandPath(brand.slug, "nvk");
  const facets = [
    { facet: brand.facet, title: brand.facetTitle },
    { facet: "gender" as const, title: "Для кого выбираете оправу" },
  ].filter(({ facet }, index, all) => all.findIndex((item) => item.facet === facet) === index);
  const faq = [
    { q: brand.question, a: brand.answer },
    {
      q: `Сколько стоят оправы ${brand.name}?`,
      a: price
        ? `В каталоге Новокузнецка — ${price}. Это цена оправы: линзы и изготовление очков рассчитывают отдельно, по рецепту.`
        : "Цены указаны в карточках каталога. Линзы и изготовление очков рассчитывают отдельно, по рецепту.",
    },
    {
      q: `Где примерить оправы ${brand.name} в Новокузнецке?`,
      a: `В салонах ОПТИКА 100%. Перед поездкой назовите модель и код цвета по телефону ${contact.phone.label}: сотрудники проверят, в каком салоне она есть.`,
    },
  ];
  return (
    <div className="storefront-container space-y-12 py-12">
      <section className="max-w-4xl space-y-5">
        <h2 className="font-serif text-3xl">Подбор оправы {brand.name}</h2>
        {data && (
          <div className="grid gap-6 sm:grid-cols-2">
            {facets.map(({ facet, title }) => (
              <div key={facet}>
                <h3 className="mb-3 text-lg font-semibold">{title}</h3>
                <ul className="space-y-2 text-[15px]">
                  {Object.entries(data.facets[facet] ?? {})
                    .filter(([, count]) => count > 0)
                    .sort((a, b) => b[1] - a[1])
                    .map(([value, count]) => (
                      <li key={value}>
                        <a
                          className={linkClass}
                          href={`${href}?${new URLSearchParams({ [facet]: value })}`}
                        >
                          {value} <span className="text-muted-foreground">({count})</span>
                        </a>
                      </li>
                    ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>
      <section aria-labelledby="frame-faq" className="max-w-4xl">
        <h2 id="frame-faq" className="mb-6 font-serif text-3xl">
          Вопросы об оправах {brand.name}
        </h2>
        {faq.map(({ q, a }) => (
          <details key={q} className="border-b border-border py-4">
            <summary className="cursor-pointer font-medium">{q}</summary>
            <p className="mt-3 text-sm leading-7 text-foreground">{a}</p>
          </details>
        ))}
      </section>
      <section className="max-w-4xl rounded-2xl bg-surface p-6 sm:p-8">
        <h2 className="font-serif text-3xl">Салоны в Новокузнецке</h2>
        <ul className="my-4 space-y-2 text-sm leading-7">
          {NK_SALONS.map(({ id, routeQuery, hours }) => (
            <li key={id}>
              {routeQuery}. {hours}
            </li>
          ))}
        </ul>
        <a
          href={contact.phone.href}
          className="inline-flex rounded-full bg-ink px-5 py-3 text-sm text-white"
        >
          Позвонить {contact.phone.label}
        </a>
      </section>
      <section className="max-w-4xl space-y-3">
        <h2 className="font-serif text-3xl">Смотрите также</h2>
        <BrandLinks except={brand.slug} />
        <p className="flex flex-wrap gap-x-6 text-sm">
          <a className={`${linkClass} inline-flex min-h-11 items-center`} href="/catalog_n/opravy/">
            Все оправы в Новокузнецке
          </a>
          {sunglasses.includes(brand.brand) && (
            <a
              className={`${linkClass} inline-flex min-h-11 items-center`}
              href={`/catalog_n/solntsezashchitnye_ochki/?brand=${encodeURIComponent(brand.brand)}`}
            >
              Солнцезащитные очки {brand.name}
            </a>
          )}
        </p>
      </section>
    </div>
  );
}
