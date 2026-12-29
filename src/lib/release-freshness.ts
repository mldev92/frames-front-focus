/**
 * Открытая вкладка и новый выпуск витрины. HTML сервер отдаёт без кеша, но переходы внутри
 * сайта документ не запрашивают: вкладка, открытая до выпуска, продолжала работать на старом коде.
 * Версией служит имя главного скрипта: в нём хеш содержимого, и он меняется с любым изменением кода.
 */

/** Главный скрипт из HTML страницы; null — это не страница витрины (ошибка, технические работы). */
export function releaseEntry(html: string): string | null {
  return html.match(/<script\b[^>]*\ssrc="(\/assets\/index-[A-Za-z0-9_-]+\.js)"/)?.[1] ?? null;
}

export function isOutdatedRelease(running: string | null, published: string | null): boolean {
  return Boolean(running && published && running !== published);
}

const KEEP_AS_IS = /^\/(?:auth|basket|checkout|personal|podbor-linz)(?:\/|$)/;

/** Можно ли обновить страницу без действия посетителя: не теряется ввод и не закрывается окно. */
export function canReloadInPlace(page: { pathname: string; edited: boolean; dialogOpen: boolean }): boolean {
  return !page.edited && !page.dialogOpen && !KEEP_AS_IS.test(page.pathname);
}
