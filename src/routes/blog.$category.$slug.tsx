import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { getArticle, getArticlesByCategory } from "@/data/articles";
import type { Article } from "@/data/types";
import { LensCoatingsArticlePage } from "@/components/pages/LensCoatingsArticlePage";
import { variluxHead, VariluxLandingPage } from "@/components/pages/VariluxLandingPage";
import { fetchLensLines, type LensLineCard } from "@/lib/api/lens-recommend";
import { useCityStore, type CityCode } from "@/lib/store/city";
import { VARILUX_ARTICLE_SLUG, variluxArticle, variluxLines } from "@/lib/varilux-landing";
import { PROGRESSIVE_CATALOG, progressiveArticles } from "@/lib/progressive-lenses";

const LENS_COATINGS_CATEGORY = "linzy-dlya-ochkov";
const LENS_COATINGS_SLUG = "pokrytiya-linz-dlya-ochkov";

interface ArticleData {
  article: Article;
  /** Только у страницы Varilux: карточки линеек и город, для которого они получены. */
  lines?: LensLineCard[];
  city?: CityCode;
}

export const Route = createFileRoute("/blog/$category/$slug")({
  loader: async ({ params, abortController }): Promise<ArticleData> => {
    const article = getArticle(params.slug);
    if (!article || article.categorySlug !== params.category) throw notFound();
    if (article.slug !== VARILUX_ARTICLE_SLUG) return { article };
    // Сервер и сборка — цены Санкт-Петербурга; переход внутри сайта — город посетителя.
    const store = useCityStore.getState();
    const city: CityCode = !import.meta.env.SSR && store.hydrated ? store.city : "spb";
    const lines = await fetchLensLines(abortController.signal, city).catch((error: unknown) => {
      if (abortController.signal.aborted || import.meta.env.VITE_PRERENDER_BUILD === "true") throw error;
      return [];
    });
    // Карточки целиком: так их обновляет scripts/price-refresh.mjs в готовом HTML.
    return { article: variluxArticle(article), lines: variluxLines(lines), city };
  },
  head: ({ loaderData }) => {
    if (!loaderData) return { meta: [{ title: "Статья · ОПТИКА 100%" }] };
    const a = loaderData.article;
    if (a.slug === VARILUX_ARTICLE_SLUG) return variluxHead(a);
    return {
      meta: [
        { title: `${a.title} · ОПТИКА 100%` },
        { name: "description", content: a.excerpt },
        { property: "og:title", content: a.title },
        { property: "og:description", content: a.excerpt },
        { property: "og:image", content: a.cover },
        { property: "og:type", content: "article" },
      ],
      links: [{ rel: "canonical", href: a.productionUrl }],
    };
  },
  component: ArticlePage,
});

function ArticlePage() {
  const { article, lines, city } = Route.useLoaderData() as ArticleData;

  if (
    article.categorySlug === LENS_COATINGS_CATEGORY &&
    article.slug === LENS_COATINGS_SLUG
  ) {
    return <LensCoatingsArticlePage />;
  }

  if (article.slug === VARILUX_ARTICLE_SLUG) {
    return <VariluxLandingPage initialLines={lines ?? []} initialCity={city ?? "spb"} />;
  }

  const showProgressiveCatalog =
    article.categorySlug === LENS_COATINGS_CATEGORY &&
    progressiveArticles.some(({ slug }) => slug === article.slug);
  const more = getArticlesByCategory(article.categorySlug)
    .filter((a) => a.slug !== article.slug)
    .slice(0, 3);

  return (
    <article>
      <header className="mx-auto max-w-3xl px-4 lg:px-8 py-12">
        <nav className="text-xs text-muted-foreground mb-4 flex items-center gap-1">
          <Link to="/" className="hover:text-foreground">Главная</Link>
          <ChevronRight className="h-3 w-3" />
          <Link to="/blog" className="hover:text-foreground">Блог</Link>
          <ChevronRight className="h-3 w-3" />
          <Link
            to="/blog/$category"
            params={{ category: article.categorySlug }}
            className="hover:text-foreground"
          >
            {article.category}
          </Link>
        </nav>
        <div className="text-xs uppercase tracking-wider text-brand">
          {article.category}
        </div>
        <h1 className="font-serif text-4xl lg:text-5xl mt-3 leading-tight">
          {article.title}
        </h1>
        {article.author && article.date ? (
          <div className="mt-4 text-sm text-muted-foreground">
            {article.author} · {new Date(article.date).toLocaleDateString("ru-RU")}
          </div>
        ) : null}
      </header>

      <div className="aspect-[16/9] bg-surface mx-auto max-w-5xl">
        <img
          src={article.cover}
          alt={article.title}
          className="w-full h-full object-cover"
        />
      </div>

      {article.contentHtml ? (
        <div
          className="article-content mx-auto max-w-3xl px-4 py-12 text-lg leading-relaxed lg:px-8 [&_h2]:mb-4 [&_h2]:mt-10 [&_h2]:font-serif [&_h2]:text-3xl [&_h3]:mb-3 [&_h3]:mt-8 [&_h3]:font-serif [&_h3]:text-2xl [&_img]:my-6 [&_img]:h-auto [&_img]:max-w-full [&_li]:mb-2 [&_ol]:my-5 [&_p]:my-5 [&_ul]:my-5"
          dangerouslySetInnerHTML={{
            __html: article.contentHtml.replace(
              'href="/blog/linzy-dlya-ochko/kak-vybrat-progressivnye-linzy/"',
              'href="/blog/linzy-dlya-ochkov/kak-vybrat-progressivnye-linzy/"',
            ),
          }}
        />
      ) : article.isMigrated ? (
        <div className="mx-auto max-w-3xl px-4 lg:px-8 py-12 space-y-5 text-lg leading-relaxed">
          {article.content.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      ) : (
        <div className="mx-auto max-w-3xl px-4 lg:px-8 py-12">
          <div className="rounded-[28px] border border-border bg-cream p-6 sm:p-8">
            <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand">
              Контент в переносе
            </div>
            <p className="mt-4 text-lg leading-relaxed text-foreground">
              Полный текст этой статьи пока не перенесен в новый storefront. Актуальная
              версия опубликована на действующем сайте Optika100.
            </p>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">
              {article.excerpt}
            </p>
            <a
              href={article.productionUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-brand px-6 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90"
            >
              Читать на optika100.com
              <ChevronRight className="h-4 w-4" />
            </a>
          </div>
        </div>
      )}

      {showProgressiveCatalog && (
        <aside className="mx-auto max-w-3xl px-4 pb-10 lg:px-8" aria-label="Каталог прогрессивных линз">
          <div className="space-y-2 rounded-2xl border border-border bg-cream p-5 sm:p-6">
            <p className="font-serif text-xl">Сравните прогрессивные линзы и цены</p>
            <a href={PROGRESSIVE_CATALOG} className="inline-flex min-h-11 items-center gap-1 font-semibold text-brand underline-offset-4 hover:underline">
              Открыть каталог прогрессивных линз <ChevronRight className="size-4" aria-hidden="true" />
            </a>
          </div>
        </aside>
      )}

      <section className="bg-surface">
        <div className="storefront-container py-16">
          <h2 className="font-serif text-2xl mb-8">Читайте также</h2>
          <div className="grid md:grid-cols-3 gap-8">
            {more.map((a) => (
              <Link
                key={a.slug}
                to="/blog/$category/$slug"
                params={{ category: a.categorySlug, slug: a.slug }}
                className="group block"
              >
                <div className="aspect-[4/3] bg-background rounded-sm overflow-hidden mb-3">
                  <img
                    src={a.cover}
                    alt={a.title}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                </div>
                <div className="text-xs uppercase tracking-wider text-brand">
                  {a.category}
                </div>
                <h3 className="font-serif text-lg mt-1 group-hover:text-brand">
                  {a.title}
                </h3>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </article>
  );
}
