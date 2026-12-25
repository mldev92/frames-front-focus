import { useEffect, useState } from "react";
import { createFileRoute, useLocation } from "@tanstack/react-router";
import { AppointmentModal } from "@/components/AppointmentModal";
import { ContactActionButtons, yandexMapsSearchHref } from "@/components/ContactActionButtons";
import { YandexMap } from "@/components/YandexMap";
import { NK_SALONS, SPB_SALONS } from "@/data/contact";
import { HEADPHONES_PROMO } from "@/data/promotions";
import { AdminEditAction } from "@/components/AdminEditableArea";
import { siteContentEditor, useStorefrontContact } from "@/lib/storefront-content";
import { useCityStore } from "@/lib/store/city";

export const Route = createFileRoute("/contacts")({
  head: () => ({
    meta: [
      { title: "Наши салоны · ОПТИКА 100%" },
      {
        name: "description",
        content: "Адреса салонов ОПТИКА 100%. Диагностика зрения, подбор очков и контактных линз.",
      },
      { property: "og:title", content: "Наши салоны · ОПТИКА 100%" },
    ],
  }),
  component: ContactsPage,
});

// ── SVG icons ────────────────────────────────────────────────────────────────

function PhoneIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="var(--brand)"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  );
}

function EnvelopeIcon({ color = "var(--brand)", size = 20 }: { color?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="20" height="16" x="2" y="4" rx="2" />
      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
    </svg>
  );
}

function ClockIcon({ color = "var(--brand)", size = 20 }: { color?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function MapPinIcon({ size = 40, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function YandexRatingIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" fill="oklch(0.55 0.2 28)" />
      <circle cx="12" cy="10" r="3" fill="white" />
    </svg>
  );
}

function CardIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect width="20" height="14" x="2" y="5" rx="2" />
      <line x1="2" x2="22" y1="10" y2="10" />
    </svg>
  );
}

function RubleIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M8 20V4h6a4.5 4.5 0 0 1 0 9H8" />
      <path d="M6 13h9" />
      <path d="M6 17h7" />
    </svg>
  );
}

// ── Reusable sub-components ──────────────────────────────────────────────────

const SPB_SALON = SPB_SALONS[0];

function PayBadge({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "4px 12px",
        borderRadius: 6,
        fontSize: 12,
        fontWeight: 500,
        background: "var(--surface)",
        color: "var(--muted-foreground)",
      }}
    >
      {icon}
      {label}
    </span>
  );
}

function RatingRow({ yandex, twoGis }: { yandex: string; twoGis: string }) {
  const twoGisFull = twoGis === "5.0";
  return (
    <div className="flex flex-wrap items-center" style={{ gap: 16 }}>
      <div className="flex items-center" style={{ gap: 8 }}>
        <YandexRatingIcon />
        <span style={{ fontSize: 14, fontWeight: 600 }}>{yandex}</span>
        <span style={{ color: "oklch(0.78 0.16 85)" }}>★★★★★</span>
        <span style={{ fontSize: 12, color: "var(--muted-foreground)" }}>Яндекс</span>
      </div>
      <div className="flex items-center" style={{ gap: 8 }}>
        <span
          style={{
            display: "inline-flex",
            width: 18,
            height: 18,
            borderRadius: 4,
            background: "oklch(0.55 0.16 150)",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <span style={{ color: "white", fontSize: 9, fontWeight: 700 }}>2G</span>
        </span>
        <span style={{ fontSize: 14, fontWeight: 600 }}>{twoGis}</span>
        <span style={{ color: "oklch(0.78 0.16 85)" }}>
          {"★★★★"}
          {twoGisFull ? (
            <span style={{ color: "oklch(0.78 0.16 85)" }}>★</span>
          ) : (
            <span style={{ color: "var(--border)" }}>★</span>
          )}
        </span>
        <span style={{ fontSize: 12, color: "var(--muted-foreground)" }}>2ГИС</span>
      </div>
    </div>
  );
}

const paymentBadges = (
  <div className="flex flex-wrap items-center gap-2 sm:flex-col sm:items-end">
    <PayBadge icon={<CardIcon />} label="Visa" />
    <PayBadge icon={<CardIcon />} label="MasterCard" />
    <PayBadge icon={<CardIcon />} label="Мир" />
    <PayBadge icon={<CardIcon />} label="ЮKassa" />
    <PayBadge icon={<RubleIcon />} label="Наличные" />
  </div>
);

interface SalonCardProps {
  address: string;
  note?: string;
  metro?: string;
  hours: string;
  yandex: string;
  twoGis: string;
  routeHref: string;
  phoneHref: string;
  phoneLabel: string;
}

function SalonCard({
  address,
  note,
  metro,
  hours,
  yandex,
  twoGis,
  routeHref,
  phoneHref,
  phoneLabel,
}: SalonCardProps) {
  return (
    <div
      className="p-5 sm:px-8 sm:py-7"
      style={{
        background: "var(--card)",
        border: "1px solid var(--border)",
        borderRadius: 16,
        transition:
          "box-shadow 360ms cubic-bezier(0.22,1,0.36,1), border-color 360ms cubic-bezier(0.22,1,0.36,1)",
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLDivElement).style.boxShadow = "var(--shadow-md)";
        (e.currentTarget as HTMLDivElement).style.borderColor = "oklch(0.82 0.01 80)";
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLDivElement).style.boxShadow = "";
        (e.currentTarget as HTMLDivElement).style.borderColor = "var(--border)";
      }}
    >
      <div className="grid grid-cols-1 items-start gap-6 sm:grid-cols-[1fr_auto]">
        <div>
          <h3 style={{ fontSize: 20, fontWeight: 600, margin: "0 0 8px", lineHeight: 1.35 }}>
            {address}
          </h3>
          {note && (
            <p style={{ fontSize: 13, color: "var(--muted-foreground)", margin: "0 0 12px" }}>
              {note}
            </p>
          )}
          {metro && (
            <div className="flex items-center" style={{ gap: 8, marginBottom: 12 }}>
              <span
                style={{
                  display: "inline-flex",
                  width: 18,
                  height: 18,
                  borderRadius: "50%",
                  background: "oklch(0.55 0.2 28)",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <span style={{ color: "white", fontSize: 10, fontWeight: 700 }}>М</span>
              </span>
              <span style={{ fontSize: 14, color: "var(--muted-foreground)" }}>{metro}</span>
            </div>
          )}
          <div className="flex items-center" style={{ gap: 8, marginBottom: 16 }}>
            <ClockIcon color="var(--muted-foreground)" size={16} />
            <span style={{ fontSize: 14, color: "var(--muted-foreground)" }}>{hours}</span>
          </div>
          <ContactActionButtons
            routeHref={routeHref}
            phoneHref={phoneHref}
            phoneLabel={phoneLabel}
            className="mb-5"
          />
          <RatingRow yandex={yandex} twoGis={twoGis} />
        </div>
        {paymentBadges}
      </div>
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

function ContactsPage() {
  const regionalCity = useCityStore((state) => state.city);
  const regionalCityHydrated = useCityStore((state) => state.hydrated);
  const setRegionalCity = useCityStore((state) => state.setRegion);
  const [city, setCity] = useState<"spb" | "nk">(() => (regionalCity === "nvk" ? "nk" : "spb"));
  // Переход из петербургской акции: только салон в Петербурге. Если посетитель сам выбрал Новокузнецк
  // в шапке, страница обычная. До восстановления региона разметка должна совпадать с готовым HTML.
  const fromSpbPromo = useLocation({
    select: (location) => (location.search as { salon?: string }).salon === HEADPHONES_PROMO.salonsSearch.salon,
  });
  const spbOnly = regionalCityHydrated && fromSpbPromo && regionalCity === "spb";
  const contactCity = city === "nk" ? "nvk" : "spb";
  const contact = useStorefrontContact(contactCity);

  useEffect(() => {
    if (regionalCityHydrated) setCity(regionalCity === "nvk" ? "nk" : "spb");
  }, [regionalCity, regionalCityHydrated]);
  const [aptOpen, setAptOpen] = useState(false);

  const tabStyle = (active: boolean): React.CSSProperties => ({
    padding: "10px 24px",
    borderRadius: 9999,
    fontSize: 15,
    fontWeight: 500,
    cursor: "pointer",
    border: "1px solid var(--border)",
    background: active ? "var(--foreground)" : "transparent",
    color: active ? "var(--background)" : "var(--foreground)",
    transition: "all 360ms cubic-bezier(0.22,1,0.36,1)",
  });

  const pillStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: 14,
    padding: "14px 24px",
    background: "var(--card)",
    border: "1px solid var(--border)",
    borderRadius: 14,
    textDecoration: "none",
    color: "var(--foreground)",
    transition: "all 360ms cubic-bezier(0.22,1,0.36,1)",
  };

  const iconCircle: React.CSSProperties = {
    width: 44,
    height: 44,
    borderRadius: 12,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    background: "var(--brand-50)",
  };

  return (
    <div>
      {/* HERO */}
      <section style={{ background: "var(--surface)" }}>
        <div className="storefront-container" style={{ paddingTop: 64, paddingBottom: 56 }}>
          <p
            style={{
              fontSize: 11,
              textTransform: "uppercase",
              letterSpacing: "0.22em",
              color: "var(--brand)",
              margin: "0 0 20px",
            }}
          >
            ОПТИКА 100%
          </p>
          <h1
            className="font-serif"
            style={{
              fontSize: "clamp(40px, 6vw, 72px)",
              lineHeight: 1,
              fontWeight: 400,
              margin: "0 0 24px",
            }}
          >
            Наши салоны
          </h1>
          <p
            style={{
              fontSize: 18,
              color: "var(--muted-foreground)",
              maxWidth: 560,
              lineHeight: 1.6,
              margin: 0,
            }}
          >
            Приходите на диагностику зрения и подбор очков или линз в удобный для вас салон.
          </p>
        </div>
      </section>

      {/* CONTACT BAR */}
      <div className="storefront-container">
        <AdminEditAction className="mb-2 mr-2" href={siteContentEditor("phone")} label="Редактировать общий телефон" action="Редактировать телефон" />
        <AdminEditAction className="mb-2" href={siteContentEditor(`contact_${contactCity}`)} label="Редактировать контакты региона" action="Редактировать контакты" />
        <div
          className="flex flex-wrap"
          style={{ gap: 16, marginTop: -28, position: "relative", zIndex: 2 }}
        >
          <a
            href={contact.phone.href}
            style={pillStyle}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLAnchorElement).style.boxShadow = "var(--shadow-sm)";
              (e.currentTarget as HTMLAnchorElement).style.borderColor = "oklch(0.82 0.01 80)";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLAnchorElement).style.boxShadow = "";
              (e.currentTarget as HTMLAnchorElement).style.borderColor = "var(--border)";
            }}
          >
            <div style={iconCircle}>
              <PhoneIcon />
            </div>
            <div>
              <div style={{ fontSize: 13, color: "var(--muted-foreground)" }}>
                Бесплатный звонок
              </div>
              <div style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-0.01em" }}>
                {contact.phone.label}
              </div>
            </div>
          </a>

          <a
            href={contact.email.href}
            style={pillStyle}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLAnchorElement).style.boxShadow = "var(--shadow-sm)";
              (e.currentTarget as HTMLAnchorElement).style.borderColor = "oklch(0.82 0.01 80)";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLAnchorElement).style.boxShadow = "";
              (e.currentTarget as HTMLAnchorElement).style.borderColor = "var(--border)";
            }}
          >
            <div style={iconCircle}>
              <EnvelopeIcon />
            </div>
            <div>
              <div style={{ fontSize: 13, color: "var(--muted-foreground)" }}>
                Электронная почта
              </div>
              <div style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-0.01em" }}>
                {contact.email.label}
              </div>
            </div>
          </a>

          <div style={pillStyle}>
            <div style={iconCircle}>
              <ClockIcon />
            </div>
            <div>
              <div style={{ fontSize: 13, color: "var(--muted-foreground)" }}>Время работы</div>
              <div style={{ fontSize: 17, fontWeight: 600, letterSpacing: "-0.01em" }}>
                Ежедневно
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* CITY SELECTOR + SALONS */}
      <section className="storefront-container" style={{ paddingTop: 48, paddingBottom: 64 }}>
        {/* City tabs */}
        {!spbOnly && <div className="flex" style={{ gap: 10, marginBottom: 40 }}>
          <button
            style={tabStyle(city === "spb")}
            onClick={() => {
              setCity("spb");
              setRegionalCity("spb");
            }}
          >
            Санкт-Петербург
          </button>
          <button
            style={tabStyle(city === "nk")}
            onClick={() => {
              setCity("nk");
              setRegionalCity("nvk");
            }}
          >
            Новокузнецк
          </button>
        </div>}

        {/* SPB */}
        {city === "spb" && (
          <div>
            <div
              style={{
                borderRadius: 16,
                overflow: "hidden",
                border: "1px solid var(--border)",
                marginBottom: 40,
              }}
            >
              <YandexMap
                address="Санкт-Петербург, ул. Кирочная, 17"
                markers={[SPB_SALON.coordinates]}
                center={SPB_SALON.coordinates}
                height={340}
                zoom={16}
              />
            </div>
            <SalonCard
              address={SPB_SALON.address}
              metro={SPB_SALON.metro}
              hours={SPB_SALON.hours}
              yandex="5.0"
              twoGis="5.0"
              routeHref={yandexMapsSearchHref(SPB_SALON.routeQuery)}
              phoneHref={contact.phone.href}
              phoneLabel={contact.phone.label}
            />
          </div>
        )}

        {/* NK */}
        {city === "nk" && (
          <div>
            <div
              style={{
                borderRadius: 16,
                overflow: "hidden",
                border: "1px solid var(--border)",
                marginBottom: 40,
              }}
            >
              <YandexMap
                address="Новокузнецк"
                markers={NK_SALONS.map((salon) => salon.coordinates)}
                height={340}
                zoom={12}
              />
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              {NK_SALONS.map((salon, index) => (
                <SalonCard
                  key={salon.id}
                  address={salon.address}
                  hours={salon.hours}
                  yandex="5.0"
                  twoGis={index === 1 ? "5.0" : "4.8"}
                  routeHref={yandexMapsSearchHref(salon.routeQuery)}
                  phoneHref={contact.phone.href}
                  phoneLabel={contact.phone.label}
                />
              ))}
            </div>
          </div>
        )}
      </section>

      {/* CTA BANNER */}
      <section style={{ background: "var(--surface)" }}>
        <div
          className="storefront-container"
          style={{ paddingTop: 56, paddingBottom: 56, textAlign: "center" }}
        >
          <h2 className="font-serif" style={{ fontSize: 32, fontWeight: 500, margin: "0 0 12px" }}>
            Записаться на диагностику
          </h2>
          <p
            style={{
              color: "var(--muted-foreground)",
              fontSize: 16,
              margin: "0 auto 28px",
              maxWidth: 480,
              lineHeight: 1.6,
            }}
          >
            Позвоните нам или оставьте заявку — мы подберём удобное время для визита.
          </p>
          <div className="flex flex-wrap justify-center" style={{ gap: 12 }}>
            <a
              href={contact.phone.href}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                background: "var(--brand)",
                color: "var(--brand-foreground)",
                borderRadius: 9999,
                padding: "14px 28px",
                fontSize: 15,
                fontWeight: 500,
                textDecoration: "none",
              }}
            >
              <PhoneIcon />
              {contact.phone.label}
            </a>
            <button
              type="button"
              onClick={() => setAptOpen(true)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                background: "var(--foreground)",
                color: "var(--background)",
                borderRadius: 9999,
                padding: "14px 28px",
                fontSize: 15,
                fontWeight: 500,
                border: "none",
                cursor: "pointer",
              }}
            >
              <EnvelopeIcon color="var(--background)" size={18} />
              Записаться онлайн
            </button>
          </div>
        </div>
      </section>

      <AppointmentModal open={aptOpen} onOpenChange={setAptOpen} onlyCity={spbOnly ? "spb" : undefined} />
    </div>
  );
}
