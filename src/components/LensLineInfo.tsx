import type { LensLineCard } from "@/lib/api/lens-recommend";
import type { LensLineDescription } from "@/lib/lens-line-description";
import type { CityCode } from "@/lib/store/city";

const linkClass =
  "inline-flex min-h-11 items-center font-medium text-brand underline underline-offset-4";

/**
 * Условия заказа — над кнопками, чтобы их прочли до записи и звонка.
 * Формулировки и сроки — с опубликованных страниц «Подбор очков», «Оплата и
 * получение» и «Гарантия»; новых обещаний здесь не добавляем.
 */
export function LensLineConditions({
  availability,
  city,
}: {
  availability: LensLineCard["availability"];
  city: CityCode;
}) {
  const rows: [string, string][] = [
    [
      "Рецепт",
      "Параметры подбираются по рецепту. Совместимость линз с вашим рецептом подтвердит специалист.",
    ],
    [
      "Срок",
      `${availability === "warehouse" ? "Линзы в наличии на складе." : "Линзы изготавливаются под заказ."} Очки: стандартные заказы — 1–5 дней, индивидуальные линзы — до 21 дня.`,
    ],
    ["Цена", "Указана за пару линз. Итоговую стоимость очков уточняют после выбора линз и оправы."],
    [
      "Получение",
      `${city === "nvk" ? "Самовывоз из салонов Новокузнецка" : "Самовывоз из салона на Кирочной 17"} или СДЭК по России. Доставка — после полной оплаты заказа.`,
    ],
    ["Гарантия", "Условия зависят от вида товара и изготовленных по рецепту линз."],
  ];
  return (
    <section className="mt-6 rounded-2xl bg-surface p-5" aria-labelledby="lens-line-conditions">
      <h2 id="lens-line-conditions" className="font-serif text-xl">
        Условия заказа
      </h2>
      <dl className="mt-3 space-y-2.5 text-sm leading-relaxed">
        {rows.map(([label, text]) => (
          <div key={label} className="grid gap-x-4 sm:grid-cols-[88px_1fr]">
            <dt className="font-medium">{label}</dt>
            <dd className="text-muted-foreground">{text}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-2 flex flex-wrap gap-x-5 text-sm">
        <a href="/payment/" className={linkClass}>
          Оплата и получение
        </a>
        <a href="/warranty/" className={linkClass}>
          Гарантия и возврат
        </a>
      </div>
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
