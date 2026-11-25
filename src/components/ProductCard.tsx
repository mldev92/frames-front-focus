import { useRef, useState } from "react";
import { formatProductPrice, hasProductPrice } from "@/lib/product-price";
import { Heart } from "lucide-react";
import type { Product } from "@/data/types";
import { useCart, formatPrice } from "@/lib/store/cart";
import { productCardHref } from "@/data/categories";
import { VirtualTryOnModal } from "@/components/VirtualTryOnModal";
import { VIRTUAL_TRY_ON_ENABLED } from "@/lib/runtime";
import { cn } from "@/lib/utils";
import { getProduct, getProductGallery } from "@/lib/api/bitrix";
import type { CityCode } from "@/lib/store/city";
import { PriceSavings } from "@/components/PriceSavings";
import { AdminProductAction } from "@/components/AdminProductAction";
import { canBuySimpleProduct, isDirectPurchaseCandidate } from "@/lib/catalog-purchase";

interface ProductCardProps {
  product: Product;
  compactLensPreview?: boolean;
  catalogPath?: string;
  city?: CityCode;
  productHref?: string;
  showPurchase?: boolean;
}

const noTryOnCategories = new Set<Product["category"]>([
  "kontaktnye-linzy",
  "linzy-dlya-ochkov",
]);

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
  const [selectedColorName, setSelectedColorName] = useState<string | undefined>();
  const selectedColor = product.colors?.find((item) => item.name === selectedColorName);
  const primaryImage = selectedColor?.image ?? product.images[0] ?? "/no-product-image.svg";
  const [fetchedHoverImage, setFetchedHoverImage] = useState<string | undefined>();
  const galleryRequested = useRef(false);
  const hoverImage = selectedColor?.image ? undefined : product.images[1] ?? fetchedHoverImage;
  const hasHoverImage = Boolean(hoverImage);
  const [vtoOpen, setVtoOpen] = useState(false);
  const vtoSku = product.vtoSku ?? "rayban_wayfarer_havane_marron";
  const showTryOn = VIRTUAL_TRY_ON_ENABLED && !noTryOnCategories.has(product.category);
  const imagePadding = compactLensPreview && product.category === "kontaktnye-linzy" ? "15%" : undefined;

  const displayColors = product.colors?.slice(0, 3) ?? [];
  const extraCount = (product.colors?.length ?? 0) - displayColors.length;
  const [checkingPurchase, setCheckingPurchase] = useState(false);
  const purchasePending = useRef(false);
  const purchaseHref = `${href}#product-purchase`;
  const tryDirectPurchase = isDirectPurchaseCandidate(product);
  const purchaseLabel = !hasProductPrice(product.price) || product.inStock === false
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
      if (detail && detail.id === product.id && detail.price === product.price && canBuySimpleProduct(detail)) {
        add(detail, {
          city,
          color: detail.colors?.[0]?.name,
          ensureInCart: true,
          recommendAccessories: true,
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

  const prepareHoverImage = () => {
    if (selectedColor?.image || hoverImage || galleryRequested.current) return;
    galleryRequested.current = true;
    void getProductGallery(product.slug, city, catalogPath?.split("/").filter(Boolean).at(-1) ?? "").then((images) => {
      const candidate =
        (images[1] && images[1] !== primaryImage ? images[1] : undefined) ??
        images.find((image) => image && image !== primaryImage);
      if (!candidate || typeof Image === "undefined") return;
      const preload = new Image();
      preload.onload = () => setFetchedHoverImage(candidate);
      preload.src = candidate;
    });
  };

  return (
    <div className="group/card">
      <a
        href={href}
        data-product-id={product.id}
        className="block relative aspect-square bg-surface rounded-sm overflow-hidden transition-all duration-500 group-hover/card:bg-cream/60 group-hover/card:shadow-sm"
        onMouseEnter={prepareHoverImage}
        onFocus={prepareHoverImage}
      >
        <img
          src={primaryImage}
          alt={product.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          className={cn(
            "absolute inset-0 w-full h-full object-contain mix-blend-multiply transition-all duration-500",
            hasHoverImage
              ? "opacity-100 group-hover/card:opacity-0"
              : "opacity-100 group-hover/card:-translate-y-1",
          )}
          style={imagePadding ? { padding: imagePadding } : undefined}
        />
        {hasHoverImage && (
          <img
            src={hoverImage}
            alt={product.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-contain mix-blend-multiply opacity-0 group-hover/card:opacity-100 transition-opacity duration-500"
            style={imagePadding ? { padding: imagePadding } : undefined}
          />
        )}
        {product.badges && product.badges.length > 0 && (
          <div className="absolute bottom-3 left-3 z-10 flex max-w-[calc(100%-56px)] flex-row flex-wrap gap-1 sm:top-14 sm:bottom-auto sm:max-w-none sm:flex-col">
            {product.badges.map((b) => (
              <span
                key={b}
                className={cn(
                  "text-[10px] uppercase tracking-wider px-2 py-1 rounded-sm",
                  b === "Скидка"
                    ? "bg-brand text-brand-foreground"
                    : "bg-background text-foreground",
                )}
              >
                {b === "Скидка" && product.discountPercent
                  ? `−${product.discountPercent}%`
                  : b}
              </span>
            ))}
          </div>
        )}
        {showTryOn && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setVtoOpen(true);
            }}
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
        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleSaved(product.slug);
          }}
          className="absolute bottom-3 right-3 z-10 flex items-center justify-center rounded-full sm:top-3 sm:right-auto sm:bottom-auto sm:left-3"
          style={{
            width: 36,
            height: 36,
            background: "transparent",
            color: "var(--brand)",
          }}
          aria-label="В избранное"
        >
          <Heart
            className="h-5 w-5"
            strokeWidth={1.75}
            fill={isSaved ? "var(--brand)" : "none"}
          />
        </button>
      </a>
      <div className="mt-3 space-y-1.5">
        <div className="text-xs text-muted-foreground uppercase tracking-wider">{product.brand}</div>
        <a
          href={href}
          className="block text-base font-semibold leading-snug hover:text-brand transition-colors"
        >
          {product.name}
        </a>
        <AdminProductAction id={product.id} name={product.name} />
        {product.colors && product.colors.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {displayColors.map((c) => {
              const active = selectedColorName === c.name;
              if (!c.image) {
                return (
                  <span
                    key={c.name}
                    className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] text-muted-foreground"
                  >
                    <span
                      className="h-2.5 w-2.5 flex-shrink-0 rounded-full"
                      style={{ backgroundColor: c.hex }}
                    />
                    {c.name}
                  </span>
                );
              }
              return (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => setSelectedColorName(active ? undefined : c.name)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] transition-colors",
                    active
                      ? "border-foreground text-foreground"
                      : "border-border text-muted-foreground hover:border-foreground/40",
                  )}
                  aria-label={`Показать цвет ${c.name}`}
                >
                  <span
                    className="h-2.5 w-2.5 flex-shrink-0 rounded-full"
                    style={{ backgroundColor: c.hex }}
                  />
                  {c.name}
                </button>
              );
            })}
            {extraCount > 0 && (
              <span className="inline-flex items-center text-[11px] text-muted-foreground border border-border rounded-full px-2 py-0.5">
                +{extraCount}
              </span>
            )}
          </div>
        )}
        <div className="flex items-baseline gap-2 pt-0.5">
          <span className="font-semibold text-sm">{formatProductPrice(product.price)}</span>
          {product.oldPrice && (
            <span className="text-xs text-muted-foreground line-through">
              {formatPrice(product.oldPrice)}
            </span>
          )}
        </div>
        <PriceSavings
          oldPrice={product.oldPrice}
          price={product.price}
          discountPercent={product.discountPercent}
        />
        {showPurchase && (
          tryDirectPurchase ? (
            <button
              type="button"
              onClick={addFromCatalog}
              disabled={checkingPurchase}
              className="mt-2 min-h-11 w-full rounded-full border border-brand px-2 py-2 text-sm font-medium text-brand hover:bg-brand hover:text-brand-foreground disabled:opacity-60"
            >
              {checkingPurchase ? "Проверяем…" : "Добавить в корзину"}
            </button>
          ) : (
            <a
              href={purchaseHref}
              className="mt-2 grid min-h-11 w-full place-items-center rounded-full border border-brand px-2 py-2 text-center text-sm font-medium text-brand hover:bg-brand hover:text-brand-foreground"
            >
              {purchaseLabel}
            </a>
          )
        )}
      </div>

      {showTryOn && (
        <VirtualTryOnModal
          open={vtoOpen}
          onClose={() => setVtoOpen(false)}
          vtoSku={vtoSku}
        />
      )}
    </div>
  );
}
