// Список брендов из файла «Наши бренды.xlsx». Наличие проверяется по фасету каждого каталога.
export const eyewearHeaderBrands = [
  "ANA HICKMANN", "ARMANI EXCHANGE", "BARBIE", "BLUMARINE", "BOSS", "C.HERRERA", "CARRERA",
  "CALVIN KLEIN", "DIESEL", "EMPORIO ARMANI", "ESCADA", "ETNIA BARCELONA", "FISHER PRICE",
  "FURLA", "GUESS", "HUGO", "JAGUAR", "KARL LAGERFELD", "MARC JACOBS", "MAX MARA", "MAX&CO",
  "NINA RICCI", "PIERRE CARDIN", "POLAROID", "Silhouette Dynamics", "STEPPER", "TOM FORD",
  "TOUS", "TRUSSARDI", "VOGUE", "VON BOGEN",
] as const;

const normalize = (value: string) =>
  value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

const aliases: Record<string, string[]> = {
  "C.HERRERA": ["Carolina Herrera"],
};

export function matchEyewearHeaderBrands(facet: Record<string, number> | undefined) {
  const inStock = new Map(
    Object.entries(facet ?? {}).filter(([, count]) => count > 0)
      .map(([brand]) => [normalize(brand), brand]),
  );
  return eyewearHeaderBrands.flatMap((label) => {
    const value = [label, ...(aliases[label] ?? [])]
      .map((name) => inStock.get(normalize(name)))
      .find((brand) => brand !== undefined);
    return value ? [{ label, value }] : [];
  });
}

export const headerBrandLogos: Record<string, string> = {
  "FISHER PRICE": "/fisher-price.orig.svg",
  GUESS: "/guess.orig.svg",
  POLAROID: "/polaroid.orig.svg",
  STEPPER: "/stepper.orig.svg",
  ESSILOR: "/lens-brands/essilor.png",
  HOYA: "/lens-brands/hoya.svg",
  ZEISS: "/lens-brands/zeiss.svg",
};
