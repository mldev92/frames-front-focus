import { createFileRoute, Link, notFound, useLocation } from "@tanstack/react-router";
import { StorefrontNotFound } from "@/components/StorefrontNotFound";
import { isMissingCatalogPage, NOT_FOUND_TITLE } from "@/lib/not-found";
import { useEffect, useState } from "react";
import { formatProductPrice, hasProductPrice } from "@/lib/product-price";
import { Heart, ChevronRight, ShieldCheck, Truck } from "lucide-react";
import { toast } from "sonner";
import { catalogSectionTitle, categoryForCatalogPath, productCatalogHref } from "@/data/categories";
import {
  isMisightPromoProduct,
  MISIGHT_PROMO,
  PACK_CHOICES,
  packLabel,
  PER_EYE_PACK_CHOICES,
  perEyePackLabel,
  perEyePackQty,
  requestedPackQty,
} from "@/data/promotions";
import type { Product } from "@/data/types";
import { useCart, formatPrice } from "@/lib/store/cart";
import { ProductCard } from "@/components/ProductCard";
import { PromoBadge } from "@/components/PromoBadge";
import { AdminProductAction } from "@/components/AdminProductAction";
import { missingProductPhoto, ProductDetailGallery } from "@/components/ProductDetailGallery";
import { ProductInfoSections } from "@/components/ProductInfoSections";
import { extraGalleryPhotos } from "@/lib/characteristics";
import { getOfferStock, getProductArticle, getProductDisplayBrand } from "@/lib/product";
import { productColorChoices, productColorHex, productColorLabel, requestedProductColor } from "@/lib/product-card";
import { LensWizard } from "@/components/LensWizard/LensWizard";
import { VirtualTryOnModal } from "@/components/VirtualTryOnModal";
import { VIRTUAL_TRY_ON_ENABLED } from "@/lib/runtime";
import { useStorefrontContact } from "@/lib/storefront-content";
import { TBankWidget } from "@/components/TBankWidget";
import { CONSULTATION_LABEL, isMisightProduct, isReserveOnlyProduct } from "@/lib/reserve-only";
import { cn } from "@/lib/utils";
import { RoundedSelect } from "@/components/ui/rounded-select";
import type { EyePrescription, Prescription } from "@/lib/store/cart";
import {
  defaultLensEye,
  defaultLensPrescription,
  eyesEqual,
  lensOptionChoices,
  lensPurchaseComplete,
  lensPurchaseFields,
} from "@/lib/contact-lens-purchase";
import { useCityStore, type CityCode } from "@/lib/store/city";
import { CatalogRouteView } from "@/components/CatalogRouteView";
import { catalogSectionMetadata } from "@/data/catalog-seo";
import { catalogConfig } from "@/routes/catalog_s.$category";
import { stellestCardHeading } from "@/lib/stellest-cards";
import { stellestProductLine } from "@/lib/stellest-offer-pages";
import { lensLineTerms } from "@/lib/lens-line-terms";
import { LensConditions, LensLineGuarantee } from "@/components/LensLineInfo";
import { AppointmentModal } from "@/components/AppointmentModal";
import { isStellestPrevenciaProduct, isStellestRockProduct, productMetaDescription, productCanonicalUrl, productOgTitle, productPageTitle, productSchemaScripts } from "@/lib/product-seo";
import { frameCatalogSchemas } from "@/data/frame-catalog-seo";
import { frameBrandRobots } from "@/lib/frame-landing";
import { progressiveSchemas } from "@/lib/progressive-lenses";
import {
  catalogLoaderDeps,
  applyCatalogState,
  catalogSearchSchema,
  normalizeCatalogSearch,
  resolveCatalogRoute,
  type CatalogSearch,
} from "@/lib/catalog-route";

export const Route = createFileRoute("/catalog_s/$category/$slug")({
  validateSearch: (search: Record<string, unknown>) => normalizeCatalogSearch(catalogSearchSchema.parse(search)),
  loaderDeps: ({ search }) => catalogLoaderDeps(search),
  loader: async ({ params, deps, abortController }) => {
    const resolved = await resolveCatalogRoute(
      `${params.category}/${params.slug}`,
      deps,
      "spb",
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
      });
      return {
        scripts: [
          ...(loaderData.result.state === "ok" ? frameCatalogSchemas(loaderData.sectionPath, loaderData.result.data) : []),
          ...progressiveSchemas(loaderData.sectionPath),
        ],
        meta: [
          { title: sectionSeo.metaTitle },
          { name: "description", content: sectionSeo.metaDescription },
          { property: "og:title", content: sectionSeo.metaTitle },
          { property: "og:description", content: sectionSeo.metaDescription },
          ...frameBrandRobots(loaderData.sectionPath, "spb", match.search),
        ],
        links: [{
          rel: "canonical",
          href: `https://optika100.com/catalog_s/${params.category}/${params.slug}/`,
        }],
      };
    }
    const p = loaderData.data.product;
    const description = productMetaDescription(p);
    const productUrl = productCanonicalUrl(p, `https://optika100.com/catalog_s/${params.category}/${params.slug}/`);
    return {
      scripts: productSchemaScripts(p, productUrl),
      meta: [
        { title: productPageTitle(p) },
        { name: "description", content: description },
        { property: "og:title", content: productOgTitle(p) },
        { property: "og:description", content: description },
        { property: "og:image", content: p.images[0] },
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

export interface ProductRouteData {
  product: Product;
  related: Product[];
}

function ProductRoutePage() {
  const params = Route.useParams();
  const resolved = Route.useLoaderData();
  const search = Route.useSearch() as CatalogSearch;
  const navigate = Route.useNavigate();

  if (resolved.kind === "catalog") {
    return (
      <CatalogRouteView
        sectionPath={resolved.sectionPath}
        catalogPath={`/catalog_s/${resolved.sectionPath}`}
        city="spb"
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
    <ProductPage
      data={resolved.data}
      city="spb"
      catalogPath={`/catalog_s/${params.category}`}
    />
  );
}

interface ProductPageProps {
  data: ProductRouteData;
  city: CityCode;
  catalogPath: string;
}

export function ProductPage(props: ProductPageProps) {
  return <ProductPageContent key={`${props.city}/${props.data.product.slug}`} {...props} />;
}

function ProductPageContent({ data, city, catalogPath }: ProductPageProps) {
  const { product, related } = data;
  const productCatalogPath = productCatalogHref(product, city);
  const setCity = useCityStore((state) => state.setCity);
  const displayBrand = getProductDisplayBrand(product);
  const article = getProductArticle(product);
  const { add, toggleSaved, saved } = useCart();
  const contact = useStorefrontContact(city);
  const isSaved = saved.includes(product.slug);
  const isLens = product.category === "kontaktnye-linzy";
  const search = useLocation({ select: (location) => location.searchStr });
  const colorChoices = productColorChoices(product);
  const [color, setColor] = useState(product.lensOptions?.colors?.options[0]?.label ?? colorChoices[0]?.name);
  const [offerId, setOfferId] = useState(colorChoices.length === 1 ? colorChoices[0].offerId : undefined);
  const requestedColor = isLens ? undefined : requestedProductColor(colorChoices, search);
  const requestedName = requestedColor?.name;
  const requestedOfferId = requestedColor?.offerId;
  // После монтирования: в готовом HTML параметров адреса нет.
  useEffect(() => {
    if (requestedName === undefined) return;
    setColor(requestedName);
    setOfferId(requestedOfferId);
  }, [requestedName, requestedOfferId]);
  const [activeImage, setActiveImage] = useState<string>();
  const [failedImages, setFailedImages] = useState<Set<string>>(() => new Set());
  const [lensModal, setLensModal] = useState(false);
  const [vtoOpen, setVtoOpen] = useState(false);
  const [appointmentOpen, setAppointmentOpen] = useState(false);
  const [prescription, setPrescription] = useState<Prescription>(() => defaultLensPrescription(product));
  const [lensEyeMode, setLensEyeMode] = useState<"same" | "different">("same");
  const [sameEyePackQty, setSameEyePackQty] = useState(1);
  // «Разные параметры»: упаковок на каждый глаз (решение 08.12), всего вдвое больше.
  const [perEyePacks, setPerEyePacks] = useState(1);
  // После монтирования: в готовом HTML параметров адреса нет.
  useEffect(() => {
    const qty = requestedPackQty(search);
    if (qty) {
      setSameEyePackQty(qty);
      setPerEyePacks(perEyePackQty(qty));
    }
  }, [search]);
  const vtoSku = product.vtoSku ?? "rayban_wayfarer_havane_marron";
  const hasOffers = !isLens && colorChoices.some((item) => item.offerId !== undefined);
  const selectedColor = colorChoices.find((item) =>
    hasOffers ? offerId !== undefined && item.offerId === offerId : item.name === color,
  );
  const galleryImages = [...new Set([selectedColor?.image, ...product.images, ...extraGalleryPhotos(product.characteristics)])].filter(
    (image): image is string => !!image?.trim() && image !== missingProductPhoto && !failedImages.has(image),
  );
  const currentImage =
    (activeImage && galleryImages.includes(activeImage) ? activeImage : galleryImages[0]) ?? missingProductPhoto;

  function hideFailedImage(image: string) {
    setFailedImages((current) => current.has(image) ? current : new Set([...current, image]));
  }

  useEffect(() => setCity(city), [city, setCity]);

  const isFrame = product.category === "opravy";
  const isSpectacleLens = product.category === "linzy-dlya-ochkov";
  const isUnitPricedStellest = isStellestPrevenciaProduct(product) || isStellestRockProduct(product);
  // Карточки со страницы «Линзы Essilor Stellest» (дизайнер, п. 7): условия и запись на приём прямо в карточке.
  const stellestLine = stellestProductLine(product);
  const showTryOn =
    VIRTUAL_TRY_ON_ENABLED && !isLens && !isSpectacleLens;
  const isMisight = isMisightProduct(product);
  // Ссылка CooperVision — с идентификатором салона СПб, поэтому кнопка только в каталоге СПб
  // (его же видит регион «Вся Россия»).
  const isMisightPromo = isLens && city === "spb" && isMisightPromoProduct(product);
  // Часть упаковок MiSight не продаётся через интернет: вместо корзины — запись на консультацию по телефону.
  const reserveOnly = isReserveOnlyProduct(product);
  const showInstallment =
    city === "spb" &&
    !reserveOnly &&
    (((isFrame || isSpectacleLens) && product.price > 3500) || (isLens && isMisight));
  const hasPackChoice = isLens && !reserveOnly && isMisightPromoProduct(product);
  const lensQty = isLens && lensEyeMode === "different" ? 2 * perEyePacks : hasPackChoice ? sameEyePackQty : 1;
  const usesOffers = !isLens && (hasOffers || product.requiresOffer);
  const availableOffer = colorChoices.some((item) =>
    item.offerId && item.inStock && hasProductPrice(item.price),
  );
  const inStock = usesOffers ? getOfferStock(colorChoices, selectedColor) : product.inStock;
  const offerPrice = usesOffers ? selectedColor?.price : undefined;
  const price = offerPrice ?? product.price;
  const priorPrice = offerPrice == null ? product.oldPrice : selectedColor?.oldPrice;
  const hasPrice = hasProductPrice(price);
  const oldPrice = hasPrice && hasProductPrice(priorPrice) && priorPrice > price ? priorPrice : undefined;
  const badges = product.badges?.filter((badge) => badge === "Новинка" || badge === "Хит");
  const canBuy = hasPrice && (usesOffers
    ? Boolean(selectedColor?.inStock && hasProductPrice(selectedColor.price))
    : product.inStock !== false);
  const frameForWizard = usesOffers ? { ...product, price } : product;

  useEffect(() => {
    if (!isLens || !product.lensOptions) return;
    if (!color && product.lensOptions.colors?.options[0]) {
      setColor(product.lensOptions.colors.options[0].label);
    }
    setPrescription((current) => {
      const right = defaultLensEye(product, current.right);
      const left = lensEyeMode === "same" ? { ...right } : defaultLensEye(product, current.left);
      if (eyesEqual(current.right, right) && eyesEqual(current.left, left)) return current;
      return { right, left };
    });
  }, [color, isLens, lensEyeMode, product]);

  const addToCart = () => {
    if (!canBuy) return;
    if (isLens && !lensPurchaseComplete(product, prescription)) {
      toast.error("Заполните доступные параметры для обоих глаз");
      return;
    }
    add(frameForWizard, {
      color: usesOffers ? selectedColor?.name : color,
      offerId: usesOffers ? selectedColor?.offerId : undefined,
      image: currentImage,
      prescription: isLens ? prescription : undefined,
      lensEyeMode: isLens ? lensEyeMode : undefined,
      qty: lensQty,
      city,
      ensureInCart: true,
    });
  };

  return (
    <div
      data-catalog-product-id={product.id}
      className="storefront-container product-detail-page pb-10 pt-5 lg:pb-8 lg:pt-8"
    >
      <nav aria-label="Хлебные крошки" className="mb-4 flex items-center gap-1 text-xs text-muted-foreground lg:mb-6">
        <Link to="/" className="shrink-0 hover:text-foreground">
          Главная
        </Link>
        <ChevronRight aria-hidden="true" className="h-3 w-3 shrink-0" />
        <a href={productCatalogPath} className="max-w-[42%] truncate hover:text-foreground lg:max-w-none">
          {catalogSectionTitle(productCatalogPath, categoryName(product.category))}
        </a>
        <ChevronRight aria-hidden="true" className="h-3 w-3 shrink-0" />
        <span aria-current="page" title={product.name} className="min-w-0 truncate">{product.name}</span>
      </nav>

      {(hasPrice || availableOffer) && (
        <a href="#product-purchase" className="mb-4 inline-flex min-h-11 items-center rounded-full border border-brand px-4 text-sm font-medium text-brand lg:hidden">
          {reserveOnly ? "К записи на консультацию" : isLens && product.lensOptions ? "К параметрам и покупке" : "К покупке"}
          <ChevronRight aria-hidden="true" className="ml-1 h-4 w-4" />
        </a>
      )}

      <div className="grid lg:grid-cols-[1fr_380px] xl:grid-cols-[1fr_420px] gap-6 lg:gap-14 items-start">
        {/* LEFT: gallery + long content. На телефоне колонка «раскрыта» (contents), чтобы
            порядок был: фото → покупка (параметры и «В корзину») → характеристики → описание. */}
        <div className="min-w-0 max-lg:contents">
          <div className="min-w-0 max-lg:order-1">
            <ProductDetailGallery
              name={product.name}
              images={galleryImages}
              currentImage={currentImage}
              onSelect={setActiveImage}
              onImageError={hideFailedImage}
              compact={isLens}
              onTryOn={showTryOn ? () => setVtoOpen(true) : undefined}
            />
          </div>

          <div className="min-w-0 max-lg:order-3 max-lg:[&>div]:mt-0">
            <ProductInfoSections
              product={product}
              showPrescription={isFrame}
              prescriptionVariant={isLens ? "contacts" : "frames"}
              prescription={prescription}
              onPrescriptionChange={setPrescription}
            />
            {stellestLine && <LensLineGuarantee line={{ title: stellestLine }} />}
          </div>
        </div>

        <aside
          id="product-purchase"
          aria-label="Покупка"
          tabIndex={-1}
          className="min-w-0 scroll-mt-[calc(var(--o100-admin-panel-offset,0px)+4.5rem)] max-lg:order-2"
        >
          <div className="relative rounded-xl border border-border bg-card p-4 shadow-sm sm:p-6">
            <button
              onClick={() => toggleSaved(product.slug)}
              aria-label="Отложить"
              className="absolute top-4 right-4 p-2 rounded-full hover:bg-surface transition-colors"
            >
              <Heart className={cn("h-5 w-5", isSaved && "fill-brand text-brand")} />
            </button>

            <div className="text-xs uppercase tracking-wider text-muted-foreground">
              {displayBrand}
            </div>
            <h1 className="font-serif text-2xl lg:text-3xl mt-1 pr-10">{stellestCardHeading(product)}</h1>
            <AdminProductAction id={product.id} name={product.name} />

            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className={cn("font-medium", inStock === true ? "text-green-700" : "text-foreground")}>
                {inStock === true ? "В наличии" : inStock === false ? "Нет в наличии" : "Наличие уточняйте"}
              </span>
              {article && <span className="min-w-0 break-words text-muted-foreground">Арт. {article}</span>}
            </div>
            <PromoBadge product={product} city={city} className="mt-3 text-base" />

            <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="font-serif text-3xl">{formatProductPrice(price, lensQty)}</span>
              {isUnitPricedStellest && hasPrice && <span className="text-sm text-muted-foreground">за линзу</span>}
              {oldPrice && (
                <s className="text-sm text-muted-foreground">
                  <span className="sr-only">Прежняя цена: </span>{formatPrice(oldPrice * lensQty)}
                </s>
              )}
            </div>
            {hasPrice && isLens && lensQty > 1 && (
              <div className="mt-1 text-xs text-muted-foreground">
                {formatPrice(price)} × {packLabel(lensQty)}
              </div>
            )}

            {showInstallment && (
              <div className="mt-2">
                <TBankWidget />
              </div>
            )}

            {!!badges?.length && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {badges.map((badge) => (
                  <span key={badge} className="rounded-sm bg-surface px-2 py-1 text-[10px] uppercase tracking-wider">
                    {badge}
                  </span>
                ))}
              </div>
            )}

            {colorChoices.length > 1 && (!isLens || !product.lensOptions?.colors) && (
              <div className="mt-5">
                <div className="text-xs text-muted-foreground mb-2">
                  {usesOffers && !selectedColor ? "Выберите вариант" : (
                    <>Цвет: <span className="text-foreground">{usesOffers ? selectedColor?.name : color}</span></>
                  )}
                </div>
                <div className="flex gap-2 flex-wrap">
                  {colorChoices.map((c) => {
                    const label = productColorLabel(c, colorChoices);
                    const hex = productColorHex(c);
                    return (
                      <button
                        key={c.offerId ?? c.name}
                        type="button"
                        onClick={() => {
                          setColor(c.name);
                          setOfferId(c.offerId);
                          setActiveImage(undefined);
                        }}
                        aria-label={label}
                        aria-pressed={usesOffers ? c.offerId === offerId : color === c.name}
                        disabled={c.inStock === false || (usesOffers && (!c.inStock || !hasProductPrice(c.price)))}
                        className={cn(
                          "inline-flex min-h-9 items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-xs transition-all disabled:opacity-50",
                          (usesOffers ? c.offerId === offerId : color === c.name) ? "border-foreground" : "border-border",
                        )}
                      >
                        {hex && c.inStock !== false && (
                          <span aria-hidden="true" className="size-2.5 rounded-full border border-foreground/20" style={{ backgroundColor: hex }} />
                        )}
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {isLens && product.lensOptions && (
              <LensPurchaseOptions
                product={product}
                color={color}
                onColorChange={setColor}
                eyeMode={lensEyeMode}
                onEyeModeChange={(mode) => {
                  setLensEyeMode(mode);
                  if (mode === "same") {
                    setPrescription((current) => ({ right: current.right, left: { ...current.right } }));
                  }
                }}
                prescription={prescription}
                onPrescriptionChange={setPrescription}
              />
            )}

            {hasPackChoice && canBuy && lensEyeMode === "same" && (
              <label className="mt-5 flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
                Количество упаковок
                <div className="min-w-[11rem]">
                  <RoundedSelect
                    ariaLabel="Количество упаковок"
                    value={String(sameEyePackQty)}
                    onValueChange={(next) => setSameEyePackQty(Number(next))}
                    className="min-h-11"
                    options={PACK_CHOICES.map((qty) => ({ value: String(qty), label: packLabel(qty) }))}
                  />
                </div>
              </label>
            )}

            {hasPackChoice && canBuy && lensEyeMode === "different" && (
              <label className="mt-5 flex flex-wrap items-center justify-between gap-2 text-sm font-medium">
                Упаковок на каждый глаз
                <div className="min-w-[11rem]">
                  <RoundedSelect
                    ariaLabel="Упаковок на каждый глаз"
                    value={String(perEyePacks)}
                    onValueChange={(next) => setPerEyePacks(Number(next))}
                    className="min-h-11"
                    options={PER_EYE_PACK_CHOICES.map((qty) => ({ value: String(qty), label: perEyePackLabel(qty) }))}
                  />
                </div>
              </label>
            )}

            <div className="mt-6 space-y-2.5">
              {reserveOnly ? (
                <>
                  <a
                    href={contact.phone.href}
                    className="block w-full rounded-full border border-brand bg-brand px-4 py-3.5 text-center font-medium text-brand-foreground hover:opacity-90"
                  >
                    {CONSULTATION_LABEL}
                  </a>
                  {/* Номер текстом: на компьютере кнопка-звонок может ничего не открыть */}
                  <p className="text-base leading-snug text-black">
                    Позвоните нам:{" "}
                    <a href={contact.phone.href} className="whitespace-nowrap font-medium underline underline-offset-4">
                      {contact.phone.label}
                    </a>
                    . Запишем на консультацию в салон {city === "nvk" ? "в Новокузнецке" : "в Санкт-Петербурге"} и
                    подтвердим наличие линз. Покупка и примерка — в салоне.
                  </p>
                </>
              ) : canBuy || (usesOffers && availableOffer) ? (
                <>
                  {isFrame && (
                    <button
                      type="button"
                      onClick={() => setLensModal(true)}
                      disabled={!canBuy}
                      className="w-full rounded-full border border-brand bg-brand px-4 py-3.5 font-medium text-brand-foreground hover:opacity-90 disabled:opacity-50"
                    >
                      Подобрать линзы для оправы
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={addToCart}
                    disabled={!canBuy}
                    className={cn(
                      "w-full rounded-full border px-4 py-3.5 font-medium disabled:opacity-50",
                      isFrame
                        ? "border-foreground text-foreground hover:bg-foreground hover:text-background"
                        : "border-brand bg-brand text-brand-foreground hover:opacity-90",
                    )}
                  >
                    {isFrame ? "Добавить в корзину оправу без линз" : "Добавить в корзину"}
                  </button>
                </>
              ) : (
                <a href="/contacts/" className="block w-full rounded-full border border-brand bg-brand px-4 py-3.5 text-center font-medium text-brand-foreground">
                  {hasPrice ? "Уточнить наличие" : "Уточнить цену"}
                </a>
              )}
              {isMisight && !reserveOnly && (
                <a
                  href={contact.phone.href}
                  className="block w-full rounded-full border border-foreground px-4 py-3.5 text-center font-medium text-foreground hover:bg-foreground hover:text-background"
                >
                  {CONSULTATION_LABEL}
                </a>
              )}
              {stellestLine && (
                <button
                  type="button"
                  onClick={() => setAppointmentOpen(true)}
                  className="w-full rounded-full border border-foreground px-4 py-3.5 font-medium text-foreground hover:bg-foreground hover:text-background"
                >
                  Записаться на приём
                </button>
              )}
            </div>

            {/* Под кнопками: в узкой колонке блок высокий, над кнопками он увёл бы их за первый экран. */}
            {stellestLine && (
              <LensConditions
                // Stellest изготавливают по рецепту; единица цены — та же, что подписана у цены выше.
                terms={lensLineTerms(
                  { title: stellestLine, designs: [], availability: "order" },
                  city,
                  isUnitPricedStellest ? "lens" : "unstated",
                )}
                compact
              />
            )}

            {isMisightPromo && (
              <div className="mt-5 text-lg leading-snug text-black">
                {/* Условия и шаги — одним шрифтом, размером и цветом, как и описание товара */}
                <p className="mb-3">{MISIGHT_PROMO.terms}</p>
                <a
                  href={MISIGHT_PROMO.ctaHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full rounded-full border border-brand py-3 text-center text-base font-medium text-brand transition-colors hover:bg-brand hover:text-brand-foreground"
                >
                  {MISIGHT_PROMO.ctaLabel}
                </a>
                <ol className="mt-4 space-y-3">
                  {MISIGHT_PROMO.steps.map((step, index) => (
                    <li key={step} className="flex gap-3">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-black text-sm font-medium">
                        {index + 1}
                      </span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ol>
                <p className="mb-2 mt-4">{MISIGHT_PROMO.sendLabel}</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { name: "Telegram", href: contact.telegram.href },
                    { name: "MAX", href: contact.max.href },
                  ].map((messenger) => (
                    <a
                      key={messenger.name}
                      href={messenger.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="grid min-h-12 place-items-center rounded-full border border-black text-base font-medium text-black transition-colors hover:bg-black hover:text-white"
                    >
                      {messenger.name}
                    </a>
                  ))}
                </div>
              </div>
            )}

            <section className="mt-6 space-y-2 border-t border-border pt-4 text-sm leading-relaxed">
              <h2 className="font-medium">Получение и обслуживание</h2>
              <ul className="space-y-2 pb-1 text-base font-medium text-black">
                {/* Товары «только бронь» онлайн не продаются, доставку для них не обещаем */}
                {!reserveOnly && (
                  <li className="flex items-center gap-3">
                    <Truck className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    Доставка во все города России
                  </li>
                )}
                <li className="flex items-center gap-3">
                  <ShieldCheck className="h-5 w-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  Гарантия качества
                </li>
              </ul>
              <p>Город каталога: {city === "nvk" ? "Новокузнецк" : "Санкт-Петербург"}.</p>
              <p>Способы и стоимость доставки или самовывоза уточняются при оформлении.</p>
              <p>Наличие в конкретном салоне можно уточнить у консультанта.</p>
              <div className="flex flex-wrap gap-x-5">
                <a href="/payment/" className="inline-flex min-h-11 items-center font-medium text-brand underline underline-offset-4">
                  Оплата и получение
                </a>
                <a href="/contacts/" className="inline-flex min-h-11 items-center font-medium text-brand underline underline-offset-4">
                  Контакты салонов
                </a>
                <a href="/warranty/" className="inline-flex min-h-11 items-center font-medium text-brand underline underline-offset-4">
                  Гарантия и возврат
                </a>
              </div>
            </section>
          </div>
        </aside>
      </div>

      {/* Related */}
      {related.length > 0 && (
        <section className="mt-24">
          <h2 className="font-serif text-2xl lg:text-3xl mb-8">Похожие товары</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-x-5 gap-y-10">
            {related.map((p) => (
              <ProductCard key={p.slug} product={p} catalogPath={catalogPath} city={city} />
            ))}
          </div>
        </section>
      )}

      {isFrame && (
        <LensWizard
          open={lensModal}
          onClose={() => setLensModal(false)}
          frame={frameForWizard}
          previewImage={currentImage}
          city={city}
          selectedColor={selectedColor?.name}
          selectedOfferId={usesOffers ? selectedColor?.offerId : undefined}
        />
      )}
      {showTryOn && (
        <VirtualTryOnModal open={vtoOpen} onClose={() => setVtoOpen(false)} vtoSku={vtoSku} />
      )}
      {stellestLine && <AppointmentModal open={appointmentOpen} onOpenChange={setAppointmentOpen} />}
    </div>
  );
}

function LensPurchaseOptions({
  product,
  color,
  onColorChange,
  eyeMode,
  onEyeModeChange,
  prescription,
  onPrescriptionChange,
}: {
  product: Product;
  color?: string;
  onColorChange: (value: string) => void;
  eyeMode: "same" | "different";
  onEyeModeChange: (value: "same" | "different") => void;
  prescription: Prescription;
  onPrescriptionChange: (value: Prescription) => void;
}) {
  const fields = lensPurchaseFields(product);
  const colorOptions = product.lensOptions?.colors?.options ?? [];

  const updateEye = (eye: "right" | "left", field: keyof EyePrescription, next: string) => {
    const updated: Prescription = {
      ...prescription,
      [eye]: { ...prescription[eye], [field]: next },
    };
    if (eyeMode === "same" && eye === "right") {
      updated.left = { ...updated.right };
    }
    onPrescriptionChange(updated);
  };

  return (
    <section className="mt-6 border-t border-border pt-5">
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="font-serif text-lg font-semibold">Параметры линз</h2>
        {eyeMode === "different" && (
          <span className="text-xs text-muted-foreground">2 упаковки</span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onEyeModeChange("same")}
          className={cn(
            "rounded-lg border px-3 py-2 text-left text-xs transition-colors",
            eyeMode === "same" ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:border-foreground",
          )}
        >
          Одинаковые параметры
        </button>
        <button
          type="button"
          onClick={() => onEyeModeChange("different")}
          className={cn(
            "rounded-lg border px-3 py-2 text-left text-xs transition-colors",
            eyeMode === "different" ? "border-foreground bg-foreground text-background" : "border-border bg-card hover:border-foreground",
          )}
        >
          Разные параметры
        </button>
      </div>

      {fields.length > 0 && (
        <div className="mt-4 space-y-4">
          {(["right", "left"] as const).map((eye) => (
            <div
              key={eye}
              className={cn(
                "space-y-3 rounded-xl border border-border bg-surface/40 p-3",
                eye === "left" && eyeMode === "same" && "hidden",
              )}
            >
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {eyeMode === "different"
                  ? eye === "right" ? "Правый глаз (OD)" : "Левый глаз (OS)"
                  : "Оба глаза"}
              </div>
              {fields.map(({ key, prescriptionKey }) => {
                const field = product.lensOptions?.[key];
                if (!field) return null;
                return (
                  <label key={`${eye}-${key}`} className="block">
                    <span className="mb-1 block text-xs text-muted-foreground">{field.label}</span>
                    <RoundedSelect
                      ariaLabel={field.label}
                      value={prescription[eye][prescriptionKey] ?? ""}
                      onValueChange={(next) => updateEye(eye, prescriptionKey, next)}
                      className="min-h-10"
                      options={lensOptionChoices(product, key)}
                    />
                  </label>
                );
              })}
            </div>
          ))}
        </div>
      )}

      {colorOptions.length > 1 && (
        <div className="mt-4">
          <div className="mb-2 text-xs text-muted-foreground">
            Цвет: <span className="text-foreground">{color}</span>
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(46px,1fr))] gap-2">
            {colorOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => onColorChange(option.label)}
                title={option.label}
                aria-label={option.label}
                className={cn(
                  "flex aspect-square items-center justify-center overflow-hidden rounded-lg border bg-card p-1 transition-colors",
                  color === option.label ? "border-foreground ring-2 ring-foreground/10" : "border-border hover:border-foreground",
                )}
              >
                {option.image ? (
                  <img
                    src={option.image}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-full w-full rounded-md object-contain"
                  />
                ) : (
                  <span className="text-[10px] font-medium">{option.label.slice(0, 2)}</span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function categoryName(c: string) {
  switch (c) {
    case "opravy":
      return "Оправы";
    case "solntsezashchitnye":
      return "Солнцезащитные";
    case "kontaktnye-linzy":
      return "Контактные линзы";
    case "linzy-dlya-ochkov":
      return "Линзы для очков";
    case "aksessuary":
      return "Аксессуары";
    default:
      return c;
  }
}

