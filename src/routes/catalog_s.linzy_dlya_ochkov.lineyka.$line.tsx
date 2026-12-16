import { createFileRoute, notFound } from "@tanstack/react-router";
import { LensLinePage } from "@/components/LensLinePage";
import { lensLineBrandMark } from "@/lib/lens-line-brand";
import { brandDisplayLabel } from "@/components/LensWizard/LensWizard";
import { fetchLensLines } from "@/lib/api/lens-recommend";
import {
  findLensLineBySlug,
  lensLineCanonicalUrl,
  lensLineMetaDescription,
  lensLineMetaTitle,
  lensLineSchemaScripts,
} from "@/lib/lens-line-pages";
import { cachedLensLines, rememberLensLines } from "@/lib/lens-lines-cache";
import { useCityStore, type CityCode } from "@/lib/store/city";

// Страница линейки очковых линз: /catalog_s/linzy_dlya_ochkov/lineyka/<slug>/.
// Данные — тот же список lens_lines.php, что у каталога; варианты грузит страница.
export const Route = createFileRoute("/catalog_s/linzy_dlya_ochkov/lineyka/$line")({
  loader: async ({ params, abortController }) => {
    // Сервер и сборка — цены Санкт-Петербурга (канонический адрес); переход внутри
    // сайта — город посетителя.
    const store = useCityStore.getState();
    const city: CityCode = !import.meta.env.SSR && store.hydrated ? store.city : "spb";
    const lines = cachedLensLines(city) ?? (await fetchLensLines(abortController.signal, city));
    rememberLensLines(city, lines);
    const line = findLensLineBySlug(lines, params.line);
    if (!line) throw notFound();
    return { line, city };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Линзы для очков · ОПТИКА 100%" }] };
    const { line } = loaderData;
    const brand = brandDisplayLabel(line.supplier);
    const title = lensLineMetaTitle(line, brand);
    const description = lensLineMetaDescription(line, brand);
    const canonical = lensLineCanonicalUrl(line);
    const image = new URL(lensLineBrandMark(line).src, canonical).href;
    return {
      scripts: lensLineSchemaScripts(line, brand, {
        brandImage: image,
        validUntil: import.meta.env.VITE_PRICE_VALID_UNTIL || undefined,
      }),
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: line.title },
        { property: "og:description", content: description },
        { property: "og:type", content: "product" },
        { property: "og:url", content: canonical },
        { property: "og:image", content: image },
      ],
      links: [{ rel: "canonical", href: canonical }],
    };
  },
  component: LensLineRoutePage,
  notFoundComponent: () => (
    <div className="storefront-container py-32 text-center">
      <h1 className="font-serif text-3xl">Линейка линз не найдена</h1>
      <a href="/catalog_s/linzy_dlya_ochkov/" className="mt-4 inline-block text-brand">
        Все линзы для очков
      </a>
    </div>
  ),
});

function LensLineRoutePage() {
  const { line, city } = Route.useLoaderData();
  // Переход на другую линейку — новое состояние страницы (варианты, город).
  return <LensLinePage key={line.id} initialLine={line} initialCity={city} />;
}
