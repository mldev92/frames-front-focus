import { createFileRoute, Link, notFound, useLocation } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { formatProductPrice, hasProductPrice } from "@/lib/product-price";
import { CircleAlert, Heart, ChevronRight, Truck, ShieldCheck, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { catalogSectionTitle, categoryForCatalogPath, productCatalogHref } from "@/data/categories";
import { isMisightPromoProduct, MISIGHT_PROMO } from "@/data/promotions";
import type { Product } from "@/data/types";
import { useCart, formatPrice } from "@/lib/store/cart";
import { ProductCard } from "@/components/ProductCard";
import { AdminProductAction } from "@/components/AdminProductAction";
import { PriceSavings } from "@/components/PriceSavings";
import { TryOnBadge, TryOnIcon } from "@/components/TryOnIcon";
import { ProductInfoSections } from "@/components/ProductInfoSections";
import { getProductDisplayBrand } from "@/lib/product";
import { productColorChoices, productColorHex, productColorLabel } from "@/lib/product-card";
import { LensWizard } from "@/components/LensWizard/LensWizard";
import { VirtualTryOnModal } from "@/components/VirtualTryOnModal";
import { VIRTUAL_TRY_ON_ENABLED } from "@/lib/runtime";
import { TBankWidget } from "@/components/TBankWidget";
import { cn } from "@/lib/utils";
import type { EyePrescription, Prescription } from "@/lib/store/cart";
import {
  defaultLensEye,
  defaultLensPrescription,
  eyesEqual,
  lensPurchaseComplete,
  lensPurchaseFields,
  orderedLensOptions,
} from "@/lib/contact-lens-purchase";
import { useCityStore, type CityCode } from "@/lib/store/city";
import { CatalogRouteView } from "@/components/CatalogRouteView";
import { catalogSectionMetadata } from "@/data/catalog-seo";
import { catalogConfig } from "@/routes/catalog_s.$category";
import { isStellestPrevenciaProduct, productMetaDescription, productCanonicalUrl, stellestPrevenciaProductScripts } from "@/lib/product-seo";
import { frameCatalogSchemas } from "@/data/frame-catalog-seo";
import {
  applyCatalogState,
  catalogSearchSchema,
  normalizeCatalogSearch,
  resolveCatalogRoute,
  type CatalogSearch,
} from "@/lib/catalog-route";

export const Route = createFileRoute("/catalog_s/$category/$slug")({
  validateSearch: (search: Record<string, unknown>) => normalizeCatalogSearch(catalogSearchSchema.parse(search)),
  loaderDeps: ({ search }) => search,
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
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Товар · ОПТИКА 100%" }] };
    if (loaderData.kind === "catalog") {
      const category = categoryForCatalogPath(loaderData.sectionPath);
      const sectionSeo = catalogSectionMetadata(loaderData.sectionPath, category ? catalogConfig[category] : {
        title: "Каталог", metaTitle: "Каталог · ОПТИКА 100%", metaDescription: "Каталог ОПТИКА 100%.",
      });
      return {
        scripts: loaderData.result.state === "ok" ? frameCatalogSchemas(loaderData.sectionPath, loaderData.result.data) : [],
        meta: [
          { title: sectionSeo.metaTitle },
          { name: "description", content: sectionSeo.metaDescription },
          { property: "og:title", content: sectionSeo.metaTitle },
          { property: "og:description", content: sectionSeo.metaDescription },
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
      scripts: stellestPrevenciaProductScripts(p, productUrl),
      meta: [
        { title: `${p.brand} ${p.name} — купить · ОПТИКА 100%` },
        { name: "description", content: description },
        { property: "og:title", content: `${p.brand} ${p.name}` },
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
  notFoundComponent: () => (
    <div className="py-32 text-center">
      <h1 className="font-serif text-3xl">Товар не найден</h1>
      <a href="/catalog_s/opravy/" className="text-brand mt-4 inline-block">
        В каталог
      </a>
    </div>
  ),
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

export function ProductPage({
  data,
  city,
  catalogPath,
}: {
  data: ProductRouteData;
  city: CityCode;
  catalogPath: string;
}) {
  const { product, related } = data;
  const productCatalogPath = productCatalogHref(product, city);
  const setCity = useCityStore((state) => state.setCity);
  const displayBrand = getProductDisplayBrand(product);
  const { add, toggleSaved, saved } = useCart();
  const isSaved = saved.includes(product.slug);
  const isLens = product.category === "kontaktnye-linzy";
  const search = useLocation({ select: (location) => location.searchStr });
  const requested = new URLSearchParams(search);
  const colorChoices = productColorChoices(product);
  const requestedColor = !isLens && colorChoices.find((item) =>
    item.inStock !== false && (item.offerId
      ? String(item.offerId) === requested.get("offer") && item.inStock && hasProductPrice(item.price)
      : item.name === requested.get("color")),
  );
  const initialColor = requestedColor || (colorChoices.length === 1 ? colorChoices[0] : undefined);
  const [color, setColor] = useState(
    product.lensOptions?.colors?.options[0]?.label ?? (requestedColor || colorChoices[0])?.name,
  );
  const [offerId, setOfferId] = useState(initialColor?.offerId);
  const [activeImg, setActiveImg] = useState(0);
  const [lensModal, setLensModal] = useState(false);
  const [vtoOpen, setVtoOpen] = useState(false);
  const [prescription, setPrescription] = useState<Prescription>(() => defaultLensPrescription(product));
  const [lensEyeMode, setLensEyeMode] = useState<"same" | "different">("same");
  const vtoSku = product.vtoSku ?? "rayban_wayfarer_havane_marron";
  const hasOffers = !isLens && colorChoices.some((item) => item.offerId !== undefined);
  const selectedColor = colorChoices.find((item) =>
    hasOffers ? offerId !== undefined && item.offerId === offerId : item.name === color,
  );
  const galleryImages = selectedColor?.image
    ? [selectedColor.image, ...product.images.filter((img) => img !== selectedColor.image)]
    : product.images;
  const currentImage =
    galleryImages[activeImg] ?? galleryImages[0] ?? product.images[0] ?? "/no-product-image.svg";

  useEffect(() => setCity(city), [city, setCity]);

  const isFrame = product.category === "opravy";
  const isSpectacleLens = product.category === "linzy-dlya-ochkov";
  const isPrevencia = isStellestPrevenciaProduct(product);
  const showTryOn =
    VIRTUAL_TRY_ON_ENABLED && !isLens && !isSpectacleLens;
  const isMisight = product.slug.toLowerCase().includes("misight");
  // Ссылка CooperVision — с идентификатором салона СПб, поэтому кнопка только в каталоге СПб
  // (его же видит регион «Вся Россия»).
  const isMisightPromo = isLens && city === "spb" && isMisightPromoProduct(product);
  const showInstallment =
    city === "spb" &&
    (((isFrame || isSpectacleLens) && product.price > 3500) || (isLens && isMisight));
  const lensQty = isLens && lensEyeMode === "different" ? 2 : 1;
  const usesOffers = !isLens && (hasOffers || product.requiresOffer);
  const availableOffer = colorChoices.some((item) =>
    item.offerId && item.inStock && hasProductPrice(item.price),
  );
  const inStock = usesOffers ? (selectedColor?.inStock ?? availableOffer) : product.inStock;
  const price = usesOffers ? (selectedColor?.price ?? product.price) : product.price;
  const oldPrice = usesOffers ? selectedColor?.oldPrice : product.oldPrice;
  const discountPercent = usesOffers ? selectedColor?.discountPercent : product.discountPercent;
  const hasPrice = hasProductPrice(price);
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
      recommendAccessories: true,
    });
  };

  return (
    <div
      data-catalog-product-id={product.id}
      className="product-detail-page px-4 pb-10 pt-5 lg:px-10 lg:pb-8 lg:pt-8"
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
          {isLens && product.lensOptions ? "К параметрам и покупке" : "К покупке"}
          <ChevronRight aria-hidden="true" className="ml-1 h-4 w-4" />
        </a>
      )}

      <div className="grid lg:grid-cols-[1fr_380px] xl:grid-cols-[1fr_420px] gap-6 lg:gap-14 items-start">
        {/* LEFT: gallery + long content. На телефоне колонка «раскрыта» (contents), чтобы
            порядок был: фото → покупка (параметры и «В корзину») → характеристики → описание. */}
        <div className="min-w-0 max-lg:contents">
          <div className="min-w-0 max-lg:order-1">
            {/* Gallery with vertical thumb rail */}
            <div className="flex gap-3">
              <div className="hidden sm:flex flex-col gap-2 shrink-0">
                {galleryImages.map((img, i) => (
                  <button
                    key={i}
                    onClick={() => setActiveImg(i)}
                    className={cn(
                      "w-16 h-16 bg-surface rounded-sm overflow-hidden border-2 flex items-center justify-center",
                      activeImg === i ? "border-brand" : "border-transparent hover:border-border",
                    )}
                  >
                    <img
                      src={img}
                      alt=""
                      referrerPolicy="no-referrer"
                      className="max-w-full max-h-full object-contain mix-blend-multiply"
                    />
                  </button>
                ))}
                {showTryOn && (
                  <button
                    onClick={() => setVtoOpen(true)}
                    className="w-16 h-16 rounded-sm overflow-hidden border-2 border-transparent flex items-center justify-center bg-surface hover:border-brand transition-colors"
                    aria-label="Примерить онлайн"
                  >
                    <TryOnIcon className="h-6 w-6" />
                  </button>
                )}
              </div>

              <div className={cn(
                "group relative flex flex-1 items-center justify-center overflow-hidden rounded-xl bg-surface sm:min-h-[420px] lg:min-h-[560px]",
                isLens ? "h-56 sm:h-auto" : "min-h-[270px]",
              )}>
                <img
                  key={currentImage}
                  src={currentImage}
                  alt={product.name}
                  referrerPolicy="no-referrer"
                  className="product-gallery-image max-h-[80%] max-w-[80%] object-contain mix-blend-multiply"
                />
                {showTryOn && (
                  <TryOnBadge
                    variant="pill"
                    label="Примерить"
                    className="absolute top-4 right-4"
                    onClick={() => setVtoOpen(true)}
                  />
                )}
              </div>
            </div>

            {/* Mobile thumb strip */}
            <div className="sm:hidden mt-3 grid grid-cols-5 gap-2">
              {galleryImages.map((img, i) => (
                <button
                  key={i}
                  onClick={() => setActiveImg(i)}
                  className={cn(
                    "aspect-square bg-surface rounded-sm overflow-hidden border-2 flex items-center justify-center",
                    activeImg === i ? "border-brand" : "border-transparent",
                  )}
                >
                  <img
                    src={img}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="max-w-full max-h-full object-contain mix-blend-multiply"
                  />
                </button>
              ))}
            </div>

          </div>

          <div className="min-w-0 max-lg:order-3 max-lg:[&>div]:mt-0">
            <ProductInfoSections
              product={product}
              showPrescription={isFrame}
              prescriptionVariant={isLens ? "contacts" : "frames"}
              prescription={prescription}
              onPrescriptionChange={setPrescription}
            />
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
            <h1 className="font-serif text-2xl lg:text-3xl mt-1 pr-10">{product.name}</h1>
            <AdminProductAction id={product.id} name={product.name} />

            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span
                className={cn(
                  "inline-flex items-center gap-1.5",
                  inStock === false ? "text-amber-700" : "text-green-700",
                )}
              >
                <span
                  className={cn(
                    "w-1.5 h-1.5 rounded-full",
                    inStock === false ? "bg-amber-600" : "bg-green-600",
                  )}
                />
                {inStock === false ? "Наличие уточняйте" : "В наличии"}
              </span>
              <span className="text-muted-foreground">Арт. {product.slug}</span>
            </div>

            <div className="mt-5 flex items-baseline gap-3">
              <span className="font-serif text-3xl">{formatProductPrice(price, isLens ? lensQty : 1)}</span>
              {isPrevencia && hasPrice && <span className="text-sm text-muted-foreground">за линзу</span>}
              {oldPrice && (
                <span className="text-sm text-muted-foreground line-through">
                  {formatPrice(oldPrice * lensQty)}
                </span>
              )}
            </div>
            <PriceSavings
              oldPrice={oldPrice}
              price={price}
              discountPercent={discountPercent}
              quantity={isLens ? lensQty : 1}
              className="mt-2"
            />
            {hasPrice && isLens && lensQty > 1 && (
              <div className="mt-1 text-xs text-muted-foreground">
                {formatPrice(price)} × 2 упаковки
              </div>
            )}

            {showInstallment && (
              <div className="mt-2">
                <TBankWidget />
              </div>
            )}

            {product.badges && product.badges.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5">
                {product.badges.map((b) => (
                  <span
                    key={b}
                    className={cn(
                      "text-[10px] uppercase tracking-wider px-2 py-1 rounded-sm",
                      b === "Скидка" ? "bg-brand text-brand-foreground" : "bg-surface",
                    )}
                  >
                      {b === "Скидка" && product.discountPercent
                        ? `−${product.discountPercent}%`
                        : b}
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
                          setActiveImg(0);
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

            <div className="mt-6 space-y-2.5">
              {canBuy || (usesOffers && availableOffer) ? (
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
            </div>

            {isMisightPromo && (
              <div className="mt-2.5">
                <a
                  href={MISIGHT_PROMO.ctaHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block w-full rounded-full border border-brand py-2.5 text-center text-sm font-medium text-brand transition-colors hover:bg-brand hover:text-brand-foreground"
                >
                  {MISIGHT_PROMO.ctaLabel}
                </a>
                <p className="mt-2 px-1 text-[11px] leading-snug text-muted-foreground">
                  {MISIGHT_PROMO.note}
                </p>
              </div>
            )}

            <div className="mt-6 pt-5 border-t border-border grid grid-cols-3 gap-2 text-[11px] text-muted-foreground">
              <div className="flex flex-col items-center text-center gap-1">
                <Truck className="h-4 w-4" />
                Доставка
              </div>
              <div className="flex flex-col items-center text-center gap-1">
                <ShieldCheck className="h-4 w-4" />
                Гарантия
              </div>
              <div className="flex flex-col items-center text-center gap-1">
                {isLens ? <CircleAlert className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}
                {isLens ? "Не подлежат возврату" : "Возврат 14 дн."}
              </div>
            </div>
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
                    <select
                      value={prescription[eye][prescriptionKey] ?? ""}
                      onChange={(event) => updateEye(eye, prescriptionKey, event.target.value)}
                      className="w-full rounded-lg border border-border bg-card px-3 py-2 text-sm"
                    >
                      {orderedLensOptions(key, field.options).map((option) => (
                        <option key={option.id} value={option.label}>{option.label}</option>
                      ))}
                    </select>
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
                    className="h-full w-full rounded-md object-cover"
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

