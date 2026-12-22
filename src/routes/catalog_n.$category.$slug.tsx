import { createFileRoute, notFound } from "@tanstack/react-router";
import { StorefrontNotFound } from "@/components/StorefrontNotFound";
import { isMissingCatalogPage, NOT_FOUND_TITLE } from "@/lib/not-found";
import { CatalogRouteView } from "@/components/CatalogRouteView";
import { ProductPage } from "./catalog_s.$category.$slug";
import { categoryForCatalogPath } from "@/data/categories";
import { catalogConfig } from "@/routes/catalog_s.$category";
import { catalogSectionMetadata } from "@/data/catalog-seo";
import { frameCatalogSchemas } from "@/data/frame-catalog-seo";
import { frameBrandRobots } from "@/lib/frame-landing";
import { productMetaDescription, productCanonicalUrl, productSchemaScripts } from "@/lib/product-seo";
import {
  catalogLoaderDeps,
  applyCatalogState,
  catalogSearchSchema,
  normalizeCatalogSearch,
  resolveCatalogRoute,
  type CatalogSearch,
} from "@/lib/catalog-route";

export const Route = createFileRoute("/catalog_n/$category/$slug")({
  validateSearch: (search: Record<string, unknown>) => normalizeCatalogSearch(catalogSearchSchema.parse(search)),
  loaderDeps: ({ search }) => catalogLoaderDeps(search),
  loader: async ({ params, deps, abortController }) => {
    const resolved = await resolveCatalogRoute(
      `${params.category}/${params.slug}`,
      deps,
      "nvk",
      abortController.signal,
    );
    if (!resolved) throw notFound();
    return resolved;
  },
  head: ({ loaderData, params, match }) => {
    if (!loaderData) return { meta: [{ title: "Товар · ОПТИКА 100%" }] };
    if (loaderData.kind === "catalog") {
      if (isMissingCatalogPage(loaderData.result)) return { meta: [{ title: NOT_FOUND_TITLE }] };
      const category = categoryForCatalogPath(loaderData.sectionPath);
      const sectionSeo = catalogSectionMetadata(loaderData.sectionPath, category ? catalogConfig[category] : {
        title: "Каталог", metaTitle: "Каталог · ОПТИКА 100%", metaDescription: "Каталог ОПТИКА 100%.",
      }, "nvk");
      return {
        scripts: loaderData.result.state === "ok" ? frameCatalogSchemas(loaderData.sectionPath, loaderData.result.data, "nvk") : [],
        meta: [
          { title: sectionSeo.metaTitle },
          { name: "description", content: sectionSeo.metaDescription },
          { property: "og:title", content: sectionSeo.metaTitle },
          { property: "og:description", content: sectionSeo.metaDescription },
          ...frameBrandRobots(loaderData.sectionPath, "nvk", match.search),
        ],
        links: [
          {
            rel: "canonical",
            href: `https://optika100.com/catalog_n/${params.category}/${params.slug}/`,
          },
        ],
      };
    }
    const product = loaderData.data.product;
    const description = productMetaDescription(product);
    const productUrl = productCanonicalUrl(product, `https://optika100.com/catalog_n/${params.category}/${params.slug}/`);
    return {
      scripts: productSchemaScripts(product, productUrl),
      meta: [
        { title: `${product.brand} ${product.name} — купить · ОПТИКА 100%` },
        { name: "description", content: description },
        { property: "og:title", content: `${product.brand} ${product.name}` },
        { property: "og:description", content: description },
        { property: "og:image", content: product.images[0] },
        { property: "og:type", content: "product" },
      ],
      links: [
        {
          rel: "canonical",
          href: productUrl,
        },
      ],
    };
  },
  component: ProductRoutePage,
  notFoundComponent: StorefrontNotFound,
});

function ProductRoutePage() {
  const params = Route.useParams();
  const resolved = Route.useLoaderData();
  const search = Route.useSearch() as CatalogSearch;
  const navigate = Route.useNavigate();

  if (resolved.kind === "catalog") {
    return (
      <CatalogRouteView
        sectionPath={resolved.sectionPath}
        catalogPath={`/catalog_n/${resolved.sectionPath}`}
        city="nvk"
        result={resolved.result}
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

  return (
    <ProductPage data={resolved.data} city="nvk" catalogPath={`/catalog_n/${params.category}`} />
  );
}

