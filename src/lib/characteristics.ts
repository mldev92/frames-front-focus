const IMAGE_LINK = /^(?:https?:\/)?\/\S+\.(?:jpe?g|png|webp|gif|avif|bmp|svg)$/i;

/** Поле с файлами фото (у товаров Новокузнецка «Картинки галереи») приходит списком ссылок: это не характеристика. */
export function isImageLinksOnly(value: unknown): boolean {
  const parts = String(value ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length > 0 && parts.every((part) => IMAGE_LINK.test(part));
}
