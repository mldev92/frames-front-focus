/** Что сделать с документом, когда администратор перешёл на другую страницу витрины. */
export type AdminPanelReload =
  | { kind: "none" }
  | { kind: "reload" }
  | { kind: "assign"; href: string };

/**
 * Штатная панель Битрикс привязана к странице, на которой загрузилась, поэтому переход
 * внутри витрины завершается полной загрузкой новой страницы.
 *
 * Роутер меняет своё состояние раньше, чем адрес в браузере: pushState откладывается.
 * Поэтому новую страницу открываем по адресу из роутера, а не через reload():
 * иначе браузер перезагружает прежнюю страницу и переход теряется.
 */
export function adminPanelReload(
  initialPage: string,
  target: { pathname: string; href: string },
  browserHref: string,
): AdminPanelReload {
  if (target.pathname === initialPage) return { kind: "none" };
  // assign() на уже открытый адрес с якорем не перезагружает документ.
  if (browserHref === target.href) return { kind: "reload" };
  return { kind: "assign", href: target.href };
}
