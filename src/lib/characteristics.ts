import { OPTIMIZED_GALLERY_PHOTOS } from "../data/product-gallery-photos.ts";

const GALLERY_FOLDER = "/images/product-gallery/";
const IMAGE_LINK = /^(?:https?:\/)?\/\S+\.(?:jpe?g|png|webp|gif|avif|bmp|svg)$/i;

// QR-код в галерее MiSight 1 day (200шт.) — не фото товара.
const NOT_PRODUCT_PHOTOS = ["/upload/iblock/d1a/2356z5xtun4bqlqllf5v22hdebgfqvs9.jpg"];

function linkList(value: unknown): string[] {
  return String(value ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
}

/** Поле с файлами фото (у товаров Новокузнецка «Картинки галереи») приходит списком ссылок: это не характеристика. */
export function isImageLinksOnly(value: unknown): boolean {
  const parts = linkList(value);
  return parts.length > 0 && parts.every((part) => IMAGE_LINK.test(part));
}

/**
 * Дополнительные фото из поля «Картинки галереи» для галереи товара.
 * Первое фото в поле всегда повторяет основное (проверено 22.12.2026 на всех 23 товарах), поэтому пропускаем его.
 */
export function extraGalleryPhotos(characteristics?: { label: string; value: unknown }[]): string[] {
  return (characteristics ?? [])
    .filter(({ value }) => isImageLinksOnly(value))
    .flatMap(({ value }) => linkList(value).slice(1))
    .filter((photo) => !NOT_PRODUCT_PHOTOS.some((path) => photo.endsWith(path)))
    .map((photo) => {
      const name = photo.split("/").at(-1)!.replace(/\.[a-z]+$/i, "");
      // Нового фото из админки в списке нет: показываем оригинал.
      return OPTIMIZED_GALLERY_PHOTOS.has(name) ? `${GALLERY_FOLDER}${name}.webp` : photo;
    });
}

/** Миниатюра фото; у остальных фото отдельной миниатюры нет. */
export function galleryThumbnail(photo: string): string {
  return photo.startsWith(GALLERY_FOLDER) ? photo.replace(/\.webp$/, "-thumb.webp") : photo;
}
