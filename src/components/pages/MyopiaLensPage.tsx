import { useStorefrontContact } from "@/lib/storefront-content";
import { useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  MapPin,
  Ruler,
  Stethoscope,
} from "lucide-react";
import { AppointmentModal } from "@/components/AppointmentModal";
import { MyopiaLensDiagram } from "@/components/MyopiaLensDiagram";
import { myopiaLandingPhotos } from "@/components/pages/myopia-brand-content";
import { PromoBadge } from "@/components/PromoBadge";
import { Button } from "@/components/ui/button";
import { PRIMARY_SALON } from "@/data/contact";
import { doctorServicePrice, spbBiometryPrice } from "@/data/doctor-prices";
import { useMyopiaPrices } from "@/hooks/useMyopiaPrices";
import {
  contactMyopiaModels,
  contactNotice,
  MYOPIA_CONTACT_CATALOG,
  MYOPIA_HERO_IMAGE,
  MYOPIA_PATH,
  MYOPIA_SPECTACLE_CATALOG,
  MYOPIA_TITLE,
  myopiaCatalogPath,
  myopiaDetailsPath,
  spectacleMyopiaModels,
  spectacleNotice,
  type MyopiaModel,
} from "@/lib/myopia-lenses";
import { formatPrice } from "@/lib/store/cart";

export const childExamPath = "/detskaya-diagnostika-spb/";
export const biometryPath = "/biometriya-glaza/";
export const contentWidth = "storefront-container";
/** Вид заголовков и карточек общий у этой страницы и страниц брендов: как на странице Stellest. */
export const titleClass =
  "font-serif text-[clamp(1.75rem,3.6vw,2.75rem)] font-semibold leading-[1.1]";
export const cardClass =
  "flex min-w-0 flex-col overflow-hidden rounded-[20px] border border-border bg-card shadow-sm transition-shadow duration-300 hover:shadow-lg";
const sectionPadding = "py-12 md:py-20";
const brandButton = "min-h-11 rounded-full bg-brand text-brand-foreground hover:bg-brand/90";
const arrowLink =
  "inline-flex min-h-11 items-center gap-2 font-semibold text-brand underline-offset-4 hover:underline";
const sections = [
  ["Линзы для очков", "myopia-spectacles"],
  ["Контактные линзы", "myopia-contacts"],
  ["Диагностика", "myopia-services"],
  ["Как подбирают", "myopia-fitting"],
  ["Вопросы родителей", "myopia-faq"],
] as const;

const fittingSteps = [
  ["Обследование", "Врач проверяет зрение ребёнка и знакомится с его предыдущими рецептами."],
  [
    "Оценка динамики",
    "При необходимости измеряют осевую длину глаза и сопоставляют результаты с предыдущими обследованиями.",
  ],
  ["Выбор линз", "Врач учитывает рецепт, показания к конкретной модели и привычки ребёнка."],
  ["Наблюдение", "После подбора врач объясняет режим ношения и назначает контрольные визиты."],
] as const;

const parentQuestions = [
  [
    "Чем эти линзы отличаются от обычных очков?",
    "Обычные однофокальные линзы помогают чётко видеть вдаль. Специальные дизайны для контроля миопии также предназначены для замедления её прогрессирования. Эффект зависит от ребёнка и выбранной модели.",
  ],
  [
    "С какого возраста можно подбирать линзы?",
    "Возрастные показания зависят от модели. Врач также учитывает рецепт, состояние глаз и динамику миопии. Для контактных линз важны умение соблюдать гигиену и помощь родителей.",
  ],
  [
    "Как выбрать между очками и контактными линзами?",
    "Врач учитывает рецепт, состояние глаз и то, готов ли ребёнок пользоваться контактными линзами. При примерке контактных линз специалист проверяет их посадку и учит ребёнка надевать и снимать линзы, а родителей — помогать ему соблюдать гигиену.",
  ],
  [
    "Чем Myopilux Plus отличается от Stellest?",
    "В Myopilux Plus предусмотрена дополнительная оптическая сила для работы вблизи. Stellest использует асферические микролинзы вокруг центральной зоны коррекции. Показания к этим дизайнам различаются.",
  ],
  [
    "Зачем измерять осевую длину глаза?",
    "Биометрия показывает осевую длину глаза. Сравнивая результаты нескольких измерений и данные о рефракции, врач оценивает, как меняется близорукость.",
  ],
  [
    "Как проходит биометрия Lenstar LS 900?",
    "Ребёнок смотрит на метку прибора, пока тот выполняет оптическое измерение. Прибор не соприкасается с глазом.",
  ],
  [
    "Когда нужно прийти на повторный осмотр?",
    "График зависит от возраста, результатов обследования и выбранной линзы. Спросите на первом приёме, когда нужно проверить посадку линз или повторить измерения.",
  ],
  [
    "Можно ли спать в этих контактных линзах?",
    "Снимайте перечисленные дневные линзы перед сном. Однодневные линзы после снятия выбрасывают. Для многоразовых линз соблюдайте режим ухода и замены из инструкции.",
  ],
  [
    "От чего зависит цена?",
    "Очковые линзы указаны за пару, контактные — за упаковку. Стоимость зависит от модели, параметров и комплектации. Оправу, изготовление очков и обследование рассчитывают отдельно.",
  ],
  [
    "Что взять на первый приём?",
    "Если есть предыдущие рецепты, очки и результаты обследований или биометрии, возьмите их с собой. Эти данные помогут врачу оценить изменения зрения.",
  ],
] as const;

export function Breadcrumbs({ model }: { model?: MyopiaModel }) {
  return (
    <nav aria-label="Хлебные крошки" className="border-b border-border">
      <ol
        className={`${contentWidth} flex flex-wrap items-center gap-x-2 gap-y-1 py-3 text-sm text-muted-foreground`}
      >
        <li>
          <a href="/" className="hover:text-foreground hover:underline">
            Главная
          </a>
        </li>
        <li aria-hidden="true">
          <ChevronRight className="size-3" />
        </li>
        {model ? (
          <>
            <li>
              <a href={MYOPIA_PATH} className="hover:text-foreground hover:underline">
                {MYOPIA_TITLE}
              </a>
            </li>
            <li aria-hidden="true">
              <ChevronRight className="size-3" />
            </li>
            <li aria-current="page" className="text-foreground">
              {model.name}
            </li>
          </>
        ) : (
          <li aria-current="page" className="text-foreground">
            {MYOPIA_TITLE}
          </li>
        )}
      </ol>
    </nav>
  );
}

/** Цены и ссылки страницы ведут в каталог СПб, поэтому и плашка — по правилам СПб. */
function ModelOffer({ model }: { model: MyopiaModel }) {
  if (model.kind !== "contact") return null;
  return <PromoBadge product={{ slug: model.catalogSlug, name: model.name }} city="spb" />;
}

function ModelPrice({ model, price }: { model: MyopiaModel; price?: number }) {
  const packSize = model.kind === "contact" ? `${model.packSize} шт.` : undefined;
  if (price === undefined) {
    return (
      <p className="text-sm">
        {packSize && `Упаковка ${packSize} · `}Цену уточняйте в каталоге
      </p>
    );
  }
  return (
    <p className="font-serif text-2xl font-semibold tabular-nums">
      {model.kind === "spectacle"
        ? `от ${formatPrice(price)} за пару`
        : `${formatPrice(price)} за ${packSize}`}
    </p>
  );
}

function CatalogButton({ model }: { model: MyopiaModel }) {
  return (
    <Button asChild variant="outline" className="min-h-11 min-w-0 whitespace-normal rounded-full px-5">
      <a
        href={myopiaCatalogPath(model)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Перейти в каталог — ${model.brand} ${model.name}`}
      >
        Перейти в каталог
        <ExternalLink aria-hidden="true" />
      </a>
    </Button>
  );
}

function ModelCard({ model, price }: { model: MyopiaModel; price?: number }) {
  const photo = myopiaLandingPhotos[model.slug];
  const detailsPath = myopiaDetailsPath(model);
  return (
    <article className={cardClass}>
      <a href={detailsPath} tabIndex={-1} aria-hidden="true" className="relative block">
        <img
          src={photo.src}
          alt=""
          loading="lazy"
          className="aspect-[16/10] w-full bg-cream object-cover"
          style={{ objectPosition: photo.position ?? "50% 30%" }}
        />
        <span className="absolute -bottom-9 right-5 rounded-full bg-card p-1.5 shadow-sm">
          <MyopiaLensDiagram slug={model.slug} className="size-[4.5rem]" />
        </span>
      </a>
      <div className="flex grow flex-col gap-4 p-5 sm:p-6">
        <div className="space-y-2">
          <p className="pr-24 font-mono text-xs tracking-wide text-brand">{model.brand}</p>
          <h3 className="pr-20 font-serif text-[1.625rem] font-semibold leading-snug">
            <a href={detailsPath} className="hover:text-brand">
              {model.name}
            </a>
          </h3>
          <p className="text-sm font-semibold">Оптический дизайн — {model.design}</p>
        </div>
        <div className="space-y-2 leading-relaxed">
          <p>{model.description}</p>
          {model.kind === "contact" && <p className="text-sm">{model.note}</p>}
        </div>
        <ModelOffer model={model} />
        <div className="mt-auto space-y-4 border-t border-border pt-4">
          <ModelPrice model={model} price={price} />
          <div className="flex flex-wrap gap-2">
            <Button asChild className={`${brandButton} px-5`}>
              <a href={detailsPath} aria-label={`Подробнее — ${model.brand} ${model.name}`}>
                Подробнее
              </a>
            </Button>
            <CatalogButton model={model} />
          </div>
        </div>
      </div>
    </article>
  );
}

export function FittingSteps() {
  return (
    <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {fittingSteps.map(([title, description], index) => (
        <li key={title} className="rounded-[20px] border border-border bg-card p-5 sm:p-6">
          <span className="grid size-10 place-items-center rounded-full bg-brand font-semibold text-brand-foreground">
            {index + 1}
          </span>
          <h3 className="mt-4 font-serif text-xl">{title}</h3>
          <p className="mt-2 text-sm leading-relaxed">{description}</p>
        </li>
      ))}
    </ol>
  );
}

export function PediatricBooking({ service = "glasses" }: { service?: "glasses" | "contacts" }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size="lg"
        className="min-h-11 max-w-full whitespace-normal px-5"
        onClick={() => setOpen(true)}
      >
        Записаться на приём детского врача
      </Button>
      <AppointmentModal
        open={open}
        onOpenChange={setOpen}
        initialSelection={{ salonId: PRIMARY_SALON.id, ageType: "child", service }}
      />
    </>
  );
}

export function ClinicContact() {
  const contact = useStorefrontContact("spb");
  return (
    <address className="space-y-2 text-sm not-italic leading-relaxed">
      <p className="flex items-start gap-2">
        <MapPin className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
        {PRIMARY_SALON.routeQuery}, м. {PRIMARY_SALON.metro}
      </p>
      <p>{PRIMARY_SALON.hours}</p>
      <a
        className="font-semibold underline underline-offset-4 hover:text-brand"
        href={contact.phone.href}
      >
        {contact.phone.label}
      </a>
    </address>
  );
}

function MyopiaHero() {
  return (
    <header className="border-b border-border bg-cream">
      <div className={`${contentWidth} grid lg:grid-cols-[0.9fr_1.1fr] lg:gap-10`}>
        <div className="self-center py-9 md:py-14 lg:py-20">
          <h1 className="font-serif text-[clamp(2.25rem,5vw,4rem)] font-semibold leading-[1.04]">
            {MYOPIA_TITLE}
          </h1>
          <p className="mt-5 max-w-lg text-lg leading-relaxed">
            Сравните очковые и контактные линзы для детей. Детский врач поможет выбрать подходящую
            модель после обследования и составит план наблюдения.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Button asChild size="lg" className={`${brandButton} px-6`}>
              <a href="#myopia-booking">
                <CalendarDays aria-hidden="true" /> Записаться к врачу
              </a>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="min-h-11 rounded-full bg-background px-6"
            >
              <a href="#myopia-spectacles">
                Сравнить линзы <ArrowDown aria-hidden="true" />
              </a>
            </Button>
          </div>
          <p className="mt-6 flex items-start gap-2 text-sm">
            <MapPin className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
            {PRIMARY_SALON.routeQuery}
          </p>
        </div>
        <div className="relative mb-8 h-72 overflow-hidden rounded-[20px] sm:h-96 lg:my-8 lg:h-auto lg:min-h-[30rem]">
          <img
            src={MYOPIA_HERO_IMAGE}
            width={1536}
            height={1024}
            alt="Ребёнок в очках на прогулке"
            fetchPriority="high"
            className="absolute inset-0 size-full object-cover object-[82%_30%]"
          />
        </div>
      </div>
    </header>
  );
}

function MyopiaServices() {
  const childExamPrice = doctorServicePrice("diagnostika", "spb");
  return (
    <section
      id="myopia-services"
      aria-labelledby="myopia-services-title"
      className="scroll-mt-24 border-y border-border bg-cream"
    >
      <div className={`${contentWidth} ${sectionPadding}`}>
        <h2 id="myopia-services-title" className={titleClass}>
          Диагностика и наблюдение
        </h2>
        <div className="mt-8 grid gap-5 md:grid-cols-2 lg:gap-6">
          <article className={`${cardClass} gap-4 p-6 sm:p-8`}>
            <span className="grid size-12 place-items-center rounded-full bg-brand text-brand-foreground">
              <Stethoscope className="size-6" aria-hidden="true" />
            </span>
            <h3 className="font-serif text-2xl">Приём детского врача</h3>
            <p className="grow leading-relaxed">
              Врач проверяет зрение, оценивает состояние глаз, сравнивает результаты с прежними
              обследованиями и обсуждает с родителями способы коррекции.
            </p>
            {childExamPrice !== undefined && (
              <p className="font-serif text-2xl font-semibold">Первичный приём — {formatPrice(childExamPrice)}</p>
            )}
            <a
              href={childExamPath}
              className={arrowLink}
            >
              Подробнее о детской диагностике{" "}
              <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </a>
          </article>
          <article className={`${cardClass} gap-4 p-6 sm:p-8`}>
            <span className="grid size-12 place-items-center rounded-full bg-brand text-brand-foreground">
              <Ruler className="size-6" aria-hidden="true" />
            </span>
            <h3 className="font-serif text-2xl">Биометрия Lenstar LS 900</h3>
            <p className="grow leading-relaxed">
              Швейцарский оптический биометр бесконтактно измеряет параметры глаза. Сравнение осевой
              длины на повторных визитах помогает врачу наблюдать динамику миопии.
            </p>
            <p className="font-serif text-2xl font-semibold">{formatPrice(spbBiometryPrice)}</p>
            <a
              href={biometryPath}
              className={arrowLink}
            >
              Подробнее о биометрии <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
            </a>
          </article>
        </div>
      </div>
    </section>
  );
}

export function MyopiaLensLanding() {
  const prices = useMyopiaPrices();

  return (
    <div className="bg-background">
      <Breadcrumbs />
      <MyopiaHero />
      <nav aria-label="Разделы страницы" className="border-b border-border">
        <ul className={`${contentWidth} flex flex-wrap gap-x-6 py-2`}>
          {sections.map(([label, id]) => (
            <li key={id}>
              <a
                href={`#${id}`}
                className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline-offset-4 hover:text-brand hover:underline"
              >
                {label} <ChevronRight className="size-3" aria-hidden="true" />
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <section
        aria-labelledby="myopia-overview"
        className={`${contentWidth} grid gap-8 lg:grid-cols-2 lg:gap-14 ${sectionPadding}`}
      >
        <div className="space-y-5 self-center">
          <h2 id="myopia-overview" className={titleClass}>
            Что такое контроль миопии
          </h2>
          <p className="text-lg leading-relaxed">
            При близорукости ребёнку трудно разглядеть предметы вдали. В школьном возрасте миопия
            может прогрессировать. Чтобы оценить динамику, врач сравнивает результаты проверки
            зрения и, при необходимости, измерения осевой длины глаза.
          </p>
          <p className="text-lg leading-relaxed">
            Специальные очковые или контактные линзы могут помочь замедлить развитие близорукости.
            Врач подбирает модель после обследования и объясняет, как ею пользоваться.
          </p>
        </div>
        <div className="rounded-[24px] bg-ink p-6 text-background sm:p-10">
          <h3 className="font-serif text-2xl">Когда стоит проверить зрение</h3>
          <p className="mt-4 leading-relaxed">
            Если вы заметили один из этих признаков, запишите ребёнка к детскому офтальмологу.
          </p>
          <ul className="mt-5 space-y-3 leading-relaxed">
            {[
              "Ребёнок щурится или подходит ближе, чтобы разглядеть предметы вдали.",
              "Ребёнку трудно прочитать написанное на школьной доске.",
              "В привычных очках ребёнок стал хуже видеть вдаль.",
            ].map((item) => (
              <li key={item} className="flex gap-3">
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-brand text-brand-foreground">
                  <Check className="size-3" aria-hidden="true" />
                </span>
                {item}
              </li>
            ))}
          </ul>
          <p className="mt-4 leading-relaxed">
            Плановые осмотры важны даже без жалоб. Если у одного или обоих родителей есть
            близорукость, сообщите об этом врачу и уточните, как часто проверять зрение ребёнка.
          </p>
        </div>
      </section>

      <section
        id="myopia-spectacles"
        aria-labelledby="myopia-spectacles-title"
        className="scroll-mt-24 border-y border-border bg-cream"
      >
        <div className={`${contentWidth} space-y-8 ${sectionPadding}`}>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <h2 id="myopia-spectacles-title" className={titleClass}>
                Линзы для очков
              </h2>
              <p className="text-lg">3 производителя, 4 линейки линз</p>
            </div>
            <Button asChild variant="outline" className="min-h-11 rounded-full bg-background px-5">
              <a href={MYOPIA_SPECTACLE_CATALOG} target="_blank" rel="noopener noreferrer">
                Все цены на очковые линзы <ExternalLink aria-hidden="true" />
              </a>
            </Button>
          </div>
          <div className="grid gap-5 md:grid-cols-2 lg:gap-6">
            {spectacleMyopiaModels.map((model) => (
              <ModelCard key={model.slug} model={model} price={prices[model.slug]} />
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-border bg-background p-5 sm:p-6">
            <p className="max-w-xl leading-relaxed">{spectacleNotice}</p>
            <Button asChild className={`${brandButton} px-5`}>
              <a href="#myopia-booking">Записаться к детскому врачу</a>
            </Button>
          </div>
        </div>
      </section>

      <section
        id="myopia-contacts"
        aria-labelledby="myopia-contacts-title"
        className={`${contentWidth} scroll-mt-24 space-y-8 ${sectionPadding}`}
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="myopia-contacts-title" className={titleClass}>
            Контактные линзы
          </h2>
          <Button asChild variant="outline" className="min-h-11 rounded-full px-5">
            <a href={MYOPIA_CONTACT_CATALOG} target="_blank" rel="noopener noreferrer">
              Все цены на контактные линзы <ExternalLink aria-hidden="true" />
            </a>
          </Button>
        </div>
        <p className="max-w-3xl text-lg leading-relaxed">
          При подборе специалист оценивает состояние глаз, проверяет посадку линз и объясняет
          ребёнку и родителям правила ношения и ухода.
        </p>
        <div className="grid gap-5 md:grid-cols-2 lg:gap-6 xl:grid-cols-3">
          {contactMyopiaModels.map((model) => (
            <ModelCard key={model.slug} model={model} price={prices[model.slug]} />
          ))}
        </div>
        <p className="border-l-2 border-brand pl-5 text-sm leading-relaxed">{contactNotice}</p>
      </section>

      <MyopiaServices />

      <section
        id="myopia-fitting"
        aria-labelledby="myopia-fitting-title"
        className={`${contentWidth} scroll-mt-24 ${sectionPadding}`}
      >
        <h2 id="myopia-fitting-title" className={titleClass}>
          Как подбирают линзы для контроля миопии
        </h2>
        <FittingSteps />
      </section>

      <section
        id="myopia-faq"
        aria-labelledby="myopia-faq-title"
        className="scroll-mt-24 border-t border-border"
      >
        <div className={`${contentWidth} grid gap-6 lg:grid-cols-[1fr_2fr] lg:gap-14 ${sectionPadding}`}>
          <h2 id="myopia-faq-title" className={titleClass}>
            Вопросы родителей
          </h2>
          <div className="divide-y divide-border border-y border-border">
            {parentQuestions.map(([question, answer]) => (
              <details key={question} className="group">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-4 text-lg font-semibold hover:text-brand [&::-webkit-details-marker]:hidden">
                  {question}{" "}
                  <ChevronDown
                    className="size-5 shrink-0 text-brand group-open:rotate-180"
                    aria-hidden="true"
                  />
                </summary>
                <p className="pb-5 pr-6 leading-relaxed">{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section
        id="myopia-booking"
        aria-labelledby="myopia-booking-title"
        className="scroll-mt-24 border-y border-brand/20 bg-brand-50"
      >
        <div className={`${contentWidth} grid gap-8 md:grid-cols-[1.3fr_1fr] ${sectionPadding}`}>
          <div className="space-y-4">
            <h2 id="myopia-booking-title" className={titleClass}>
              Начните с приёма детского врача
            </h2>
            <p className="max-w-lg text-lg leading-relaxed">
              На приёме можно обсудить подходящие линзы, необходимость биометрии и график
              контрольных визитов.
            </p>
            <PediatricBooking />
          </div>
          <div className="space-y-3 border-l-2 border-brand pl-5">
            <h3 className="font-serif text-2xl">Салон на Кирочной</h3>
            <ClinicContact />
          </div>
        </div>
      </section>
    </div>
  );
}
