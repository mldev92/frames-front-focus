import assert from "node:assert/strict";
import { readdir, readFile, stat } from "node:fs/promises";
import test from "node:test";
import { OPTIMIZED_GALLERY_PHOTOS } from "../../src/data/product-gallery-photos.ts";
import { extraGalleryPhotos, galleryThumbnail, isImageLinksOnly } from "../../src/lib/characteristics.ts";

test("ссылки на фото не считаются характеристикой", () => {
  assert.ok(isImageLinksOnly("https://optika100.com/upload/iblock/0c4/a.jpg, https://optika100.com/upload/iblock/0d8/b.JPEG"));
  assert.ok(isImageLinksOnly("/upload/iblock/0c4/a.webp"));
});

test("обычные значения остаются", () => {
  for (const value of ["Асферический", "14", "3 месяца", "8,4, 8,8", "", null, "https://optika100.com/", "Фото a.jpg"]) {
    assert.equal(isImageLinksOnly(value), false, String(value));
  }
});

test("блок характеристик применяет проверку", async () => {
  const source = await readFile(new URL("../../src/components/ProductInfoSections.tsx", import.meta.url), "utf8");
  assert.match(source, /!isImageLinksOnly\(spec\.value\)/);
});

test("дополнительные фото попадают в галерею без повтора основного и без QR-кода", () => {
  const photos = (value) => extraGalleryPhotos([{ label: "Бренд", value: "Interojo" }, { label: "Картинки галереи", value }]);
  assert.deepEqual(photos("https://optika100.com/upload/a.jpg, https://optika100.com/upload/b.jpg, https://optika100.com/upload/c.jpg"),
    ["https://optika100.com/upload/b.jpg", "https://optika100.com/upload/c.jpg"]);
  assert.deepEqual(photos("https://optika100.com/upload/a.jpg"), []);
  assert.deepEqual(photos("https://optika100.com/upload/a.jpg, https://optika100.com/upload/iblock/d1a/2356z5xtun4bqlqllf5v22hdebgfqvs9.jpg"), []);
  assert.deepEqual(extraGalleryPhotos(undefined), []);
});

test("у фото галереи есть облегчённая копия и миниатюра", async () => {
  const folder = new URL("../../public/images/product-gallery/", import.meta.url);
  const files = (await readdir(folder)).sort();
  assert.deepEqual(files, [...OPTIMIZED_GALLERY_PHOTOS].flatMap((name) => [`${name}-thumb.webp`, `${name}.webp`]).sort());
  for (const file of files) {
    const limit = file.endsWith("-thumb.webp") ? 10_000 : 300_000;
    assert.ok((await stat(new URL(file, folder))).size < limit, `${file} слишком тяжёлый`);
  }
  const [name] = OPTIMIZED_GALLERY_PHOTOS;
  const [photo] = extraGalleryPhotos([{ label: "Картинки галереи", value: `https://optika100.com/upload/a.jpg, https://optika100.com/upload/iblock/x/${name}.jpg` }]);
  assert.equal(photo, `/images/product-gallery/${name}.webp`);
  assert.equal(galleryThumbnail(photo), `/images/product-gallery/${name}-thumb.webp`);
  assert.equal(galleryThumbnail("https://optika100.com/upload/a.jpg"), "https://optika100.com/upload/a.jpg");
});
