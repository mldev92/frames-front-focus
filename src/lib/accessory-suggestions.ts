/** К каким товарам после добавления в корзину предлагаем сопутствующие (подбор делает сервер). */
const SUGGESTION_CATEGORIES = ["opravy", "solntsezashchitnye", "kontaktnye-linzy"] as const;

export type SuggestionCategory = (typeof SUGGESTION_CATEGORIES)[number];

export function suggestionCategory(category: string | undefined): SuggestionCategory | null {
  return SUGGESTION_CATEGORIES.find((item) => item === category) ?? null;
}

export function accessorySuggestionsTitle(category: SuggestionCategory): string {
  return category === "kontaktnye-linzy" ? "Для ухода за линзами" : "Аксессуары к покупке";
}
