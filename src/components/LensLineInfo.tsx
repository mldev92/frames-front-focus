import type { LensLineCard } from "@/lib/api/lens-recommend";
import type { LensLineDescription } from "@/lib/lens-line-description";
import { lensLineGuarantee, lensLineTerms, type LensTerm } from "@/lib/lens-line-terms";
import type { CityCode } from "@/lib/store/city";

const linkClass =
  "inline-flex min-h-11 items-center font-medium text-brand underline underline-offset-4";

/** Условия заказа — над кнопками, чтобы их прочли до записи и звонка. */
export function LensLineConditions({ line, city }: { line: LensLineCard; city: CityCode }) {
  return <LensConditions terms={lensLineTerms(line, city)} />;
}

/**
 * Блок условий по готовому списку. `compact` — для узкой колонки покупки на карточке товара:
 * подпись над текстом, а ссылок на оплату и гарантию нет — они стоят ниже, в «Получение и обслуживание».
 */
export function LensConditions({ terms, compact = false }: { terms: LensTerm[]; compact?: boolean }) {
  return (
    <section className="mt-6 rounded-2xl bg-surface p-5" aria-labelledby="lens-line-conditions">
      <h2 id="lens-line-conditions" className="font-serif text-xl">
        Условия заказа
      </h2>
      <dl className="mt-3 space-y-2.5 text-sm leading-relaxed">
        {terms.map(({ label, text, link }) => (
          <div key={label} className={compact ? undefined : "grid gap-x-4 sm:grid-cols-[88px_1fr]"}>
            <dt className="font-medium">{label}</dt>
            <dd className="text-muted-foreground">
              {text}
              {link && (
                <>
                  {" "}
                  <a href={link.href} className="font-medium text-brand underline underline-offset-4">
                    {link.label}
                  </a>
                </>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {!compact && (
        <div className="mt-2 flex flex-wrap gap-x-5 text-sm">
          <a href="/payment/" className={linkClass}>
            Оплата и получение
          </a>
          <a href="/warranty/" className={linkClass}>
            Гарантия и возврат
          </a>
        </div>
      )}
    </section>
  );
}

/** Подробности линейки: описания по индексам, за что доплата, покрытия. */
export function LensLineDetails({ description }: { description: LensLineDescription }) {
  const { advantage, byIndex, features } = description;
  if (!advantage && byIndex.length === 0 && features.length === 0) return null;
  return (
    <section className="mt-14" aria-labelledby="lens-line-details">
      <h2 id="lens-line-details" className="font-serif text-2xl lg:text-3xl">
        Подробнее о линзах
      </h2>
      {advantage && (
        <p className="mt-4 max-w-3xl text-base leading-relaxed">
          <span className="font-medium">За что доплата: </span>
          <span className="text-muted-foreground">{advantage}</span>
        </p>
      )}
      {byIndex.length > 0 && (
        <dl className="mt-5 grid gap-x-10 gap-y-5 md:grid-cols-2">
          {byIndex.map(({ label, texts }) => (
            <div key={label}>
              <dt className="font-medium">{label}</dt>
              {texts.map((text) => (
                <dd key={text} className="mt-1 text-sm leading-relaxed text-muted-foreground">
                  {text}
                </dd>
              ))}
            </div>
          ))}
        </dl>
      )}
      {features.length > 0 && (
        <>
          <h3 className="mt-7 font-serif text-xl">Покрытия и свойства</h3>
          <dl className="mt-3 grid gap-x-10 md:grid-cols-2">
            {features.map(({ name, text }) => (
              <div key={name} className="border-b border-border py-3 text-sm leading-relaxed">
                <dt className="font-medium">{name}</dt>
                <dd className="mt-0.5 text-muted-foreground">{text}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}

/** Гарантийная программа производителя — только у линз контроля миопии. */
export function LensLineGuarantee({ line }: { line: Pick<LensLineCard, "title"> }) {
  const guarantee = lensLineGuarantee(line);
  if (!guarantee) return null;
  return (
    <section id="garantiya" className="mt-14 scroll-mt-24" aria-labelledby="lens-line-guarantee">
      <h2 id="lens-line-guarantee" className="font-serif text-2xl lg:text-3xl">
        {guarantee.title}
      </h2>
      <p className="mt-4 max-w-3xl text-base leading-relaxed">{guarantee.lead}</p>
      <div className="mt-6 grid gap-x-10 gap-y-6 md:grid-cols-2">
        {guarantee.groups.map(({ title, items }) => (
          <div key={title}>
            <h3 className="font-medium">{title}</h3>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground">
              {items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      {guarantee.note && (
        <p className="mt-6 max-w-3xl text-sm leading-relaxed text-muted-foreground">{guarantee.note}</p>
      )}
    </section>
  );
}
