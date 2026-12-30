/**
 * Посадочная «Прогрессивные линзы Varilux» (дизайнер, 30.12.2026) — статья блога с карточками пяти
 * линеек. Цены, скидки и адреса берутся только из карточек lens_lines.php, здесь их нет.
 *
 * Модуль без зависимостей: его читают загрузчик статьи и офлайн-сборка (Node).
 */
export const VARILUX_ARTICLE_SLUG = "progressivnye-linzy-dlya-ochkov-varilux";
export const VARILUX_PATH = `/blog/linzy-dlya-ochkov/${VARILUX_ARTICLE_SLUG}/`;

/** Порядок карточек — от доступной линейки к старшей. Start Orma сюда не входит: это офисная линза. */
export const VARILUX_LINE_KEYS = [
  "varilux liberty 3.0",
  "varilux comfort max",
  "varilux comfort max f-360",
  "varilux physio extensee",
  "varilux x orma",
] as const;

export type VariluxLineKey = (typeof VARILUX_LINE_KEYS)[number];

/** Название без пояснения после « - », как в lensVariantTitle: пояснение у F-360 меняется в базе. */
export function variluxLineKey(line: { title: string }): string {
  return line.title.split(/\s+-\s+/)[0].trim().toLowerCase();
}

/** Пять линеек страницы из полного списка магазина; отсутствующие пропускаются. */
export function variluxLines<T extends { title: string }>(lines: readonly T[]): T[] {
  return VARILUX_LINE_KEYS.flatMap((key) => lines.find((line) => variluxLineKey(line) === key) ?? []);
}

/** Старый текст статьи странице не нужен: он подключал чужие стили и устаревшие цены. */
export function variluxArticle<T extends { contentHtml?: string }>(article: T): Omit<T, "contentHtml"> {
  const { contentHtml: _previous, ...rest } = article;
  return rest;
}
