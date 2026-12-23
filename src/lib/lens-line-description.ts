/**
 * Описание линейки очковых линз для её страницы (дизайнер: подробности и условия
 * товара — до записи на консультацию).
 *
 * Тексты — владельца, из «Правил подборщика»: они приходят с каждым вариантом и раньше
 * были видны только в окне «i». Своих утверждений о линзах здесь нет: где владелец
 * ничего не написал, остаются сведения из базы (дизайн, индекс, типы).
 */
import { lensDesignLine, lensIndexLabel } from "./lens-line-pages.ts";

export interface LensLineDescriptionOffer {
  index: number | null;
  coating: string;
  treatment: string;
  lineDescription?: string;
  lineAdvantage?: string;
  customerText?: string;
  treatmentText?: string;
}

interface LensLineSummaryInput {
  designs: readonly string[];
  indexes: readonly number[];
  variantLabels: readonly string[];
}

export interface LensLineDescription {
  /** Абзац под названием. */
  lead: string;
  /** «За что доплата» — только если текст один на всю линейку. */
  advantage: string;
  /** Описания по индексам — только если у вариантов линейки они разные. */
  byIndex: { label: string; texts: string[] }[];
  /** Покрытия и обработки, о которых владелец написал покупателю. */
  features: { name: string; text: string }[];
}

/**
 * У части вариантов в базе указана пара покрытий на выбор («Crizal Drive/ Prevenсia»),
 * и текста у такой пары нет. Показываем оба покрытия с текстами владельца для каждого.
 * «Prevenсia» в базе записана и с кириллической «с».
 */
const PAIRED_COATINGS = [
  {
    pattern: /drive/i,
    name: "Crizal Drive",
    text: "Уменьшает слепящие блики от фар и фонарей в тёмное время суток, стойкость к царапинам, лёгкая очистка",
  },
  {
    pattern: /preven[cс]ia/i,
    name: "Crizal Prevencia",
    text: "Защищает от сине-фиолетового света экранов, антибликовый слой делает линзу прозрачнее, стойкое к царапинам, легко очищается",
  },
];

const clean = (value: string | undefined) => value?.trim() ?? "";
const unique = (values: string[]) => [...new Set(values.filter(Boolean))];

export function lensLineSummary(line: LensLineSummaryInput): string {
  const design = lensDesignLine(line.designs);
  const index = line.indexes.length ? `, индекс ${lensIndexLabel(line.indexes)}` : "";
  const types = line.variantLabels.length ? ` ${line.variantLabels.join(", ")}.` : "";
  return `${design ? `${design} линзы` : "Линзы"} для очков${index}.${types}`;
}

export function lensLineDescription(
  line: LensLineSummaryInput,
  offers: readonly LensLineDescriptionOffer[] | null,
): LensLineDescription {
  const list = offers ?? [];
  const descriptions = unique(list.map((offer) => clean(offer.lineDescription)));
  const advantages = unique(list.map((offer) => clean(offer.lineAdvantage)));

  const features = new Map<string, string>();
  for (const offer of list) if (clean(offer.customerText)) features.set(offer.coating, clean(offer.customerText));
  for (const offer of list) if (clean(offer.treatmentText)) features.set(offer.treatment, clean(offer.treatmentText));

  for (const offer of list) {
    if (clean(offer.customerText) || !/crizal[^/]*\/\s*/i.test(offer.coating)) continue;
    for (const { pattern, name, text } of PAIRED_COATINGS) {
      const described = [...features.keys()].some((key) => pattern.test(key));
      if (pattern.test(offer.coating) && !described) features.set(name, text);
    }
  }

  const indexes = [...new Set(list.map((offer) => offer.index))].sort((a, b) => (a ?? 0) - (b ?? 0));
  const byIndex =
    descriptions.length > 1
      ? indexes
          .map((index) => ({
            label: index === null ? "Другие варианты" : `Индекс ${index}`,
            texts: unique(list.filter((offer) => offer.index === index).map((offer) => clean(offer.lineDescription))),
          }))
          .filter(({ texts }) => texts.length > 0)
      : [];

  return {
    lead: descriptions.length === 1 ? descriptions[0] : lensLineSummary(line),
    advantage: descriptions.length === 1 && advantages.length === 1 ? advantages[0] : "",
    byIndex,
    features: [...features].filter(([name]) => name.trim() !== "").map(([name, text]) => ({ name, text })),
  };
}
