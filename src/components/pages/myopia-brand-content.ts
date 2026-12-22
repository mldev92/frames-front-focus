/**
 * Оформление страниц брендов (просьба дизайнера: как у Stellest). Лежит отдельно от
 * lib/myopia-lenses: тот модуль участвует в загрузчиках каталога, а это — только вид страницы.
 */
interface BrandContent {
  hero: { src: string; width: number; height: number; alt: string; position?: string };
  facts: readonly [value: string, label: string][];
  /** Подписи к схеме линзы: светлая зона и красная зона. */
  legend: readonly [clear: string, accent: string];
  /** Фото карточек по порядку; у контактных линз — фото упаковок из каталога. */
  cardPhotos?: readonly string[];
  /** Для кого модель — из описаний линеек в базе подборщика. */
  audience?: Readonly<Record<string, string>>;
}

const photo = {
  reading: "/stellest/prev-boy-reading.webp",
  classroom: "/stellest/boy-classroom-glasses.webp",
  desk: "/stellest/hero-child-stellest.webp",
  portrait: "/stellest/stellest-crizal-prevencia.webp",
  blackboard: "/stellest/stellest-crizal-rock.webp",
  sun: "/stellest/stellest-crizal-sun-xprotect.webp",
  evening: "/stellest/stellest-2-girl.webp",
  park: "/myopia/hero-myopia.jpg",
};

const clearCentre = "Центр — чёткое зрение вдаль";

export const myopiaBrandContent: Readonly<Record<string, BrandContent>> = {
  "myopilux-plus": {
    hero: { src: photo.reading, width: 1600, height: 914, alt: "Мальчик в очках читает книгу" },
    facts: [
      ["2 зоны", "для взгляда вдаль и для чтения"],
      ["1.5–1.67", "индексы линз — под разные рецепты"],
    ],
    legend: ["Верхняя часть — зрение вдаль", "Нижняя зона — чтение и занятия вблизи"],
    cardPhotos: [photo.classroom, photo.portrait, photo.blackboard, photo.desk],
  },
  myocare: {
    hero: {
      src: photo.park,
      width: 1536,
      height: 1024,
      alt: "Девочка в очках на прогулке",
      position: "82% 30%",
    },
    facts: [
      ["C.A.R.E.", "технология ZEISS с кольцевыми элементами"],
      ["2 модели", "для детей младше 10 лет и от 10 лет"],
    ],
    legend: [clearCentre, "Кольцевые элементы — контроль миопии"],
    cardPhotos: [
      photo.portrait,
      photo.blackboard,
      photo.reading,
      photo.classroom,
      photo.evening,
      photo.desk,
    ],
    audience: {
      "ZEISS MyoCare": "Для детей младше 10 лет",
      "ZEISS MyoCare S": "Для детей от 10 лет",
    },
  },
  miyosmart: {
    hero: { src: photo.evening, width: 1600, height: 978, alt: "Улыбающаяся девочка в очках" },
    facts: [
      ["D.I.M.S.", "мелкие сегменты вокруг центра линзы"],
      ["3 модели", "MiYOSMART, MiYOSMART iQ и iQTF"],
    ],
    legend: [clearCentre, "Сегменты — миопический дефокус"],
    cardPhotos: [
      photo.blackboard,
      photo.portrait,
      photo.sun,
      photo.classroom,
      photo.park,
      photo.reading,
    ],
  },
  misight: {
    hero: {
      src: "/stellest/misight-contact-lens-boy.webp",
      width: 664,
      height: 564,
      alt: "Мальчик учится надевать контактную линзу",
    },
    facts: [
      ["1 день", "каждый день — новая пара"],
      ["8–17 лет", "для этого возраста линзы рекомендует CooperVision"],
    ],
    legend: ["Зоны чёткого зрения вдаль", "Зоны контроля миопии"],
  },
  "seed-1-day-pure-edof": {
    hero: {
      src: "/stellest/child-eye-exam.webp",
      width: 1600,
      height: 1066,
      alt: "Ребёнок на проверке зрения",
    },
    facts: [
      ["1 день", "не нужно хранить и очищать"],
      ["EDOF", "расширенная глубина фокуса"],
    ],
    legend: ["Поверхность линзы", "Оптика с расширенным диапазоном фокуса"],
  },
  "prima-bio-bi-focal": {
    hero: {
      src: "/stellest/quiz-background.webp",
      width: 1600,
      height: 1066,
      alt: "Девочка на обследовании у офтальмолога",
      position: "20% 40%",
    },
    facts: [
      ["1 месяц", "срок ношения одной пары"],
      ["6 линз", "в упаковке"],
    ],
    legend: [clearCentre, "Оптика вокруг центра — контроль миопии"],
  },
};

/** Фото карточек на общей странице. Девочка из парка уже стоит в её шапке, поэтому у MyoCare другое фото. */
export const myopiaLandingPhotos: Readonly<Record<string, { src: string; position?: string }>> = {
  ...Object.fromEntries(
    Object.entries(myopiaBrandContent).map(([slug, { hero }]) => [
      slug,
      { src: hero.src, position: hero.position },
    ]),
  ),
  stellest: { src: photo.desk },
  myocare: { src: photo.blackboard },
};
