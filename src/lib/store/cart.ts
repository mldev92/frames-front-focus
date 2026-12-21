import { mergeLegacy, consumeAttemptOnce } from "@/lib/cart-migration";
import { suggestionCategory, type SuggestionCategory } from "@/lib/accessory-suggestions";
import { mergePersistedCart, persistedCartState } from "@/lib/cart-persistence";
import { mergeRepeatedOrder } from "@/lib/order-repeat";
import { cartTotals } from "@/lib/cart-totals";
import { applyCartPrices, applyLensOffers, type CartPriceUpdate } from "@/lib/cart-prices";
import type { LensPriceCheck, LensPriceResult, LensPriceStatus } from "@/lib/lens-prices";
import { hasProductPrice } from "@/lib/product-price";
import { productCardHref } from "@/data/categories";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Product } from "@/data/types";
import { useCityStore, type CityCode } from "@/lib/store/city";
import type { LensOffer } from "@/lib/api/lens-offers";
import type { LensSelectionRequestDraft } from "@/lib/api/lens-selection";

export interface FrameLensBundle {
  id: string;
  draft: LensSelectionRequestDraft & { frame: NonNullable<LensSelectionRequestDraft["frame"]> };
  lensUnitPrice: number | null;
}

interface AccessorySource {
  lineId: string;
  slug: string;
  city: CityCode;
  section: string;
  category: SuggestionCategory;
}

export interface LensCartSelection {
  /** Id предложения при добавлении; дальше не меняется и опознаёт строку. */
  id: string;
  /** Ключ предложения без цены (lens_offers.php); нет у старых строк. */
  key?: string;
  /** Действующий id предложения, если после изменения цены он отличается от id. */
  offerId?: string;
  name: string;
  brand: string;
  index: number | null;
  coating: string;
  treatment: string;
  pricePerLens: number | null;
  priceBeforeDiscountPerLens?: number | null;
  discountPercent?: number | null;
  /** Вычисляется при показе (withPriceStatus); в хранилище не записывается. */
  priceStatus?: LensPriceStatus;
  /** Количество отдельных линз. */
  qty: number;
}

export interface EyePrescription {
  sphere?: string;
  cylinder?: string;
  axis?: string;
  addition?: string;
  bc?: string;
  diameter?: string;
}

export interface Prescription {
  right: EyePrescription;
  left: EyePrescription;
}

export interface CartLine {
  legacySource?: string;
  legacyDescription?: string;
  offerId?: number | null;
  lineId: string;
  productId: number;
  slug: string;
  name: string;
  brand: string;
  category: Product["category"];
  catalogNamespace: "catalog_s" | "catalog_n";
  canonicalPath: string;
  authoritativeBasePrice: number;
  price: number;
  image: string;
  parameters: {
    color?: string;
    prescription?: Prescription;
    purpose?: string;
    lensEyeMode?: "same" | "different";
  };
  qty: number;
}

interface CartState {
  repeatOrder: (lines: CartLine[]) => void;
  updatePrices: (updates: CartPriceUpdate[]) => void;
  importedSources: string[];
  legacySyncStatus: "pending" | "ready" | "failed";
  setLegacySyncStatus: (status: CartState["legacySyncStatus"]) => void;
  importLegacy: (lines: CartLine[]) => CartLine[];
  consumedAttempts: string[];
  consume: (lines: CartLine[], attemptId: string) => void;
  lines: CartLine[];
  lensSelections: LensCartSelection[];
  /** Проверки цен линз в этой вкладке: после перезагрузки цену проверяем заново. */
  lensPriceChecks: Record<string, LensPriceCheck>;
  applyLensPriceChecks: (city: CityCode, results: LensPriceResult[]) => void;
  frameLensBundles: FrameLensBundle[];
  saveFrameLensBundle: (bundle: FrameLensBundle) => void;
  removeFrameLensBundle: (id: string) => void;
  accessorySource: AccessorySource | null;
  dismissAccessories: () => void;
  saved: string[];
  /** Город каталога, в котором товар отложен: у СПб и Новокузнецка разные карточки. */
  savedCities: Record<string, CityCode>;
  isOpen: boolean;
  open: () => void;
  close: () => void;
  add: (
    product: Product,
    opts?: {
      color?: string;
      prescription?: Prescription;
      purpose?: string;
      lensEyeMode?: "same" | "different";
      city?: CityCode;
      qty?: number;
      openDrawer?: boolean;
      image?: string;
      offerId?: number;
      ensureInCart?: boolean;
      recommendAccessories?: boolean;
      /** Добавление из блока предложений: сам блок остаётся, пока в нём есть что добавить. */
      keepAccessories?: boolean;
    },
  ) => void;
  addLens: (offer: LensOffer) => void;
  setLensQty: (id: string, qty: number) => void;
  removeLens: (id: string) => void;
  clearLens: () => void;
  consumeLens: (items: LensCartSelection[]) => void;
  remove: (lineId: string) => void;
  setQty: (lineId: string, qty: number) => void;
  clear: () => void;
  toggleSaved: (slug: string) => void;
  totals: () => { count: number; subtotal: number };
}

function lineIdentity(
  product: Product,
  city: CityCode,
  parameters: CartLine["parameters"],
  offerId?: number,
): string {
  return [
    city,
    product.id,
    parameters.color ?? "",
    parameters.purpose ?? "",
    parameters.lensEyeMode ?? "",
    JSON.stringify(parameters.prescription ?? null),
    ...(offerId ? [offerId] : []),
  ].join(":");
}

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      repeatOrder: (lines) => set((state) => ({ lines: mergeRepeatedOrder(state.lines, lines), isOpen: false })),
      updatePrices: (updates) => set((state) => {
        const lines = applyCartPrices(state.lines, updates);
        return lines === state.lines ? state : { lines };
      }),
      importedSources: [],
      legacySyncStatus: "pending",
      setLegacySyncStatus: (legacySyncStatus) => set({ legacySyncStatus }),
      importLegacy: (incoming) => {
        const next = mergeLegacy(get().lines, get().importedSources ?? [], incoming);
        set({ lines: next.lines, importedSources: next.importedSources });
        return next.removed;
      },
      consumedAttempts: [],
      consume: (submitted, attemptId) => set((state) => consumeAttemptOnce(state.lines, state.consumedAttempts ?? [], submitted, attemptId)),
      lines: [],
      lensSelections: [],
      lensPriceChecks: {},
      applyLensPriceChecks: (city, results) => set((state) => {
        const lensSelections = applyLensOffers(state.lensSelections, results);
        const lensPriceChecks = { ...state.lensPriceChecks };
        let changed = lensSelections !== state.lensSelections;
        for (const { id, offer } of results) {
          const found = offer !== null;
          if (lensPriceChecks[id]?.city === city && lensPriceChecks[id]?.found === found) continue;
          lensPriceChecks[id] = { city, found };
          changed = true;
        }
        return changed ? { lensSelections, lensPriceChecks } : state;
      }),
      frameLensBundles: [],
      saveFrameLensBundle: (bundle) => set((state) => ({
        frameLensBundles: state.frameLensBundles.some((item) => item.id === bundle.id)
          ? state.frameLensBundles.map((item) => item.id === bundle.id ? bundle : item)
          : [...state.frameLensBundles, bundle],
        accessorySource: null,
        isOpen: true,
      })),
      removeFrameLensBundle: (id) => set((state) => ({
        frameLensBundles: state.frameLensBundles.filter((bundle) => bundle.id !== id),
      })),
      accessorySource: null,
      dismissAccessories: () => set({ accessorySource: null }),
      saved: [],
      savedCities: {},
      isOpen: false,
      open: () => set({ isOpen: true }),
      close: () => set({ isOpen: false, accessorySource: null }),
      add: (product, opts) => {
        if (!hasProductPrice(product.price)) throw new Error("Цена товара пока недоступна");
        if (!Number.isInteger(product.id) || (product.id ?? 0) <= 0) {
          throw new Error("Товар не содержит Bitrix ID");
        }
        const productId = product.id as number;
        const city = opts?.city ?? "spb";
        const parameters = {
          color: opts?.color,
          prescription: opts?.prescription,
          purpose: opts?.purpose,
          lensEyeMode: opts?.lensEyeMode,
        };
        const lineId = lineIdentity({ ...product, id: productId }, city, parameters, opts?.offerId);
        const qty = opts?.qty ?? 1;
        const openDrawer = opts?.openDrawer ?? true;
        const canonicalPath = productCardHref(product, city);
        const suggestionKind = suggestionCategory(product.category);
        const accessorySource = opts?.keepAccessories
          ? get().accessorySource
          : openDrawer && opts?.recommendAccessories && suggestionKind
            ? { lineId, slug: product.slug, city, section: canonicalPath.split("/").filter(Boolean).at(-2) ?? "", category: suggestionKind }
            : null;
        const existing = get().lines.find((line) => line.lineId === lineId);
        if (existing) {
          set({
            lines: get().lines.map((line) =>
              line.lineId === lineId ? { ...line, qty: opts?.ensureInCart ? Math.max(line.qty, qty) : line.qty + qty,
                price: product.price, authoritativeBasePrice: product.price } : line,
            ),
            isOpen: openDrawer,
            accessorySource,
          });
          return;
        }
        const namespace = city === "nvk" ? "catalog_n" : "catalog_s";
        set({
          lines: [
            ...get().lines,
            {
              lineId,
              productId,
              ...(opts?.offerId ? { offerId: opts.offerId } : {}),
              slug: product.slug,
              name: product.name,
              brand: product.brand,
              category: product.category,
              catalogNamespace: namespace,
              canonicalPath,
              authoritativeBasePrice: product.price,
              price: product.price,
              image: opts?.image ?? product.images[0] ?? "",
              parameters,
              qty,
            },
          ],
          isOpen: openDrawer,
          accessorySource,
        });
      },
      addLens: (offer) => set((state) => {
        // После изменения цены у предложения новый id, а строка в корзине прежняя.
        const existing = state.lensSelections.find((item) => item.id === offer.id || item.offerId === offer.id);
        return {
          lensSelections: existing
            ? state.lensSelections.map((item) => item === existing ? {
                ...item,
                ...(offer.key ? { key: offer.key } : {}),
                ...(item.offerId ? { offerId: offer.id } : {}),
                qty: item.qty + 2,
                coating: offer.coating,
                treatment: offer.treatment,
                pricePerLens: offer.priceRub,
                priceBeforeDiscountPerLens: offer.priceBeforeDiscountRub,
                discountPercent: offer.discountPercent,
              } : item)
            : [...state.lensSelections, {
                id: offer.id,
                ...(offer.key ? { key: offer.key } : {}),
                name: offer.line,
                brand: offer.supplier.toUpperCase(),
                index: offer.index,
                coating: offer.coating,
                treatment: offer.treatment,
                pricePerLens: offer.priceRub,
                priceBeforeDiscountPerLens: offer.priceBeforeDiscountRub,
                discountPercent: offer.discountPercent,
                qty: 2,
              }],
          isOpen: true,
        };
      }),
      setLensQty: (id, qty) => set((state) => ({
        lensSelections: state.lensSelections.map((item) =>
          item.id === id ? { ...item, qty: Math.max(1, qty) } : item,
        ),
      })),
      removeLens: (id) => set((state) => ({ lensSelections: state.lensSelections.filter((item) => item.id !== id) })),
      clearLens: () => set({ lensSelections: [] }),
      consumeLens: (submitted) => set((state) => ({ lensSelections: state.lensSelections.flatMap((item) => {
        const sent = submitted.find((entry) => entry.id === item.id);
        return !sent ? [item] : item.qty > sent.qty ? [{ ...item, qty: item.qty - sent.qty }] : [];
      }) })),
      remove: (lineId) =>
        set({ lines: get().lines.filter((line) => line.lineId !== lineId) }),
      setQty: (lineId, qty) =>
        set({
          lines: get().lines.map((line) =>
            line.lineId === lineId ? { ...line, qty: Math.max(1, Math.min(20, qty)) } : line,
          ),
        }),
      clear: () => set({ lines: [] }),
      toggleSaved: (slug) => {
        const { saved, savedCities = {} } = get();
        if (saved.includes(slug)) {
          const { [slug]: _removed, ...rest } = savedCities;
          set({ saved: saved.filter((savedSlug) => savedSlug !== slug), savedCities: rest });
          return;
        }
        set({
          saved: [...saved, slug],
          savedCities: { ...savedCities, [slug]: useCityStore.getState().city },
        });
      },
      totals: () => cartTotals(get().lines, get().lensSelections),
    }),
    {
      name: "optika-cart",
      version: 4,
      // CartMigration читает localStorage после hydration; первый снимок
      // совпадает с пустой корзиной в серверном HTML.
      skipHydration: true,
      merge: (persisted, current) => ({
        ...mergePersistedCart(persisted, current),
        legacySyncStatus: current.legacySyncStatus,
      }),
      partialize: persistedCartState,
      migrate: (persisted, version) => {
        const state = persisted as Partial<CartState>;
        return {
          ...state,
          importedSources: state.importedSources ?? [],
          consumedAttempts: state.consumedAttempts ?? [],
          // До версии 4 количество очковых линз хранилось в парах.
          lensSelections: Array.isArray(state.lensSelections)
            ? state.lensSelections.map((item) => version < 4 ? { ...item, qty: item.qty * 2 } : item)
            : [],
          lines: Array.isArray(state.lines)
            ? state.lines.filter(
                (line): line is CartLine =>
                  typeof line === "object" &&
                  line !== null &&
                  Number.isInteger((line as CartLine).productId) &&
                  typeof (line as CartLine).lineId === "string",
              )
            : [],
        } as CartState;
      },
    },
  ),
);

export const formatPrice = (n: number) =>
  new Intl.NumberFormat("ru-RU", {
    style: "currency",
    currency: "RUB",
    maximumFractionDigits: 0,
  }).format(n);
