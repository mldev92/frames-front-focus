import { createFileRoute, notFound } from "@tanstack/react-router";
import { LensVariantPage } from "@/components/LensVariantPage";
import { StorefrontNotFound } from "@/components/StorefrontNotFound";
import { brandDisplayLabel } from "@/components/LensWizard/LensWizard";
import { fetchLensLines } from "@/lib/api/lens-recommend";
import { findLensLineBySlug, lensLinePath } from "@/lib/lens-line-pages";
import { lensVariantSeo } from "@/lib/lens-variant-seo";
import {
  findLensVariant,
  STELLEST_PLANO_LINE_SLUG,
  STELLEST_PLANO_VARIANT_SLUG,
} from "@/lib/lens-variant-pages";
import { cachedLensLines, rememberLensLines } from "@/lib/lens-lines-cache";
import { useCityStore, type CityCode } from "@/lib/store/city";

// Карточка варианта линейки очковых линз: /catalog_s/linzy_dlya_ochkov/lineyka/<линейка>/<вариант>/.
// Данные — карточка линейки из lens_lines.php (её в готовых страницах обновляет ночная задача);
// вариант страница находит в ней по адресу. У Stellest Plano линейки в списке нет (line: null).
export const Route = createFileRoute("/catalog_s/linzy_dlya_ochkov/lineyka/$line_/$variant")({
  loader: async ({ params, abortController }) => {
    // Сервер и сборка — цены Санкт-Петербурга; переход внутри сайта — город посетителя.
    const store = useCityStore.getState();
    const city: CityCode = !import.meta.env.SSR && store.hydrated ? store.city : "spb";
    if (params.line === STELLEST_PLANO_LINE_SLUG) {
      if (params.variant !== STELLEST_PLANO_VARIANT_SLUG) throw notFound();
      return { line: null, city };
    }
    const lines = cachedLensLines(city) ?? (await fetchLensLines(abortController.signal, city));
    rememberLensLines(city, lines);
    const line = findLensLineBySlug(lines, params.line);
    if (!line || !findLensVariant(line, params.variant)) throw notFound();
    return { line, city };
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Линзы для очков · ОПТИКА 100%" }] };
    const { line } = loaderData;
    const seo = lensVariantSeo(line, params.variant, line ? brandDisplayLabel(line.supplier) : "Essilor");
    return {
      scripts: seo.scripts,
      meta: [
        { title: seo.title },
        { name: "description", content: seo.description },
        ...(seo.noindex ? [{ name: "robots", content: "noindex, follow" }] : []),
        { property: "og:title", content: seo.name },
        { property: "og:description", content: seo.description },
        { property: "og:type", content: "product" },
        { property: "og:url", content: seo.canonical },
      ],
      links: [{ rel: "canonical", href: seo.canonical }],
    };
  },
  component: LensVariantRoutePage,
  notFoundComponent: StorefrontNotFound,
});

function LensVariantRoutePage() {
  const { line, city } = Route.useLoaderData();
  const { variant } = Route.useParams();
  // Переход на другой вариант — новое состояние страницы (цена, корзина, город).
  return (
    <LensVariantPage
      key={`${line ? lensLinePath(line) : STELLEST_PLANO_LINE_SLUG}${variant}`}
      initialLine={line}
      variantSlug={variant}
      initialCity={city}
    />
  );
}
