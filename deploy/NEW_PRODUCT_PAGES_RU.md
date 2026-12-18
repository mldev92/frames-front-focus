# Новые карточки товаров без снимка API

Товары, заведённые в Bitrix после последнего полного снимка (17.11), не имеют
опубликованной страницы. Их отдаёт `/local/tools/o100-product-fallback.php`: оболочка
приложения с title, canonical и description, но без H1, цены и разметки Product/Offer,
и без записи в sitemap. Полная сборка, которая добавила бы такие страницы сама, не
собирается с 18.11.

Офлайн-выпуск может опубликовать такие карточки, как 16.12 страницы линеек:

- `deploy/new-product-published-catalog.json` — ответы публичного API (`product.php`,
  `products.php` для блока «Похожие», при необходимости `galleries.php`), ровно те
  запросы, что делает загрузчик `/catalog_s/$`. Файл привязан к опубликованным frontend
  и backend и действует 24 часа.
- При рендере загрузчик маршрута работает как обычно, но видит только эти ответы; любой
  другой запрос останавливает выпуск. Проверяются маршрут, id товара, один canonical,
  H1 и разметка Product/Offer с ценой. Адреса добавляются к маршрутам, приёмке и sitemap
  (если robots.txt их не закрывает); `deploy/verify-code-only.php` сверяет то же на сервере.
- `scripts/storefront-release-mode.mjs` закрепляет родителя (`newProductParent`) и хеши
  просмотренных файлов (`newProductSource`). Другой родитель — нужно обновить закрепление.
- Последующие выпуски берут данные этих страниц из опубликованного HTML, цены обновляет
  ночная задача, как у остальных карточек.

## Выпуск

1. Убедиться, что данные в Bitrix окончательные (цена со скидкой, старая цена, название):
   страница сохранит их до следующего обновления цен.
2. Узнать опубликованные SHA: `.release-sha` в `o100_frontend_current` и `sha` в
   `.o100-backend-release.json` (их же печатает «Prepare production candidate»: `PARENT`
   и `O100_BACKEND_SHA`). Если frontend SHA не равен `newProductParent`, заменить его
   в `scripts/storefront-release-mode.mjs`.
3. На компьютере, где открывается optika100.com, в ветке выпуска:
   `node scripts/capture-new-product-pages.mjs --parent <frontend SHA> --backend <backend SHA> <адрес> [<адрес>...]`
   Скрипт печатает название, цену и старую цену каждой карточки — сверить с ТЗ.
4. Закоммитить `deploy/new-product-published-catalog.json` в ту же ветку, влить в
   `release/storefront` и в течение суток запустить «Prepare production candidate».
   В его выводе `storefront-release-mode` должен вернуть `code-only`.
5. Выложить «Deploy production» и проверить серверный HTML каждой карточки:
   `curl -s <адрес> | grep -c '<h1'`, цену, `application/ld+json` с `"@type":"Product"`.
