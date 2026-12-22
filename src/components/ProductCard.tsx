import { useEffect, useRef, useState } from "react";
import { formatProductPrice, hasProductPrice } from "@/lib/product-price";
import { Heart } from "lucide-react";
import type { Product } from "@/data/types";
import { useCart, formatPrice } from "@/lib/store/cart";
import { productCardHref, productCatalogHref } from "@/data/categories";
import { VirtualTryOnModal } from "@/components/VirtualTryOnModal";
import { VIRTUAL_TRY_ON_ENABLED } from "@/lib/runtime";
import { cn } from "@/lib/utils";
import { getProduct, getProductGallery } from "@/lib/api/bitrix";
import type { CityCode } from "@/lib/store/city";
import { AdminProductAction } from "@/components/AdminProductAction";
import {
  productCardCopy,
  productCardPhotos,
  productColorChoices,
  productColorHex,
  productColorHref,
  productColorLabel,
} from "@/lib/product-card";
import { canBuySimpleProduct, isDirectPurchaseCandidate } from "@/lib/catalog-purchase";
import { PromoBadge } from "@/components/PromoBadge";
import { CONSULTATION_LABEL, isReserveOnlyProduct } from "@/lib/reserve-only";

interface ProductCardProps {
  product: Product;
  compactLensPreview?: boolean;
  catalogPath?: string;
  city?: CityCode;
  productHref?: string;
  showPurchase?: boolean;
}

const missingPhoto = "/no-product-image.svg";

const noTryOnCategories = new Set<Product["category"]>(["kontaktnye-linzy", "linzy-dlya-ochkov"]);

export function ProductCard({
  product,
  compactLensPreview = false,
  catalogPath,
  city = "spb",
  productHref,
  showPurchase = false,
}: ProductCardProps) {
  const { add, toggleSaved, saved } = useCart();
  const href = productCardHref(product, city, catalogPath, productHref);
  const isSaved = saved.includes(product.slug);
  const { brand, name, lensMeta } = productCardCopy(product);
  const [gallery, setGallery] = useState<string[]>([]);
  const [failedImages, setFailedImages] = useState<ReadonlySet<string>>(() => new Set());
  const [secondImageReady, setSecondImageReady] = useState<string>();
  const galleryRequested = useRef(false);
  const primaryRef = useRef<HTMLImageElement>(null);
  const photos = productCardPhotos(product.images, gallery, failedImages);
  const primaryImage = photos.primary ?? missingPhoto;
  // Фото из галереи показываем под курсором только после загрузки.
  const hoverImage =
    photos.hover && (photos.hover === product.images[1] || photos.hover === secondImageReady)
      ? photos.hover
      : undefined;
  const [vtoOpen, setVtoOpen] = useState(false);
  const vtoSku = product.vtoSku ?? "rayban_wayfarer_havane_marron";
  const isLens = product.category === "kontaktnye-linzy";
  const showTryOn = VIRTUAL_TRY_ON_ENABLED && !noTryOnCategories.has(product.category);
  const imagePadding = compactLensPreview && isLens ? "15%" : undefined;

  const choices = isLens ? [] : productColorChoices(product);
  const oldPrice =
    hasProductPrice(product.price) &&
    hasProductPrice(product.oldPrice) &&
    product.oldPrice > product.price
      ? product.oldPrice
      : undefined;
  const discount = oldPrice
    ? Math.round(
        hasProductPrice(product.discountPercent)
          ? product.discountPercent
          : (100 * (oldPrice - product.price)) / oldPrice,
      )
    : 0;
  const badges = product.badges?.filter((badge) => badge === "Новинка" || badge === "Хит");
  const [checkingPurchase, setCheckingPurchase] = useState(false);
  const purchasePending = useRef(false);
  const purchaseHref = `${href}#product-purchase`;
  const tryDirectPurchase = isDirectPurchaseCandidate(product);
  const purchaseLabel =
    isReserveOnlyProduct(product)
      ? CONSULTATION_LABEL
      : !hasProductPrice(product.price) || product.inStock === false
      ? "Подробнее"
      : product.category === "opravy"
        ? "Выбрать способ покупки"
        : product.category === "kontaktnye-linzy"
          ? "Выбрать параметры"
          : "К покупке";

  async function addFromCatalog() {
    if (purchasePending.current) return;
    purchasePending.current = true;
    setCheckingPurchase(true);
    try {
      const section = href.split("/").filter(Boolean).at(-2);
      const detail = await getProduct(product.slug, city, section);
      if (
        detail &&
        detail.id === product.id &&
        detail.price === product.price &&
        canBuySimpleProduct(detail)
      ) {
        add(detail, {
          city,
          color: detail.colors?.[0]?.name,
          ensureInCart: true,
        });
        return;
      }
    } catch {
      // При недоступном ответе выбор и проверка цены остаются в карточке товара.
    } finally {
      purchasePending.current = false;
      setCheckingPurchase(false);
    }
    window.location.assign(purchaseHref);
  }

  const loadGallery = () => {
    if (galleryRequested.current) return;
    galleryRequested.current = true;
    const section =
      (catalogPath ?? productCatalogHref(product, city)).split("/").filter(Boolean).at(-1) ?? "";
    void getProductGallery(product.slug, city, section).then(setGallery);
  };

  const hideFailedImage = (image: string) => {
    setFailedImages((current) => (current.has(image) ? current : new Set([...current, image])));
    // Ссылка из списка могла устареть: берём действующие фото из карточки товара.
    loadGallery();
  };

  useEffect(() => {
    const image = photos.hover;
    if (!image || image === product.images[1] || typeof Image === "undefined") return;
    const preload = new Image();
    preload.referrerPolicy = "no-referrer";
    preload.onload = () => setSecondImageReady(image);
    preload.onerror = () => hideFailedImage(image);
    preload.src = image;
  }, [photos.hover]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ошибка загрузки до гидратации не доходит до onError.
  useEffect(() => {
    const image = primaryRef.current;
    if (photos.primary && image?.complete && image.naturalWidth === 0) hideFailedImage(photos.primary);
  }, [photos.primary]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="group/card relative flex h-full min-w-0 flex-col rounded-md border border-border/70">
      <a
        href={href}
        data-product-id={product.id}
        className="@container relative block aspect-square overflow-hidden rounded-t-md bg-surface transition-colors group-hover/card:bg-cream/60"
        onMouseEnter={photos.hover ? undefined : loadGallery}
        onFocus={photos.hover ? undefined : loadGallery}
      >
        <img
          key={primaryImage}
          ref={primaryRef}
          src={primaryImage}
          alt={product.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => {
            if (photos.primary) hideFailedImage(photos.primary);
          }}
          className="absolute inset-0 h-full w-full object-contain mix-blend-multiply transition-transform duration-500 group-hover/card:scale-[1.02]"
          style={imagePadding ? { padding: imagePadding } : undefined}
        />
        {hoverImage && (
          <img
            src={hoverImage}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            className="absolute inset-0 h-full w-full bg-surface object-contain opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"
            style={imagePadding ? { padding: imagePadding } : undefined}
            onError={() => hideFailedImage(hoverImage)}
          />
        )}
        {/* В узкой карточке (две в ряд на телефоне) плашка в две строки по ширине слова. */}
        <PromoBadge product={product} city={city} className="absolute left-1.5 top-1.5 w-min px-2 py-1 @[14rem]:left-2.5 @[14rem]:top-2.5 @[14rem]:w-fit @[14rem]:px-3 @[14rem]:py-1.5 sm:@[14rem]:text-base" />
      </a>
      <div className="flex flex-1 flex-col gap-2 px-2.5 pb-3 sm:px-4 sm:pb-4">
        <div className="flex min-h-11 items-center justify-between gap-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            {badges?.map((badge) => (
              <span key={badge}>{badge}</span>
            ))}
            {product.inStock === true && <span>В наличии</span>}
            {product.inStock === false && <span>Нет в наличии</span>}
          </div>
          <button
            type="button"
            onClick={() => toggleSaved(product.slug)}
            className="flex size-11 shrink-0 items-center justify-center rounded-full text-brand hover:bg-surface"
            aria-label="В избранное"
            aria-pressed={isSaved}
          >
            <Heart className="size-5" strokeWidth={1.75} fill={isSaved ? "currentColor" : "none"} />
          </button>
        </div>
        <div className="space-y-1">
          {brand && <p className="break-words text-xs text-muted-foreground">{brand}</p>}
          <a
            href={href}
            className="line-clamp-2 break-words text-sm font-semibold leading-snug transition-colors hover:text-brand sm:text-base"
            title={name}
          >
            {name}
          </a>
          {lensMeta && <p className="text-xs text-muted-foreground">{lensMeta}</p>}
        </div>
        <AdminProductAction id={product.id} name={product.name} />
        {choices.length > 1 && (
          <ul aria-label="Варианты цвета" className="flex flex-wrap gap-1">
            {choices.slice(0, 3).map((choice) => {
              const hex = productColorHex(choice);
              const label = productColorLabel(choice, choices);
              const available =
                choice.inStock !== false && (!choice.offerId || hasProductPrice(choice.price));
              const className =
                "inline-flex max-w-full items-center gap-1 rounded-full border border-border px-2 py-1 text-xs text-muted-foreground";
              return (
                <li key={choice.offerId ?? choice.name} className="min-w-0 max-w-full">
                  {available ? (
                    <a
                      href={productColorHref(href, choice)}
                      className={cn(className, "hover:text-brand")}
                    >
                      {hex && (
                        <span
                          aria-hidden="true"
                          className="size-2.5 shrink-0 rounded-full border border-foreground/20"
                          style={{ backgroundColor: hex }}
                        />
                      )}
                      <span className="break-words">{label}</span>
                    </a>
                  ) : (
                    // Пунктир вместо прозрачности: подпись остаётся читаемой.
                    <span className={cn(className, "border-dashed")} title="Нет в наличии">
                      {label} · нет в наличии
                    </span>
                  )}
                </li>
              );
            })}
            {choices.length > 3 && (
              <li>
                <a
                  href={purchaseHref}
                  className="inline-block px-1 py-1 text-xs text-brand"
                  aria-label="Все варианты цвета"
                >
                  +{choices.length - 3}
                </a>
              </li>
            )}
          </ul>
        )}
        <div className="mt-auto flex flex-wrap items-baseline gap-x-2 gap-y-1 pt-1">
          <span className="whitespace-nowrap text-sm font-semibold">
            {formatProductPrice(product.price)}
          </span>
          {oldPrice && (
            <s className="whitespace-nowrap text-xs text-muted-foreground">
              {formatPrice(oldPrice)}
            </s>
          )}
          {discount > 0 && (
            <span
              className="whitespace-nowrap text-xs font-medium text-brand"
              aria-label={`Скидка ${discount}%`}
            >
              −{discount}%
            </span>
          )}
        </div>

        {showPurchase &&
          (tryDirectPurchase ? (
            <button
              type="button"
              onClick={addFromCatalog}
              disabled={checkingPurchase}
              className="min-h-14 w-full rounded-full border border-brand px-2 py-2 text-sm font-medium leading-snug text-brand hover:bg-brand hover:text-brand-foreground disabled:opacity-60 sm:min-h-11"
            >
              {checkingPurchase ? "Проверяем…" : "Добавить в корзину"}
            </button>
          ) : (
            <a
              href={purchaseHref}
              className="grid min-h-14 w-full place-items-center rounded-full border border-brand px-2 py-2 text-center text-sm font-medium leading-snug text-brand hover:bg-brand hover:text-brand-foreground sm:min-h-11"
            >
              {purchaseLabel}
            </a>
          ))}
      </div>

      {showTryOn && (
        <button
          type="button"
          onClick={() => setVtoOpen(true)}
          className="absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium text-foreground transition-all duration-200 hover:-translate-y-0.5 hover:text-brand active:translate-y-0 active:scale-[0.98]"
          style={{
            borderColor: "color-mix(in oklch, var(--foreground) 14%, transparent)",
            background: "color-mix(in oklch, white 92%, transparent)",
          }}
          aria-label="Примерить"
        >
          <svg
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              d="M2.402 2.652a.25.25 0 0 0-.25.25v2a.75.75 0 1 1-1.5 0v-2c0-.966.784-1.75 1.75-1.75h2a.75.75 0 1 1 0 1.5h-2Zm11.146.25a.25.25 0 0 0-.25-.25h-2a.75.75 0 0 1 0-1.5h2c.967 0 1.75.784 1.75 1.75v2a.75.75 0 0 1-1.5 0v-2ZM2.402 14.048a.25.25 0 0 1-.25-.25v-2a.75.75 0 1 0-1.5 0v2c0 .966.784 1.75 1.75 1.75h2a.75.75 0 0 0 0-1.5h-2Zm10.896 0a.25.25 0 0 0 .25-.25v-2a.75.75 0 0 1 1.5 0v2a1.75 1.75 0 0 1-1.75 1.75h-2a.75.75 0 0 1 0-1.5h2ZM8 7.25a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm0 1.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Zm-3.75 4.5a3.75 3.75 0 1 1 7.5 0h-1.5a2.25 2.25 0 1 0-4.5 0h-1.5Z"
              fill="currentColor"
            />
          </svg>
          <span>Примерить</span>
        </button>
      )}
      {showTryOn && (
        <VirtualTryOnModal open={vtoOpen} onClose={() => setVtoOpen(false)} vtoSku={vtoSku} />
      )}
    </div>
  );
}
