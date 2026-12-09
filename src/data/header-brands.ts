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

const featuredEyewearLogos = {
  // Порядок логотипов очков соответствует макету Heder.pdf.
  HUGO: "/header-brands/hugo.webp",
  POLAROID: "/header-brands/polaroid.webp",
  "CALVIN KLEIN": "/header-brands/calvin-klein.webp",
  "MARC JACOBS": "/header-brands/marc-jacobs.webp",
  DIESEL: "/header-brands/diesel.webp",
  CARRERA: "/header-brands/carrera.webp",
  FURLA: "/furla.orig.png",
  "MAX MARA": "/header-brands/max-mara.webp",
  "Silhouette Dynamics": "/silhouette.orig.svg",
  JAGUAR: "/header-brands/jaguar.webp",
  TRUSSARDI: "/header-brands/trussardi.webp",
  "C.HERRERA": "/header-brands/carolina-herrera.webp",
  GUESS: "/guess.orig.svg",
  BOSS: "/header-brands/boss.webp",
  "FISHER PRICE": "/fisher-price.orig.svg",
  STEPPER: "/stepper.orig.svg",
};

export const featuredEyewearBrandLabels = new Set(Object.keys(featuredEyewearLogos));

const eyewearLogos = {
  ...featuredEyewearLogos,
  "ANA HICKMANN": "/header-brands/ana-hickmann.webp",
  "ARMANI EXCHANGE": "/header-brands/armani-exchange.webp",
  BARBIE: "/header-brands/barbie.webp",
  BLUMARINE: "/header-brands/blumarine.webp",
  "EMPORIO ARMANI": "/header-brands/emporio-armani.webp",
  ESCADA: "/header-brands/escada.webp",
  "ETNIA BARCELONA": "/header-brands/etnia-barcelona.webp",
  "KARL LAGERFELD": "/header-brands/karl-lagerfeld.webp",
  "MAX&CO": "/header-brands/max-co.webp",
  "NINA RICCI": "/header-brands/nina-ricci.webp",
  "PIERRE CARDIN": "/header-brands/pierre-cardin.webp",
  "TOM FORD": "/header-brands/tom-ford.webp",
  TOUS: "/header-brands/tous.webp",
  VOGUE: "/header-brands/vogue.webp",
  "VON BOGEN": "/header-brands/von-bogen.webp",
} satisfies Record<(typeof eyewearHeaderBrands)[number], string>;

export const headerBrandLogos: Record<string, string> = {
  ...eyewearLogos,
  Acuvue: "/header-brands/acuvue.webp",
  "Bausch+Lomb": "/header-brands/bausch-lomb.webp",
  Alcon: "/header-brands/alcon.webp",
  CooperVision: "/header-brands/coopervision.webp",
  ESSILOR: "/lens-brands/essilor.png",
  HOYA: "/lens-brands/hoya.svg",
  ZEISS: "/lens-brands/zeiss.svg",
};
