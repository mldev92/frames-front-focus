// Отдельный файл: bitrix.ts закреплён по хешу в выпуске витрины.
import { apiFetch } from "@/lib/api/security";
import type { Product } from "@/data/types";
import { storefrontUploadUrl } from "@/lib/storefront-media";

const BASE = (import.meta.env.VITE_BITRIX_API as string | undefined)?.replace(/\/$/, "") ?? "";

/** Сопутствующие товары к составу корзины; порядок задаёт сервер. Ответ другого города не показываем. */
export async function getCartRecommendations(
  city: "spb" | "nvk",
  query: { categories: string[]; ids: number[] },
  signal: AbortSignal,
): Promise<Product[]> {
  if (!BASE) return [];
  const params = new URLSearchParams({ city, categories: query.categories.join(","), ids: query.ids.join(",") });
  const response = await apiFetch(`${BASE}/api/store/cart_recommendations.php?${params}`, { signal });
  if (!response.ok) throw new Error(`Bitrix API ${response.status} for cart_recommendations.php`);
  const data = (await response.json()) as { items?: Product[] };
  const prefix = city === "nvk" ? "/catalog_n/" : "/catalog_s/";
  return (data.items ?? [])
    .filter((product) => !product.canonicalPath || product.canonicalPath.startsWith(prefix))
    .map((product) => ({
      ...product,
      images: (product.images ?? []).filter((image) => typeof image === "string" && image.trim())
        .map((image) => storefrontUploadUrl(image, BASE)),
    }));
}
