import { useEffect, useMemo, useState } from "react";
import { StorefrontNotFound } from "@/components/StorefrontNotFound";
import { isMissingCatalogPage } from "@/lib/not-found";
import { useNavigate, useRouterState } from "@tanstack/react-router";
import { CatalogListing, type CatalogStateChange } from "@/components/CatalogListing";
import { CatalogBreadcrumbs, CatalogCategoryNav } from "@/components/CatalogNavigation";
import { CatalogSeoContent } from "@/components/CatalogSeoContent";
import { NovokuznetskCatalogLink } from "@/components/NovokuznetskCatalogNav";
import {
  ProgressiveCatalogGuide,
  ProgressiveCatalogIntro,
} from "@/components/ProgressiveCatalogContent";
import { CatalogAdminActions } from "@/components/CatalogAdminActions";
import {
  ContactLensCatalogFooter,
  ContactLensCatalogGuide,
  ContactLensCatalogIntro,
  ContactLensSubcategoryNav,
} from "@/components/ContactLensCatalogSeo";
import { LensLinesCatalog } from "@/components/LensLinesCatalog";
import { LensSearch } from "@/components/LensSearch";
import { FrameLandingIntro, FrameLandingFooter } from "@/components/FrameCatalogLanding";
import { FrameBrandFooterNvk, NovokuznetskFrameBrands } from "@/components/FrameBrandNovokuznetsk";
import { frameLanding, frameLandingTitle } from "@/lib/frame-landing";
import { catalogHref, categoryForCatalogPath, catalogSectionTitle } from "@/data/categories";
import { frameBreadcrumbs } from "@/data/frame-catalog-seo";
import { catalogConfig } from "@/routes/catalog_s.$category";
import {
  applyCatalogState,
  searchToFilters,
  type CatalogSearch,
  type LoaderResult,
} from "@/lib/catalog-route";
import { getSpectacleMyopiaModelFromQuery } from "@/lib/myopia-lenses";
import {
  PROGRESSIVE_CATALOG,
  PROGRESSIVE_LENS_TYPE,
  PROGRESSIVE_SECTION,
} from "@/lib/progressive-lenses";
import { useCityStore, type CityCode } from "@/lib/store/city";

interface CatalogRouteViewProps {
  sectionPath: string;
  catalogPath: string;
  city: CityCode;
  result: LoaderResult;
  search: CatalogSearch;
  onRetry: () => void;
  onStateChange: (next: CatalogStateChange) => void;
}

const catalogMessages = {
  index_not_ready: {
    title: "Каталог обновляется",
    text: "Идёт обновление каталога — это занимает около минуты. Попробуйте обновить страницу.",
  },
  error: {
    title: "Не удалось загрузить каталог",
    text: "Проверьте соединение и попробуйте ещё раз.",
  },
  lens_lines: { title: "Раздел недоступен", text: "Попробуйте обновить страницу." },
};

function CatalogMessage({
  title,
  text,
  onRetry,
}: {
  title: string;
  text: string;
  onRetry: () => void;
}) {
  return (
    <div className="w-full py-24 text-center">
      <div className="font-serif text-2xl text-foreground mb-3">{title}</div>
      <p className="text-sm text-muted-foreground mb-6">{text}</p>
      <button
        onClick={onRetry}
        className="inline-flex items-center gap-2 border border-border rounded-full px-5 py-2.5 text-sm hover:border-ink hover:bg-surface transition-all"
        style={{ transitionDuration: "var(--duration-snap)" }}
      >
        Попробовать снова
      </button>
    </div>
  );
}

export function CatalogRouteView({
  sectionPath,
  catalogPath,
  city,
  result,
  search,
  onRetry,
  onStateChange,
}: CatalogRouteViewProps) {
  const navigate = useNavigate();
  const setCity = useCityStore((state) => state.setCity);
  const pending = useRouterState({ select: (state) => state.status === "pending" });
  const [mounted, setMounted] = useState(false);
  const normalizedSectionPath = sectionPath.replace(/^\/+|\/+$/g, "");
  const landing = frameLanding(normalizedSectionPath, city);
  const listingFilters = useMemo(() => {
    const filters = searchToFilters(search);
    if (landing === "brand") delete filters.brand;
    return filters;
  }, [landing, search]);

  useEffect(() => setMounted(true), []);
  useEffect(() => setCity(city), [city, setCity]);

  const category = categoryForCatalogPath(sectionPath);
  if (!category) return <StorefrontNotFound />;

  const config = catalogConfig[category];
  const isContactLensRoot = city === "spb" && normalizedSectionPath === "kontaktnye_linzy_";
  const isColoredContactLens =
    city === "spb" && normalizedSectionPath === "kontaktnye_linzy_/tsvetnye";
  const isLensRoot = normalizedSectionPath === "linzy_dlya_ochkov";
  const isProgressive = city === "spb" && normalizedSectionPath === PROGRESSIVE_SECTION;
  const sectionTitle = catalogSectionTitle(sectionPath, config.title);
  const categoryHref = catalogHref(category, city);
  const crumbs = landing
    ? frameBreadcrumbs(sectionPath, city).slice(1)
    : normalizedSectionPath.includes("/")
      ? [{ label: config.title, href: categoryHref }, { label: sectionTitle }]
      : [{ label: sectionTitle }];
  const navigation = (
    <>
      <CatalogBreadcrumbs city={city} items={crumbs} />
      <CatalogCategoryNav city={city} category={category} />
      {isContactLensRoot && <ContactLensSubcategoryNav />}
    </>
  );
  const regionLink = city === "spb" && <NovokuznetskCatalogLink section={normalizedSectionPath} />;

  if (isLensRoot || isProgressive) {
    const appliedFilters = searchToFilters(search);
    const model = isLensRoot ? getSpectacleMyopiaModelFromQuery(search.lensQuery) : undefined;
    const subtitle = config.subtitle;
    const progressiveWord = PROGRESSIVE_LENS_TYPE.toLocaleLowerCase("ru");
    const linkIndex =
      isLensRoot && city === "spb" ? (subtitle?.indexOf(progressiveWord) ?? -1) : -1;
    return (
      <>
        <div className="storefront-container py-10">
          {navigation}
          {isProgressive && <CatalogAdminActions sectionPath={normalizedSectionPath} city={city} />}
          {regionLink}
          <div className="mb-8">
            <h1 className="font-serif text-4xl lg:text-5xl">{sectionTitle}</h1>
            {isProgressive ? (
              <ProgressiveCatalogIntro />
            ) : (
              subtitle && (
                <p className="mt-3 text-muted-foreground max-w-2xl">
                  {linkIndex === -1 ? (
                    subtitle
                  ) : (
                    <>
                      {subtitle.slice(0, linkIndex)}
                      <a
                        className="text-brand underline underline-offset-4"
                        href={PROGRESSIVE_CATALOG}
                      >
                        {progressiveWord}
                      </a>
                      {subtitle.slice(linkIndex + progressiveWord.length)}
                    </>
                  )}
                </p>
              )
            )}
          </div>
          {isLensRoot && <LensSearch initialQuery={model ? undefined : search.lensQuery} />}
          <div
            id={isProgressive ? "catalog-products" : undefined}
            className={isProgressive ? "scroll-mt-24" : undefined}
          >
            <LensLinesCatalog
              key={`${city}:${normalizedSectionPath}`}
              city={city}
              initialCards={result.state === "lens_lines" ? result.initialCards : undefined}
              fixedLensType={isProgressive ? PROGRESSIVE_LENS_TYPE : undefined}
              modelSlug={model?.slug}
              initialFilters={appliedFilters}
              appliedSort={search.sort ?? "default"}
              appliedPriceMin={search.priceMin}
              appliedPriceMax={search.priceMax}
              page={search.page ?? 1}
              onStateChange={(next) => {
                if (model && next.clearModel) {
                  void navigate({
                    to: ".",
                    search: (previous: CatalogSearch) =>
                      applyCatalogState({ ...previous, lensQuery: undefined }, next),
                  });
                  return;
                }
                onStateChange(next);
              }}
            />
          </div>
        </div>
        {isProgressive && <ProgressiveCatalogGuide />}
        {city === "spb" && <CatalogSeoContent sectionPath={sectionPath} />}
      </>
    );
  }

  // Ни товара, ни раздела с таким адресом: оформленная страница 404, а не «сбой связи».
  if (isMissingCatalogPage(result)) return <StorefrontNotFound />;
  if (result.state !== "ok") {
    return (
      <div className="w-full px-6 py-10">
        {navigation}
        <CatalogMessage {...catalogMessages[result.state]} onRetry={onRetry} />
      </div>
    );
  }

  const supportsFacetFiltering = Object.keys(result.data.facets ?? {}).length > 0;
  const landingData = result.landingData;

  return (
    <>
      <CatalogListing
        title={
          landing
            ? frameLandingTitle(normalizedSectionPath, city)
            : isContactLensRoot
              ? "Контактные линзы в Санкт-Петербурге"
              : sectionTitle
        }
        subtitle={
          isContactLensRoot || isColoredContactLens || landing ? undefined : config.subtitle
        }
        adminActions={
          landing !== "brand" && (
            <CatalogAdminActions sectionPath={normalizedSectionPath} city={city} />
          )
        }
        headerAfterTitle={
          landing ? (
            <FrameLandingIntro path={normalizedSectionPath} kind={landing} data={landingData} city={city} />
          ) : isContactLensRoot || isColoredContactLens ? (
            <ContactLensCatalogIntro
              data={result.data}
              variant={isContactLensRoot ? "root" : "colored"}
            />
          ) : undefined
        }
        headerBeforeTitle={
          <>
            {navigation}
            {regionLink}
          </>
        }
        catalogId={
          isContactLensRoot || isColoredContactLens || landing ? "catalog-products" : undefined
        }
        data={result.data}
        facets={(config.facets ?? []).filter((facet) => landing !== "brand" || facet !== "brand")}
        facetFilteringEnabled={supportsFacetFiltering}
        categoryKey={category}
        initialFilters={listingFilters}
        expandedFacet={search.expand}
        appliedSort={search.sort ?? "default"}
        appliedPriceMin={search.priceMin}
        appliedPriceMax={search.priceMax}
        page={search.page ?? 1}
        loading={mounted && pending}
        productBasePath={landing === "brand" ? catalogHref("opravy", city).replace(/\/$/, "") : catalogPath}
        city={city}
        onStateChange={onStateChange}
      />
      {isContactLensRoot && <ContactLensCatalogGuide total={result.data.total} />}
      {isContactLensRoot && <ContactLensCatalogFooter />}
      {landing && city === "spb" && (
        <FrameLandingFooter path={normalizedSectionPath} kind={landing} data={landingData} />
      )}
      {landing && city === "nvk" && <FrameBrandFooterNvk path={normalizedSectionPath} data={landingData} />}
      {city === "nvk" && normalizedSectionPath === "opravy" && <NovokuznetskFrameBrands />}
      {city === "spb" && <CatalogSeoContent sectionPath={sectionPath} />}
    </>
  );
}
