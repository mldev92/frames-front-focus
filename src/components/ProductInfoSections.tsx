import { ArrowRight, Check } from "lucide-react";
import type { Product } from "@/data/types";
import { getProductDisplayBrand } from "@/lib/product";
import { PrescriptionInput } from "@/components/PrescriptionInput";
import type { Prescription } from "@/lib/store/cart";
import { Reveal } from "@/components/Reveal";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { serviceHref } from "@/data/services";
import { useCityStore } from "@/lib/store/city";
import { isReserveOnlyProduct } from "@/lib/reserve-only";
import { isSeedEdofProduct } from "@/data/promotions";
import { isImageLinksOnly } from "@/lib/characteristics";
import { cn } from "@/lib/utils";
import { hidesStellestSpec, stellestCardIntro, stellestCardLinks } from "@/lib/stellest-cards";

const MEASUREMENTS = [
  {
    labels: ["Длина дужки", "Длина заушника"],
    displayLabel: "Длина заушника",
    icon: "/icon_param_glasses_length.svg",
  },
  {
    labels: ["Ширина моста", "Ширина переносицы"],
    displayLabel: "Ширина переносицы",
    icon: "/icon_param_bridge_length.svg",
  },
  {
    labels: ["Ширина окуляра", "Ширина линзы", "Ширина ободка"],
    displayLabel: "Ширина линзы",
    icon: "/icon_param_hinge_distance_updated.svg",
  },
] as const;

const HIDDEN_CHARACTERISTIC_LABELS = new Set([
  "Отображать с товарами раздела",
  "Отображать с товарами со сроком ношения",
  "Жёсткий футляр и салфетка из микрофибры",
  "Скидка, %",
]);

interface ProductInfoSectionsProps {
  product: Product;
  showPrescription: boolean;
  prescriptionVariant: "frames" | "contacts";
  prescription?: Prescription;
  onPrescriptionChange?: (value: Prescription) => void;
}

export function ProductInfoSections({
  product,
  showPrescription,
  prescriptionVariant,
  prescription,
  onPrescriptionChange,
}: ProductInfoSectionsProps) {
  const city = useCityStore((state) => state.city);
  const brand = getProductDisplayBrand(product);
  const includesCaseAndCloth = product.category === "opravy" && product.includesCaseCloth === true;
  const isContactLens = product.category === "kontaktnye-linzy";
  const isLensProduct = isContactLens || product.category === "linzy-dlya-ochkov";
  const usesDetailedContent = isLensProduct || product.category === "aksessuary";
  const measurements = MEASUREMENTS.flatMap((measurement) => {
    const spec = product.specs.find((item) =>
      (measurement.labels as readonly string[]).includes(item.label),
    );
    return spec ? [{ ...measurement, value: spec.value }] : [];
  });
  const measurementLabels = new Set<string>(MEASUREMENTS.flatMap((item) => [...item.labels]));
  const sourceSpecs =
    usesDetailedContent && product.characteristics?.length
      ? product.characteristics
      : product.specs;
  const detailSpecs = sourceSpecs.filter(
    (spec) =>
      String(spec.value ?? "").trim() !== "" &&
      !isImageLinksOnly(spec.value) &&
      !measurementLabels.has(spec.label) &&
      !HIDDEN_CHARACTERISTIC_LABELS.has(spec.label) &&
      !hidesStellestSpec(product, spec.label),
  );
  const descriptionHtml = product.descriptionHtml?.trim() ?? "";
  const descriptionText = product.description.trim();
  const showDescription = usesDetailedContent && (descriptionHtml !== "" || descriptionText !== "");
  // MiSight и SEED 1 DAY Pure EDOF: описание крупнее и чёрным.
  const descriptionTextClass = isReserveOnlyProduct(product) || isSeedEdofProduct(product)
    ? "text-lg leading-8 text-black"
    : "text-sm leading-7 text-muted-foreground";
  const stellestIntro = stellestCardIntro(product);
  const stellestLinks = stellestCardLinks(product);
  const showCharacteristics = measurements.length > 0 || detailSpecs.length > 0;

  return (
    <div className="mt-14 flex flex-col gap-14">
      {includesCaseAndCloth && (
        <Reveal>
          <section className="rounded-2xl border border-border/70 bg-cream px-5 py-7 sm:px-8">
            <SectionHeading title="Комплектация" />
            <div className="flex items-center gap-3 text-sm">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand/10 text-brand">
                <Check aria-hidden="true" className="product-included-check h-3.5 w-3.5" />
              </span>
              <span>Жёсткий футляр и салфетка из микрофибры</span>
            </div>
          </section>
        </Reveal>
      )}

      {showCharacteristics && (
        <Reveal>
          <section>
            <SectionHeading title="Характеристики" />
            {measurements.length > 0 && (
              <div className="mb-6 grid gap-3 sm:grid-cols-3">
                {measurements.map((measurement, index) => (
                  <Reveal key={measurement.displayLabel} delay={index * 80}>
                    <div className="group flex min-h-40 flex-col rounded-xl border border-border bg-card p-5 transition duration-300 ease-editorial hover:-translate-y-1 hover:shadow-md">
                      <img
                        src={measurement.icon}
                        alt=""
                        className="h-9 w-auto self-start opacity-70 transition-opacity group-hover:opacity-100"
                      />
                      <div className="mt-auto pt-5 font-serif text-2xl leading-none">
                        {measurement.value.replace(/\s*мм\s*$/i, "")}
                        <span className="ml-1 font-sans text-sm text-muted-foreground">мм</span>
                      </div>
                      <div className="mt-2 text-xs text-muted-foreground">
                        {measurement.displayLabel}
                      </div>
                    </div>
                  </Reveal>
                ))}
              </div>
            )}

            <dl className="grid gap-x-10 sm:grid-cols-2">
              {detailSpecs.map((spec) => (
                <div
                  key={`${spec.label}-${spec.value}`}
                  className="flex min-w-0 justify-between gap-5 border-b border-border py-3 text-sm"
                >
                  <dt className="shrink-0 text-muted-foreground">{spec.label}</dt>
                  <dd className="min-w-0 break-words text-right font-medium">{spec.value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </Reveal>
      )}

      {(stellestIntro || stellestLinks.length > 0) && (
        <Reveal>
          <section>
            <SectionHeading title={stellestIntro?.title ?? "Линейка Stellest"} />
            {stellestIntro?.paragraphs.map((paragraph) => (
              <p key={paragraph} className="mb-4 max-w-3xl text-sm leading-7 text-muted-foreground">
                {paragraph}
              </p>
            ))}
            <ul className="flex flex-wrap gap-x-6 gap-y-1 text-sm">
              {stellestLinks.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="inline-flex min-h-11 items-center font-medium text-brand underline underline-offset-4"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </section>
        </Reveal>
      )}

      {showDescription && (
        <Reveal>
          <section>
            <SectionHeading title="Описание" />
            {descriptionHtml !== "" ? (
              <div
                className={cn(descriptionTextClass, "max-w-3xl [&_a]:text-brand [&_a]:underline [&_br]:block [&_br]:content-[''] [&_h2]:mb-3 [&_h2]:mt-7 [&_h2]:font-serif [&_h2]:text-2xl [&_h2]:font-semibold [&_h2]:text-foreground [&_h3]:mb-2 [&_h3]:mt-6 [&_h3]:font-serif [&_h3]:text-xl [&_h3]:font-semibold [&_h3]:text-foreground [&_iframe]:aspect-video [&_iframe]:h-auto [&_iframe]:max-w-full [&_iframe]:w-full [&_li]:mb-1.5 [&_p]:mb-4 [&_strong]:font-semibold [&_strong]:text-foreground [&_ul]:mb-4 [&_ul]:list-disc [&_ul]:pl-5")}
                dangerouslySetInnerHTML={{ __html: descriptionHtml }}
              />
            ) : (
              <p className={cn(descriptionTextClass, "max-w-3xl")}>{descriptionText}</p>
            )}
          </section>
        </Reveal>
      )}

      {showPrescription &&
        prescriptionVariant === "contacts" &&
        prescription &&
        onPrescriptionChange && (
          <Reveal>
            <section>
              <SectionHeading
                title="Нужен рецепт?"
                note="Можно добавить сейчас или после оформления"
              />
              <PrescriptionInput
                product={product}
                value={prescription}
                onChange={onPrescriptionChange}
              />
            </section>
          </Reveal>
        )}

      <Reveal>
        <Accordion type="multiple" className="border-t border-border">
          <AccordionItem value="guide">
            <AccordionTrigger className="py-5 text-base hover:text-brand hover:no-underline">
              {isContactLens ? "Как подобрать линзы" : "Как подобрать очки"}
            </AccordionTrigger>
            <AccordionContent className="max-w-2xl pb-6 text-muted-foreground">
              <p>
                {isContactLens
                  ? "Не уверены в параметрах? На подборе контактных линз специалисты помогут определить подходящие параметры и режим ношения."
                  : "Не уверены в размере? На подборе очков специалисты помогут с выбором формы и посадкой оправы."}
              </p>
              <a
                href={isContactLens ? serviceHref("diagnostika", city) : "/podbor-ochkov/"}
                className="mt-4 inline-flex items-center gap-2 font-medium text-brand"
              >
                {isContactLens ? "Подробнее о подборе линз" : "Подробнее о подборе"}
                <ArrowRight className="h-4 w-4" />
              </a>
            </AccordionContent>
          </AccordionItem>

          {brand && (
            <AccordionItem value="brand">
              <AccordionTrigger className="py-5 text-base hover:text-brand hover:no-underline">
                О бренде {brand}
              </AccordionTrigger>
              <AccordionContent className="max-w-2xl pb-6 text-muted-foreground">
                {brand} — один из брендов, представленных в ОПТИКА 100%. Подробнее о коллекции и
                наличии моделей уточняйте у консультантов.
              </AccordionContent>
            </AccordionItem>
          )}
        </Accordion>
      </Reveal>
    </div>
  );
}

function SectionHeading({ title, note }: { title: string; note?: string }) {
  return (
    <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:gap-4">
      <h2 className="font-serif text-2xl font-semibold sm:text-[26px]">{title}</h2>
      {note && <span className="text-xs text-muted-foreground">{note}</span>}
    </div>
  );
}
