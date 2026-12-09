import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Circle,
  ClipboardList,
  FileText,
  Focus,
  Glasses,
  HelpCircle,
  Info,
  Layers,
  LayoutGrid,
  Monitor,
  ScanLine,
  ShieldCheck,
  Sun,
  SunMoon,
  X,
} from "lucide-react";
import type { Product } from "@/data/types";
import { formatPrice, useCart } from "@/lib/store/cart";
import type { CityCode } from "@/lib/store/city";
import { PriceSavings } from "@/components/PriceSavings";
import { headerBrandLogos } from "@/data/header-brands";
import { cn } from "@/lib/utils";
import {
  BRANDS,
  COATING_TIERS,
  CONSULTATION,
  DESIGNS,
  LENS_TYPES,
  MYOPIA_COATING_TIER,
  NATIVE_COATING_TIER,
  MYOPIA_CONTROL_DESIGN,
  PHOTOCHROMIC_CATEGORIES,
  PURPOSE_RULES,
  PURPOSES,
  SUN_VARIANTS,
  THICKNESSES,
  type BrandOption,
  type CoatingTierOption,
  type DesignOption,
  type LensTypeOption,
  type PhotochromicCategoryId,
  type PhotochromicCategoryOption,
  type PurposeOption,
  type SunVariantOption,
  type ThicknessId,
  type ThicknessOption,
} from "./data";
import { availableCoatingIds, getRecommendedLensIndex, type LensIndexRecommendation } from "./logic";
import {
  fetchLensOptions,
  fetchLensRecommendation,
  type LensAdvantage,
  type LensListSort,
  type LensOptions,
  type LensRecommendCard,
  type LensRecommendQuery,
  type LensRecommendResponse,
} from "@/lib/api/lens-recommend";
import { LensRequestForm } from "./LensRequestForm";
import { ScrollHorizon } from "./ScrollHorizon";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";

type Eye = { sph: string; cyl: string; axi: string; add: string };
const emptyEye: Eye = { sph: "", cyl: "", axi: "", add: "" };

/**
 * Step order mirrors the customer's reference wizard: Назначение → Рецепт →
 * Линзы → Толщина → Дизайн → Бренд → Результаты (handoff §1, 2026-08-22).
 */
type StepId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
const LAST_STEP: StepId = 8;
const STEPS: { id: StepId; label: string }[] = [
  { id: 1, label: "Назначение" },
  { id: 2, label: "Рецепт" },
  { id: 3, label: "Линзы" },
  { id: 4, label: "Толщина" },
  { id: 5, label: "Дизайн" },
  { id: 6, label: "Покрытие" },
  { id: 7, label: "Бренд" },
  { id: 8, label: "Результаты" },
];

type RxMode = "has" | "none" | null;

const PRELIMINARY_NOTICE =
  "Подбор предварительный. Точную модель, совместимость и стоимость линз подтвердит менеджер перед оформлением заказа.";
const WIZARD_CONTAINER = "storefront-container";
const OPTION_GRID = "grid gap-3 md:grid-cols-2";
const LENS_TYPE_ICONS = { clear: Glasses, photochromic: SunMoon, sun: Sun };
const DESIGN_ICONS = {
  spherical: Circle,
  aspheric: Focus,
  progressive: Layers,
  office: Monitor,
  accommodative: ScanLine,
  bifocal: Layers,
  myopia_control: Focus,
};

/** Russian plural for «вариант». */
function pluralOptions(n: number) {
  const d10 = n % 10;
  const d100 = n % 100;
  if (d10 === 1 && d100 !== 11) return "вариант";
  if (d10 >= 2 && d10 <= 4 && (d100 < 12 || d100 > 14)) return "варианта";
  return "вариантов";
}

/**
 * Плоскоязычное объяснение рекомендации. Ключи — единственные значения,
 * которые может вернуть getRecommendedLensIndex() (см. logic.ts; 1.74
 * исключён владельцем 2026-08-22 по наличию на складе).
 */
const RECOMMENDATION_REASON: Record<string, string> = {
  "1.50":
    "Рецепт небольшой — линзы и так получатся тонкими, переплачивать за высокий индекс не нужно.",
  "1.60": "Рецепт средней силы — эти линзы заметно тоньше базовых и при этом не самые дорогие.",
  "1.67":
    "Рецепт довольно сильный — такие линзы получаются заметно тоньше и легче, очки не будут выглядеть массивными.",
};

/**
 * «Лестница индексов» против «особых материалов». Считается по id, а НЕ по
 * полю `index`: у 1.74 его нет, но это всё равно индексная линза.
 */
const MATERIAL_IDS = new Set(["trivex-153", "poly-159", "mineral"]);

/** Встроенный на главной подбор не должен добавлять странице второй H1. */
const QuestionHeading = createContext<"h1" | "h3">("h1");

export function LensWizard({
  open,
  onClose,
  frame,
  previewImage,
  selectedColor,
  selectedOfferId,
  city,
  inline = false,
}: {
  open: boolean;
  onClose: () => void;
  /**
   * The frame the lenses are picked for. Absent on the standalone
   * «Подбор линз» page (owner ask, 2026-10-01): the wizard runs identically,
   * the request just goes out without frame context.
   */
  frame?: Product | null;
  previewImage?: string;
  selectedColor?: string;
  selectedOfferId?: number;
  city?: CityCode;
  inline?: boolean;
}) {
  const [step, setStep] = useState<StepId>(1);
  const [purpose, setPurpose] = useState<PurposeOption | null>(null);
  const [od, setOd] = useState<Eye>(emptyEye);
  const [os, setOs] = useState<Eye>(emptyEye);
  const [pd, setPd] = useState("");
  const [pdNear, setPdNear] = useState("");
  const [twoPd, setTwoPd] = useState(false);
  const [rxMode, setRxMode] = useState<RxMode>(null);
  const [lensType, setLensType] = useState<LensTypeOption | null>(null);
  const [photochromicCategory, setPhotochromicCategory] = useState<PhotochromicCategoryOption | null>(null);
  const [sunVariant, setSunVariant] = useState<SunVariantOption | null>(null);
  const [thickness, setThickness] = useState<ThicknessOption | null>(null);
  // Whether the customer picked the thickness themselves. While false, the
  // recommendation from the prescription may keep (re)selecting the card.
  const [thicknessTouched, setThicknessTouched] = useState(false);
  const [design, setDesign] = useState<DesignOption | null>(null);
  const [coatingTier, setCoatingTier] = useState<CoatingTierOption | null>(null);
  const [brand, setBrand] = useState<BrandOption | null>(null);
  const [requestSaved, setRequestSaved] = useState(false);

  // What is still answerable at each remaining step, counted by the server
  // against the real catalogue under everything already chosen. Her «Выдача
  // карточек 2» is half made of dead ends she had to walk into to find (ZEISS
  // has no 1.56, 1.74 has no spherical, 1.59 is Essilor-only for adults); this
  // is the general answer to all of them — «не показывать варианты, после
  // которых система не находит линзы» (Ошибки 2.3, п.17).
  //
  // `null` means "not known yet": every tile stays visible, so a slow or
  // failed request can never hide a real choice.
  const [options, setOptions] = useState<LensOptions | null>(null);
  // Какому шагу отвечает `options`: критерии зависят от шага (см. ниже), и
  // принимать РАЗРУШАЮЩЕЕ решение — снять уже сделанный выбор — по ответу,
  // посчитанному для другого шага, нельзя.
  const [optionsStep, setOptionsStep] = useState<StepId | null>(null);
  useEffect(() => {
    if (!purpose) return;
    const controller = new AbortController();
    // Каждый шаг гейтится только тем, что выбрано ДО него. Раньше запрос нёс
    // все текущие выборы, и возврат назад прятал реальные варианты: клиент с
    // предвыбранной по рецепту толщиной 1.56 возвращался на «Линзы» и видел
    // один «Обычный фотохром» — водительских линз в 1.56 нет, но толщину-то
    // он ещё не выбирал («фотохром для дали», 2026-09-28). Смена раннего
    // выбора сбрасывает более поздние (onChange ниже), поэтому фильтровать
    // шаг по ним не только лишне, но и вредно.
    const criteria: LensRecommendQuery = { purpose: purpose.id };
    if (step >= 4) {
      criteria.lensType = lensType?.id;
      criteria.tintCategory = tintCategoryParam(lensType, photochromicCategory);
      criteria.sunVariant = sunVariant?.id;
    }
    if (step >= 5) {
      criteria.index = thicknessToIndex(thickness) ?? undefined;
      criteria.material = thickness?.id === "mineral" ? "mineral" : undefined;
    }
    if (step >= 6) {
      criteria.design = design && design.id !== "myopia_control" ? design.id : undefined;
    }
    if (step >= 7) {
      criteria.coatingTier =
        coatingTier && coatingTier.id !== "myopia-managed" && coatingTier.id !== "native"
          ? coatingTier.id
          : undefined;
    }
    // `brand` — последний шаг с выбором: после него опции никто не читает,
    // поэтому в критерии он не входит вовсе.
    fetchLensOptions(criteria, controller.signal)
      .then((next) => {
        setOptions(next);
        setOptionsStep(step);
      })
      .catch(() => {
        /* keep the previous answer; never hide a tile because a request failed */
      });
    return () => controller.abort();
  }, [
    step,
    purpose,
    lensType,
    photochromicCategory,
    sunVariant,
    thickness,
    design,
    coatingTier,
  ]);
  // Предвыбор толщины (goNext, по рецепту) делается вслепую, а под уже
  // сделанными выборами этого индекса может не быть: рецепт на 1.56 плюс
  // водительский фотохром — и в результатах мёртвый индекс при спрятанной
  // плитке. Снимаем недоступный выбор; по ответу сервера — только когда он
  // посчитан именно для этого шага, чтобы устаревший ответ не стёр живой.
  useEffect(() => {
    if (step !== 4 || !thickness) return;
    const hiddenByPurpose = purpose ? PURPOSE_RULES[purpose.id].hideThicknesses ?? [] : [];
    let available = !hiddenByPurpose.includes(thickness.id);
    if (available && optionsStep === 4 && options) {
      if (thickness.id === "mineral") {
        available = (options.material.mineral ?? 0) > 0;
      } else {
        const index = THICKNESS_INDEX_PARAM[thickness.id];
        available = !index || (options.index[index] ?? 0) > 0;
      }
    }
    if (!available) {
      setThickness(null);
      setThicknessTouched(false);
    }
  }, [step, optionsStep, options, thickness, purpose]);

  const scrollRef = useRef<HTMLDivElement>(null);

  const indexRecommendation = useMemo(
    () => (rxMode === "has" ? getRecommendedLensIndex(od, os) : null),
    [rxMode, od, os],
  );
  const recommendedThickness = useMemo(() => {
    // Её правило (28.09): для контроля миопии предлагать поликарбонат 1.59
    // НЕЗАВИСИМО от диоптрий — MiYOSMART/Stellest/MyoCare выпускаются в нём,
    // а детская линза в первую очередь ударопрочная. Рецепт (и его отсутствие)
    // рекомендацию не меняет.
    if (purpose?.id === "myopia-control") {
      return THICKNESSES.find((option) => option.id === "poly-159") ?? null;
    }
    return indexRecommendation
      ? THICKNESSES.find((option) => option.index === indexRecommendation.index) ?? null
      : null;
  }, [purpose, indexRecommendation]);

  useEffect(() => {
    if (open && !inline) {
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = "";
      };
    }
  }, [open, inline]);

  useEffect(() => {
    // "auto", not "smooth": smooth-scrolling a 1600px reset on every step
    // change is animation nobody asked for.
    if (open && !inline) scrollRef.current?.scrollTo({ top: 0, behavior: "auto" });
  }, [open, inline, step]);

  const wizardRef = useRef<HTMLDivElement>(null);
  const previousStep = useRef(step);
  useEffect(() => {
    if (open && previousStep.current !== step) {
      if (inline) wizardRef.current?.scrollIntoView({ block: "start", behavior: "instant" });
      scrollRef.current?.querySelector<HTMLElement>("[data-wizard-question]")?.focus({ preventScroll: true });
    }
    previousStep.current = step;
  }, [open, inline, step]);

  useEffect(() => {
    if (step !== LAST_STEP) setRequestSaved(false);
  }, [step]);

  if (!open) return null;

  const goNext = () =>
    setStep((s) => {
      const next = s < LAST_STEP ? ((s + 1) as StepId) : s;
      // Entering «Толщина»: preselect the computed index unless the customer
      // already made their own choice (handoff §1 — the recommendation is kept
      // as a preselection the customer may override).
      if (next === 4 && !thicknessTouched && recommendedThickness) {
        setThickness(recommendedThickness);
      }
      return next;
    });
  const goBack = () => setStep((s) => (s > 1 ? ((s - 1) as StepId) : s));

  const resetWizard = () => {
    setStep(1);
    setPurpose(null);
    setOd(emptyEye);
    setOs(emptyEye);
    setPd("");
    setPdNear("");
    setTwoPd(false);
    setRxMode(null);
    setLensType(null);
    setPhotochromicCategory(null);
    setSunVariant(null);
    setThickness(null);
    setThicknessTouched(false);
    setDesign(null);
    setCoatingTier(null);
    setBrand(null);
    setRequestSaved(false);
  };

  const closeWizard = () => {
    resetWizard();
    onClose();
  };

  const handleStepClick = (id: StepId) => {
    // allow navigating only to completed steps or current
    if (id <= step) setStep(id);
  };

  const canProceed = (() => {
    switch (step) {
      case 1:
        return !!purpose;
      case 2: {
        if (purpose && PURPOSE_RULES[purpose.id].onlyWithoutPrescription) return true;
        if (rxMode === "none") return true;
        if (rxMode !== "has") return false;
        const eyeIsComplete = (eye: Eye) => {
          // CYL is not required — a customer with no astigmatism should not
          // have to guess that leaving it blank means the same as typing 0
          // (owner report, 2026-09-01). AXIS is only needed once a nonzero
          // CYL is actually entered.
          const cylinderNeedsAxis = eye.cyl !== "" && Number(eye.cyl) !== 0;
          return eye.sph !== "" && (!cylinderNeedsAxis || eye.axi !== "");
        };
        const pdIsComplete = twoPd ? pd !== "" && pdNear !== "" : pd !== "";
        const addIsComplete = !purpose?.requiresAdd || (od.add !== "" && os.add !== "");
        return eyeIsComplete(od) && eyeIsComplete(os) && pdIsComplete && addIsComplete;
      }
      case 3:
        return (
          !!lensType &&
          (lensType.id !== "photochromic" || !!photochromicCategory) &&
          (lensType.id !== "sun" || !!sunVariant)
        );
      case 4:
        return !!thickness;
      case 5:
        return !!design;
      case 6:
        return !!coatingTier;
      case 7:
        return !!brand;
      case 8:
        return true;
      default:
        return false;
    }
  })();

  // Why «Далее» is dead. Rendered in the footer as its own row so it never
  // competes with the frame name for space, and announced politely so screen
  // readers get it even in browse modes that skip disabled controls.
  const blockedReason: string | null = (() => {
    if (canProceed || step === LAST_STEP) return null;
    switch (step) {
      case 1:
        return "Выберите назначение очков";
      case 2:
        return rxMode === null
          ? "Выберите вариант — с рецептом или без"
          : "Заполните данные для обоих глаз и межзрачковое расстояние";
      case 3:
        if (!lensType) return "Выберите тип линз";
        if (lensType.id === "photochromic") return "Ниже — выберите технологию фотохрома";
        return "Ниже — выберите вариант затемнения";
      case 4:
        return "Выберите толщину линз";
      case 5:
        return "Выберите дизайн линз";
      case 6:
        return "Выберите покрытие";
      case 7:
        return "Выберите бренд";
      default:
        return null;
    }
  })();

  const Content = inline ? "div" : "main";
  const selectionSummary = [
    purpose?.title,
    rxMode === "has" ? "По рецепту" : rxMode === "none" ? "Без рецепта" : undefined,
    lensType?.title,
    thickness?.title,
    design?.title,
    coatingTier?.title,
    brand?.title,
  ][step - 1];

  return (
    <div ref={wizardRef} data-lens-wizard className={cn(
      "flex min-w-0 flex-col bg-cream [&_button:not(:disabled)]:cursor-pointer",
      inline ? "scroll-mt-24 overflow-clip rounded-2xl border border-border sm:scroll-mt-28" : "fixed inset-0 z-[60]",
    )}>
      <header className="z-10 shrink-0 border-b border-border bg-background">
        <div className={WIZARD_CONTAINER}>
          {!inline && (
            <div className="flex items-center justify-between gap-3 border-b border-border/70 py-1.5">
              <div className="font-serif text-lg sm:text-xl">Подбор очковых линз</div>
              <button
                type="button"
                onClick={closeWizard}
                aria-label="Закрыть"
                className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-cream focus-visible:outline-2 focus-visible:outline-brand"
              >
                <X className="size-5" aria-hidden />
              </button>
            </div>
          )}
          <nav className="hidden py-3 md:block" aria-label="Этапы подбора линз">
            <ol className="grid grid-cols-8">
              {STEPS.map((s) => {
                const done = step > s.id;
                const active = step === s.id;
                return (
                  <li key={s.id} className="relative">
                    {s.id < LAST_STEP && (
                      <span aria-hidden className={cn(
                        "absolute left-1/2 top-4 h-px w-full",
                        done ? "bg-brand/45" : "bg-border",
                      )} />
                    )}
                    <button
                      type="button"
                      onClick={() => handleStepClick(s.id)}
                      disabled={s.id > step}
                      aria-current={active ? "step" : undefined}
                      aria-label={"Шаг " + s.id + ". " + s.label}
                      className={cn(
                        "relative flex w-full flex-col items-center gap-1.5 rounded-lg px-1 pb-0.5 text-xs font-medium leading-tight focus-visible:outline-2 focus-visible:outline-brand lg:text-sm",
                        active ? "font-semibold text-brand" : done ? "text-foreground hover:text-brand" : "text-muted-foreground",
                      )}
                    >
                      <span aria-hidden className={cn(
                        "grid size-8 place-items-center rounded-full border text-sm tabular-nums",
                        active ? "border-brand bg-brand text-brand-foreground"
                          : done ? "border-brand/20 bg-cream text-brand" : "border-border bg-cream text-muted-foreground",
                      )}>
                        {done ? <Check className="size-4" strokeWidth={2.5} /> : s.id}
                      </span>
                      <span>{s.label}</span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </nav>
          <div className="py-3 md:hidden">
            <div className="mb-2 flex items-center justify-between gap-2 text-sm">
              <span className="font-semibold">{STEPS[step - 1].label}</span>
              <span className="font-medium tabular-nums text-brand">Шаг {step} из {LAST_STEP}</span>
            </div>
            <div role="progressbar" aria-label="Прогресс подбора линз" aria-valuemin={1} aria-valuemax={LAST_STEP} aria-valuenow={step}
              className="h-1.5 overflow-hidden rounded-full bg-surface">
              <div className="h-full rounded-full bg-brand" style={{ width: (step / LAST_STEP) * 100 + "%" }} />
            </div>
          </div>
        </div>
      </header>

      <div className="relative min-h-0 flex-1">
        <div ref={scrollRef} className={cn(!inline && "h-full overflow-y-auto overscroll-contain")}>
          <QuestionHeading.Provider value={inline ? "h3" : "h1"}>
          <Content className={cn(WIZARD_CONTAINER, "min-w-0 py-5 sm:py-6 lg:py-7")}>
            {frame && (
              <div className="mb-4 flex items-center gap-3 rounded-xl border border-border bg-card px-3 py-2 text-sm">
                <img src={previewImage ?? frame.images[0]} alt="" className="h-9 w-12 shrink-0 object-contain" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium [overflow-wrap:anywhere]">{frame.brand} {frame.name}</p>
                  {selectedColor && <p className="text-xs text-muted-foreground">Цвет оправы: {selectedColor}</p>}
                </div>
                <span className="shrink-0 font-medium">{formatPrice(frame.price)}</span>
              </div>
            )}
            {step === 1 && (
              <details className="group mb-4 rounded-xl border border-border bg-background px-3.5 text-sm sm:px-4">
                <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 py-2 focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
                  <Info className="size-4 shrink-0 text-brand" aria-hidden />
                  <span className="font-medium">Как проходит подбор</span>
                  <span className="hidden min-w-0 flex-1 text-xs text-muted-foreground lg:block">Точную совместимость и стоимость подтвердит специалист.</span>
                  <ChevronDown className="ml-auto size-4 shrink-0 group-open:rotate-180" aria-hidden />
                </summary>
                <div className="space-y-2 border-t border-border pb-3 pt-2.5 leading-relaxed text-muted-foreground">
                  {!frame && <p>Линзы можно подобрать без оправы. Вашу или новую оправу можно обсудить со специалистом при заказе.</p>}
                  <p>В подборе представлены Essilor, ZEISS, HOYA с линейками MAXXEE и Synchrony. Окончательная совместимость проверяется по конкретной позиции прайса.</p>
                  <p>{PRELIMINARY_NOTICE}</p>
                </div>
              </details>
            )}
            <p className="mb-1.5 hidden text-sm font-semibold tabular-nums text-brand md:block">Шаг {step} из {LAST_STEP}</p>

            {step === 1 && (
              <StepPurpose
                value={purpose}
                onChange={(v) => {
                  setPurpose(v);
                  setRxMode(PURPOSE_RULES[v.id].onlyWithoutPrescription ? "none" : null);
                  setOd(emptyEye);
                  setOs(emptyEye);
                  setPd("");
                  setPdNear("");
                  setLensType(null);
                  setPhotochromicCategory(null);
                  setSunVariant(null);
                  setThickness(null);
                  setThicknessTouched(false);
                  // MyoCare is one fixed ZEISS product line, so Дизайн,
                  // Покрытие and Бренд have nothing to actually ask on this
                  // path — auto-set them to real values now, so «Ваши
                  // параметры» and the salon request already have something
                  // to show the moment the three steps render their
                  // DecidedCard pass-through instead of an option list.
                  if (v.id === "myopia-control") {
                    setDesign(MYOPIA_CONTROL_DESIGN);
                    setCoatingTier(MYOPIA_COATING_TIER);
                    // Cross-brand now (ZEISS MyoCare + HOYA MiYOSMART + Essilor
                    // Stellest): leave brand unset so the query does not pin it
                    // to ZEISS (Ошибки 2.3, п.14). The purpose alone filters to
                    // the myopia-control lenses.
                    setBrand(null);
                  } else {
                    setDesign(null);
                    setCoatingTier(null);
                    setBrand(null);
                  }
                }}
              />
            )}
            {step === 2 && (
              <StepRx
                purpose={purpose}
                od={od}
                setOd={setOd}
                os={os}
                setOs={setOs}
                pd={pd}
                setPd={setPd}
                pdNear={pdNear}
                setPdNear={setPdNear}
                twoPd={twoPd}
                setTwoPd={setTwoPd}
                mode={rxMode}
                setMode={setRxMode}
              />
            )}
            {step === 3 && (
              <StepLensType
                purpose={purpose}
                lensType={lensType}
                setLensType={(option) => {
                  // Выборы следующих шагов считались под ПРЕЖНИМ типом линз —
                  // под новым они могут быть невозможны (1.56 не бывает
                  // водительским фотохромом). Обратная сторона пошагового
                  // гейтинга опций: раз шаг не прячется по поздним выборам,
                  // смена раннего обязана их сбросить. На пути контроля
                  // миопии Дизайн/Покрытие назначены самим назначением — их
                  // не трогаем.
                  if (option.id !== lensType?.id) {
                    setThickness(null);
                    setThicknessTouched(false);
                    if (purpose?.id !== "myopia-control") {
                      setDesign(null);
                      setCoatingTier(null);
                      setBrand(null);
                    }
                  }
                  setLensType(option);
                  const automaticPhotochromicCategory = purpose
                    ? PURPOSE_RULES[purpose.id].autoPhotochromicCategory
                    : undefined;
                  if (option.id === "photochromic" && automaticPhotochromicCategory) {
                    setPhotochromicCategory(
                      PHOTOCHROMIC_CATEGORIES.find(
                        (category) => category.id === automaticPhotochromicCategory,
                      ) ?? null,
                    );
                  } else if (option.id !== "photochromic") {
                    setPhotochromicCategory(null);
                  }
                  if (option.id !== "sun") setSunVariant(null);
                }}
                photochromicCategory={photochromicCategory}
                setPhotochromicCategory={(option) => {
                  if (option.id !== photochromicCategory?.id) {
                    setThickness(null);
                    setThicknessTouched(false);
                    if (purpose?.id !== "myopia-control") {
                      setDesign(null);
                      setCoatingTier(null);
                      setBrand(null);
                    }
                  }
                  setPhotochromicCategory(option);
                }}
                sunVariant={sunVariant}
                setSunVariant={(option) => {
                  if (option.id !== sunVariant?.id) {
                    setThickness(null);
                    setThicknessTouched(false);
                    if (purpose?.id !== "myopia-control") {
                      setDesign(null);
                      setCoatingTier(null);
                      setBrand(null);
                    }
                  }
                  setSunVariant(option);
                }}
                options={options}
              />
            )}
            {step === 4 && (
              <StepThickness
                value={thickness}
                onChange={(option) => {
                  // Та же логика, что при смене типа линз: дизайн/покрытие/
                  // бренд выбирались под другой толщиной.
                  if (option.id !== thickness?.id && purpose?.id !== "myopia-control") {
                    setDesign(null);
                    setCoatingTier(null);
                    setBrand(null);
                  }
                  setThickness(option);
                  setThicknessTouched(true);
                }}
                recommendation={indexRecommendation}
                recommendedThickness={recommendedThickness}
                purpose={purpose}
                options={options}
              />
            )}
            {step === 5 &&
              (purpose?.id === "myopia-control" ? (
                <MyopiaDecidedStep stepTitle="Дизайн линз" option={MYOPIA_CONTROL_DESIGN} />
              ) : (
                <StepDesign
                  value={design}
                  onChange={(option) => {
                    if (option.id !== design?.id) {
                      setCoatingTier(null);
                      setBrand(null);
                    }
                    setDesign(option);
                  }}
                  purpose={purpose}
                  options={options}
                />
              ))}
            {step === 6 &&
              (purpose?.id === "myopia-control" ? (
                <MyopiaDecidedStep stepTitle="Покрытие линз" option={MYOPIA_COATING_TIER} />
              ) : (
                <StepCoating
                  value={coatingTier}
                  onChange={(option) => {
                    if (option.id !== coatingTier?.id) setBrand(null);
                    setCoatingTier(option);
                  }}
                  options={options}
                />
              ))}
            {step === 7 &&
              <StepBrand value={brand} onChange={setBrand} options={options}
                myopiaControl={purpose?.id === "myopia-control"} />}
            {step === 8 && (
              <StepResults
                onEditStep={setStep}
                onRequestSaved={() => setRequestSaved(true)}
                frame={frame}
                selectedColor={selectedColor}
                selectedOfferId={selectedOfferId}
                city={city}
                onBundleSaved={onClose}
                purpose={purpose}
                rxMode={rxMode}
                od={od}
                os={os}
                pd={pd}
                pdNear={pdNear}
                twoPd={twoPd}
                lensType={lensType}
                photochromicCategory={photochromicCategory}
                sunVariant={sunVariant}
                thickness={thickness}
                recommendedThickness={recommendedThickness}
                design={design}
                coatingTier={coatingTier}
                brand={brand}
                indexRecommendation={indexRecommendation}
              />
            )}
          </Content>
          </QuestionHeading.Provider>
        </div>
        {!inline && <ScrollHorizon scrollRef={scrollRef} />}
      </div>

      <footer className={cn(
        "z-10 shrink-0 border-t border-border bg-background",
        inline ? "sticky bottom-0 pb-[env(safe-area-inset-bottom)] md:static md:pb-0" : "pb-[env(safe-area-inset-bottom)]",
      )}>
        <div className={cn(WIZARD_CONTAINER, "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 py-2.5")}>
          {step > 1 && (
            <button type="button" onClick={goBack}
              className="col-start-1 row-start-2 inline-flex min-h-11 items-center gap-1 rounded-full border border-border px-3 text-sm font-medium hover:bg-cream focus-visible:outline-2 focus-visible:outline-brand sm:row-start-1">
              <ChevronLeft className="size-4" aria-hidden /> Назад
            </button>
          )}
          {blockedReason ? (
            <p id="wizard-block-hint" role="status" className="col-span-3 row-start-1 min-w-0 text-xs leading-snug text-muted-foreground sm:col-span-1 sm:col-start-2 sm:text-sm">
              {blockedReason}
            </p>
          ) : selectionSummary && (
            <p className="col-span-3 row-start-1 min-w-0 truncate text-xs text-muted-foreground sm:col-span-1 sm:col-start-2 sm:text-sm">
              {selectionSummary}
            </p>
          )}
          {step < LAST_STEP ? (
            <button
              type="button"
              onClick={goNext}
              disabled={!canProceed}
              aria-describedby={blockedReason ? "wizard-block-hint" : undefined}
              className="col-start-3 row-start-2 min-h-11 rounded-full bg-brand px-6 py-2.5 text-sm font-semibold text-brand-foreground transition-colors hover:bg-brand/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:bg-surface disabled:text-inactive sm:row-start-1 sm:px-8"
            >
              Далее
            </button>
          ) : requestSaved ? (
            <span
              role="status"
              className="col-start-3 row-start-2 flex min-h-11 items-center gap-2 rounded-full bg-brand/10 px-4 py-2 text-sm font-semibold text-brand-600 sm:row-start-1 sm:px-6"
            >
              <Check className="size-4" aria-hidden />
              Заявка сохранена
            </span>
          ) : (
            <a
              href="#lens-request-form"
              className="col-start-3 row-start-2 inline-flex min-h-11 items-center rounded-full bg-brand px-4 py-2 text-sm font-semibold text-brand-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:row-start-1 sm:px-6"
            >
              Перейти к заявке
            </a>
          )}
        </div>
      </footer>
    </div>
  );
}

/* --------------------------- Step components --------------------------- */

function StepHeader({
  title,
  subtitle,
  count,
}: {
  title: string;
  subtitle?: string;
  count?: number;
}) {
  const Heading = useContext(QuestionHeading);
  return (
    <div className="mb-4 sm:mb-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <Heading data-wizard-question tabIndex={-1} className="font-serif text-2xl leading-tight focus:outline-none sm:text-[28px] lg:text-[32px]">{title}</Heading>
        {count != null && (
          <span className="text-xs tabular-nums text-muted-foreground">
            {count} {pluralOptions(count)}
          </span>
        )}
      </div>
      {subtitle && <p className="mt-1.5 max-w-[75ch] text-sm leading-relaxed text-muted-foreground">{subtitle}</p>}
    </div>
  );
}

function OptionCard({
  active,
  title,
  description,
  warning,
  badge,
  icon,
  onClick,
}: {
  active: boolean;
  title: string;
  description?: string;
  warning?: string;
  badge?: string;
  icon?: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "group grid min-h-[88px] w-full scroll-mb-24 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2.5 rounded-2xl border px-3.5 py-3.5 text-left transition-colors duration-200 ease-editorial focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:gap-3.5 sm:p-4",
        active ? "border-brand bg-brand/5" : "border-border bg-card hover:border-brand/45 hover:bg-background",
      )}
    >
      <span aria-hidden className={cn(
        "grid size-10 shrink-0 place-items-center rounded-xl text-brand sm:size-11",
        active ? "bg-brand/12" : "bg-cream",
      )}>
        {icon ?? <Glasses className="size-5" strokeWidth={1.65} />}
      </span>
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="font-semibold leading-snug [overflow-wrap:anywhere]">{title}</span>
          {badge && <span className="rounded-full bg-cream px-2 py-0.5 text-xs font-medium text-foreground">{badge}</span>}
        </span>
        {description && <span className="mt-0.5 block text-sm leading-snug text-muted-foreground">{description}</span>}
        {warning && (
          <span className="mt-1.5 flex items-start gap-1 text-xs leading-snug text-amber-800 dark:text-amber-300">
            <HelpCircle className="mt-0.5 size-3 shrink-0" aria-hidden /> {warning}
          </span>
        )}
      </span>
      <span aria-hidden className={cn(
        "grid size-5 shrink-0 place-items-center rounded-full border",
        active ? "border-brand bg-brand text-brand-foreground" : "border-muted-foreground/55",
      )}>
        {active && <Check className="size-3.5" strokeWidth={2.75} />}
      </span>
    </button>
  );
}

function ConsultationCard() {
  const Icon = CONSULTATION.icon;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-border bg-background px-3.5 py-2.5 sm:px-4">
      <Icon className="size-4 shrink-0 text-brand" strokeWidth={1.65} aria-hidden />
      <p className="min-w-[12rem] flex-1 text-sm leading-snug text-muted-foreground">
        <strong className="font-medium text-foreground">Не уверены в выборе?</strong> Наш специалист поможет подобрать подходящие линзы.
      </p>
      <a href="/contacts/" className="inline-flex min-h-11 items-center rounded-full border border-border px-4 text-sm font-semibold text-brand transition-colors hover:border-brand/45 hover:bg-cream focus-visible:outline-2 focus-visible:outline-brand">
        {CONSULTATION.title}
      </a>
    </div>
  );
}

function StepPurpose({
  value,
  onChange,
}: {
  value: PurposeOption | null;
  onChange: (v: PurposeOption) => void;
}) {
  return (
    <div>
      <StepHeader title="Для чего вы используете очки?" count={PURPOSES.length} />
      <div
        role="group"
        aria-label={`Назначение очков: ${PURPOSES.length} ${pluralOptions(PURPOSES.length)}`}
        className={OPTION_GRID}
      >
        {PURPOSES.map((p) => {
          const Icon = p.icon;
          return (
            <OptionCard
              key={p.id}
              active={value?.id === p.id}
              title={p.title}
              description={p.subtitle}
              icon={<Icon className="size-5" strokeWidth={1.65} />}
              onClick={() => onChange(p)}
            />
          );
        })}
      </div>
      <div className="mt-4">
        <ConsultationCard />
      </div>
    </div>
  );
}

function RxSelect({
  value,
  onChange,
  options,
  placeholder = "Нет",
  disabled,
  ariaLabel,
  zeroAnchor,
}: {
  value: string;
  onChange: (v: string) => void;
  options: string[];
  placeholder?: string;
  disabled?: boolean;
  ariaLabel?: string;
  /**
   * Signed scales (SPH/CYL) run −12…+12, so «Нет» pinned at the very top made
   * the native dropdown open at −12, far from the value almost everyone needs
   * (Ошибки 2.3, SS «разместите нет рядом с 0, чтобы шкала открывалась рядом с
   * 0»). With this on, «Нет» is placed right before 0.00 — since it stays the
   * default selected value, the browser opens the list scrolled to zero.
   */
  zeroAnchor?: boolean;
}) {
  const zeroIndex = zeroAnchor ? options.indexOf("0.00") : -1;
  const before = zeroIndex >= 0 ? options.slice(0, zeroIndex) : options;
  const after = zeroIndex >= 0 ? options.slice(zeroIndex) : [];
  return (
    <select
      value={value}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "min-h-11 w-full min-w-0 scroll-mb-24 rounded-lg border border-border bg-background px-2.5 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:px-3 sm:text-sm",
        disabled && "cursor-not-allowed bg-surface text-inactive",
      )}
    >
      {zeroIndex < 0 && <option value="">{placeholder}</option>}
      {before.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
      {zeroIndex >= 0 && <option value="">{placeholder}</option>}
      {after.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}

function StepRx({
  purpose,
  od,
  setOd,
  os,
  setOs,
  pd,
  setPd,
  pdNear,
  setPdNear,
  twoPd,
  setTwoPd,
  mode,
  setMode,
}: {
  purpose: PurposeOption | null;
  od: Eye;
  setOd: (v: Eye) => void;
  os: Eye;
  setOs: (v: Eye) => void;
  pd: string;
  setPd: (v: string) => void;
  pdNear: string;
  setPdNear: (v: string) => void;
  twoPd: boolean;
  setTwoPd: (v: boolean) => void;
  mode: RxMode;
  setMode: (v: RxMode) => void;
}) {
  const sphValues = useMemo(() => {
    const arr: string[] = [];
    for (let v = -12; v <= 12; v += 0.25) {
      const sign = v > 0 ? "+" : "";
      arr.push(`${sign}${v.toFixed(2)}`);
    }
    return arr;
  }, []);
  const cylValues = useMemo(() => {
    const arr: string[] = [];
    for (let v = -6; v <= 6; v += 0.25) {
      const sign = v > 0 ? "+" : "";
      arr.push(`${sign}${v.toFixed(2)}`);
    }
    return arr;
  }, []);
  const axiValues = useMemo(() => Array.from({ length: 181 }, (_, i) => String(i)), []);
  const addValues = useMemo(() => {
    const arr: string[] = [];
    for (let v = 0.5; v <= 3.5; v += 0.25) arr.push(`+${v.toFixed(2)}`);
    return arr;
  }, []);
  const pdValues = useMemo(() => {
    const arr: string[] = [];
    for (let v = 48; v <= 78; v += 0.5) arr.push(v.toFixed(1));
    return arr;
  }, []);
  const monocularPdValues = useMemo(() => {
    const arr: string[] = [];
    for (let v = 24; v <= 40; v += 0.5) arr.push(v.toFixed(1));
    return arr;
  }, []);

  const hasCyl = (eye: Eye) => eye.cyl !== "" && Number(eye.cyl) !== 0;
  const showAdd = !!purpose?.requiresAdd;

  if (purpose && PURPOSE_RULES[purpose.id].onlyWithoutPrescription) {
    return (
      <div>
        <StepHeader title="Рецепт" />
        <DecidedCard
          eyebrow="Задано назначением"
          title="Без рецепта"
          reason="Имиджевые линзы используются без коррекции зрения, поэтому рецепт не требуется."
        />
        <div className="mt-8">
          <ConsultationCard />
        </div>
      </div>
    );
  }

  if (mode === null) {
    return (
      <div>
        <StepHeader
          title="У вас есть рецепт?"
          subtitle="Рецепт позволяет проверить диапазоны конкретных линз и рассчитать параметры для каждого глаза."
        />
        <div className={OPTION_GRID}>
          <OptionCard
            active={false}
            title="У меня есть рецепт"
            description="Ввести SPH, CYL, AXIS, ADD и межзрачковое расстояние"
            icon={<FileText className="size-5" strokeWidth={1.65} />}
            onClick={() => setMode("has")}
          />
          <OptionCard
            active={false}
            title="Рецепта нет — подобрать по потребностям"
            description="Покажем только предварительный вариант без проверки по диоптриям"
            icon={<ClipboardList className="size-5" strokeWidth={1.65} />}
            onClick={() => setMode("none")}
          />
        </div>
        <div className="mt-6">
          <ConsultationCard />
        </div>
      </div>
    );
  }

  if (mode === "none") {
    return (
      <div>
        <StepHeader title="Подбор без рецепта" />
        {/* This screen used to be a lone grey box headed «Точную совместимость и
            итоговую цену определить нельзя», which read as a dead end even
            though «Далее» was enabled. State the outcome instead: the choice is
            made, it is fine, and the caveat is a footnote — not the headline. */}
        <DecidedCard
          eyebrow="Можно продолжать"
          title="Подбираем без рецепта"
          reason="Пройдём оставшиеся шаги и покажем подходящие варианты линз. Нажмите «Далее», чтобы продолжить."
          note="Точную совместимость и итоговую стоимость подтвердит специалист: рецепт понадобится только при оформлении заказа, его можно передать позже."
        />
        <button
          type="button"
          onClick={() => setMode(null)}
          className="mt-4 text-sm font-medium text-brand hover:underline"
        >
          Изменить вариант
        </button>
        <div className="mt-8">
          <ConsultationCard />
        </div>
      </div>
    );
  }

  return (
    <div>
      <StepHeader
        title="Ваш рецепт"
        subtitle="Заполните ваш рецепт от врача-офтальмолога. Все параметры должны точно совпадать с рецептом."
      />
      <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2">
        <button
          type="button"
          onClick={() => setMode(null)}
          className="text-sm font-medium text-brand hover:underline"
        >
          Изменить вариант
        </button>
        {/* Ошибки 2.3, п.1/18 и SS «прогрессивный дизайн»: a direct escape to
            the «рецепта нет» branch, so a multifocal/progressive customer who
            has no ADD is never stuck in a required form. */}
        <button
          type="button"
          onClick={() => setMode("none")}
          className="text-sm font-medium text-brand hover:underline"
        >
          Продолжить без рецепта
        </button>
      </div>

      {showAdd && (
        <p className="mb-4 rounded-xl border border-border bg-background p-3 text-sm text-muted-foreground">
          Для мультифокальных линз нужна аддидация (ADD) из рецепта. Если рецепта
          нет —{" "}
          <button
            type="button"
            onClick={() => setMode("none")}
            className="font-medium text-brand hover:underline"
          >
            продолжите без рецепта
          </button>
          : покажем предварительный вариант, а точные параметры подберёт специалист.
        </p>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {(["right", "left"] as const).map((side) => {
          const eye = side === "right" ? od : os;
          const set = side === "right" ? setOd : setOs;
          const label = side === "right" ? "OD · Правый глаз" : "OS · Левый глаз";
          return (
            <section key={side} className="min-w-0 rounded-2xl border border-border bg-card p-3.5 sm:p-4">
              <h2 className="mb-3 font-semibold">{label}</h2>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-muted-foreground">
                  Сфера (SPH) *
                  <div className="mt-1">
                    <RxSelect
                      ariaLabel={`${label}: сфера`}
                      value={eye.sph}
                      onChange={(v) => set({ ...eye, sph: v })}
                      options={sphValues}
                      zeroAnchor
                    />
                  </div>
                </label>
                <label className="text-xs text-muted-foreground">
                  Цилиндр (CYL)
                  <div className="mt-1">
                    <RxSelect
                      ariaLabel={`${label}: цилиндр`}
                      value={eye.cyl}
                      onChange={(v) =>
                        set({ ...eye, cyl: v, axi: v !== "" && Number(v) !== 0 ? eye.axi : "" })
                      }
                      options={cylValues}
                      zeroAnchor
                    />
                  </div>
                </label>
                <label className="text-xs text-muted-foreground">
                  Ось (AXIS)
                  <div className="mt-1">
                    <RxSelect
                      ariaLabel={`${label}: ось`}
                      value={eye.axi}
                      onChange={(v) => set({ ...eye, axi: v })}
                      options={axiValues}
                      disabled={!hasCyl(eye)}
                    />
                  </div>
                </label>
                {showAdd && (
                  <label className="text-xs text-muted-foreground">
                    Аддидация (ADD) *
                    <div className="mt-1">
                      <RxSelect
                        ariaLabel={`${label}: аддидация`}
                        value={eye.add}
                        onChange={(v) => set({ ...eye, add: v })}
                        options={addValues}
                      />
                    </div>
                  </label>
                )}
              </div>
            </section>
          );
        })}
      </div>

      <div className="mt-3 grid gap-3 rounded-2xl border border-border bg-card p-3.5 sm:p-4 md:grid-cols-2 md:items-end">
        <div className="grid max-w-md grid-cols-2 gap-3 md:order-first">
          <div className={cn("min-w-0", !twoPd && "col-span-2 sm:col-span-1")}>
            <div className="mb-1 text-xs text-muted-foreground">
              {twoPd ? "PD правого глаза" : "PD · межзрачковое расстояние"}
            </div>
            <RxSelect
              ariaLabel={twoPd ? "PD правого глаза" : "PD · межзрачковое расстояние"}
              value={pd}
              onChange={setPd}
              options={twoPd ? monocularPdValues : pdValues}
              placeholder="—"
            />
          </div>
          {twoPd && (
            <div className="min-w-0">
              <div className="mb-1 text-xs text-muted-foreground">PD левого глаза</div>
              <RxSelect
                ariaLabel="PD левого глаза"
                value={pdNear}
                onChange={setPdNear}
                options={monocularPdValues}
                placeholder="—"
              />
            </div>
          )}
        </div>
        <label className="flex min-h-11 items-center gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={twoPd}
            className="size-4 shrink-0 accent-brand"
            onChange={(e) => {
              setTwoPd(e.target.checked);
              setPd("");
              setPdNear("");
            }}
          />
          В рецепте отдельно указаны PD правого и левого глаза
        </label>
      </div>

      <div className="mt-8">
        <ConsultationCard />
      </div>
    </div>
  );
}

function StepLensType({
  purpose,
  lensType,
  setLensType,
  photochromicCategory,
  setPhotochromicCategory,
  sunVariant,
  setSunVariant,
  options,
}: {
  purpose: PurposeOption | null;
  lensType: LensTypeOption | null;
  setLensType: (v: LensTypeOption) => void;
  photochromicCategory: PhotochromicCategoryOption | null;
  setPhotochromicCategory: (v: PhotochromicCategoryOption) => void;
  sunVariant: SunVariantOption | null;
  setSunVariant: (v: SunVariantOption) => void;
  options: LensOptions | null;
}) {
  // Picking «Фотохромные» or «Солнечные очки» reveals a second, REQUIRED
  // question below the three cards — and nothing moved when it appeared. On a
  // 375 px screen only 78 px of that section sat inside the scroll window, so
  // the whole visible change was a card highlighting and «Далее» going dead.
  // That is the report: "the button doesn't work and I don't understand why".
  // Only the lens types and photochrome categories the catalogue can still
  // answer (Ошибки 2.3, п.17).
  const purposeLensTypes = purpose ? PURPOSE_RULES[purpose.id].allowedLensTypes : undefined;
  const allowedLensTypes = purposeLensTypes
    ? LENS_TYPES.filter((o) => purposeLensTypes.includes(o.id))
    : LENS_TYPES;
  const lensTypes = options
    ? allowedLensTypes.filter((o) => (options.lensType[o.id] ?? 0) > 0)
    : allowedLensTypes;
  const photochromicCategories = options
    ? PHOTOCHROMIC_CATEGORIES.filter((o) => (options.tintCategory[o.id] ?? 0) > 0)
    : PHOTOCHROMIC_CATEGORIES;
  const automaticPhotochromicCategory = purpose
    ? PURPOSE_RULES[purpose.id].autoPhotochromicCategory
    : undefined;

  const subChoiceRef = useRef<HTMLElement | null>(null);
  const subChoicePending =
    (lensType?.id === "photochromic" && !automaticPhotochromicCategory && !photochromicCategory) ||
    (lensType?.id === "sun" && !sunVariant);

  useEffect(() => {
    if (!subChoicePending) return;
    subChoiceRef.current?.scrollIntoView({
      // `start`, not `nearest`: the point is to put the blocking question at
      // the top of the window, not to nudge its first pixel into view.
      block: "start",
      // Instant, for the same reason the step-change scroll above is instant —
      // and because "smooth" is not dependable: it is silently dropped in some
      // engines and contexts, which makes the scroll simply not happen. An
      // instant scroll also needs no motion-reduce guard.
      behavior: "auto",
    });
    // Keyed on the TYPE, so answering the sub-question does not scroll again,
    // and coming back to the step with it already answered does not either.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lensType?.id]);

  return (
    <div>
      <StepHeader
        title="Какие линзы вам нужны?"
        count={lensTypes.length}
        subtitle={
          purpose?.id === "sun-protection"
            ? "Фотохромные или солнцезащитные. Доступность проверяется по конкретной позиции прайса."
            : purpose?.id === "near"
              ? "Прозрачные или обычные фотохромные. Доступность проверяется по конкретной позиции прайса."
            : "Прозрачные, фотохромные или солнцезащитные. Доступность проверяется по конкретной позиции прайса."
        }
      />
      <div
        role="group"
        aria-label={`Тип линз: ${lensTypes.length} ${pluralOptions(lensTypes.length)}`}
        className={OPTION_GRID}
      >
        {lensTypes.map((option) => {
          const Icon = LENS_TYPE_ICONS[option.id];
          return (
            <OptionCard
              key={option.id}
              active={lensType?.id === option.id}
              title={option.title}
              description={option.description}
              icon={<Icon className="size-5" strokeWidth={1.65} />}
              onClick={() => setLensType(option)}
            />
          );
        })}
      </div>

      {lensType?.id === "photochromic" && !automaticPhotochromicCategory && (
        <section
          ref={subChoiceRef}
          className="mt-4 scroll-mt-4 rounded-2xl border border-border bg-background p-3.5 sm:p-4"
        >
          {/* Her wording, not the manufacturers': «Показывать понятный выбор —
              „Обычные фотохромные“ и „Фотохромные для вождения“. После выбора
              система должна самостоятельно подбирать подходящую технологию»
              (Ошибки 2.3, п.10). The technology name now appears on the result
              card instead. The three colour swatches that used to sit here are
              gone with п.11: no price list states a colour per position, so
              the block could only ever promise something we cannot check. */}
          <h2 className="font-serif text-xl">Когда линзы должны темнеть</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Выберите, как вы будете носить очки — подходящую технологию подберём сами.
          </p>
          <div
            role="group"
            aria-label={`Тип фотохрома: ${photochromicCategories.length} ${pluralOptions(photochromicCategories.length)}`}
            className={cn(OPTION_GRID, "mt-3")}
          >
            {photochromicCategories.map((category) => (
              <OptionCard
                key={category.id}
                active={photochromicCategory?.id === category.id}
                title={category.title}
                description={category.description}
                onClick={() => setPhotochromicCategory(category)}
              />
            ))}
          </div>
        </section>
      )}

      {lensType?.id === "sun" && (
        <section ref={subChoiceRef} className="mt-4 scroll-mt-4 rounded-2xl border border-border bg-background p-3.5 sm:p-4">
          <h2 className="font-serif text-xl">Вариант затемнения</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Выберите, как линзы затемняются — это нужно, чтобы продолжить.
          </p>
          <div
            role="group"
            aria-label={`Вариант затемнения: ${SUN_VARIANTS.length} ${pluralOptions(SUN_VARIANTS.length)}`}
            className={cn(OPTION_GRID, "mt-3")}
          >
            {SUN_VARIANTS.map((variant) => (
              <OptionCard
                key={variant.id}
                active={sunVariant?.id === variant.id}
                title={variant.title}
                description={variant.description}
                onClick={() => setSunVariant(variant)}
              />
            ))}
          </div>
        </section>
      )}

      <div className="mt-8">
        <ConsultationCard />
      </div>
    </div>
  );
}

/**
 * Карточка принятого решения. Не кнопка: нажатие ничего не переключает.
 *
 * The wizard's one way of saying «this is settled, and here is why» — used for
 * the prescription-derived thickness and for the no-prescription branch, both
 * of which previously announced themselves in alert-shaped boxes.
 */
function DecidedCard({
  eyebrow,
  title,
  reason,
  note,
  description,
}: {
  eyebrow: string;
  title: string;
  reason?: string;
  note?: string;
  description?: string;
}) {
  return (
    <div className="relative rounded-2xl border border-brand/35 bg-card p-4 sm:p-5">
      <span className="absolute right-4 top-4 grid h-6 w-6 place-items-center rounded-full bg-brand">
        <Check className="h-3.5 w-3.5 text-brand-foreground" strokeWidth={3} />
      </span>
      <div className="pr-8 text-[10px] font-semibold uppercase tracking-[0.14em] text-brand">
        {eyebrow}
      </div>
      <h3 className="mt-1.5 pr-8 font-serif text-lg">{title}</h3>
      {reason && <p className="mt-1.5 text-[13px] leading-relaxed text-foreground">{reason}</p>}
      {note && <p className="mt-2 text-xs text-muted-foreground">{note}</p>}
      {description && <p className="mt-3 text-sm text-muted-foreground">{description}</p>}
    </div>
  );
}

/**
 * What Дизайн, Покрытие and Бренд render instead of their normal option list
 * when «Контроль миопии у ребёнка» is the chosen Назначение — ZEISS MyoCare
 * is one fixed product line, so there is nothing to actually pick on any of
 * these three steps. Not a literal skip of the step (StepId/LAST_STEP are
 * unchanged, «Далее» still needs a click, back-navigation still works): the
 * state these three steps hold is auto-set to a real value the instant the
 * purpose is chosen (see StepPurpose's onChange below), so `canProceed` for
 * each is already satisfied and this is purely what gets shown.
 */
function MyopiaDecidedStep({
  stepTitle,
  option,
}: {
  stepTitle: string;
  option: { title: string; description: string };
}) {
  return (
    <div>
      <StepHeader title={stepTitle} />
      <DecidedCard
        eyebrow="Задано производителем"
        title={option.title}
        description={option.description}
      />
    </div>
  );
}

function StepThickness({
  value,
  onChange,
  recommendation,
  recommendedThickness,
  purpose,
  options,
}: {
  value: ThicknessOption | null;
  onChange: (v: ThicknessOption) => void;
  recommendation: LensIndexRecommendation | null;
  recommendedThickness: ThicknessOption | null;
  purpose: PurposeOption | null;
  options: LensOptions | null;
}) {
  // Mount state, never reactive state: the list must never collapse under the
  // customer's finger. goNext() preselects recommendedThickness, so `value` is
  // normally already set when we arrive.
  const [showAll, setShowAll] = useState(!recommendedThickness);

  // Скрываем толщины, недоступные для выбранного назначения (Ошибки 2.3,
  // п.2/16/17): мультифокальным не нужен 1.56, контролю миопии — 1.56/1.74/
  // минеральные. Единый источник правил — PURPOSE_RULES в data.ts.
  const hidden = new Set(purpose ? PURPOSE_RULES[purpose.id].hideThicknesses ?? [] : []);
  // …and on top of that, the ones the catalogue cannot answer under what the
  // customer has already chosen: ZEISS has no 1.56, 1.74 has no spherical
  // design, 1.59 is Estilor-only for adults («Выдача карточек 2», случаи
  // 8/12/13). Counted by the server, never hard-coded — the same 1.59 is a
  // real MiYOSMART/MyoCare thickness on the myopia path.
  const visible = THICKNESSES.filter((o) => {
    if (hidden.has(o.id)) return false;
    if (!options) return true; // not known yet — never hide a real choice
    if (o.id === "mineral") return (options.material.mineral ?? 0) > 0;
    const index = THICKNESS_INDEX_PARAM[o.id];
    return index ? (options.index[index] ?? 0) > 0 : true;
  });

  // Рекомендация, которой нет среди плиток, — не рекомендация: показывать её
  // «решённой карточкой» значило бы предлагать индекс, которого под этими
  // выборами не существует.
  const recommendedVisible =
    recommendedThickness && visible.some((o) => o.id === recommendedThickness.id)
      ? recommendedThickness
      : null;
  const featured = value ?? recommendedVisible;
  const isRecommended = !!featured && featured.id === recommendedThickness?.id;
  // Для контроля миопии рекомендация не выводится из рецепта (поликарбонат
  // 1.59 при любых диоптриях) — формулировки «по вашему рецепту» врали бы.
  const myopia = purpose?.id === "myopia-control";

  // Порядок показа: сначала лестница индексов, затем особые материалы.
  // data.ts НЕ трогаем — разбиение только на отрисовке.
  let ladder = visible.filter((o) => !MATERIAL_IDS.has(o.id));
  let materials = visible.filter((o) => MATERIAL_IDS.has(o.id));

  // «Контроль миопии»: поликарбонат первым (Ошибки 2.3, п.15) — детские
  // линзы в первую очередь ударопрочные, и движок ранжирует 1.59 выше. Для
  // этого назначения поликарбонат покидает «особые материалы» и открывает
  // список.
  if (purpose?.id === "myopia-control") {
    ladder = [...visible.filter((o) => o.id === "poly-159"), ...ladder];
    materials = materials.filter((o) => o.id !== "poly-159");
  }

  const groupHeading =
    "mb-3 text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground";

  const renderCard = (option: ThicknessOption) => (
    <OptionCard
      key={option.id}
      active={value?.id === option.id}
      title={option.title}
      description={option.description}
      icon={<Layers className="size-5" strokeWidth={1.65} />}
      badge={
        recommendedThickness?.id === option.id
          ? myopia
            ? "Рекомендуем для ребёнка"
            : "По вашему рецепту"
          : undefined
      }
      onClick={() => onChange(option)}
    />
  );

  // Свёрнутый вид — только на мобильных. На десктопе места хватает на все шесть.
  const collapsed = !showAll && !!featured;

  return (
    <div>
      {collapsed ? (
        <>
          <StepHeader title="Толщина и материал линз" />
          <div className="lg:hidden">
            <DecidedCard
              title={featured!.title}
              description={featured!.description}
              eyebrow={
                isRecommended
                  ? myopia
                    ? "Наша рекомендация"
                    : "Подобрано по вашему рецепту"
                  : "Ваш выбор"
              }
              reason={
                isRecommended && myopia
                  ? "Ударопрочный поликарбонат — стандарт детских линз, подходит при любых диоптриях."
                  : isRecommended && recommendation
                    ? RECOMMENDATION_REASON[recommendation.index]
                    : undefined
              }
            />
            <button
              type="button"
              aria-expanded={false}
              aria-controls="thickness-options"
              onClick={() => setShowAll(true)}
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-4 py-3 text-[13px] font-medium text-foreground transition-colors hover:border-foreground/30 hover:text-foreground"
              style={{ transitionDuration: "var(--duration-snap)" }}
            >
              Другие варианты · {visible.length - 1}
              <ChevronDown className="h-4 w-4" />
            </button>
          </div>
        </>
      ) : (
        <StepHeader
          title="Толщина и материал линз"
          count={visible.length}
          subtitle="Чем выше индекс, тем тоньше и легче линза при том же рецепте."
        />
      )}

      {/* На десктопе список виден всегда; на мобильных — только когда развёрнут. */}
      <div className={collapsed ? "hidden lg:block" : undefined}>
        {recommendedThickness && showAll && (
          <button
            type="button"
            aria-expanded
            aria-controls="thickness-options"
            onClick={() => setShowAll(false)}
            className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-foreground transition-colors hover:text-foreground lg:hidden"
            style={{ transitionDuration: "var(--duration-snap)" }}
          >
            <ChevronUp className="h-4 w-4" /> Свернуть
          </button>
        )}

        <div
          id="thickness-options"
          role="group"
          aria-label={`Толщина и материал линз: ${visible.length} ${pluralOptions(visible.length)}`}
        >
          {ladder.length > 0 && (
            <>
              <div className={groupHeading}>По индексу</div>
              <div className={OPTION_GRID}>{ladder.map(renderCard)}</div>
            </>
          )}
          {materials.length > 0 && (
            <>
              <div className={cn(groupHeading, ladder.length > 0 && "mt-6")}>Особые материалы</div>
              <div className={OPTION_GRID}>{materials.map(renderCard)}</div>
            </>
          )}
        </div>
      </div>

      <div className="mt-4">
        <ConsultationCard />
      </div>
    </div>
  );
}

function StepDesign({
  value,
  onChange,
  purpose,
  options,
}: {
  value: DesignOption | null;
  onChange: (v: DesignOption) => void;
  purpose: PurposeOption | null;
  options: LensOptions | null;
}) {
  const multifocal = purpose?.id === "multifocal";
  // Показываем только дизайны, допустимые для назначения (Ошибки 2.3, п.2/3/5/17).
  // Движок и так отбрасывает несовместимые пары, поэтому здесь просто не
  // предлагаем тупиковые варианты. Единый источник — PURPOSE_RULES в data.ts.
  const rule = purpose ? PURPOSE_RULES[purpose.id] : null;
  const allowed = rule?.designs ? DESIGNS.filter((d) => rule.designs!.includes(d.id)) : DESIGNS;
  // …and drop the ones the catalogue cannot answer right now: at 1.74 there is
  // no spherical lens at all, so offering it is a guaranteed empty result
  // («Выдача карточек 2», случай 12).
  const designs = options
    ? allowed.filter((d) => (options.design[d.id] ?? 0) > 0)
    : allowed;
  return (
    <div>
      <StepHeader
        title="Дизайн линз"
        count={designs.length}
        subtitle="Дизайн определяет, как распределены зоны чёткого зрения по поверхности линзы."
      />
      <div
        role="group"
        aria-label={`Дизайн линз: ${designs.length} ${pluralOptions(designs.length)}`}
        className={OPTION_GRID}
      >
        {designs.map((option) => {
          const Icon = DESIGN_ICONS[option.id];
          return (
            <OptionCard
              key={option.id}
              active={value?.id === option.id}
              title={option.title}
              description={option.description}
              warning={option.warning}
              icon={<Icon className="size-5" strokeWidth={1.65} />}
              badge={multifocal && option.id === "progressive" ? "Для дали и близи" : undefined}
              onClick={() => onChange(option)}
            />
          );
        })}
      </div>
      <div className="mt-4">
        <ConsultationCard />
      </div>
    </div>
  );
}

function StepCoating({
  value,
  onChange,
  options,
}: {
  value: CoatingTierOption | null;
  onChange: (v: CoatingTierOption) => void;
  options: LensOptions | null;
}) {
  // Фиксированные финиши доступны и при смешанной выдаче с обычными классами.
  const available = availableCoatingIds(options?.coatingTier ?? null);
  const tiers = [...COATING_TIERS, NATIVE_COATING_TIER].filter((o) =>
    available.some((id) => id === o.id),
  );
  return (
    <div>
      <StepHeader
        title="Покрытие линз"
        count={tiers.length}
        subtitle="Выберите класс покрытия или посмотрите все доступные варианты. Свойства зависят от конкретной линзы."
      />
      <div
        role="group"
        aria-label={`Покрытие линз: ${tiers.length} ${pluralOptions(tiers.length)}`}
        className={OPTION_GRID}
      >
        {tiers.map((option) => (
          <OptionCard
            key={option.id}
            active={value?.id === option.id}
            title={option.title}
            description={option.description}
            icon={<ShieldCheck className="size-5" strokeWidth={1.65} />}
            onClick={() => onChange(option)}
          />
        ))}
      </div>
      <div className="mt-4">
        <ConsultationCard />
      </div>
    </div>
  );
}

function StepBrand({
  value,
  onChange,
  options,
  myopiaControl = false,
}: {
  value: BrandOption | null;
  onChange: (v: BrandOption) => void;
  options: LensOptions | null;
  myopiaControl?: boolean;
}) {
  // «Все бренды» always stays; a named brand only while it can still answer.
  // Hers: «если выбран индекс 1,56, то производителя Zeiss не должно быть в
  // выборе» («Выдача карточек 2», случай 8). Counted, not hard-coded — the
  // sub-brands (Kodak, Mekk, Elements, MAXXEE) ride their supplier's tile.
  const GROUP: Record<string, string[]> = {
    essilor: ["essilor", "kodak", "mekk", "elements"],
    hoya: ["hoya", "maxxee"],
    zeiss: ["zeiss"],
    synchrony: ["synchrony"],
  };
  const applicableBrands = myopiaControl
    ? BRANDS.filter((o) => ["all", "essilor", "zeiss", "hoya"].includes(o.id))
    : BRANDS;
  const brands = options
    ? applicableBrands.filter(
        (o) => o.id === "all" || (GROUP[o.id] ?? [o.id]).some((b) => (options.brand[b] ?? 0) > 0),
      )
    : applicableBrands;
  return (
    <div>
      <StepHeader
        title="Выберите бренд"
        count={brands.length}
        subtitle="Бренд применяется после проверки назначения, рецепта и выбранных условий."
      />
      <div
        role="group"
        aria-label={`Бренд: ${brands.length} ${pluralOptions(brands.length)}`}
        className={OPTION_GRID}
      >
        {brands.map((o) => {
          const logo = o.id === "synchrony" ? "/lens-brands/synchrony.png" : headerBrandLogos[o.id.toUpperCase()];
          return (
            <OptionCard
              key={o.id}
              active={value?.id === o.id}
              title={o.title}
              description={o.description}
              icon={logo
                ? <img src={logo} alt="" className="max-h-7 w-8 object-contain" />
                : <LayoutGrid className="size-5" strokeWidth={1.65} />}
              onClick={() => onChange(o)}
            />
          );
        })}
      </div>
      <div className="mt-4">
        <ConsultationCard />
      </div>
    </div>
  );
}

function StepResults({
  onEditStep,
  onRequestSaved,
  frame,
  selectedColor,
  selectedOfferId,
  city,
  onBundleSaved,
  purpose,
  rxMode,
  od,
  os,
  pd,
  pdNear,
  twoPd,
  lensType,
  photochromicCategory,
  sunVariant,
  thickness,
  recommendedThickness,
  design,
  coatingTier,
  brand,
  indexRecommendation,
}: {
  /** Jump back to a step, so a dead end can offer a way out of itself. */
  onEditStep: (step: StepId) => void;
  onRequestSaved: () => void;
  frame?: Product | null;
  selectedColor?: string;
  selectedOfferId?: number;
  city?: CityCode;
  onBundleSaved: () => void;
  purpose: PurposeOption | null;
  rxMode: RxMode;
  od: Eye;
  os: Eye;
  pd: string;
  pdNear: string;
  twoPd: boolean;
  lensType: LensTypeOption | null;
  photochromicCategory: PhotochromicCategoryOption | null;
  sunVariant: SunVariantOption | null;
  thickness: ThicknessOption | null;
  recommendedThickness: ThicknessOption | null;
  design: DesignOption | null;
  coatingTier: CoatingTierOption | null;
  brand: BrandOption | null;
  indexRecommendation: LensIndexRecommendation | null;
}) {
  // The picked price card lives here, not in LensPriceCards, because it has to
  // reach requestDraft — the customer choosing «Премиум» is part of the request.
  const [chosenOffer, setChosenOffer] = useState<ChosenOffer | null>(null);
  const saveFrameLensBundle = useCart((state) => state.saveFrameLensBundle);
  const formatSphericalEquivalent = (value: number) =>
    `${value >= 0 ? "+" : ""}${value.toFixed(2)}`;

  const lensTypeSummary = lensType
    ? [
        lensType.title,
        lensType.id === "photochromic" ? photochromicCategory?.title : undefined,
        lensType.id === "sun" ? sunVariant?.title : undefined,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  // Бэкенд печатает этот флаг как «(рекомендовано по рецепту)» — для контроля
  // миопии рекомендация от рецепта не зависит, и приписка была бы неправдой.
  const thicknessIsRecommended =
    purpose?.id !== "myopia-control" &&
    !!thickness &&
    !!recommendedThickness &&
    thickness.id === recommendedThickness.id;

  const designSummary = design?.title ?? "";

  const requestDraft = {
    // The endpoint prints «Модель: не указана» for a frameless draft — the
    // standalone page's requests arrive marked that way on purpose.
    frame: frame
      ? {
          id: frame.id,
          offerId: selectedOfferId,
          slug: frame.slug,
          name: frame.name,
          brand: frame.brand,
          color: selectedColor,
          price: frame.price,
        }
      : undefined,
    selection: {
      purpose: purpose?.title ?? "",
      rxMode: rxMode === "has" ? ("has" as const) : ("none" as const),
      finish: lensTypeSummary,
      thickness: thickness?.title ?? "",
      thicknessIsRecommended,
      design: designSummary,
      // The backend's own field name is `coating`, predating this step (it
      // used to have nothing to populate it with) -- reuse it rather than
      // add a second, redundant one.
      coating: coatingTier?.title ?? "",
      brand: brand?.title ?? "",
      chosenOffer: chosenOffer ? formatChosenOffer(chosenOffer) : undefined,
      chosenOfferId: chosenOffer?.keys.find((key) => key.startsWith("offer:"))?.slice("offer:".length),
    },
    prescription:
      rxMode === "has" && indexRecommendation
        ? {
            od: {
              sph: od.sph,
              // Same default as calculateSphericalEquivalent(): a blank CYL
              // means no cylinder, not a blank field — otherwise the salon
              // email shows an empty CYL next to a real, computed SE.
              cyl: od.cyl || "0",
              axis: od.axi,
              add: od.add,
              sphericalEquivalent: formatSphericalEquivalent(
                indexRecommendation.odSphericalEquivalent,
              ),
            },
            os: {
              sph: os.sph,
              cyl: os.cyl || "0",
              axis: os.axi,
              add: os.add,
              sphericalEquivalent: formatSphericalEquivalent(
                indexRecommendation.osSphericalEquivalent,
              ),
            },
            pdMode: twoPd ? ("monocular" as const) : ("binocular" as const),
            pd: twoPd ? undefined : pd,
            pdOd: twoPd ? pd : undefined,
            pdOs: twoPd ? pdNear : undefined,
            recommendedIndex: indexRecommendation.index,
          }
        : null,
  };

  const rows = [
    // Makes the deleted mobile frame strip lossless: the frame is still named
    // on the step where the customer reviews what they are about to request.
    [
      "Оправа",
      frame
        ? `${frame.brand} ${frame.name}${selectedColor ? ` · ${selectedColor}` : ""}`
        : "Без оправы — подбираются только линзы",
    ],
    ["Назначение", purpose?.title],
    ["Рецепт", rxMode === "has" ? "Введён" : "Нет — предварительный подбор"],
    ["Линзы", lensTypeSummary || null],
    [
      "Толщина",
      thickness
        ? thickness.title + (thicknessIsRecommended ? " — рекомендовано по рецепту" : "")
        : null,
    ],
    ["Дизайн", designSummary || null],
    ["Покрытие", coatingTier?.title],
    ["Бренд", brand?.title ?? (purpose?.id === "myopia-control" ? "Все бренды контроля миопии" : undefined)],
    ["Выбранный вариант", chosenOffer ? formatChosenOffer(chosenOffer) : null],
  ];

  const saveBundle = () => {
    if (!requestDraft.frame?.id || !chosenOffer || !city) return;
    const { frame, selection, prescription } = requestDraft;
    const offerKey = chosenOffer.keys.find((key) => key.startsWith("offer:")) ?? chosenOffer.keys[0];
    const id = JSON.stringify([
      city, frame.id, frame.offerId, frame.color, offerKey, chosenOffer.supplier, chosenOffer.line,
      selection.purpose, selection.rxMode, selection.finish, selection.thickness, selection.design, selection.coating,
      prescription,
    ]);
    saveFrameLensBundle({
      id,
      draft: { ...requestDraft, frame },
      lensUnitPrice: chosenOffer.priceRub,
    });
    onBundleSaved();
  };

  return (
    <div>
      <StepHeader
        title="Предварительный подбор сформирован"
        subtitle={
          rxMode === "has"
            ? "Ниже — подходящие линзы с ориентировочными ценами. Точную модель и совместимость подтвердит специалист."
            : "Ниже — линзы с выбранными параметрами и ориентировочными ценами. Точный расчёт специалист сделает по рецепту."
        }
      />

      <details className="group rounded-xl border border-border bg-card px-3.5 sm:px-4">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
          <span className="font-semibold">Ваши параметры</span>
          {purpose && <span className="hidden min-w-0 truncate text-muted-foreground sm:block">{purpose.title}</span>}
          <ChevronDown className="ml-auto size-4 shrink-0 text-brand group-open:rotate-180" aria-hidden />
        </summary>
        <dl className="grid gap-x-5 gap-y-3 border-t border-border py-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          {rows
            .filter(([, value]) => value)
            .map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className="mt-0.5 font-medium [overflow-wrap:anywhere]">{value}</dd>
              </div>
            ))}
        </dl>
      </details>

      <LensPriceCards
        chosen={chosenOffer}
        onChoose={setChosenOffer}
        onEditStep={onEditStep}
        rxMode={rxMode}
        design={design}
        coatingTier={coatingTier}
        purpose={purpose}
        od={od}
        os={os}
        lensType={lensType}
        photochromicCategory={photochromicCategory}
        sunVariant={sunVariant}
        thickness={thickness}
        brand={brand}
      />

      {requestDraft.frame?.id && chosenOffer && city && (
        <button
          type="button"
          onClick={saveBundle}
          className="mt-5 min-h-11 rounded-full bg-brand px-5 py-3 text-sm font-semibold text-brand-foreground hover:opacity-90"
        >
          Добавить оправу и линзы в корзину
        </button>
      )}

      <p className="mt-5 rounded-xl border border-border bg-background px-4 py-3 text-sm leading-relaxed text-muted-foreground">
        {indexRecommendation
          ? "Рекомендуемый индекс рассчитан по глазу с большей нагрузкой и применён к обеим линзам. "
          : "Толщину вы выбрали сами — по рецепту мы бы посчитали её за вас, по глазу с большей нагрузкой. "}
        {PRELIMINARY_NOTICE}
      </p>

      <div className="[&>section]:bg-card">
        <LensRequestForm draft={requestDraft} onSent={onRequestSaved} />
      </div>
    </div>
  );
}

/* ----------------------------- Price cards ----------------------------- */

/** The «Толщина» card as the endpoint's index value, for reading availability. */
const THICKNESS_INDEX_PARAM: Partial<Record<ThicknessId, string>> = {
  "1.50": "1.50",
  "1.56": "1.56",
  "trivex-153": "1.53",
  "poly-159": "1.59",
  "1.60": "1.60",
  "1.67": "1.67",
  "1.74": "1.74",
};

/** The «Толщина» card as the endpoint's index filter; null = cannot filter. */
function thicknessToIndex(thickness: ThicknessOption | null): string | null {
  switch (thickness?.id) {
    case "1.50":
      return "1.50";
    case "1.56":
      return "1.56";
    case "trivex-153":
      return "1.53";
    case "poly-159":
      return "1.59";
    case "1.60":
      return "1.60";
    case "1.67":
      return "1.67";
    case "1.74":
      return "1.74";
    default:
      return null; // минеральные: material, not an index — the manager quotes it
  }
}

/**
 * The `tintCategory` the endpoint filters on, from the owner's own «Категория
 * затемнения». It replaced the `tint` KEYWORD, which matched a brand
 * technology name against the product name and so could only ever find the
 * brands that happened to have a tile — all 451 HOYA Sensity photochromes were
 * unreachable («Выдача карточек 2», случай 15).
 *
 * The «Солнцезащитные» sub-variant (тонированные/зеркальные/поляризованные)
 * goes through `sunVariant`, which the server classifies across
 * treatment+line+coating so every brand competes (Ошибки 2.3, п.12).
 */
function tintCategoryParam(
  lensType: LensTypeOption | null,
  category: PhotochromicCategoryOption | null,
): PhotochromicCategoryId | undefined {
  if (lensType?.id === "photochromic" && category) return category.id;
  return undefined;
}

/** The price card the customer picked, kept small enough to live in the request. */
type ChosenOffer = {
  /**
   * What was picked, so the same lens reads as chosen wherever it appears:
   * `tier:premium` from a card, `offer:<id>` from a row of the full list. A
   * row that is also one of the three cards carries both.
   */
  keys: string[];
  tier: string;
  supplier: string;
  line: string;
  coating?: string;
  treatment?: string;
  /**
   * Where the lens comes from, carried through to the salon's email. The whole
   * point of the 2026-09 rework is that the selector answers from the stock
   * catalogue first; a manager reading «Оптимальный — AS Stylis BCT · Crizal
   * Easy Pro, 15 600 ₽» cannot act on that without knowing it is in Moscow.
   */
  availability?: string;
  channel?: string | null;
  priceRub: number | null;
};

/** Is this card or row the one the customer picked? */
function offerIsChosen(chosen: ChosenOffer | null, keys: string[]): boolean {
  return !!chosen && chosen.keys.some((key) => keys.includes(key));
}

/** «ESSILOR» + «AS Stylis», without printing the brand twice. */
export function offerProductName(supplier: string, line: string) {
  // `supplier` is a slug ("zeiss") and `line` usually already opens with the
  // brand ("ZEISS Single Vision…") — printing both gives "zeiss ZEISS …".
  const brand = supplier.toUpperCase();
  return line.toUpperCase().startsWith(brand) ? line : `${brand} ${line}`;
}

/** Coating and treatment as one line; the sheets wrap treatments over newlines. */
export function offerSpecs(coating?: string, treatment?: string) {
  return [coating, treatment?.replace(/\s+/g, " ")].filter(Boolean).join(" · ");
}

/** Flattened for the salon email — the backend reads scalars out of `selection`. */
function formatChosenOffer(offer: ChosenOffer) {
  // Pair first, matching what the card leads with — it is what the customer pays.
  const price =
    offer.priceRub !== null
      ? `${formatPrice(offer.priceRub * 2)} за пару (${formatPrice(offer.priceRub)} за линзу)`
      : "цена по запросу";
  // The coating is what separates two otherwise identical rows of the full
  // list, so a pick made there is ambiguous in the salon's email without it.
  const specs = offerSpecs(offer.coating, offer.treatment);
  const product = offerProductName(offer.supplier, offer.line);
  const stock = offer.availability
    ? `, ${availabilityBadge(offer.availability, offer.channel).label.toLowerCase()}`
    : "";
  return `${offer.tier} — ${product}${specs ? ` · ${specs}` : ""}, ${price}${stock}`;
}

const TIERS: {
  key: keyof LensRecommendResponse["cards"];
  title: string;
  note: string;
}[] = [
  {
    key: "best_price",
    title: "Самый доступный",
    // Not «по всем выбранным параметрам»: «Покрытие» is a preference now, not
    // a filter, so the cheapest fitting lens routinely carries a coating from
    // a different class than the one picked — which is the point, it is how
    // the stock catalogue stopped being thrown away.
    note: "Самая доступная из подходящих позиций",
  },
  {
    key: "optimal",
    title: "Оптимальный",
    note: "Дороже базового — и есть за что",
  },
  {
    key: "premium",
    title: "Премиальный",
    note: "Лучшее из подходящего по выбранным параметрам",
  },
];

/**
 * What a card gives over the cheaper card below it.
 *
 * The server no longer picks the middle and top cards by price alone: a card
 * above the base exists only if the engine can NAME an improvement over it
 * (see o_lens_advantages_over()). These are those names. If the list is empty
 * the card is not shown at all, so «дороже, но лучше» never appears without
 * saying how.
 */
const ADVANTAGE_LABELS: Record<LensAdvantage, string> = {
  coating_tier: "покрытие более высокого класса",
  chosen_tier: "покрытие выбранного класса",
  feature_blue: "защита от синего света",
  feature_driving: "фильтр для вождения",
  surface: "асферический дизайн — тоньше и легче",
  myopia_line: "другая технология контроля миопии — подходящую подберёт специалист",
  stock: "есть на складе — очки будут готовы быстрее",
};

/** «покрытие выбранного класса, защита от синего света» */
function advantageText(items: LensAdvantage[]): string {
  return items.map((item) => ADVANTAGE_LABELS[item]).filter(Boolean).join(", ");
}

/** How many rows one «Показать ещё» adds. The endpoint caps a page at 100. */
const LIST_PAGE_SIZE = 40;

/**
 * A result-step message that is not a list of offers.
 *
 * Every one of these used to be a grey box of prose ending in "отправьте
 * заявку ниже", which reads as a dead end however true it is. Each now names
 * what is actually missing and carries the steps that would change it, so the
 * customer has somewhere to go besides the form.
 */
function ResultNotice({
  title,
  children,
  actions,
}: {
  title: string;
  children: React.ReactNode;
  actions?: { label: string; onClick: () => void }[];
}) {
  return (
    <div className="mt-6 rounded-xl border border-border bg-surface/60 p-4">
      <div className="flex gap-3">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0">
          <p className="text-sm font-medium">{title}</p>
          <div className="mt-1 space-y-2 text-sm leading-relaxed text-muted-foreground">
            {children}
          </div>
        </div>
      </div>
      {!!actions?.length && (
        <div className="mt-3 flex flex-wrap gap-2 sm:ml-7">
          {actions.map(({ label, onClick }) => (
            <button
              key={label}
              type="button"
              onClick={onClick}
              style={{
                transitionDuration: "var(--duration-snap)",
                transitionTimingFunction: "var(--ease-editorial)",
              }}
              className={cn(
                "inline-flex min-h-10 items-center rounded-full border border-border bg-background",
                "px-4 text-xs font-medium transition-[border-color,background-color]",
                "hover:border-foreground/30 hover:bg-surface",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * The design read out of the product name, for the full list's rows.
 *
 * 'unknown' renders as nothing: about a quarter of the catalogue is a bare
 * material name ("PNX", "EYAS", "Orma") whose design the price lists simply do
 * not carry, and a row must not claim one we cannot read.
 */
const DESIGN_LABELS: Record<LensRecommendCard["design"], string> = {
  single: "однофокальные",
  progressive: "прогрессивные",
  office: "офисные",
  bifocal: "бифокальные",
  // Reachable only through «Контроль миопии у ребёнка» — that path already
  // says what these are via the purpose itself, so no row label is needed.
  myopia_control: "",
  unknown: "",
};

/**
 * `availability` is salon|warehouse|order (see _lens.php) and `channel` is
 * which catalogue the offer came from, sklad|rx.
 *
 * Both are needed, which is the point. Reading `availability` alone captioned
 * 105 of the 208 stock rows «Под заказ — рецептурная» — including cards in the
 * owner's own screenshots — because half the stock rows say 'order': the
 * supplier leaves the warehouse cell blank on a product's continuation rows,
 * or fills it with «Италия» / «Европа». Для покупателя обе складские ветки
 * объединены в один статус «В наличии в России».
 *
 * The reference shows a manufacturing time here («Изготовление 3 дня»); the
 * price lists carry no per-product day counts, so this states the stock
 * position instead of inventing numbers.
 */
export function availabilityBadge(
  availability: string,
  channel?: string | null,
): { label: string; good: boolean } {
  switch (availability) {
    case "salon":
      return { label: "Есть в салоне", good: true };
    case "warehouse":
      return { label: "В наличии в России", good: true };
    default:
      return channel === "sklad"
        ? { label: "В наличии в России", good: true }
        : { label: "Рецептурная — изготовление под заказ", good: false };
  }
}

/**
 * `offer.supplier` is what the customer should be told the brand is — see
 * o_lens_offer_brand_of() in _lens_recommend.php. Essilor Group's own
 * consumer brands (Kodak, Mekk, Elements) are real slugs here, not just the
 * four wizard-level brand groups.
 */
const BRAND_DISPLAY_LABELS: Record<string, string> = {
  essilor: "Essilor",
  zeiss: "ZEISS",
  hoya: "HOYA",
  synchrony: "Synchrony",
  kodak: "Kodak",
  mekk: "Mekk",
  elements: "Elements",
};

export function brandDisplayLabel(supplier: string): string {
  return BRAND_DISPLAY_LABELS[supplier] ?? (supplier ? supplier[0].toUpperCase() + supplier.slice(1) : "");
}

/**
 * Full detail for one offer, opened from the «i» next to a card or list row
 * (owner report, 2026-09-01: "можно ли сделать так чтобы когда кликаешь на
 * карточку линзы появлялась информация о линзе?"). Deliberately not the
 * card's own click target — that stays the explicit «Выбрать» CTA, so this
 * detail view is a separate, additive affordance next to it.
 */
export function LensDetailDialog({
  offer,
  onOpenChange,
}: {
  offer: LensRecommendCard | null;
  onOpenChange: (open: boolean) => void;
}) {
  if (!offer) return null;
  const product = offerProductName(offer.supplier, offer.line);
  const stock = availabilityBadge(offer.availability, offer.channel);
  const designLabel = DESIGN_LABELS[offer.design];
  const rows: [string, string][] = [
    ["Бренд", brandDisplayLabel(offer.supplier)],
    ...(offer.index !== null ? ([["Индекс", String(offer.index)]] as [string, string][]) : []),
    ...(offerSpecs(offer.coating, offer.treatment)
      ? ([["Покрытие", offerSpecs(offer.coating, offer.treatment)]] as [string, string][])
      : []),
    ...(designLabel ? ([["Дизайн", designLabel]] as [string, string][]) : []),
    ["Наличие", stock.label],
  ];
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="pr-6 font-serif text-xl leading-snug">{product}</DialogTitle>
          <DialogDescription>
            {offer.lineDescription || "Подробности выбранной позиции."}
          </DialogDescription>
        </DialogHeader>
        <dl className="space-y-2.5 text-sm">
          {rows.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[110px_1fr] gap-3">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        {/* The owner's «Что писать клиенту» for this coating, when she has
            written one — otherwise the coating row above stands on its own. */}
        {offer.customerText && (
          <p className="text-sm leading-relaxed text-muted-foreground">{offer.customerText}</p>
        )}
        {/* Her per-treatment copy (photochromic / tint / polarised). */}
        {offer.treatmentText && (
          <p className="text-sm leading-relaxed text-muted-foreground">{offer.treatmentText}</p>
        )}
        {/* Her per-line «За что доплата» — a value statement for the lens
            itself, distinct from the card's comparative "что даёт доплата". */}
        {offer.lineAdvantage && (
          <p className="text-sm leading-relaxed">
            <span className="font-medium">За что доплата: </span>
            <span className="text-muted-foreground">{offer.lineAdvantage}</span>
          </p>
        )}
        <div className="rounded-lg border border-border bg-surface/50 p-3">
          {offer.retailPriceRub !== null ? (
            <>
              {/* Её 02.10: старую цену перечёркивать, скидочную — ярче. */}
              {offer.priceBeforeDiscountRub !== null && (
                <div className="text-xs text-muted-foreground line-through">
                  {formatPrice(offer.priceBeforeDiscountRub * 2)}
                </div>
              )}
              <div
                className={cn(
                  "font-serif text-xl leading-none",
                  offer.priceBeforeDiscountRub !== null && "mt-0.5 text-brand",
                )}
              >
                {formatPrice(offer.retailPriceRub * 2)}
              </div>
              <div className="mt-1 text-xs text-muted-foreground">
                за пару линз · {formatPrice(offer.retailPriceRub)} за одну
              </div>
              <PriceSavings
                oldPrice={offer.priceBeforeDiscountRub}
                price={offer.retailPriceRub}
                discountPercent={offer.discountPercent}
                quantity={2}
                className="mt-1"
              />
            </>
          ) : (
            <div className="text-sm font-medium text-brand">Цена по запросу</div>
          )}
        </div>
        {offer.needsManagerCheck && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            Совместимость с вашим рецептом подтвердит специалист.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function LensPriceCards({
  chosen,
  onChoose,
  onEditStep,
  rxMode,
  design,
  coatingTier,
  purpose,
  od,
  os,
  lensType,
  photochromicCategory,
  sunVariant,
  thickness,
  brand,
}: {
  chosen: ChosenOffer | null;
  onChoose: (offer: ChosenOffer | null) => void;
  onEditStep: (step: StepId) => void;
  rxMode: RxMode;
  design: DesignOption | null;
  coatingTier: CoatingTierOption | null;
  purpose: PurposeOption | null;
  od: Eye;
  os: Eye;
  lensType: LensTypeOption | null;
  photochromicCategory: PhotochromicCategoryOption | null;
  sunVariant: SunVariantOption | null;
  thickness: ThicknessOption | null;
  brand: BrandOption | null;
}) {
  const [state, setState] = useState<
    | { kind: "idle" | "loading" | "error" }
    | { kind: "loaded"; data: LensRecommendResponse }
  >({ kind: "idle" });

  // Which offer's detail dialog is open, if any — shared by the three tier
  // cards and every row of the full list.
  const [detailOffer, setDetailOffer] = useState<LensRecommendCard | null>(null);

  // «Посмотреть все варианты»: the rows accumulate page by page, so scrolling
  // back up after «Показать ещё» does not lose what was already fetched.
  const [list, setList] = useState<{
    open: boolean;
    rows: LensRecommendCard[];
    total: number;
    sort: LensListSort;
    loading: boolean;
    error: boolean;
  }>({ open: false, rows: [], total: 0, sort: "price_asc", loading: false, error: false });

  const index = thicknessToIndex(thickness);
  // «Рецепта нет» is not a reason to show nothing. That branch still collects
  // «Линзы», «Толщина», «Дизайн», «Бренд» and the tint — five real filters that
  // price perfectly well. What a prescription adds is the manufacturable-range
  // check, so its absence costs a caveat, not the whole result.
  // CYL is optional (owner report, 2026-09-01) — a blank CYL means no
  // cylinder, same as SPH's own "0" would, so it is not a reason to withhold
  // the prescription.
  const hasRx = rxMode === "has" && od.sph !== "" && os.sph !== "";
  // «Минеральные линзы» is a material, not an index: ZEISS prices its glass
  // from 1.5 to 1.9 against the same index field as its plastic, so the query
  // sends material=mineral INSTEAD of an index. This used to be the wizard's
  // one dead end, with a notice claiming the online price list holds no glass
  // — it holds 76 such positions, four of them stock.
  const isMineral = thickness?.id === "mineral";
  // The endpoint needs at least one of: a prescription, an index, a material.
  const canQuery = index !== null || isMineral;

  // The wizard state is frozen on the results step, so the query is captured
  // once. Every later page then pages through exactly the criteria the three
  // cards were priced with, which re-reading the props could not guarantee.
  const queryRef = useRef<LensRecommendQuery | null>(null);
  if (queryRef.current === null) {
    queryRef.current = {
      ...(hasRx
        ? {
            odSph: od.sph,
            odCyl: od.cyl || "0",
            osSph: os.sph,
            osCyl: os.cyl || "0",
          }
        : {}),
      index: index ?? undefined,
      material: isMineral ? "mineral" : undefined,
      lensType: lensType?.id,
      tintCategory: tintCategoryParam(lensType, photochromicCategory),
      sunVariant: lensType?.id === "sun" ? sunVariant?.id : undefined,
      brand: brand && brand.id !== "all" ? brand.id : undefined,
      // «Контроль миопии у ребёнка» narrows to MyoCare through `purpose`
      // alone (see the backend's positive filter). design/coatingTier are
      // auto-set to pseudo objects on that path purely so the wizard has a
      // title to display — sending their ids as real filter params would be
      // wrong (neither is a value the endpoint's design/coatingTier enums
      // accept from outside this one internal path).
      design:
        purpose?.id === "myopia-control"
          ? undefined
          : (design?.id as LensRecommendQuery["design"]),
      coatingTier:
        purpose?.id === "myopia-control" || coatingTier?.id === "native"
          ? undefined
          : (coatingTier?.id as LensRecommendQuery["coatingTier"]),
      purpose: purpose?.id,
    };
  }

  // One controller for the paging requests: a sort flipped twice quickly would
  // otherwise land out of order and show rows from the abandoned order.
  const pageFetch = useRef<AbortController | null>(null);
  useEffect(() => () => pageFetch.current?.abort(), []);

  const loadPage = (offset: number, sort: LensListSort, replace: boolean) => {
    if (!queryRef.current) return;
    pageFetch.current?.abort();
    const controller = new AbortController();
    pageFetch.current = controller;
    setList((prev) => ({ ...prev, loading: true, error: false }));
    fetchLensRecommendation(
      { ...queryRef.current, list: true, offset, limit: LIST_PAGE_SIZE, sort },
      controller.signal,
    )
      .then((data) =>
        setList((prev) => ({
          ...prev,
          loading: false,
          sort,
          total: data.listTotal ?? prev.total,
          rows: replace ? (data.matches ?? []) : [...prev.rows, ...(data.matches ?? [])],
        })),
      )
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.error("[lens-recommend:list]", error);
        setList((prev) => ({ ...prev, loading: false, error: true }));
      });
  };

  // Named, not inlined in the effect, so the error state can offer a retry.
  // A network blip used to end the wizard in a paragraph.
  const cardsFetch = useRef<AbortController | null>(null);
  const loadCards = () => {
    if (!queryRef.current) return;
    cardsFetch.current?.abort();
    const controller = new AbortController();
    cardsFetch.current = controller;
    setState({ kind: "loading" });
    // The first page comes back with the cards. It costs about 12 kB, and it
    // is what lets the button carry the real count and open without a wait.
    fetchLensRecommendation(
      { ...queryRef.current, list: true, limit: LIST_PAGE_SIZE, sort: "price_asc" },
      controller.signal,
    )
      .then((data) => {
        setState({ kind: "loaded", data });
        setList((prev) => ({
          ...prev,
          rows: data.matches ?? [],
          total: data.listTotal ?? 0,
        }));
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.error("[lens-recommend]", error);
        setState({ kind: "error" });
      });
  };

  useEffect(() => {
    if (canQuery) loadCards();
    return () => cardsFetch.current?.abort();
    // The wizard state is frozen while the results step is shown, so fetching
    // once per mount with the values captured here is enough.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (state.kind === "loading" || state.kind === "idle") {
    return (
      <div className="mt-6 grid gap-3 md:grid-cols-3">
        {TIERS.map(({ key, title }) => (
          <article key={key} className="rounded-2xl border border-border bg-card p-5 motion-safe:animate-pulse">
            <h3 className="font-serif text-xl">
              {title}
            </h3>
            <div className="mt-3 h-4 w-3/4 rounded bg-surface" />
            <div className="mt-2 h-4 w-1/2 rounded bg-surface" />
            <div className="mt-4 h-7 w-2/5 rounded bg-surface" />
          </article>
        ))}
      </div>
    );
  }

  if (state.kind !== "loaded") {
    return (
      <ResultNotice
        title="Цены не загрузились"
        actions={[{ label: "Попробовать снова", onClick: loadCards }]}
      >
        <p>
          Не дозвонились до прайса — обычно это связь, а не ваш подбор. Попробуйте ещё раз.
        </p>
        <p>
          Если не получится, отправьте заявку ниже: все выбранные параметры уже собраны, специалист
          рассчитает стоимость и свяжется с вами.
        </p>
      </ResultNotice>
    );
  }

  const { data } = state;
  const shown = TIERS.map(({ key, title, note }) => ({
    key,
    title,
    note,
    card: data.cards[key],
  })).filter((entry): entry is typeof entry & { card: LensRecommendCard } => !!entry.card);

  // Zero cards no longer implies zero offers. The server will not headline a
  // lens it cannot show to be the surface the customer picked, or one it holds
  // off the cards on purpose (an individual design, an uncoated blank), so a
  // query can now match plenty of priced positions and still produce no card
  // — «Толщина 1.74» plus «Сферические» is one real example, 65 offers and no
  // card, because the catalogue has no 1.74 lens anyone calls spherical.
  // Returning the "nothing matched" notice there would hide offers the
  // customer has already been fetched.
  if (shown.length === 0 && list.total > 0) {
    return (
      <div className="mt-8">
        <h2 className="font-serif text-xl">Готовых карточек по этим параметрам нет</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Под ваши параметры подходит {list.total} {pluralOptions(list.total)}, но ни один из них
          нельзя показать как «базовый» или «премиальный» — по этим линзам поставщик не указывает
          дизайн поверхности так, чтобы мы могли обещать именно то, что вы выбрали. Посмотрите
          список целиком или измените шаг «Дизайн».
        </p>
        <div className="mt-4">
          <LensAllOffers
            list={{ ...list, open: true }}
            cards={data.cards}
            chosen={chosen}
            onChoose={onChoose}
            onShowDetail={setDetailOffer}
            onToggle={() => setList((prev) => ({ ...prev, open: !prev.open }))}
            onSort={(sort) => loadPage(0, sort, true)}
            onMore={() => loadPage(list.rows.length, list.sort, false)}
          />
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          Цены ориентировочные; итоговую стоимость пары подтвердит специалист.
        </p>
        <LensDetailDialog
          offer={detailOffer}
          onOpenChange={(open) => !open && setDetailOffer(null)}
        />
      </div>
    );
  }

  if (shown.length === 0) {
    return (
      <ResultNotice
        title="Под эти параметры готовых позиций в прайсе нет"
        actions={[
          { label: "Изменить бренд", onClick: () => onEditStep(7) },
          { label: "Изменить покрытие", onClick: () => onEditStep(6) },
          { label: "Изменить дизайн", onClick: () => onEditStep(5) },
          { label: "Изменить толщину", onClick: () => onEditStep(4) },
          { label: "Изменить тип линз", onClick: () => onEditStep(3) },
        ]}
      >
        <p>
          Чаще всего дело в сочетании: например, выбранный бренд не выпускает такой дизайн в этой
          толщине. Измените один шаг — обычно этого хватает.
        </p>
        <p>
          Или отправьте заявку ниже: специалист подберёт вариант вручную, в том числе из позиций,
          которых нет в онлайн-прайсе.
        </p>
      </ResultNotice>
    );
  }

  return (
    <div className="mt-5">
      {/* These were three identical grey boxes with no hover, no cursor and no
          selected state, so they read as one block of text rather than as three
          offers the customer can choose between. */}
      <h2 className="font-serif text-xl">Подходящие варианты линз</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Выберите вариант — он попадёт в заявку. Цены ориентировочные, указаны за пару.
      </p>

      {/* Named once, here, rather than as an amber badge on all forty rows: with
          no prescription EVERY position is unverified, so a per-row badge would
          carry no information and would drown the one it does carry — the stock
          position. Deliberately not `border-brand`: brand red is the customer's
          own selection, never informational prose. */}
      {data.prescription === null && (
        <details className="group mt-3 rounded-xl border border-border bg-background px-3.5 sm:px-4">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 py-2 text-sm focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-details-marker]:hidden">
            <Info className="size-4 shrink-0 text-brand" aria-hidden />
            <span className="font-medium">Расчёт без рецепта</span>
            <ChevronDown className="ml-auto size-4 shrink-0 group-open:rotate-180" aria-hidden />
          </summary>
          <div className="space-y-2 border-t border-border py-3 text-sm leading-relaxed text-muted-foreground">
              <p>
                Цены посчитаны по параметрам, которые вы выбрали выше. Не хватает только диоптрий:
                без них нельзя проверить, выпускается ли конкретная линза в вашей силе — это
                подтвердит специалист.
              </p>
              <p>
                Если рецепт есть, добавьте его в заявку ниже — расчёт станет точным. Если нет,
                специалист предложит проверку зрения.
              </p>
          </div>
        </details>
      )}
      <div
        role="group"
        aria-label={`Варианты линз: ${shown.length} ${pluralOptions(shown.length)}`}
        // Seven named rows — header, «Линза», specs, price, badges, note, CTA —
        // that each card spans as a subgrid, so every one of those bands lines
        // up across all three cards no matter how long its product name runs.
        // The note row is 1fr, so the slack collects there and the CTAs sit on
        // one line. Mobile keeps the plain flex column: nothing to align when
        // the cards are stacked.
        // Two cards, or one, is now a normal outcome rather than a shortfall:
        // the engine shows a dearer card only when it can say what the extra
        // money buys. So the column count follows the cards instead of leaving
        // a hole where a third one used to be assumed.
        className={cn(
          "mt-3 grid gap-3 lg:grid-rows-[auto_auto_auto_auto_auto_1fr_auto]",
          shown.length >= 3 ? "md:grid-cols-2 lg:grid-cols-3" : shown.length === 2 ? "md:grid-cols-2" : "md:grid-cols-1",
        )}
      >
        {shown.map(({ key, title, note, card }) => {
          // Both identifiers, so picking this lens down in the full list lights
          // its tier card up too — they are the same offer, shown twice.
          const keys = [`tier:${key}`, `offer:${card.id}`];
          const selected = offerIsChosen(chosen, keys);
          const stock = availabilityBadge(card.availability, card.channel);
          const product = offerProductName(card.supplier, card.line);
          return (
            <article
              key={key}
              style={{
                transitionDuration: "var(--duration-snap)",
                transitionTimingFunction: "var(--ease-editorial)",
              }}
              className={cn(
                "flex min-w-0 scroll-mb-24 flex-col rounded-2xl border bg-card p-4 sm:p-5",
                "lg:row-span-7 lg:grid lg:grid-rows-subgrid lg:gap-0",
                "transition-colors motion-reduce:transition-none",
                selected
                  ? "border-brand bg-brand/5"
                  : "border-border hover:border-brand/45",
              )}
            >
              {/* 1 — header. Optional blocks below are rendered even when empty
                  so every card contributes the same seven rows to the subgrid. */}
              <div className="flex items-start justify-between gap-4">
                <h3 className="font-serif text-xl leading-tight">
                  {title}
                </h3>
                <span className="shrink-0 rounded-full border border-border bg-cream px-2.5 py-1 text-xs text-muted-foreground">
                  Индекс <strong className="font-semibold text-foreground">{card.index ?? "—"}</strong>
                </span>
              </div>

              {/* 2 — the product */}
              <div className="mt-4">
                <div className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] text-muted-foreground">
                  Линза
                  <button
                    type="button"
                    aria-label={`Подробнее: ${product}`}
                    onClick={() => setDetailOffer(card)}
                    className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full normal-case tracking-normal text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
                  >
                    <Info className="h-3 w-3" />
                  </button>
                </div>
                <div className="mt-1 text-sm font-medium leading-snug">{product}</div>
                {/* The owner's «Описание для клиента», when she has written one.
                    Stays inside this block so all three cards keep contributing
                    exactly seven rows to the subgrid. */}
                {card.lineDescription && (
                  <div className="mt-1 text-xs leading-snug text-muted-foreground">
                    {card.lineDescription}
                  </div>
                )}
              </div>

              {/* 3 — coating, NAMED as a coating and explained in plain words.
                  Her request, twice: «покрытие нужно разместить под названием
                  линзы и написать что это покрытие, не понятно обывателю что
                  это такое». The explanation is her own «Что писать клиенту»
                  (customerText) — it already reached the API, but until now
                  only the «подробнее» dialog showed it, so the card printed a
                  bare «DuraVision DriveSafe UV» and said nothing. */}
              <div className="mt-1 text-xs text-muted-foreground">
                {/* Her 2026-09-27 note: «Нужно выделить покрытие и прозрачность
                    жирным» — the label stays quiet, the two values the customer
                    is actually comparing are bold. */}
                <div>
                  Покрытие:{" "}
                  <span className="font-medium text-foreground">
                    {card.coating || "без покрытия"}
                  </span>
                  {card.treatment.replace(/\s+/g, " ") && (
                    <>
                      {" · "}
                      <span className="font-medium text-foreground">
                        {card.treatment.replace(/\s+/g, " ")}
                      </span>
                    </>
                  )}
                </div>
                {card.customerText && (
                  <div className="mt-0.5 leading-snug">{card.customerText}</div>
                )}
              </div>

              {/* 4 — price */}
              <div className="mt-4">
                {card.retailPriceRub !== null ? (
                  <>
                    {/* The reference leads with the price of the PAIR — which is
                        what the customer actually pays. Per-lens stays, smaller.
                        Её 02.10: старую цену перечёркивать, скидочную — ярче. */}
                    {card.priceBeforeDiscountRub !== null && (
                      <div className="text-sm text-muted-foreground line-through">
                        {formatPrice(card.priceBeforeDiscountRub * 2)}
                      </div>
                    )}
                    <div
                      className={cn(
                        "font-serif text-[28px] leading-none",
                        card.priceBeforeDiscountRub !== null && "mt-1 text-brand",
                      )}
                    >
                      {formatPrice(card.retailPriceRub * 2)}
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      за пару линз · {formatPrice(card.retailPriceRub)} за одну
                    </div>
                    <PriceSavings
                      oldPrice={card.priceBeforeDiscountRub}
                      price={card.retailPriceRub}
                      discountPercent={card.discountPercent}
                      quantity={2}
                      className="mt-1"
                    />
                  </>
                ) : (
                  <div className="text-sm font-medium text-brand">Цена по запросу</div>
                )}
              </div>

              {/* 5 — stock and fit */}
              <div className="mt-3 flex flex-wrap content-start gap-2">
                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium",
                    stock.good
                      ? "bg-[color-mix(in_oklch,var(--success)_14%,transparent)] text-[oklch(0.45_0.13_150)]"
                      : "bg-amber-50 text-amber-800",
                  )}
                >
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      stock.good ? "bg-[var(--success)]" : "bg-amber-500",
                    )}
                  />
                  {stock.label}
                </span>
                {data.prescription !== null && card.rxFit !== "yes" && (
                  <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800">
                    Совместимость проверит специалист
                  </span>
                )}
              </div>

              {/* 6 — why this card, and on the dearer ones what the extra
                  money buys. The server cannot produce a card above the base
                  without at least one nameable advantage, so this is never the
                  empty «просто лучше» the owner objected to. 1fr row: the slack
                  collects here. */}
              <p className="mt-3 text-xs text-muted-foreground">
                {card.advantagesOver.length > 0
                  ? `Что даёт доплата: ${advantageText(card.advantagesOver)}.`
                  : note}
              </p>

              {/* 7 — an explicit CTA, like the reference's «добавить эти линзы» —
                  a whole-card click target left the action ambiguous. */}
              <button
                type="button"
                aria-pressed={selected}
                onClick={() =>
                  onChoose(
                    selected
                      ? null
                      : {
                          keys,
                          tier: title,
                          supplier: card.supplier,
                          line: card.line,
                          coating: card.coating,
                          treatment: card.treatment,
                          availability: card.availability,
                          channel: card.channel,
                          priceRub: card.retailPriceRub,
                        },
                  )
                }
                style={{
                  transitionDuration: "var(--duration-snap)",
                  transitionTimingFunction: "var(--ease-editorial)",
                }}
                className={cn(
                  "mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold",
                  "transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none",
                  selected
                    ? "bg-brand text-brand-foreground"
                    : "bg-foreground text-background hover:opacity-90",
                )}
              >
                {selected ? (
                  <>
                    <Check className="h-4 w-4" strokeWidth={3} /> Эти линзы выбраны
                  </>
                ) : (
                  "Выбрать эти линзы"
                )}
              </button>
            </article>
          );
        })}
      </div>
      {list.total > shown.length && (
        <LensAllOffers
          list={list}
          cards={data.cards}
          chosen={chosen}
          onChoose={onChoose}
          onShowDetail={setDetailOffer}
          onToggle={() => setList((prev) => ({ ...prev, open: !prev.open }))}
          onSort={(sort) => loadPage(0, sort, true)}
          onMore={() => loadPage(list.rows.length, list.sort, false)}
        />
      )}

      <p className="mt-4 text-xs text-muted-foreground">
        Цены ориентировочные; итоговую стоимость пары подтвердит специалист.
      </p>
      <LensDetailDialog
        offer={detailOffer}
        onOpenChange={(open) => !open && setDetailOffer(null)}
      />
    </div>
  );
}

/* --------------------------- The whole match list --------------------------- */

/**
 * «Посмотреть все варианты (N)» and what it opens.
 *
 * The reference site (masterglasses.ru) puts this under its three offers, and
 * it answers the obvious question the cards raise: the customer has been shown
 * the cheapest fitting lens and one or two rungs above it that are genuinely
 * different, and nothing in between — nor anything the engine could not
 * classify well enough to headline.
 *
 * Rows are deliberately denser than the tier cards — the same information, no
 * tier name, no colour block — so that scanning a few hundred of them stays
 * possible on a phone.
 */
function LensAllOffers({
  list,
  cards,
  chosen,
  onChoose,
  onShowDetail,
  onToggle,
  onSort,
  onMore,
}: {
  list: {
    open: boolean;
    rows: LensRecommendCard[];
    total: number;
    sort: LensListSort;
    loading: boolean;
    error: boolean;
  };
  cards: LensRecommendResponse["cards"];
  chosen: ChosenOffer | null;
  onChoose: (offer: ChosenOffer | null) => void;
  onShowDetail: (offer: LensRecommendCard) => void;
  onToggle: () => void;
  onSort: (sort: LensListSort) => void;
  onMore: () => void;
}) {
  // A row that is also one of the three cards says so, rather than looking
  // like a fourth, unexplained repeat of the same lens.
  const tierOfOffer = new Map<string, string>();
  for (const { key, title } of TIERS) {
    const card = cards[key];
    if (card) tierOfOffer.set(card.id, title);
  }

  const remaining = list.total - list.rows.length;

  return (
    <div className="mt-4">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={list.open}
        aria-controls="lens-all-offers"
        style={{
          transitionDuration: "var(--duration-snap)",
          transitionTimingFunction: "var(--ease-editorial)",
        }}
        className={cn(
          "inline-flex w-full items-center justify-center gap-2 rounded-full border border-border px-5 py-3",
          "text-sm font-semibold transition-[background-color,border-color]",
          "hover:border-foreground/30 hover:bg-surface/60",
        )}
      >
        {list.open ? "Свернуть список" : `Посмотреть все варианты · ${list.total.toLocaleString("ru-RU")}`}
        {list.open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>

      {list.open && (
        <div id="lens-all-offers" className="mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Показано {list.rows.length.toLocaleString("ru-RU")} из{" "}
              {list.total.toLocaleString("ru-RU")}
            </p>
            <div role="group" aria-label="Сортировка" className="flex gap-1">
              {(
                [
                  { id: "price_asc" as const, label: "Сначала дешевле", Icon: ArrowUpNarrowWide },
                  { id: "price_desc" as const, label: "Сначала дороже", Icon: ArrowDownWideNarrow },
                ]
              ).map(({ id, label, Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={list.sort === id}
                  disabled={list.loading}
                  onClick={() => list.sort !== id && onSort(id)}
                  style={{
                    transitionDuration: "var(--duration-snap)",
                    transitionTimingFunction: "var(--ease-editorial)",
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium",
                    "transition-[background-color,border-color,color] disabled:opacity-60",
                    list.sort === id
                      ? "border-foreground bg-foreground text-background"
                      : "border-border text-muted-foreground hover:border-foreground/30",
                  )}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden />
                  {label}
                </button>
              ))}
            </div>
          </div>

          <ul className="mt-3 space-y-2">
            {list.rows.map((offer) => (
              <LensOfferRow
                key={offer.id}
                offer={offer}
                tier={tierOfOffer.get(offer.id)}
                chosen={chosen}
                onChoose={onChoose}
                onShowDetail={onShowDetail}
              />
            ))}
          </ul>

          {list.error && (
            <p className="mt-3 flex gap-2 rounded-xl border border-border bg-surface/60 p-3 text-sm">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
              Не удалось загрузить остальные варианты. Отправьте заявку ниже — специалист подберёт
              вариант вручную.
            </p>
          )}

          {remaining > 0 && (
            <button
              type="button"
              onClick={onMore}
              disabled={list.loading}
              style={{
                transitionDuration: "var(--duration-snap)",
                transitionTimingFunction: "var(--ease-editorial)",
              }}
              className={cn(
                "mt-3 inline-flex w-full items-center justify-center rounded-full border border-border",
                "px-5 py-3 text-sm font-semibold transition-[background-color,border-color]",
                "hover:border-foreground/30 hover:bg-surface/60 disabled:opacity-60",
              )}
            >
              {list.loading
                ? "Загружаем…"
                : `Показать ещё ${Math.min(remaining, LIST_PAGE_SIZE)}`}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * One row of the full list.
 *
 * Stacked on a phone and a single line from `sm:` up. The price leads with the
 * pair, like the tier cards, so the two sets of numbers are comparable at a
 * glance rather than differing by a factor of two.
 */
function LensOfferRow({
  offer,
  tier,
  chosen,
  onChoose,
  onShowDetail,
}: {
  offer: LensRecommendCard;
  tier?: string;
  chosen: ChosenOffer | null;
  onChoose: (offer: ChosenOffer | null) => void;
  onShowDetail: (offer: LensRecommendCard) => void;
}) {
  const keys = tier ? [`offer:${offer.id}`, `tier:${tierKeyOf(tier)}`] : [`offer:${offer.id}`];
  const selected = offerIsChosen(chosen, keys);
  const stock = availabilityBadge(offer.availability, offer.channel);
  const specs = offerSpecs(offer.coating, offer.treatment);
  const designLabel = DESIGN_LABELS[offer.design] ?? "";
  const product = offerProductName(offer.supplier, offer.line);

  return (
    <li>
      <div
        style={{
          transitionDuration: "var(--duration-snap)",
          transitionTimingFunction: "var(--ease-editorial)",
        }}
        className={cn(
          "grid gap-3 rounded-xl border p-3 transition-[border-color,background-color]",
          "sm:grid-cols-[1fr_auto] sm:items-center sm:gap-4 sm:p-4",
          // A tint, not the cards' lift: forty rows rising under the cursor is a
          // different and worse thing. Over a few hundred rows this is also what
          // tells you which one you are on.
          selected
            ? "border-brand bg-brand/5"
            : "border-border hover:border-foreground/30 hover:bg-surface/40",
        )}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {/* Some Essilor lines carry the fitting height inside the product
                name ("… Установочная высота: Regular – 22 мм, …"), which runs a
                row to three lines. Clamped, with the full text on hover and in
                the accessible name of the button below. */}
            <span className="line-clamp-2 text-sm font-medium leading-snug" title={product}>
              {product}
            </span>
            <button
              type="button"
              aria-label={`Подробнее: ${product}`}
              onClick={() => onShowDetail(offer)}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-surface hover:text-foreground"
            >
              <Info className="h-3.5 w-3.5" />
            </button>
            {tier && (
              <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                {tier}
              </span>
            )}
          </div>
          {specs && <p className="mt-1 truncate text-xs text-muted-foreground">{specs}</p>}
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
            {offer.index !== null && <span>индекс {offer.index}</span>}
            {designLabel && (
              <>
                <span aria-hidden>·</span>
                <span>{designLabel}</span>
              </>
            )}
            <span aria-hidden>·</span>
            <span className={cn("inline-flex items-center gap-1", !stock.good && "text-amber-700")}>
              <span
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  stock.good ? "bg-[var(--success)]" : "bg-amber-500",
                )}
              />
              {stock.label}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end sm:gap-2">
          <div className="sm:text-right">
            {offer.retailPriceRub !== null ? (
              <>
                {/* Её 02.10: старую цену перечёркивать, скидочную — ярче. */}
                {offer.priceBeforeDiscountRub !== null && (
                  <div className="text-[11px] text-muted-foreground line-through">
                    {formatPrice(offer.priceBeforeDiscountRub * 2)}
                  </div>
                )}
                <div
                  className={cn(
                    "font-serif text-lg leading-none",
                    offer.priceBeforeDiscountRub !== null && "mt-0.5 text-brand",
                  )}
                >
                  {formatPrice(offer.retailPriceRub * 2)}
                </div>
                <div className="mt-1 whitespace-nowrap text-[11px] text-muted-foreground">
                  за пару · {formatPrice(offer.retailPriceRub)} за одну
                </div>
                <PriceSavings
                  oldPrice={offer.priceBeforeDiscountRub}
                  price={offer.retailPriceRub}
                  discountPercent={offer.discountPercent}
                  quantity={2}
                  className="mt-1"
                />
              </>
            ) : (
              <div className="text-sm font-medium text-brand">Цена по запросу</div>
            )}
          </div>
          <button
            type="button"
            aria-pressed={selected}
            aria-label={`${selected ? "Отменить выбор" : "Выбрать"}: ${product}`}
            onClick={() =>
              onChoose(
                selected
                  ? null
                  : {
                      keys,
                      // A pick made here is not one of the three tiers unless
                      // it happens to be; say which, so the salon's email
                      // reads the same either way.
                      tier: tier ?? "Выбрано из полного списка",
                      supplier: offer.supplier,
                      line: offer.line,
                      coating: offer.coating,
                      treatment: offer.treatment,
                      availability: offer.availability,
                      channel: offer.channel,
                      priceRub: offer.retailPriceRub,
                    },
              )
            }
            style={{
              transitionDuration: "var(--duration-snap)",
              transitionTimingFunction: "var(--ease-editorial)",
            }}
            className={cn(
              "inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-4",
              "sm:min-h-0 sm:py-2",
              "text-xs font-semibold transition-[background-color,color]",
              selected
                ? "bg-brand text-brand-foreground"
                : "bg-foreground text-background hover:opacity-90",
            )}
          >
            {selected ? (
              <>
                <Check className="h-3.5 w-3.5" strokeWidth={3} /> Выбрано
              </>
            ) : (
              "Выбрать"
            )}
          </button>
        </div>
      </div>
    </li>
  );
}

/** The TIERS key behind a tier title, so a row and its card share an identity. */
function tierKeyOf(title: string): string {
  return TIERS.find((tier) => tier.title === title)?.key ?? "";
}
