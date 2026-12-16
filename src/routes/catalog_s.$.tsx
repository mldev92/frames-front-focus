import { createFileRoute, notFound } from "@tanstack/react-router";
import { isMissingCatalogPage, NOT_FOUND_TITLE } from "@/lib/not-found";
import { CatalogRouteView } from "@/components/CatalogRouteView";
import { catalogSectionMetadata } from "@/data/catalog-seo";
import { productMetaDescription, productCanonicalUrl, productSchemaScripts } from "@/lib/product-seo";
import { frameCatalogSchemas } from "@/data/frame-catalog-seo";
import { progressiveSchemas } from "@/lib/progressive-lenses";
import { categoryForCatalogPath } from "@/data/categories";
import { ProductPage } from "@/routes/catalog_s.$category.$slug";
import { catalogConfig } from "@/routes/catalog_s.$category";
import {
  catalogLoaderDeps,
  applyCatalogState,
  catalogSearchSchema,
  normalizeCatalogSearch,
  resolveCatalogRoute,
  type CatalogSearch,
} from "@/lib/catalog-route";

export const Route = createFileRoute("/catalog_s/$")({
  validateSearch: (search: Record<string, unknown>) => normalizeCatalogSearch(catalogSearchSchema.parse(search)),
  loaderDeps: ({ search }) => catalogLoaderDeps(search),
  loader: async ({ params, deps, abortController }) => {
    const resolved = await resolveCatalogRoute(params._splat ?? "", deps, "spb", abortController.signal);
    if (!resolved || !categoryForCatalogPath(resolved.sectionPath)) throw notFound();
    return resolved;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Каталог · ОПТИКА 100%" }] };
    const canonical = `https://optika100.com/catalog_s/${(params._splat ?? "").replace(/^\/|\/$/g, "")}/`;
    if (loaderData.kind === "product") {
      const product = loaderData.data.product;
      const description = productMetaDescription(product);
      const productUrl = productCanonicalUrl(product, canonical);
      return {
        scripts: productSchemaScripts(product, productUrl),
        meta: [
          { title: `${product.brand} ${product.name} — купить · ОПТИКА 100%` },
          { name: "description", content: description },
          { property: "og:description", content: description },
          { property: "og:title", content: `${product.brand} ${product.name}` },
          { property: "og:image", content: product.images[0] },
        ],
        links: [{ rel: "canonical", href: productUrl }],
      };
    }
    if (isMissingCatalogPage(loaderData.result)) return { meta: [{ title: NOT_FOUND_TITLE }] };
    const category = categoryForCatalogPath(loaderData.sectionPath);
    const config = category ? catalogConfig[category] : undefined;
    const sectionSeo = config && catalogSectionMetadata(loaderData.sectionPath, config);
    return {
      scripts: [
        ...(loaderData.result.state === "ok" ? frameCatalogSchemas(loaderData.sectionPath, loaderData.result.data) : []),
        ...progressiveSchemas(loaderData.sectionPath),
      ],
      meta: [
        { title: sectionSeo?.metaTitle ?? config?.metaTitle ?? "Каталог · ОПТИКА 100%" },
        { name: "description", content: sectionSeo?.metaDescription ?? config?.metaDescription ?? "" },
        { property: "og:title", content: sectionSeo?.metaTitle ?? config?.metaTitle ?? "Каталог · ОПТИКА 100%" },
        { property: "og:description", content: sectionSeo?.metaDescription ?? config?.metaDescription ?? "" },
      ],
      links: [{ rel: "canonical", href: canonical }],
    };
  },
  component: CatalogSplatPage,
});

function CatalogSplatPage() {
  const data = Route.useLoaderData();
  const search = Route.useSearch() as CatalogSearch;
  const navigate = Route.useNavigate();

  if (data.kind === "product") {
    return <ProductPage data={data.data} city="spb" catalogPath={`/catalog_s/${data.sectionPath}`} />;
  }

  return (
    <CatalogRouteView
      sectionPath={data.sectionPath}
      catalogPath={`/catalog_s/${data.sectionPath}`}
      city="spb"
      result={data.result}
      search={search}
      onRetry={() => navigate({ search: (current: CatalogSearch) => ({ ...current }), replace: true })}
      onStateChange={(next) => {
        void navigate({
          search: (current: CatalogSearch) => applyCatalogState(current, next),
          resetScroll: next.page !== undefined,
        });
      }}
    />
  );
}

