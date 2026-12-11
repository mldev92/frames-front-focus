// Повторное чтение неизменённой корзины не должно сбрасывать ПВЗ и котировку.
export function mergePersistedCart<T extends { lines: unknown[] }>(
  persisted: unknown,
  current: T,
): T {
  if (!persisted || typeof persisted !== "object") return current;
  // Признак открытой панели мог остаться в хранилище от прежних версий: его не восстанавливаем.
  const { isOpen: _isOpen, ...restored } = persisted as Partial<T> & { isOpen?: unknown };
  return {
    ...current,
    ...restored,
    lines: Array.isArray(restored.lines)
      ? JSON.stringify(restored.lines) === JSON.stringify(current.lines)
        ? current.lines
        : restored.lines
      : current.lines,
  };
}

/**
 * Что из корзины записывается в хранилище браузера. Состояние интерфейса туда не входит:
 * сохранённый признак открытой панели открывал её заново при каждой загрузке страницы.
 */
export function persistedCartState<T extends object>(state: T): Omit<T, "isOpen" | "accessorySource" | "legacySyncStatus" | "lensPriceChecks"> {
  const { isOpen: _isOpen, accessorySource: _accessorySource, legacySyncStatus: _legacySyncStatus, lensPriceChecks: _lensPriceChecks, ...saved } = state as T & {
    isOpen?: unknown;
    lensPriceChecks?: unknown;
    accessorySource?: unknown;
    legacySyncStatus?: unknown;
  };
  return saved;
}
