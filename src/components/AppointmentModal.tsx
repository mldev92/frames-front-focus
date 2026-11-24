import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Calendar as DateCalendar } from "@/components/ui/calendar";
import { SALONS as salons, type VerifiedSalon } from "@/data/contact";
import { cn } from "@/lib/utils";
import { ru } from "date-fns/locale";
import {
  getAppointmentSlots,
  sendAppointmentConfirmationCode,
  submitAppointment,
  verifyAppointmentConfirmationCode,
  type AppointmentData,
  type AppointmentSlot,
} from "@/lib/api/bitrix";
import {
  Check,
  ChevronDown,
  MapPin,
  ArrowRight,
  ArrowLeft,
  CalendarDays,
} from "lucide-react";
import { toast } from "sonner";
import { useCityStore } from "@/lib/store/city";

type AgeType = "adult" | "child";
type ServiceType = "glasses" | "contacts";
type Direction = "forward" | "back";

const STEPS = [
  { label: "Филиал и возраст", img: "/services1_online_appointment_doctor.webp" },
  { label: "Услуга и время", img: "/services3_selection_of_glasses.webp" },
  { label: "Ваши данные", img: "/services2_vision_diagnostics.webp" },
  { label: "Подтверждение", img: "/services1_online_appointment_doctor.webp" },
];

const SERVICES: { id: ServiceType; label: string }[] = [
  { id: "glasses", label: "Подбор очков" },
  { id: "contacts", label: "Подбор МКЛ" },
];

const APPOINTMENT_CLINICS = [
  {
    id: "bardina",
    clinicUid: "04915758-e503-11ef-ba4a-a8a1599d2915",
    label: "Новокузнецк, пр-кт. Бардина, 42 (Дом Быта)",
  },
  {
    id: "zapsibovtsev",
    clinicUid: "4947eacd-e521-11ef-ba4a-a8a1599d2915",
    label: "Новокузнецк, пр-кт. Запсибовцев, 37 (ост. Роддом)",
  },
  {
    id: "shahterov",
    clinicUid: "fc3512dd-e521-11ef-ba4a-a8a1599d2915",
    label: "Новокузнецк, пр-кт. Шахтеров, 12",
  },
  {
    id: "toreza",
    clinicUid: "cd94ba16-e51a-11ef-ba4a-a8a1599d2915",
    label: "Новокузнецк, ул. Тореза, 32 (ост. Рынок)",
  },
  {
    id: "kirochnaya",
    clinicUid: "f5b3c5f1-6529-11ef-9f2f-2cf05d761a4a",
    label: "Санкт-Петербург, ул. Кирочная, 17 (м. Чернышевская)",
  },
] as const;

type AppointmentSalon = VerifiedSalon & {
  appointmentLabel: string;
  clinicUid: string;
};

const APPOINTMENT_SALONS: AppointmentSalon[] = APPOINTMENT_CLINICS.map((clinic) => {
  const salon = salons.find((item) => item.id === clinic.id);
  if (!salon) {
    throw new Error(`Appointment salon not found: ${clinic.id}`);
  }

  return {
    ...salon,
    appointmentLabel: clinic.label,
    clinicUid: clinic.clinicUid,
  };
});

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultService?: ServiceType;
  initialSelection?: { salonId: VerifiedSalon["id"]; ageType: AgeType; service?: ServiceType };
}

export function AppointmentModal({ open, onOpenChange, defaultService = "glasses", initialSelection }: Props) {
  const city = useCityStore((state) => state.city);
  const salonCity = city === "nvk" ? "nk" : "spb";
  const initialAgeType = initialSelection?.ageType ?? "adult";
  const initialService = initialSelection?.service ?? defaultService;
  const initialSalon = initialSelection
    ? APPOINTMENT_SALONS.find((salon) => salon.id === initialSelection.salonId) ?? null
    : null;
  const [step, setStep] = useState(1);
  const [direction, setDirection] = useState<Direction>("forward");

  const [chosenSalon, setChosenSalon] = useState<AppointmentSalon | null>(initialSalon);
  const [ageType, setAgeType] = useState<AgeType>(initialAgeType);
  const [salonOpen, setSalonOpen] = useState(false);

  const [service, setService] = useState<ServiceType>(initialService);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsError, setSlotsError] = useState("");
  const [slots, setSlots] = useState<AppointmentSlot[]>([]);
  const slotsRef = useRef<AppointmentSlot[]>([]);
  const slotsPanelRef = useRef<HTMLDivElement>(null);
  const scrollToSlotsRef = useRef(false);
  const [slotsRefreshSequence, setSlotsRefreshSequence] = useState(0);
  const [availableDateKeyList, setAvailableDateKeyList] = useState<string[]>([]);
  const [selectedDateKey, setSelectedDateKey] = useState("");
  const [requestedDate, setRequestedDate] = useState<{ scope: string; date: string } | null>(null);
  const [selectedSlotId, setSelectedSlotId] = useState("");

  const [lastName, setLastName] = useState("");
  const [firstName, setFirstName] = useState("");
  const [patronymic, setPatronymic] = useState("");
  const [birthDate, setBirthDate] = useState("");
  const [phone, setPhone] = useState("");
  const [comment, setComment] = useState("");
  const [pendingAppointment, setPendingAppointment] = useState<AppointmentData | null>(null);
  const [confirmationCode, setConfirmationCode] = useState("");
  const [confirmationExpiresAt, setConfirmationExpiresAt] = useState(0);
  const [confirmationNow, setConfirmationNow] = useState(() => Math.floor(Date.now() / 1000));
  const [confirmationMessage, setConfirmationMessage] = useState("");
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resendingCode, setResendingCode] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const bookingRequestInFlight = useRef(false);

  const selectedSalon =
    chosenSalon ??
    APPOINTMENT_SALONS.find((salon) => salon.city === salonCity) ??
    APPOINTMENT_SALONS[0];
  const dateScope = `${selectedSalon.clinicUid}|${ageType}|${service}`;
  // Дата из ответа меняет календарь. Повторный запрос нужен только при выборе посетителя.
  const requestedDateKey = requestedDate?.scope === dateScope ? requestedDate.date : undefined;
  const groupedSlots = groupSlotsByDay(slots);
  const selectedGroup =
    groupedSlots.find((group) => group.dateKey === selectedDateKey) ?? groupedSlots[0] ?? null;
  const hasAvailableDates = availableDateKeyList.length > 0;
  // Два врача на одно время: только тогда на кнопке времени нужна подпись с врачом.
  const sharedSlotTimes = new Set(
    (selectedGroup?.slots ?? [])
      .map((slot) => slot.timeBegin)
      .filter((time, index, all) => all.indexOf(time) !== index),
  );
  const availableDateKeys = new Set(availableDateKeyList);
  const availableDates = availableDateKeyList.map(parseAppointmentLocalDate);
  const firstAvailableDate = availableDates[0];
  const lastAvailableDate = availableDates[availableDates.length - 1];
  const selectedDate = selectedDateKey ? parseAppointmentLocalDate(selectedDateKey) : undefined;
  const selectedSlot = slots.find((slot) => slot.id === selectedSlotId) ?? null;
  const birthDateMax = new Date().toISOString().slice(0, 10);
  const confirmationSecondsLeft =
    confirmationExpiresAt > 0 ? Math.max(0, confirmationExpiresAt - confirmationNow) : 0;

  useEffect(() => {
    slotsRef.current = [];
    setSlots([]);
    setAvailableDateKeyList([]);
    setSelectedDateKey("");
    setSelectedSlotId("");
  }, [selectedSalon.id, ageType, service]);

  useEffect(() => {
    slotsRef.current = slots;
  }, [slots]);

  // После выбора даты на телефоне время появляется под календарём — подводим к нему.
  useEffect(() => {
    if (!scrollToSlotsRef.current || slots.length === 0) return;
    scrollToSlotsRef.current = false;
    slotsPanelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [slots]);

  useEffect(() => {
    if (!open || step !== 4 || confirmationExpiresAt <= 0) {
      return;
    }

    setConfirmationNow(Math.floor(Date.now() / 1000));
    const timerId = window.setInterval(() => {
      setConfirmationNow(Math.floor(Date.now() / 1000));
    }, 1000);

    return () => {
      window.clearInterval(timerId);
    };
  }, [confirmationExpiresAt, open, step]);

  useEffect(() => {
    if (!open || (step !== 1 && step !== 2)) {
      return;
    }

    let cancelled = false;
    const isBackgroundRefresh = slotsRef.current.length > 0;
    if (!isBackgroundRefresh) {
      setSlotsLoading(true);
      setSlotsError("");
    }

    getAppointmentSlots({
      clinicUid: selectedSalon.clinicUid,
      ageType,
      serviceCode: service,
      date: requestedDateKey,
      compact: true,
    })
      .then((availability) => {
        if (cancelled) return;
        setAvailableDateKeyList(availability.availableDates);
        setSelectedDateKey(availability.selectedDate);
        setSlots(availability.slots);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (!isBackgroundRefresh) {
          setSlotsError(
            getUserFacingError(
              err,
              "Не удалось загрузить свободное время. Попробуйте ещё раз или позвоните в салон.",
            ),
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSlotsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    ageType,
    open,
    requestedDateKey,
    selectedSalon.clinicUid,
    service,
    slotsRefreshSequence,
    step,
  ]);

  useEffect(() => {
    if (!open || step !== 2) {
      return;
    }

    let lastRefreshAt = 0;
    const refreshVisibleSlots = () => {
      const now = Date.now();
      if (document.visibilityState !== "visible" || now - lastRefreshAt < 1_000) return;
      lastRefreshAt = now;
      setSlotsRefreshSequence((current) => current + 1);
    };
    const timerId = window.setInterval(refreshVisibleSlots, 60_000);

    window.addEventListener("focus", refreshVisibleSlots);
    document.addEventListener("visibilitychange", refreshVisibleSlots);

    return () => {
      window.clearInterval(timerId);
      window.removeEventListener("focus", refreshVisibleSlots);
      document.removeEventListener("visibilitychange", refreshVisibleSlots);
    };
  }, [open, step]);

  function reset() {
    setRequestedDate(null);
    setStep(1);
    setDirection("forward");
    setChosenSalon(initialSalon);
    setAgeType(initialAgeType);
    setSalonOpen(false);
    setService(initialService);
    setSlotsLoading(false);
    setSlotsError("");
    slotsRef.current = [];
    setSlots([]);
    setAvailableDateKeyList([]);
    setSelectedDateKey("");
    setSelectedSlotId("");
    setLastName("");
    setFirstName("");
    setPatronymic("");
    setBirthDate("");
    setPhone("");
    setComment("");
    setPendingAppointment(null);
    setConfirmationCode("");
    setConfirmationExpiresAt(0);
    setConfirmationNow(Math.floor(Date.now() / 1000));
    setConfirmationMessage("");
    setSent(false);
    setSubmitting(false);
    setResendingCode(false);
    setVerifyingCode(false);
  }

  function handleClose(o: boolean) {
    onOpenChange(o);
    if (!o) setTimeout(reset, 350);
  }

  function go(next: number) {
    setDirection(next > step ? "forward" : "back");
    setStep(next);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (bookingRequestInFlight.current || sent) return;

    if (!selectedSlot) {
      toast.error("Выберите свободное время на предыдущем шаге.");
      go(2);
      return;
    }

    const normalizedPhone = normalizeRussianPhone(phone);
    if (!normalizedPhone) {
      toast.error("Введите телефон в формате +7 (___) ___-__-__.");
      return;
    }

    const appointmentPayload: AppointmentData = {
      name: firstName.trim(),
      lastName: lastName.trim(),
      patronymic: patronymic.trim() || undefined,
      phone: normalizedPhone,
      dob: birthDate || undefined,
      salon: selectedSalon.appointmentLabel,
      service: selectedSlot.serviceName,
      comment: comment.trim() || undefined,
      clinicUid: selectedSlot.clinicUid,
      specialty: selectedSlot.specialty,
      specialtyUid: selectedSlot.specialtyUid,
      serviceUid: selectedSlot.serviceUid,
      serviceDuration: selectedSlot.serviceDuration,
      doctorName: selectedSlot.doctorName,
      refUid: selectedSlot.refUid,
      orderDate: selectedSlot.orderDate,
      timeBegin: selectedSlot.timeBegin,
      timeEnd: selectedSlot.timeEnd,
    };

    bookingRequestInFlight.current = true;
    setSubmitting(true);
    try {
      const confirmation = await sendAppointmentConfirmationCode({
        phone: normalizedPhone,
      });
      setPendingAppointment(appointmentPayload);

      if (!confirmation.confirmationRequired) {
        await submitAppointment(appointmentPayload);
        setSent(true);
        go(4);
        setTimeout(() => handleClose(false), 2800);
        return;
      }

      setConfirmationCode("");
      setConfirmationExpiresAt(confirmation.timeExpires ?? 0);
      setConfirmationNow(Math.floor(Date.now() / 1000));
      setConfirmationMessage(confirmation.message ?? "");
      go(4);
    } catch (err: unknown) {
      toast.error(
        getUserFacingError(
          err,
          "Не удалось оформить запись. Попробуйте ещё раз или позвоните нам напрямую.",
        ),
      );
    } finally {
      bookingRequestInFlight.current = false;
      setSubmitting(false);
    }
  }

  async function handleResendCode() {
    if (bookingRequestInFlight.current || confirmationSecondsLeft > 0 || sent) return;

    const normalizedPhone = pendingAppointment?.phone ?? normalizeRussianPhone(phone);
    if (!normalizedPhone) {
      toast.error("Сначала укажите корректный номер телефона.");
      go(3);
      return;
    }

    bookingRequestInFlight.current = true;
    setResendingCode(true);
    try {
      const confirmation = await sendAppointmentConfirmationCode({
        phone: normalizedPhone,
      });
      setConfirmationCode("");
      setConfirmationExpiresAt(confirmation.timeExpires ?? 0);
      setConfirmationNow(Math.floor(Date.now() / 1000));
      setConfirmationMessage(confirmation.message ?? "Новый код отправлен.");
      toast.success("Код подтверждения отправлен повторно.");
    } catch (err: unknown) {
      toast.error(
        getUserFacingError(err, "Не удалось отправить код повторно. Попробуйте ещё раз."),
      );
    } finally {
      bookingRequestInFlight.current = false;
      setResendingCode(false);
    }
  }

  async function handleConfirmSubmit(e: FormEvent) {
    e.preventDefault();
    if (bookingRequestInFlight.current || sent) return;

    if (!pendingAppointment) {
      toast.error("Данные записи не найдены. Заполните форму ещё раз.");
      go(3);
      return;
    }

    const code = confirmationCode.replace(/\D/g, "").slice(0, 4);
    if (code.length !== 4) {
      toast.error("Введите 4-значный код из СМС.");
      return;
    }

    bookingRequestInFlight.current = true;
    setVerifyingCode(true);
    try {
      const confirmation = await verifyAppointmentConfirmationCode({ code });
      if (!confirmation.verified) {
        toast.error("Не удалось подтвердить код. Проверьте СМС и попробуйте ещё раз.");
        return;
      }
      await submitAppointment(pendingAppointment);
      setSent(true);
      setConfirmationMessage("");
      setTimeout(() => handleClose(false), 2800);
    } catch (err: unknown) {
      toast.error(
        getUserFacingError(err, "Не удалось подтвердить код. Проверьте СМС и попробуйте ещё раз."),
      );
    } finally {
      bookingRequestInFlight.current = false;
      setVerifyingCode(false);
    }
  }

  const slideIn =
    direction === "forward"
      ? "animate-in fade-in-0 slide-in-from-right-4 duration-400"
      : "animate-in fade-in-0 slide-in-from-left-4 duration-400";

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className="max-h-[calc(100dvh-32px)] p-0 gap-0 overflow-hidden border-0 rounded-[1.5rem] md:rounded-[2rem] shadow-xl bg-background [&>button]:text-white md:[&>button]:text-foreground"
        style={{ maxWidth: "1088px", width: "calc(100vw - 32px)" }}
      >
        <DialogTitle className="sr-only">Онлайн-запись к врачу</DialogTitle>

        <div className="flex h-[calc(100dvh-32px)] max-h-[calc(100dvh-32px)] w-full min-w-0 flex-col overflow-hidden md:h-auto md:min-h-[min(620px,calc(100dvh-32px))] md:flex-row">
          <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_84px] items-center gap-3 bg-ink py-3 pl-4 pr-11 text-white md:flex md:w-[320px] md:flex-col md:items-stretch md:justify-between md:gap-4 md:overflow-y-auto md:p-6 lg:p-8">
            <div>
              <div className="md:hidden">
                <div className="text-[11px] font-semibold text-white/75">Шаг {step} из {STEPS.length}</div>
                <div className="mt-1 font-serif leading-tight">{STEPS[step - 1].label}</div>
              </div>
              <h2 className="hidden font-serif text-3xl leading-tight md:block">Запись к&nbsp;врачу</h2>
              <DialogDescription className="sr-only md:not-sr-only md:mt-3 md:text-sm md:leading-relaxed md:text-white">
                Выберите филиал, услугу и время. Если потребуется подтверждение, мы отправим код из СМС.
                Результат записи появится здесь.
              </DialogDescription>
            </div>

            <img
              src={STEPS[step - 1].img}
              alt=""
              className="aspect-[16/10] max-h-[56px] w-full shrink-0 rounded-lg bg-white/5 object-contain md:max-h-[150px] md:rounded-xl"
            />

            <div className="hidden space-y-4 md:block">
              {STEPS.map((item, index) => {
                const idx = index + 1;
                const done = step > idx;
                const active = step === idx;
                return (
                  <div key={item.label} className="flex items-center gap-4">
                    <div
                      className={cn(
                        "flex h-9 w-9 items-center justify-center rounded-full border text-[11px] font-semibold transition-all duration-300",
                        active &&
                          "border-brand bg-brand text-white shadow-[0_0_20px_oklch(0.55_0.18_28/0.45)]",
                        done && "border-white bg-white text-ink",
                        !active && !done && "border-white/25 bg-transparent text-white/40",
                      )}
                    >
                      {done ? <Check className="h-3.5 w-3.5" /> : idx}
                    </div>
                    <div
                      className={cn(
                        "flex flex-col transition-opacity duration-300",
                        !active && !done && "opacity-40",
                      )}
                    >
                      <span className="text-[13px] font-medium text-white leading-tight">
                        {item.label}
                      </span>
                      <span className="text-[9px] uppercase tracking-[0.18em] text-white/45 mt-0.5">
                        Шаг 0{idx}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="relative flex w-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-cream">
            <div className="flex-1 min-h-0 min-w-0 overflow-x-hidden overflow-y-auto">
              {step === 1 && (
                <div
                  key="step-1"
                  className={cn(
                    "min-h-full w-full min-w-0 px-4 py-6 sm:px-6 sm:py-8 md:p-10 flex flex-col",
                    slideIn,
                  )}
                >
                  <div className="flex-1 flex flex-col justify-center gap-10 max-w-[440px] w-full mx-auto">
                    <div className="space-y-3">
                      <FieldLabel>Выберите филиал</FieldLabel>
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setSalonOpen((value) => !value)}
                          className="w-full min-w-0 overflow-hidden bg-background border border-border rounded-xl pl-11 pr-10 py-4 text-left shadow-xs hover:border-brand/40 focus:outline-none focus:ring-2 focus:ring-brand/15 focus:border-brand transition-all"
                        >
                          <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-brand" />
                          <span className="block text-[14px] text-foreground truncate">
                            {selectedSalon.appointmentLabel}
                          </span>
                          <ChevronDown
                            className={cn(
                              "absolute right-4 top-1/2 -translate-y-1/2 h-4 w-4 text-foreground/30 transition-transform duration-200",
                              salonOpen && "rotate-180",
                            )}
                          />
                        </button>
                        {salonOpen && (
                          <div className="absolute left-0 right-0 top-full mt-2 bg-background border border-border rounded-xl shadow-lg z-30 overflow-hidden animate-in fade-in-0 zoom-in-95 duration-150">
                            {APPOINTMENT_SALONS.map((salon) => (
                              <button
                                key={salon.id}
                                type="button"
                                onClick={() => {
                                  setChosenSalon(salon);
                                  setSalonOpen(false);
                                }}
                                className={cn(
                                  "w-full text-left text-sm px-4 py-3 transition-colors hover:bg-muted flex items-center justify-between gap-3",
                                  salon.id === selectedSalon.id && "bg-muted",
                                )}
                              >
                                <span className="min-w-0 truncate">{salon.appointmentLabel}</span>
                                {salon.id === selectedSalon.id && (
                                  <Check className="h-3.5 w-3.5 text-brand shrink-0" />
                                )}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 px-1 text-[11px] text-foreground/55">
                        <span className="h-1.5 w-1.5 rounded-full bg-success" />
                        <span>
                          {selectedSalon.metro ? (
                            <>м.&nbsp;{selectedSalon.metro}</>
                          ) : (
                            selectedSalon.cityLabel
                          )}
                          {" · "}Сегодня до&nbsp;{selectedSalon.closesAt}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <FieldLabel>Тип записи</FieldLabel>
                      <div className="grid min-w-0 grid-cols-1 gap-3 min-[360px]:grid-cols-2">
                        {(["adult", "child"] as AgeType[]).map((value) => (
                          <ChoiceCard
                            key={value}
                            selected={ageType === value}
                            onClick={() => setAgeType(value)}
                            eyebrow={value === "adult" ? "Для себя" : "С ребёнком"}
                            title={value === "adult" ? "Взрослый (18+)" : "Детский (0–17)"}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <Footer>
                    <PrimaryButton onClick={() => go(2)}>Продолжить</PrimaryButton>
                  </Footer>
                </div>
              )}

              {step === 2 && (
                <div
                  key="step-2"
                  className={cn(
                    "flex h-full min-h-0 w-full min-w-0 flex-col px-4 pb-4 pt-4 sm:px-6 sm:py-8 md:p-10",
                    slideIn,
                  )}
                >
                  <div className="flex-1 min-h-0 overflow-y-auto pr-1">
                    <div className="mx-auto flex w-full max-w-[720px] flex-col gap-6 pb-2">
                      <div className="space-y-3">
                        <FieldLabel>Выберите услугу</FieldLabel>
                        <div className="grid grid-cols-2 gap-3">
                          {SERVICES.map((item) => (
                            <ChoiceCard
                              key={item.id}
                              selected={service === item.id}
                              onClick={() => setService(item.id)}
                              title={item.label}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="space-y-3">
                        <FieldLabel>Свободное время</FieldLabel>

                        {slotsLoading && !hasAvailableDates && (
                          <div className="rounded-2xl border border-border bg-background p-5 text-sm text-foreground/60">
                            Загружаем доступное время...
                          </div>
                        )}

                        {!slotsLoading && slotsError && !hasAvailableDates && (
                          <div className="rounded-2xl border border-destructive/20 bg-destructive/5 p-5 text-sm text-destructive">
                            {slotsError}
                          </div>
                        )}

                        {!slotsLoading && !slotsError && !hasAvailableDates && (
                          <div className="rounded-2xl border border-border bg-background p-5 text-sm text-foreground/60">
                            Для выбранного филиала и типа записи пока нет свободных слотов.
                            Попробуйте другой филиал или позвоните нам.
                          </div>
                        )}

                        {hasAvailableDates && (
                          <div className="space-y-4">
                            <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(280px,0.85fr)_minmax(0,1.15fr)] lg:items-start">
                              <div className="min-w-0 space-y-3">
                                <div>
                                  <FieldLabel>Выберите дату</FieldLabel>
                                  <p className="text-[11px] leading-relaxed text-foreground/45">
                                    Доступные дни выделены. Между месяцами можно переключаться
                                    стрелками.
                                  </p>
                                </div>
                                <DateCalendar
                                  mode="single"
                                  locale={ru}
                                  selected={selectedDate}
                                  defaultMonth={selectedDate ?? firstAvailableDate}
                                  startMonth={firstAvailableDate}
                                  endMonth={lastAvailableDate}
                                  disabled={(date) =>
                                    !availableDateKeys.has(formatAppointmentDateKey(date))
                                  }
                                  modifiers={{ available: availableDates }}
                                  modifiersClassNames={{
                                    available:
                                      "[&_button]:font-semibold [&_button]:text-foreground [&_button]:ring-1 [&_button]:ring-brand/25 [&_button]:bg-brand/5",
                                  }}
                                  onSelect={(date) => {
                                    if (!date) return;
                                    slotsRef.current = [];
                                    setSlots([]);
                                    const dateKey = formatAppointmentDateKey(date);
                                    setSelectedDateKey(dateKey);
                                    setRequestedDate({ scope: dateScope, date: dateKey });
                                    setSelectedSlotId("");
                                    scrollToSlotsRef.current = true;
                                  }}
                                  className="w-full rounded-[1.5rem] border border-border bg-background p-3 [--cell-size:2.35rem]"
                                  classNames={{
                                    root: "w-full",
                                    months: "relative flex w-full flex-col gap-4",
                                    month: "flex w-full flex-col gap-4",
                                  }}
                                />
                              </div>

                              <div
                                ref={slotsPanelRef}
                                className="min-w-0 scroll-mt-1 rounded-[1.5rem] border border-border bg-background p-4"
                              >
                                <div className="mb-3 flex items-center gap-2 text-[12px] font-semibold text-foreground/65">
                                  <CalendarDays className="h-4 w-4 text-brand" />
                                  <span>
                                    {selectedGroup?.label ??
                                      (selectedDate ? formatSlotDay(selectedDateKey) : "Время приёма")}
                                  </span>
                                </div>

                                {slotsLoading && !selectedGroup && (
                                  <div className="text-sm text-foreground/60">
                                    Загружаем время...
                                  </div>
                                )}

                                {!slotsLoading && slotsError && !selectedGroup && (
                                  <div className="text-sm text-destructive">{slotsError}</div>
                                )}

                                {selectedGroup && (
                                  <>
                                    <div className="grid grid-cols-3 gap-2">
                                      {selectedGroup.slots.map((slot) => {
                                        const selected = slot.id === selectedSlotId;
                                        const sharedTime = sharedSlotTimes.has(slot.timeBegin);
                                        return (
                                          <button
                                            key={slot.id}
                                            type="button"
                                            onClick={() => setSelectedSlotId(slot.id)}
                                            aria-pressed={selected}
                                            className={cn(
                                              "min-w-0 rounded-xl border px-1 py-2.5 text-center text-[15px] font-semibold tabular-nums transition-colors",
                                              selected
                                                ? "border-brand bg-brand text-brand-foreground shadow-sm"
                                                : "border-border text-foreground hover:border-brand/35 hover:bg-muted/50",
                                            )}
                                          >
                                            {formatSlotTime(slot.timeBegin)}
                                            {sharedTime && (
                                              <span className="mt-0.5 block truncate text-[10px] font-normal opacity-70">
                                                {slot.doctorName}
                                              </span>
                                            )}
                                          </button>
                                        );
                                      })}
                                    </div>
                                    {selectedSlot && selectedGroup.slots.includes(selectedSlot) && (
                                      <div className="mt-3 text-[12px] text-foreground/60">
                                        {formatSlotTime(selectedSlot.timeBegin)} ·{" "}
                                        {selectedSlot.doctorName}
                                        {" · "}
                                        {selectedSlot.servicePrice !== null
                                          ? formatPrice(selectedSlot.servicePrice)
                                          : "Запись"}
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <Footer className="mt-3 shrink-0 border-t border-black/5 bg-cream pt-3 md:mt-4 md:pt-4">
                    <SecondaryButton onClick={() => go(1)}>
                      <ArrowLeft className="h-4 w-4" /> Назад
                    </SecondaryButton>
                    <PrimaryButton onClick={() => go(3)} disabled={!selectedSlot || slotsLoading}>
                      Продолжить
                    </PrimaryButton>
                  </Footer>
                </div>
              )}

              {step === 3 && (
                <div
                  key="step-3"
                  className={cn(
                    "min-h-full w-full min-w-0 px-4 py-6 sm:px-6 sm:py-8 md:p-10 flex flex-col",
                    slideIn,
                  )}
                >
                  <form
                    onSubmit={handleSubmit}
                    className="flex-1 flex flex-col gap-4 max-w-[500px] w-full mx-auto"
                  >
                    {selectedSlot && (
                      <div className="rounded-[1.5rem] border border-border bg-background px-4 py-4 text-sm text-foreground/70">
                        <div className="font-semibold text-foreground">
                          {selectedSalon.appointmentLabel}
                        </div>
                        <div className="mt-1">{selectedSlot.serviceName}</div>
                        <div className="mt-2 text-[12px] text-foreground/55">
                          {formatSlotDay(selectedSlot.timeBegin)} ·{" "}
                          {formatSlotTime(selectedSlot.timeBegin)} · {selectedSlot.doctorName}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <InlineField
                        id="ap-ln"
                        label="Фамилия *"
                        placeholder="Иванов"
                        value={lastName}
                        onChange={setLastName}
                        required
                        autoComplete="family-name"
                      />
                      <InlineField
                        id="ap-fn"
                        label="Имя *"
                        placeholder="Иван"
                        value={firstName}
                        onChange={setFirstName}
                        required
                        autoComplete="given-name"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <InlineField
                        id="ap-pn"
                        label="Отчество (необязательно)"
                        placeholder="Иванович"
                        value={patronymic}
                        onChange={setPatronymic}
                        autoComplete="additional-name"
                      />
                      <InlineField
                        id="ap-bd"
                        label="Дата рождения"
                        placeholder="Выберите дату"
                        value={birthDate}
                        onChange={setBirthDate}
                        type="date"
                        max={birthDateMax}
                      />
                    </div>
                    <InlineField
                      id="ap-ph"
                      label="Телефон *"
                      placeholder="+7 (___) ___-__-__"
                      value={phone}
                      onChange={(value) => setPhone(formatRussianPhone(value))}
                      required
                      type="tel"
                      inputMode="tel"
                      maxLength={18}
                      autoComplete="tel"
                    />
                    <div>
                      <FieldLabel htmlFor="ap-cm">Комментарий (необязательно)</FieldLabel>
                      <textarea
                        id="ap-cm"
                        placeholder="Например: удобнее после 18:00"
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        rows={2}
                        className="w-full bg-background border border-border rounded-xl py-3 px-4 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-brand/15 focus:border-brand transition-all shadow-xs"
                      />
                    </div>

                    <Footer>
                      <SecondaryButton onClick={() => go(2)} disabled={submitting}>
                        <ArrowLeft className="h-4 w-4" /> Назад
                      </SecondaryButton>
                      <PrimaryButton type="submit" disabled={submitting}>
                        {submitting ? "Отправляем код..." : "Получить код"}
                      </PrimaryButton>
                    </Footer>

                    <p className="text-[10.5px] text-foreground/40 leading-relaxed text-center -mt-1">
                      Отправляя данные, вы соглашаетесь с{" "}
                      <a
                        href="/politika-konfidentsialnosti"
                        className="underline hover:text-foreground transition-colors"
                      >
                        политикой конфиденциальности
                      </a>
                      .
                    </p>
                  </form>
                </div>
              )}

              {step === 4 && (
                <div
                  key="step-4"
                  className={cn(
                    "min-h-full w-full min-w-0 px-4 py-6 sm:px-6 sm:py-8 md:p-10 flex flex-col",
                    slideIn,
                  )}
                >
                  {sent ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center gap-4 px-4">
                      <div className="h-16 w-16 rounded-full bg-brand/10 border-2 border-brand/30 grid place-items-center">
                        <Check className="h-7 w-7 text-brand" />
                      </div>
                      <h3 className="font-serif text-2xl">Запись оформлена</h3>
                      <p className="text-[13px] text-foreground/55 leading-relaxed max-w-[320px]">
                        {selectedSlot
                          ? `Слот ${formatSlotDay(selectedSlot.timeBegin)} в ${formatSlotTime(selectedSlot.timeBegin)} сохранён в системе.`
                          : "Мы сохранили вашу запись в системе."}
                      </p>
                    </div>
                  ) : (
                    <form
                      onSubmit={handleConfirmSubmit}
                      className="flex-1 flex flex-col gap-4 max-w-[500px] w-full mx-auto"
                    >
                      {selectedSlot && (
                        <div className="rounded-[1.5rem] border border-border bg-background px-4 py-4 text-sm text-foreground/70">
                          <div className="font-semibold text-foreground">
                            {selectedSalon.appointmentLabel}
                          </div>
                          <div className="mt-1">{selectedSlot.serviceName}</div>
                          <div className="mt-2 text-[12px] text-foreground/55">
                            {formatSlotDay(selectedSlot.timeBegin)} ·{" "}
                            {formatSlotTime(selectedSlot.timeBegin)} · {selectedSlot.doctorName}
                          </div>
                        </div>
                      )}

                      <div className="rounded-[1.5rem] border border-brand/15 bg-background px-4 py-4">
                        <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-foreground/45">
                          Подтверждение по телефону
                        </div>
                        <div className="mt-2 text-sm leading-relaxed text-foreground/70">
                          Мы отправили код подтверждения на номер{" "}
                          <span className="font-semibold text-foreground">{phone}</span>.
                        </div>
                        {confirmationMessage && (
                          <div role="status" className="mt-3 text-[12px] text-foreground/70">
                            {confirmationMessage}
                          </div>
                        )}
                      </div>

                      <div>
                        <FieldLabel htmlFor="ap-code">Код из СМС *</FieldLabel>
                        <input
                          id="ap-code"
                          type="tel"
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          placeholder="1234"
                          value={confirmationCode}
                          onChange={(e) =>
                            setConfirmationCode(e.target.value.replace(/\D/g, "").slice(0, 4))
                          }
                          maxLength={4}
                          className="w-full bg-background border border-border rounded-xl py-3 px-4 text-center text-xl tracking-[0.35em] focus:outline-none focus:ring-2 focus:ring-brand/15 focus:border-brand transition-all shadow-xs"
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.25rem] border border-border bg-background px-4 py-3 text-[12px] text-foreground/60">
                        <div>
                          <p className="font-semibold text-foreground">Не пришло СМС?</p>
                          <p className="mt-1">
                            {confirmationSecondsLeft > 0
                              ? `Повторная отправка через ${formatConfirmationTimer(confirmationSecondsLeft)}`
                              : "Запросите новый код."}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleResendCode}
                          disabled={confirmationSecondsLeft > 0 || resendingCode || verifyingCode}
                          className={cn(
                            "font-semibold transition-colors",
                            confirmationSecondsLeft > 0 || resendingCode || verifyingCode
                              ? "text-foreground/30"
                              : "text-brand hover:text-brand/80",
                          )}
                        >
                          {resendingCode ? "Отправляем..." : "Отправить СМС повторно"}
                        </button>
                      </div>

                      <Footer>
                        <SecondaryButton onClick={() => go(3)} disabled={verifyingCode || resendingCode}>
                          <ArrowLeft className="h-4 w-4" /> Назад
                        </SecondaryButton>
                        <PrimaryButton type="submit" disabled={verifyingCode || resendingCode}>
                          {verifyingCode ? "Подтверждаем..." : "Подтвердить и записаться"}
                        </PrimaryButton>
                      </Footer>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function groupSlotsByDay(slots: AppointmentSlot[]) {
  const groups = new Map<string, AppointmentSlot[]>();
  for (const slot of slots) {
    const dateKey = slot.orderDate.slice(0, 10);
    const existing = groups.get(dateKey) ?? [];
    existing.push(slot);
    groups.set(dateKey, existing);
  }

  return Array.from(groups.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([dateKey, daySlots]) => ({
      dateKey,
      label: formatSlotDay(dateKey),
      slots: daySlots,
    }));
}

function normalizeRussianPhone(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 10) {
    return `+7${digits}`;
  }
  if (digits.length === 11 && (digits.startsWith("7") || digits.startsWith("8"))) {
    return `+7${digits.slice(1)}`;
  }
  return null;
}

function formatRussianPhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";

  let normalized = digits;
  if (normalized.length === 1 && normalized !== "7" && normalized !== "8") {
    normalized = `7${normalized}`;
  } else if (normalized.startsWith("8")) {
    normalized = `7${normalized.slice(1)}`;
  } else if (!normalized.startsWith("7")) {
    normalized = `7${normalized}`;
  }

  normalized = normalized.slice(0, 11);
  const local = normalized.slice(1);
  const parts = [local.slice(0, 3), local.slice(3, 6), local.slice(6, 8), local.slice(8, 10)];

  let formatted = "+7";
  if (parts[0]) formatted += ` (${parts[0]}`;
  if (parts[0]?.length === 3) formatted += ")";
  if (parts[1]) formatted += ` ${parts[1]}`;
  if (parts[2]) formatted += `-${parts[2]}`;
  if (parts[3]) formatted += `-${parts[3]}`;
  return formatted;
}

function formatSlotDay(isoDate: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(parseAppointmentLocalDate(isoDate));
}

function formatSlotTime(isoDate: string): string {
  return new Intl.DateTimeFormat("ru-RU", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(parseAppointmentLocalDate(isoDate));
}

function parseAppointmentLocalDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(value);
  if (!match) return new Date(Number.NaN);

  return new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4] ?? 12),
    Number(match[5] ?? 0),
    Number(match[6] ?? 0),
  );
}

function formatAppointmentDateKey(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function formatPrice(value: number): string {
  if (value <= 0) return "Бесплатно";
  return `${new Intl.NumberFormat("ru-RU").format(value)} ₽`;
}

function formatConfirmationTimer(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function getUserFacingError(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    const message = error.message.trim();
    if (message) {
      return message;
    }
  }

  return fallback;
}

function FieldLabel({ children, htmlFor }: { children: ReactNode; htmlFor?: string }) {
  return (
    <label
      htmlFor={htmlFor}
      className="block text-[10px] font-bold uppercase tracking-[0.2em] text-foreground/45 mb-2"
    >
      {children}
    </label>
  );
}

function InlineField({
  id,
  label,
  placeholder,
  value,
  onChange,
  required,
  type = "text",
  inputMode,
  maxLength,
  max,
  autoComplete,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  type?: string;
  inputMode?: HTMLAttributes<HTMLInputElement>["inputMode"];
  maxLength?: number;
  max?: string;
  autoComplete?: string;
}) {
  return (
    <div>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <input
        id={id}
        type={type}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        inputMode={inputMode}
        maxLength={maxLength}
        max={max}
        autoComplete={autoComplete}
        className="w-full bg-background border border-border rounded-xl py-3 px-4 text-sm focus:outline-none focus:ring-2 focus:ring-brand/15 focus:border-brand transition-all shadow-xs"
      />
    </div>
  );
}

function ChoiceCard({
  selected,
  onClick,
  eyebrow,
  title,
}: {
  selected: boolean;
  onClick: () => void;
  eyebrow?: string;
  title: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "relative min-w-0 text-left p-4 sm:p-5 rounded-[1.25rem] transition-all duration-300 active:scale-[0.98] hover:-translate-y-0.5",
        selected
          ? "bg-ink text-primary-foreground shadow-md"
          : "bg-background border border-border hover:border-brand/30 hover:shadow-sm",
      )}
    >
      {eyebrow && (
        <div
          className={cn(
            "text-[10px] uppercase tracking-[0.18em] font-semibold mb-1.5",
            selected ? "text-white/55" : "text-foreground/45",
          )}
        >
          {eyebrow}
        </div>
      )}
      <div
        className={cn(
          "text-[14px] font-medium leading-snug",
          selected ? "text-white" : "text-foreground",
        )}
      >
        {title}
      </div>
      {selected && (
        <div className="absolute top-3 right-3 h-5 w-5 rounded-full bg-brand grid place-items-center">
          <Check className="h-3 w-3 text-white" strokeWidth={3} />
        </div>
      )}
    </button>
  );
}

function Footer({ children, className }: { children: ReactNode; className?: string }) {
  const count = Array.isArray(children) ? children.length : 1;
  return (
    <div
      className={cn("mt-8 grid gap-3", className)}
      style={{ gridTemplateColumns: count === 1 ? "1fr" : "auto 1fr" }}
    >
      {children}
    </div>
  );
}

function PrimaryButton({
  children,
  onClick,
  type = "button",
  disabled,
}: {
  children: ReactNode;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "group w-full inline-flex items-center justify-center gap-2 rounded-2xl py-4 text-[14px] font-semibold transition-all duration-300",
        disabled
          ? "bg-muted text-muted-foreground cursor-not-allowed"
          : "bg-brand text-brand-foreground hover:-translate-y-0.5 shadow-[0_12px_32px_-10px_oklch(0.55_0.18_28/0.5)] hover:shadow-[0_16px_36px_-10px_oklch(0.55_0.18_28/0.55)]",
      )}
    >
      <span>{children}</span>
      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
    </button>
  );
}

function SecondaryButton({
  children,
  onClick,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-2xl border bg-background px-5 py-4 text-[13px] font-medium transition-colors",
        disabled
          ? "border-border text-foreground/30 cursor-not-allowed"
          : "border-border text-foreground/70 hover:text-foreground hover:border-foreground/40",
      )}
    >
      {children}
    </button>
  );
}
