import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronRight,
  Clock,
  Lightbulb,
  Monitor,
  Mountain,
  Truck,
} from "lucide-react";
import { AppointmentModal } from "@/components/AppointmentModal";
import { LensLinePrice } from "@/components/LensLineParts";
import { zones } from "@/components/ProgressiveCatalogContent";
import { Button } from "@/components/ui/button";
import { getArticle } from "@/data/articles";
import { progressiveQuestions } from "@/data/progressive-faq";
import type { Article } from "@/data/types";
import { LENS_LINE_VARIANTS_ID } from "@/hooks/use-anchor-hold";
import { fetchLensLines, type LensLineCard } from "@/lib/api/lens-recommend";
import { lensIndexLabel, lensLinePath } from "@/lib/lens-line-pages";
import { lensLineTerms } from "@/lib/lens-line-terms";
import { lensVariantTitle } from "@/lib/lens-variant-pages";
import { PROGRESSIVE_CATALOG, progressiveArticles } from "@/lib/progressive-lenses";
import { breadcrumbSchema, faqSchema } from "@/lib/seo-schema";
import { REGION_LABELS, useCityStore, type CityCode } from "@/lib/store/city";
import { cn } from "@/lib/utils";
import {
  VARILUX_ARTICLE_SLUG,
  variluxLineKey,
  variluxLines,
  type VariluxLineKey,
} from "@/lib/varilux-landing";

// Оформление повторяет страницу Stellest (дизайнер, 30.12.2026) классами Tailwind: её CSS содержит
// общие имена вроде .container и .section и на другой странице изменил бы соседние блоки.
const titleClass =
  "font-serif text-[clamp(1.75rem,3.6vw,2.75rem)] font-semibold leading-[1.1] tracking-[-0.01em]";
const eyebrowClass = "text-[11px] font-semibold uppercase tracking-[0.22em] text-brand";
const sectionClass = "py-14 md:py-20 lg:py-24";
const panelClass = "rounded-[20px] border border-border bg-card";
const iconClass = "grid size-12 shrink-0 place-items-center rounded-[14px] bg-brand/10 text-brand";
const primaryButton = "min-h-11 rounded-full bg-brand px-6 font-semibold text-white hover:bg-brand/90";
const outlineButton = "min-h-11 rounded-full border-foreground bg-transparent px-6 font-semibold shadow-none hover:bg-foreground hover:text-background";
const linkClass = "inline-flex min-h-11 items-center gap-2 font-semibold text-brand underline-offset-4 hover:underline";

// На планшете карточки стоят по две: последняя из пяти занимает всю строку, фото слева.
const wideLastCard = "group/line md:max-xl:last:odd:col-span-2 md:max-xl:last:odd:flex-row";

const LINES_ID = "varilux-lines";
const COATINGS_ARTICLE = "/blog/linzy-dlya-ochkov/pokrytiya-linz-dlya-ochkov/";

const breadcrumbs = [
  { label: "Главная", href: "/" },
  { label: "Блог", href: "/blog/" },
  { label: "Линзы для очков", href: "/blog/linzy-dlya-ochkov/" },
  { label: "Прогрессивные линзы Varilux" },
];

/** Заголовок, адрес и разметка страницы. Товарной разметки нет: цены описаны на страницах линеек. */
export function variluxHead(article: Pick<Article, "title" | "productionUrl">) {
  const description =
    "Прогрессивные линзы Varilux для дали, экрана и чтения. Сравните линейки Liberty 3.0, Comfort Max, Physio Extensee и X, цены за пару и запишитесь на подбор в ОПТИКА 100%.";
  return {
    meta: [
      { title: `${article.title} · ОПТИКА 100%` },
      { name: "description", content: description },
      { property: "og:title", content: article.title },
      { property: "og:description", content: description },
      { property: "og:image", content: "https://optika100.com/images/varilux/hero.webp" },
      { property: "og:type", content: "article" },
    ],
    links: [{ rel: "canonical", href: article.productionUrl }],
    scripts: [
      breadcrumbSchema(breadcrumbs),
      faqSchema(progressiveQuestions.map(({ title, answer }) => ({ q: title, a: answer }))),
    ],
  };
}

/** Описания линеек — тексты владельца из «Правил подборщика» (lineDescription в lens_lines.php). */
const lineContent: Record<VariluxLineKey, { text: string; photo: string; alt: string; width?: number; height?: number }> = {
  "varilux liberty 3.0": {
    text: "Прогрессивная линза для дали, компьютера и чтения. Обеспечивает плавный переход между зонами и подходит для повседневных очков при возрастных изменениях зрения.",
    photo: "progressive/brand-essilor",
    alt: "Женщина в очках протягивает оправу, логотип Essilor Varilux",
  },
  "varilux comfort max": {
    text: "Премиальная прогрессивная линза для дали, компьютера и чтения. Доступна в вариантах Regular, Short и UltraShort для оправ разной высоты.",
    photo: "progressive/choose",
    alt: "Мужчина примеряет очки, логотип Essilor Varilux",
  },
  "varilux comfort max f-360": {
    text: "Индивидуализированная прогрессивная линза для дали, компьютера и чтения. Рассчитывается с учётом посадки оправы и привычной дистанции для ближнего зрения.",
    photo: "varilux/evening",
    alt: "Мужчина поправляет очки и смотрит вдаль, логотип Essilor Varilux",
  },
  "varilux physio extensee": {
    text: "Премиальная прогрессивная линза для дали, компьютера и чтения. Доступна в версиях Regular и Short для оправ разной высоты.",
    photo: "progressive/level-wide",
    alt: "Мужчина в очках держит телефон на улице",
    width: 960,
    height: 640,
  },
  "varilux x orma": {
    text: "Прогрессивная линза для дали, компьютера и чтения. Технология Xtend расширяет область чёткого зрения на близких и средних расстояниях, помогая легче переключаться между документами, экраном и окружающим пространством.",
    photo: "varilux/notes",
    alt: "Женщина в очках работает с записями за столом",
    width: 960,
    height: 720,
  },
};

const facts = [
  "Пресбиопия — естественное возрастное изменение зрения. Обычно она становится заметна после 40–45 лет.",
  "Она возникает и у тех, у кого зрение всю жизнь было отличным.",
  "Первый признак — сложно рассмотреть близкие предметы: книгу приходится отводить всё дальше.",
  "Очки для чтения помогают только вблизи, бифокальные — вблизи и вдаль.",
  "В прогрессивных линзах Varilux есть зоны для дали, средних расстояний и чтения с плавным переходом между ними.",
  "Подбор начинают с проверки зрения. К новым линзам нужно привыкнуть, срок у каждого свой.",
];

const signs = [
  { icon: Clock, text: "Перестали различать время на часах?" },
  { icon: BookOpen, text: "Чтобы прочесть мелкий текст, приходится отводить руку всё дальше?" },
  { icon: Lightbulb, text: "Для чтения требуется больше света, чем раньше?" },
];

const comparison = [
  {
    title: "Очки для чтения",
    vision: "Чёткое зрение вблизи",
    text: "Чтение и работа на близких расстояниях.",
    zones: ["near"],
  },
  {
    title: "Бифокальные очки",
    vision: "Чёткое зрение вблизи и вдаль",
    text: "Чтение и зрение вдаль. На средних расстояниях предметы остаются размытыми.",
    zones: ["far", "near"],
  },
  {
    title: "Очки Varilux®",
    vision: "Зрение вдаль, вблизи и на средних расстояниях",
    text: "Разные занятия в одних очках: от чтения и работы за компьютером до вождения автомобиля.",
    zones: ["far", "middle", "near"],
  },
] as const;

const zoneIcons = [Mountain, Monitor, BookOpen];

/** Тексты владельца о покрытиях, с которыми выпускаются линзы Varilux каталога. */
const coatings = [
  ["Crizal Easy Pro", "Антибликовый слой делает линзу прозрачнее, легко очищается, антистатическая обработка."],
  ["Crizal Rock", "Антибликовый слой делает линзу прозрачнее, стойкое к царапинам, легко очищается."],
  ["Crizal Prevencia", "Защищает от сине-фиолетового света экранов, антибликовый слой делает линзу прозрачнее, стойкое к царапинам, легко очищается."],
  ["Crizal Sapphire HR", "Делает линзу максимально прозрачной, не заметной на лице, стойкое к царапинам, легко очищается."],
] as const;

/** Условия одинаковы для рецептурных линз, даже если список линеек не загрузился. */
const prescriptionLine = { title: "Varilux", designs: ["progressive"], availability: "order" } as const;

function SectionHead({ eyebrow, title, children, center }: { eyebrow: string; title: string; children?: ReactNode; center?: boolean }) {
  return (
    <div className={cn("mb-8 max-w-3xl md:mb-11", center && "mx-auto text-center")}>
      <p className={eyebrowClass}>{eyebrow}</p>
      <h2 className={`${titleClass} mt-3.5`}>{title}</h2>
      {children && <div className="mt-4 space-y-3 text-[17px] leading-relaxed">{children}</div>}
    </div>
  );
}

function Photo({ name, alt, width = 700, height = 500, className, eager }: {
  name: string;
  alt: string;
  width?: number;
  height?: number;
  className?: string;
  eager?: boolean;
}) {
  return (
    <img
      src={`/images/${name}.webp`}
      alt={alt}
      width={width}
      height={height}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      decoding="async"
      className={cn("size-full object-cover", className)}
    />
  );
}

/** Схема линзы: закрашены зоны чёткого зрения. */
function LensZones({ active }: { active: readonly string[] }) {
  return (
    <span aria-hidden="true" className="flex h-24 w-32 flex-col overflow-hidden rounded-[45%_45%_50%_50%/40%_40%_60%_60%] border-2 border-foreground">
      {["far", "middle", "near"].map((zone) => (
        <span key={zone} className={cn("flex-1", active.includes(zone) ? "bg-brand/25" : "bg-surface")} />
      ))}
    </span>
  );
}

function FactStrip({ discount }: { discount: number }) {
  return (
    <section aria-label="Доставка и скидки" className="flex items-stretch bg-linear-to-r from-brand to-brand-700 text-white">
      <p className="flex flex-1 items-center gap-2.5 bg-black/15 px-4 py-2.5 text-xs font-semibold sm:flex-none sm:px-6 sm:text-[13px]">
        <Truck className="size-[18px] shrink-0" aria-hidden="true" />
        Доставка по всей России
      </p>
      {discount > 0 && (
        <p className="flex flex-1 items-center justify-center px-4 py-2.5 text-center text-xs font-medium sm:text-[13px]">
          <span>
            <b>До {discount}%</b> на прогрессивные линзы Varilux
          </span>
        </p>
      )}
    </section>
  );
}

function LineCard({ line, showPrice, onBook }: { line: LensLineCard; showPrice: boolean; onBook: () => void }) {
  const content = lineContent[variluxLineKey(line) as VariluxLineKey];
  const title = lensVariantTitle(line, { index: null, coating: "", treatment: "" });
  const href = lensLinePath(line);
  // «F-360» не должно разрываться по дефису на узком экране.
  const lastWord = title.lastIndexOf(" ") + 1;
  return (
    <article data-varilux-line={line.id} className={cn(panelClass, wideLastCard, "flex min-w-0 flex-col overflow-hidden transition-shadow duration-300 hover:shadow-lg")}>
      <div className="aspect-[7/5] overflow-hidden bg-cream md:max-xl:group-last/line:group-odd/line:aspect-auto md:max-xl:group-last/line:group-odd/line:w-1/2">
        <Photo name={content.photo} alt={content.alt} width={content.width} height={content.height} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3 p-5 sm:p-6">
        <p className="font-mono text-xs tracking-[0.1em] text-brand">
          Essilor · индекс {lensIndexLabel(line.indexes)}
        </p>
        <h3 className="font-serif text-[1.375rem] font-medium leading-snug">
          <a href={href} className="hover:text-brand">
            {title.slice(0, lastWord)}
            <span className="whitespace-nowrap">{title.slice(lastWord)}</span>
          </a>
        </h3>
        <p className="text-[14.5px] leading-relaxed">{content.text}</p>
        <div className="mt-auto border-t border-border pt-4">
          {showPrice ? <LensLinePrice card={line} /> : <p className="text-sm">Цена временно недоступна</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild className={`${primaryButton} px-5`}>
              <a href={`${href}#${LENS_LINE_VARIANTS_ID}`} aria-label={`Варианты линейки ${title}`}>
                Варианты линейки
              </a>
            </Button>
            <Button asChild variant="outline" className={`${outlineButton} px-5`}>
              <a href={href} aria-label={`Подробнее о ${title}`}>Подробнее</a>
            </Button>
            <Button variant="outline" className={`${outlineButton} px-5`} onClick={onBook}>
              Записаться на подбор
            </Button>
          </div>
        </div>
      </div>
    </article>
  );
}

function CatalogFallback({ children }: { children: string }) {
  return (
    <p role="status" className={`${panelClass} mb-6 p-6 text-center leading-relaxed`}>
      {children}{" "}
      <a href={PROGRESSIVE_CATALOG} className="font-semibold text-brand underline underline-offset-4">
        Открыть каталог прогрессивных линз
      </a>
    </p>
  );
}

export function VariluxLandingPage({ initialLines, initialCity }: { initialLines: LensLineCard[]; initialCity: CityCode }) {
  const [booking, setBooking] = useState(false);
  const { city, region, hydrated } = useCityStore();
  // Ключ запроса — город: при переключении карточки ждут свои цены, чужие не показываются.
  const { data: lines, isError } = useQuery({
    queryKey: ["varilux-landing-lines", city],
    queryFn: async ({ signal }) => {
      const found = variluxLines(await fetchLensLines(signal, city));
      if (!found.length) throw new Error("Varilux lines are missing");
      return found;
    },
    enabled: hydrated,
    initialData: city === initialCity && initialLines.length ? initialLines : undefined,
    // Готовая страница хранит цены последнего выпуска, поэтому браузер сразу перечитывает их.
    initialDataUpdatedAt: 0,
    retry: 1,
  });
  // Если магазин не ответил, прежнюю цену не показываем.
  const priced = isError ? [] : (lines ?? []);
  const discount = Math.max(0, ...priced.map((line) => line.fromDiscountPercent ?? 0));
  const terms = new Map(lensLineTerms(priced[0] ?? prescriptionLine, city).map(({ label, text }) => [label, text]));
  const steps = [
    ["Проверка зрения", "Специалист проверит зрение, определит рецепт и спросит, сколько времени вы читаете, работаете за экраном или проводите за рулём."],
    ["Линейка и оправа", "Выберете линейку Varilux, покрытие и оправу. Можно использовать свою, если она подходит по высоте, состоянию и посадке."],
    ["Замеры", "Специалист измеряет межзрачковое расстояние и высоту установки линзы в выбранной оправе."],
    ["Изготовление", terms.get("Срок")],
    ["Получение и адаптация", `${terms.get("Получение")} Срок адаптации индивидуален.`],
  ];
  const related = progressiveArticles.flatMap(({ slug }) => (slug === VARILUX_ARTICLE_SLUG ? [] : (getArticle(slug) ?? [])));
  const book = () => setBooking(true);

  return (
    <article className="bg-background">
      <FactStrip discount={Math.round(discount)} />

      <header className="bg-cream">
        <div className="storefront-container grid items-center lg:grid-cols-[0.9fr_1.1fr] lg:gap-10">
          <div className="min-w-0 py-8 lg:py-16">
            <nav aria-label="Хлебные крошки">
              <ol className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
                {breadcrumbs.map(({ label, href }) => (
                  <li key={label} className="flex items-center gap-1.5">
                    {href ? <a href={href} className="hover:text-brand">{label}</a> : <span aria-current="page">{label}</span>}
                    {href && <ChevronRight className="size-3" aria-hidden="true" />}
                  </li>
                ))}
              </ol>
            </nav>
            <p className={`${eyebrowClass} mt-8`}>Подбор и изготовление очков</p>
            <h1 className="mt-3.5 font-serif text-[clamp(2.25rem,4.5vw,4.125rem)] font-semibold leading-[1.02] tracking-[-0.02em]">
              Прогрессивные линзы <em className="font-normal text-brand">Varilux</em>
            </h1>
            <p className="mt-5 max-w-lg text-lg leading-relaxed">
              Одна из распространённых проблем после 45 лет — возрастные изменения зрения. Очки с линзами
              Varilux помогают видеть вдаль, вблизи и на средних расстояниях.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button className={primaryButton} onClick={book}>Записаться на подбор</Button>
              <Button asChild variant="outline" className={outlineButton}>
                <a href={`#${LINES_ID}`}>
                  Смотреть линзы и цены <ArrowDown aria-hidden="true" />
                </a>
              </Button>
            </div>
          </div>
          <div className="mb-8 aspect-[4/3] overflow-hidden rounded-[20px] lg:my-8 lg:aspect-auto lg:h-[calc(100%-4rem)] lg:min-h-[30rem]">
            <Photo eager name="varilux/hero" alt="Женщина в очках читает надпись на упаковке чая" width={1280} height={960} className="object-[60%_30%]" />
          </div>
        </div>
      </header>

      <section aria-labelledby="varilux-about" className={`storefront-container ${sectionClass}`}>
        <div className="grid items-center gap-9 rounded-3xl bg-ink p-7 text-white sm:p-10 lg:grid-cols-[1.15fr_1fr] lg:gap-14 lg:p-16">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-300">Прогрессивные линзы Essilor</p>
            <h2 id="varilux-about" className={`${titleClass} mt-3.5`}>Что такое Varilux</h2>
            <div className="mt-5 max-w-xl space-y-4 leading-relaxed">
              <p>
                Varilux — мультифокальные (прогрессивные) линзы для очков. В одной линзе есть зоны для дали,
                средних расстояний и чтения, а переход между ними плавный.
              </p>
              <p>
                Первые тревожные звоночки — сложности разглядеть время на часах или прочитать СМС. Человек
                подбирает очки для близи. Но со временем появляется потребность в паре очков для дали и ещё
                одной — для средних расстояний. Линзы Varilux объединяют эти задачи в одних очках «3 в 1».
              </p>
            </div>
          </div>
          <div className="aspect-[3/2] overflow-hidden rounded-[14px]">
            <Photo name="progressive/zone-middle" alt="Мужчина и женщина в очках работают за столом с планшетом" width={960} height={640} />
          </div>
        </div>
      </section>

      <section id={LINES_ID} aria-labelledby="varilux-lines-title" className={`scroll-mt-20 bg-cream ${sectionClass}`}>
        <div className="storefront-container">
          <div className="mb-8 max-w-3xl md:mb-11">
            <h2 id="varilux-lines-title" className={titleClass}>Линзы Varilux и цены</h2>
            <p className="mt-4 text-[17px] leading-relaxed">
              {REGION_LABELS[region]} · цены за пару. Параметры рецепта подтвердит специалист.
            </p>
          </div>
          {isError && <CatalogFallback>Не удалось загрузить действующие цены.</CatalogFallback>}
          {!lines && !isError && (
            hydrated || initialLines.length
              ? <p role="status" className="min-h-[60vh] text-center">Загружаем линзы и цены…</p>
              : <CatalogFallback>Действующие цены смотрите в каталоге.</CatalogFallback>
          )}
          {lines && (
            <div className="grid gap-5 md:grid-cols-2 lg:gap-6 xl:grid-cols-6 xl:[&>*]:col-span-2 xl:[&>*:nth-child(-n+2)]:col-span-3">
              {lines.map((line) => (
                <LineCard key={line.id} line={line} showPrice={!isError} onBook={book} />
              ))}
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="varilux-facts" className={sectionClass}>
        <div className="storefront-container grid gap-8 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div>
            <p className={eyebrowClass}>Коротко о главном</p>
            <h2 id="varilux-facts" className={`${titleClass} mt-3.5`}>Пресбиопия и прогрессивные линзы</h2>
            <p className="mt-4 max-w-md leading-relaxed">
              Если нет времени читать всё, вот что важно знать о возрастных изменениях зрения и их коррекции.
            </p>
          </div>
          <ol className="divide-y divide-border">
            {facts.map((text, index) => (
              <li key={text} className="flex gap-4 py-5 first:pt-0 last:pb-0">
                <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand/10 font-serif text-[17px] font-semibold text-brand">
                  {index + 1}
                </span>
                <p className="self-center leading-relaxed">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className={`bg-cream ${sectionClass}`}>
        <div className="storefront-container">
          <SectionHead center eyebrow="Признаки пресбиопии" title="Замечаете это у себя?" />
          <ul className="grid gap-4 md:grid-cols-3 lg:gap-5">
            {signs.map(({ icon: Icon, text }) => (
              <li key={text} className={`${panelClass} flex items-center gap-4 p-5 md:flex-col md:items-start md:p-7`}>
                <span className={iconClass}><Icon className="size-6" strokeWidth={1.6} aria-hidden="true" /></span>
                <p className="font-serif text-xl leading-snug">{text}</p>
              </li>
            ))}
          </ul>
          <div className="mt-8 text-center">
            <p className="mx-auto max-w-xl leading-relaxed">
              Возможно, вам подойдут очки с линзами Varilux. Специалист проверит зрение и подскажет вариант коррекции.
            </p>
            <Button className={`${primaryButton} mt-5`} onClick={book}>Записаться на подбор</Button>
          </div>
        </div>
      </section>

      <section className={`storefront-container ${sectionClass}`}>
        <SectionHead eyebrow="Возрастные изменения зрения" title="Что такое пресбиопия" />
        <div className="grid gap-5 md:grid-cols-2">
          <div className={`${panelClass} space-y-4 p-6 sm:p-8`}>
            <h3 className="font-serif text-[1.375rem] font-medium">Почему это происходит</h3>
            <p className="leading-relaxed">
              Перестали различать мелкий шрифт или время на часах? Скорее всего, причина в пресбиопии —
              естественном изменении зрения, с которым сталкивается каждый после 40–45 лет.
            </p>
          </div>
          <div className={`${panelClass} space-y-4 p-6 sm:p-8`}>
            <h3 className="font-serif text-[1.375rem] font-medium">Первые признаки</h3>
            <p className="leading-relaxed">
              Первые признаки пресбиопии — сложности с рассмотрением близких предметов: например, при чтении
              книги приходится отводить её всё дальше. В обычных очках не получится хорошо видеть на всех
              дистанциях, приходится их снимать и надевать или смотреть поверх. Очки с мультифокальными
              линзами Varilux рассчитаны на зрение вблизи, вдали и на средних расстояниях.
            </p>
          </div>
        </div>
      </section>

      <section className={`bg-cream ${sectionClass}`}>
        <div className="storefront-container">
          <SectionHead eyebrow="Сравнение очков" title="Очки для чтения, бифокальные или Varilux">
            <p>Для коррекции возрастных изменений зрения существует несколько решений. Они отличаются тем, на каких расстояниях помогают видеть.</p>
          </SectionHead>
          <div className="grid gap-4 md:grid-cols-3 lg:gap-5">
            {comparison.map(({ title, vision, text, zones: active }, index) => (
              <div key={title} className={cn(panelClass, "flex flex-col gap-3 p-6", index === 2 && "border-brand/50")}>
                <LensZones active={active} />
                <h3 className="mt-2 font-serif text-[1.375rem] font-medium">{title}</h3>
                <p className="font-semibold text-brand">{vision}</p>
                <p className="text-[15px] leading-relaxed">{text}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 grid gap-6 md:grid-cols-2 md:gap-10">
            <div>
              <h3 className="font-serif text-xl">Мультифокальные или бифокальные линзы</h3>
              <p className="mt-2 leading-relaxed">
                Бифокальные линзы обеспечивают чёткость лишь вдали и вблизи. На средних дистанциях объекты
                по-прежнему будут размытыми. К тому же между зонами для дали и близи происходит резкая смена
                фокуса. В мультифокальных линзах Varilux переходы между зонами плавные.
              </p>
            </div>
            <div>
              <h3 className="font-serif text-xl">Преимущества Varilux</h3>
              <p className="mt-2 leading-relaxed">
                Одни очки для чтения, экрана и дали: не нужно носить с собой несколько пар. По краям поля зрения
                возможны искажения, поэтому нужно привыкнуть направлять взгляд через подходящую зону.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="varilux-zones" className={`storefront-container ${sectionClass}`}>
        <div className="grid gap-9 rounded-3xl bg-ink p-7 text-white sm:p-10 lg:grid-cols-[0.95fr_1.05fr] lg:items-center lg:gap-14 lg:p-16">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand-300">Три зоны в одной линзе</p>
            <h2 id="varilux-zones" className={`${titleClass} mt-3.5`}>Как устроена линза Varilux</h2>
            <p className="mt-4 max-w-lg leading-relaxed">
              В прогрессивной линзе оптическая сила меняется плавно сверху вниз. Это даёт возможность
              пользоваться одними очками для разных расстояний.
            </p>
          </div>
          <ul className="divide-y divide-white/15">
            {zones.map(({ title, text }, index) => {
              const Icon = zoneIcons[index];
              return (
                <li key={title} className="flex gap-4 py-5 first:pt-0 last:pb-0">
                  <span className="grid size-11 shrink-0 place-items-center rounded-[10px] bg-white/10 text-brand-300">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="font-sans font-semibold">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed">{text}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      <section className={`bg-cream ${sectionClass}`}>
        <div className="storefront-container">
          <div className="mb-9 grid items-center gap-7 lg:grid-cols-2 lg:gap-12">
            <div>
              <p className={eyebrowClass}>Как получить линзы</p>
              <h2 className={`${titleClass} mt-3.5`}>Как проходит подбор линз Varilux</h2>
              <p className="mt-4 max-w-lg text-[17px] leading-relaxed">
                Для прогрессивных линз важны точный рецепт, положение линз и подходящая оправа.
              </p>
            </div>
            <div className="aspect-[7/5] overflow-hidden rounded-[20px] lg:max-h-96 lg:w-full">
              <Photo name="varilux/workshop" alt="Мастер в очках собирает оправу, логотип Essilor Varilux" className="object-bottom" />
            </div>
          </div>
          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {steps.map(([title, text], index) => (
              <li key={title} className={`${panelClass} p-6 shadow-sm lg:p-5`}>
                <span className="font-serif text-4xl font-bold italic text-brand" aria-hidden="true">{index + 1}</span>
                <h3 className="mt-3 font-sans text-[15px] font-bold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed">{text}</p>
              </li>
            ))}
          </ol>
          <p className="mt-5 rounded-[14px] border border-border bg-card px-6 py-5 text-sm leading-relaxed">
            <strong>Гарантия.</strong> {terms.get("Гарантия")}
          </p>
        </div>
      </section>

      <section className={`storefront-container ${sectionClass}`}>
        <SectionHead center eyebrow="Частые вопросы" title="Вопросы о прогрессивных линзах" />
        <div className="mx-auto max-w-[840px] divide-y divide-border border-b border-border">
          {progressiveQuestions.map(({ title, answer }) => (
            <details key={title} className="group">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-4 py-5 font-serif text-[17px] font-medium leading-snug [&::-webkit-details-marker]:hidden">
                {title}
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-surface group-open:rotate-180 group-open:text-brand">
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                </span>
              </summary>
              <p className="pb-5 pr-8 text-[15px] leading-relaxed">{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <section className={`bg-cream ${sectionClass}`}>
        <div className="storefront-container">
          <SectionHead eyebrow="Защита линз" title="Покрытия Crizal для линз Varilux">
            <p>Линзы Varilux в нашем каталоге идут с многослойным покрытием Crizal. Варианты отличаются свойствами и ценой.</p>
          </SectionHead>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {coatings.map(([title, text]) => (
              <div key={title} className={`${panelClass} p-6`}>
                <h3 className="font-serif text-xl font-medium">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed">{text}</p>
              </div>
            ))}
          </div>
          <a href={COATINGS_ARTICLE} className={`${linkClass} mt-5`}>
            Подробнее о покрытиях линз <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
          </a>
        </div>
      </section>

      <section aria-labelledby="varilux-booking" className={`storefront-container ${sectionClass}`}>
        <div className="grid overflow-hidden rounded-3xl bg-cream lg:grid-cols-[1.1fr_0.9fr]">
          <div className="p-7 sm:p-10 lg:p-16">
            <p className={eyebrowClass}>Запись в салон</p>
            <h2 id="varilux-booking" className={`${titleClass} mt-3.5`}>Подберите линзы Varilux со специалистом</h2>
            <p className="mt-4 max-w-md leading-relaxed">
              Проверим зрение, поможем сравнить линейки и выбрать оправу для прогрессивных линз.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button className={primaryButton} onClick={book}>Записаться на подбор</Button>
              <Button asChild variant="outline" className={outlineButton}>
                <a href="/contacts/">Найти салон</a>
              </Button>
            </div>
          </div>
          <div className="aspect-[7/5] lg:aspect-auto lg:min-h-96">
            <Photo name="varilux/frame" alt="Мужчина выбирает оправу в салоне оптики, логотип Essilor Varilux" className="object-right-bottom" />
          </div>
        </div>
      </section>

      <section aria-labelledby="varilux-related" className={`bg-surface ${sectionClass}`}>
        <div className="storefront-container">
          <div className="mb-8 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2">
            <h2 id="varilux-related" className={titleClass}>Читайте также</h2>
            <a href={PROGRESSIVE_CATALOG} className={linkClass}>
              Каталог прогрессивных линз <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </a>
          </div>
          <div className="grid gap-6 md:grid-cols-3">
            {related.map((article) => (
              <Link
                key={article.slug}
                to="/blog/$category/$slug"
                params={{ category: article.categorySlug, slug: article.slug }}
                className="group block"
              >
                <span className="block aspect-[4/3] overflow-hidden rounded-[20px] bg-background">
                  <img src={article.cover} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
                </span>
                <h3 className="mt-3 font-serif text-xl leading-snug group-hover:text-brand">{article.title}</h3>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <AppointmentModal open={booking} onOpenChange={setBooking} />
    </article>
  );
}
