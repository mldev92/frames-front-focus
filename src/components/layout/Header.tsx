import { Link } from "@tanstack/react-router";
import { Search, User, Heart, ShoppingBag, Menu, X, ChevronDown, MessageCircle } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { HeaderSearch } from "./HeaderSearch";
import { useCart } from "@/lib/store/cart";
import { cartTotals } from "@/lib/cart-totals";
import { cn } from "@/lib/utils";
import { NK_SALONS, PRIMARY_SALON } from "@/data/contact";
import { HEADER_NAV_ITEMS, HeaderMegaPanel, isMegaNavItem, type HeaderNavItem } from "./HeaderMegaMenu";
import { AdminEditAction } from "@/components/AdminEditableArea";
import { useAdminEditMode } from "@/lib/admin-edit-mode";
import { siteContentEditor, storefrontContact, useStorefrontContent } from "@/lib/storefront-content";
import { SiteLogo } from "./SiteLogo";
import { useCityStore, type RegionCode, REGION_LABELS } from "@/lib/store/city";
import { regionalLocationHref, regionalSiteHref } from "@/lib/city-routing";
import { getCatalogFacetSummary, type CatalogFacetSummary } from "@/lib/api/bitrix";
import { catalogSegmentFromHref } from "@/lib/header-menu-facets";
import { fetchLensLines } from "@/lib/api/lens-recommend";
import { lensLineFacetSummary } from "@/lib/lens-lines-filter";
import { AppointmentModal } from "@/components/AppointmentModal";
import { MessengerFAB } from "@/components/MessengerFAB";
import { isMisightOffer, isPendingHomepageOffer, MISIGHT_PROMO } from "@/data/promotions";

const CITIES: { code: RegionCode; label: string }[] = [
  { code: "spb", label: "Санкт-Петербург" },
  { code: "nvk", label: "Новокузнецк" },
  { code: "all", label: "Вся Россия" },
];

type FacetLoadState =
  | { status: "loading" }
  | { status: "ready"; summary: CatalogFacetSummary }
  | { status: "error" };

const facetSummaryCache = new Map<string, Promise<CatalogFacetSummary>>();

export function Header() {
  const editing = useAdminEditMode();
  const content = useStorefrontContent();
  const { lines, lensSelections, frameLensBundles, open: openCart, saved } = useCart();
  const count = cartTotals(lines, lensSelections).count + frameLensBundles.length;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const mobileChatTrigger = useRef<HTMLButtonElement>(null);
  const setMobileChat = (open: boolean) => {
    setMobileChatOpen(open);
    if (!open) mobileChatTrigger.current?.focus({ preventScroll: true });
  };
  const [searchOpen, setSearchOpen] = useState(false);
  const searchTrigger = useRef<HTMLButtonElement>(null);
  const closeSearch = useCallback((restoreFocus = false) => {
    setSearchOpen(false);
    if (restoreFocus) searchTrigger.current?.focus();
  }, []);
  const [mounted, setMounted] = useState(false);
  const [openMegaHref, setOpenMegaHref] = useState<string | null>(null);
  const promoBarRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const megaPanelRef = useRef<HTMLDivElement>(null);
  const megaTriggerRef = useRef<HTMLButtonElement>(null);
  const [appointmentOpen, setAppointmentOpen] = useState(false);
  const [facetStates, setFacetStates] = useState<Record<string, FacetLoadState>>({});

  const {
    city: cityCode,
    region: regionCode,
    hydrated: cityHydrated,
    setRegion: setRegionCode,
  } = useCityStore();
  const [cityOpen, setCityOpen] = useState(false);
  const cityRef = useRef<HTMLDivElement>(null);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!mounted || !cityHydrated) return;
    // Прямая ссылка определяет город каталога. Сохранённое предпочтение не
    // должно увести с товара до завершения его loader; страница синхронизирует город.
    if (/^\/catalog_[sn]\//.test(window.location.pathname)) return;

    const nextHref = regionalLocationHref(window.location, cityCode);
    const currentHref = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextHref === currentHref) return;

    const redirectTimer = window.setTimeout(() => window.location.assign(nextHref), 0);
    return () => window.clearTimeout(redirectTimer);
  }, [cityCode, cityHydrated, mounted]);

  useEffect(() => {
    if (!cityOpen) return;

    function onClickOutside(event: MouseEvent) {
      if (cityRef.current && !cityRef.current.contains(event.target as Node)) {
        setCityOpen(false);
      }
    }

    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [cityOpen]);

  function selectCity(code: RegionCode) {
    setCityOpen(false);
    if (code === regionCode) return;
    const nextCity = code === "nvk" ? "nvk" : "spb";

    // Переход между региональными каталогами выполняется только по выбору пользователя.
    if (/^\/catalog_[sn]\//.test(window.location.pathname)) {
      const nextHref = regionalLocationHref(window.location, nextCity);
      setRegionCode(code);
      window.location.assign(nextHref);
      return;
    }
    setRegionCode(code);
  }

  const cityLabel = REGION_LABELS[regionCode] ?? regionCode;
  const regionalHref = (href: string) => regionalSiteHref(href, cityCode);
  const localSalon = cityCode === "nvk" ? NK_SALONS[0] : PRIMARY_SALON;
  const [promoIdx, setPromoIdx] = useState(0);
  const [promoVisible, setPromoVisible] = useState(true);
  const contact = storefrontContact(cityCode, content);
  // Акции в шапке одинаковые во всех регионах и ведут туда же, что в Санкт-Петербурге.
  const cityPromos = content.header_promos.links
    .filter(([title]) => !isPendingHomepageOffer(title))
    .map(([title, href]) => isMisightOffer(title, href)
      ? [MISIGHT_PROMO.headerTitle, MISIGHT_PROMO.productHref]
      : [title, href]);
  const currentPromo = cityPromos[promoIdx % cityPromos.length];
  const navigationItems: HeaderNavItem[] = content.header.links
    .map(([label, href]) => ({ label, href, mega: HEADER_NAV_ITEMS.find((item) => item.href === href)?.mega }))
    .filter((item) => cityCode !== "nvk" || item.mega?.kind !== "glasses");

  useEffect(() => {
    if (cityPromos.length < 2) return;
    let fadeTimer: ReturnType<typeof setTimeout>;
    const intervalId = setInterval(() => {
      setPromoVisible(false);
      fadeTimer = setTimeout(() => {
        setPromoIdx((index) => (index + 1) % cityPromos.length);
        setPromoVisible(true);
      }, 300);
    }, 4000);

    return () => {
      clearInterval(intervalId);
      clearTimeout(fadeTimer);
    };
  }, [cityPromos.length]);

  const openMegaItem = navigationItems.find(
    (item) => item.href === openMegaHref && isMegaNavItem(item),
  );

  useLayoutEffect(() => {
    const panel = megaPanelRef.current;
    if (!panel) return;

    const viewport = window.visualViewport;
    function fitPanel() {
      if (!panel) return;
      const viewportHeight = viewport?.height ?? window.innerHeight;
      const viewportBottom = (viewport?.offsetTop ?? 0) + viewportHeight;
      const spaceBelow = viewportBottom - panel.getBoundingClientRect().top - 8;
      panel.style.maxHeight = `${Math.max(0, Math.min(spaceBelow, viewportHeight / 2))}px`;
    }

    fitPanel();
    const observer = new ResizeObserver(fitPanel);
    if (headerRef.current) observer.observe(headerRef.current);
    if (promoBarRef.current) observer.observe(promoBarRef.current);
    window.addEventListener("scroll", fitPanel, { passive: true });
    window.addEventListener("resize", fitPanel);
    viewport?.addEventListener("resize", fitPanel);
    viewport?.addEventListener("scroll", fitPanel);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", fitPanel);
      window.removeEventListener("resize", fitPanel);
      viewport?.removeEventListener("resize", fitPanel);
      viewport?.removeEventListener("scroll", fitPanel);
    };
  }, [openMegaHref]);

  useEffect(() => {
    if (!openMegaHref) return;
    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (megaPanelRef.current?.contains(document.activeElement)) megaTriggerRef.current?.focus();
      setOpenMegaHref(null);
    }
    document.addEventListener("keydown", dismissOnEscape);
    return () => document.removeEventListener("keydown", dismissOnEscape);
  }, [openMegaHref]);

  const loadMegaFacets = (item: HeaderNavItem) => {
    if (!isMegaNavItem(item) || item.mega.kind === "accessories") return;
    const segment = catalogSegmentFromHref(item.mega.allHref);
    if (!segment) return;
    const key = `${cityCode}:${segment}`;
    if (facetStates[key]?.status === "loading" || facetStates[key]?.status === "ready") return;

    setFacetStates((current) => ({ ...current, [key]: { status: "loading" } }));
    let request = facetSummaryCache.get(key);
    if (!request) {
      // Корень очковых линз больше не использует старые Bitrix-фасеты:
      // меню проверяет те же 79 карточек, которые затем фильтрует страница.
      request =
        segment === "linzy_dlya_ochkov"
          ? fetchLensLines().then(lensLineFacetSummary)
          : getCatalogFacetSummary(segment, cityCode);
      facetSummaryCache.set(key, request);
    }
    void request.then(
      (summary) => {
        setFacetStates((current) => ({ ...current, [key]: { status: "ready", summary } }));
      },
      (error) => {
        facetSummaryCache.delete(key);
        console.error("[header] catalog facet summary failed:", error);
        setFacetStates((current) => ({ ...current, [key]: { status: "error" } }));
      },
    );
  };

  const openMegaFacetState = (() => {
    if (!openMegaItem || !isMegaNavItem(openMegaItem) || openMegaItem.mega.kind === "accessories")
      return undefined;
    const segment = catalogSegmentFromHref(openMegaItem.mega.allHref);
    return segment ? facetStates[`${cityCode}:${segment}`] : undefined;
  })();

  return (
    <>
      <div ref={promoBarRef} className="bg-ink px-4 py-2 text-xs text-primary-foreground">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div className="relative" ref={cityRef}>
              <button
                onClick={() => setCityOpen((value) => !value)}
                className="flex shrink-0 items-center gap-1.5 opacity-80 transition-opacity hover:opacity-100"
              >
                <svg
                  width="10"
                  height="10"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 22s8-7.6 8-13a8 8 0 1 0-16 0c0 5.4 8 13 8 13z" />
                  <circle cx="12" cy="9" r="3" />
                </svg>
                {cityLabel}
                <svg
                  width="9"
                  height="9"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{
                    transform: cityOpen ? "rotate(180deg)" : "rotate(0deg)",
                    transition: "transform 0.15s ease",
                  }}
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>

              {cityOpen && (
                <div
                  className="absolute left-0 z-50 rounded border border-white/15 bg-ink shadow-xl"
                  style={{ top: "calc(100% + 6px)", minWidth: "180px" }}
                >
                  {CITIES.map(({ code, label }) => {
                    const isActive = code === regionCode;
                    return (
                      <button
                        key={code}
                        onClick={() => selectCity(code)}
                        className={cn(
                          "flex w-full items-center gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-white/10",
                          isActive ? "opacity-100" : "opacity-55",
                        )}
                      >
                        <svg
                          width="9"
                          height="9"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          style={{ opacity: isActive ? 1 : 0, flexShrink: 0 }}
                        >
                          <polyline points="20 6 9 17 4 12" />
                        </svg>
                        {label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {currentPromo && <span className="opacity-40">·</span>}

            {currentPromo && <a
              href={currentPromo[1]}
              className="truncate uppercase tracking-wide transition-colors hover:opacity-100"
              style={{
                opacity: promoVisible || cityPromos.length === 1 ? 0.75 : 0,
                transition: "opacity 0.3s ease",
                maxWidth: "min(420px, calc(100vw - 150px))",
                display: "inline-block",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                minWidth: 0,
              }}
            >
              {currentPromo[0]}
            </a>}
          </div>

          <a
            href={regionalHref("/#promotions")}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/20 bg-white/10 px-2.5 py-1 font-semibold text-primary-foreground no-underline transition-colors hover:border-white/35 hover:bg-white/15 sm:px-3"
            aria-label="Все Акции"
          >
            <span className="sm:hidden">Акции</span>
            <span className="hidden sm:inline">Все Акции</span>
            <span aria-hidden="true">→</span>
          </a>

          <div className="hidden items-center gap-5 xl:flex">
            {cityCode !== "nvk" && (
              <button
                onClick={() => document.dispatchEvent(new CustomEvent("open-callback"))}
                className="border-b border-dotted border-white/30 pb-px opacity-70 transition-opacity hover:border-white/70 hover:opacity-100"
              >
                Заказать звонок
              </button>
            )}
            <a
              href={contact.phone.href}
              className="flex items-center gap-2 rounded-full border border-transparent bg-white/10 px-3.5 py-1 text-[13px] font-semibold text-primary-foreground no-underline transition-all hover:border-white/20 hover:bg-white/15"
            >
              <span className="h-1.5 w-1.5 animate-[pulse-ring_2s_infinite] rounded-full bg-success shadow-[0_0_0_0_oklch(0.75_0.18_150/0.6)]" />
              {contact.phone.label}
              <svg
                width="11"
                height="11"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.95.37 1.88.72 2.78a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.9.35 1.83.59 2.78.72A2 2 0 0 1 22 16.92z" />
              </svg>
            </a>
          </div>
        </div>
      </div>

      <header ref={headerRef} className="sticky top-[var(--o100-admin-panel-offset,0px)] z-40 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto max-w-[1600px] px-4 lg:px-8">
          {editing && (
            <div className="flex flex-wrap gap-1 border-b border-border py-1">
              <AdminEditAction href={siteContentEditor("header")} label="Редактировать главное меню сайта" action="Редактировать меню" />
              <AdminEditAction href={siteContentEditor("header_promos")} label="Редактировать акции в шапке" action="Редактировать акции" />
              <AdminEditAction href={siteContentEditor("phone")} label="Редактировать общий телефон" action="Редактировать телефон" />
              <AdminEditAction href={siteContentEditor(`contact_${cityCode}`)} label="Редактировать контакты региона" action="Редактировать контакты" />
            </div>
          )}
          <div
            className="relative flex h-16 items-center justify-between gap-2 lg:gap-4"
            onMouseLeave={() => {
              const focused = document.activeElement;
              if (focused !== megaTriggerRef.current && !megaPanelRef.current?.contains(focused)) {
                setOpenMegaHref(null);
              }
            }}
          >
            <button
              className="-ml-2 p-2 xl:hidden"
              onClick={() => { closeSearch(); setMobileChatOpen(false); setMobileOpen(true); }}
              aria-label="Меню"
            >
              <Menu className="h-5 w-5" />
            </button>

            <SiteLogo imageClassName="h-7 sm:h-9 xl:h-10" />

            <nav className={cn("hidden h-full min-w-0 flex-1 items-stretch justify-center-safe gap-0 overflow-x-auto px-1 [scrollbar-width:none] xl:flex 2xl:gap-1 2xl:px-3", editing && "outline outline-1 -outline-offset-1 outline-muted-foreground")}>
              {navigationItems.map((item) => {
                const hasMega = isMegaNavItem(item);
                const isOpen = openMegaItem?.href === item.href;

                return (
                  <div
                    key={item.href}
                    className="flex shrink-0 items-stretch"
                    onMouseEnter={() => {
                      if (megaPanelRef.current?.contains(document.activeElement)) return;
                      closeSearch();
                      setOpenMegaHref(hasMega ? item.href : null);
                      loadMegaFacets(item);
                    }}
                    onBlur={(event) => {
                      if (isOpen && !event.currentTarget.contains(event.relatedTarget)) {
                        setOpenMegaHref(null);
                      }
                    }}
                  >
                    <a
                      href={regionalHref(item.href)}
                      className={cn(
                        "relative inline-flex h-full items-center whitespace-nowrap px-1 text-sm font-medium transition-colors hover:text-brand 2xl:px-3 2xl:text-[15px]",
                        isOpen ? "text-brand" : "text-foreground",
                      )}
                    >
                      {item.label}
                      {hasMega && (
                        <span
                          className={cn(
                            "pointer-events-none absolute inset-x-1 bottom-0 h-0.5 rounded-full 2xl:inset-x-3",
                            isOpen && "bg-brand",
                          )}
                        />
                      )}
                    </a>
                    {hasMega && (
                      <button
                        ref={isOpen ? megaTriggerRef : undefined}
                        type="button"
                        aria-label={`Подменю «${item.label}»`}
                        aria-expanded={isOpen}
                        aria-controls={isOpen ? "header-mega-panel" : undefined}
                        className="inline-flex items-center px-0.5 text-muted-foreground hover:text-brand focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand"
                        onClick={() => {
                          closeSearch();
                          setOpenMegaHref(isOpen ? null : item.href);
                          if (!isOpen) loadMegaFacets(item);
                        }}
                      >
                        <ChevronDown
                          aria-hidden="true"
                          className={cn("h-4 w-4 transition-transform", isOpen && "rotate-180 text-brand")}
                        />
                      </button>
                    )}
                    {isOpen && hasMega && (
                      <div
                        id="header-mega-panel"
                        ref={megaPanelRef}
                        className="absolute inset-x-0 top-full z-50 max-h-[calc(100dvh-4rem)] overflow-y-auto overscroll-contain rounded-b-[28px] shadow-lg [&_a:focus-visible]:outline [&_a:focus-visible]:outline-2 [&_a:focus-visible]:-outline-offset-2 [&_a:focus-visible]:outline-brand"
                      >
                        <HeaderMegaPanel
                          menu={item.mega}
                          onBookAppointment={() => {
                            setOpenMegaHref(null);
                            setAppointmentOpen(true);
                          }}
                          facetSummary={
                            openMegaFacetState?.status === "ready" ? openMegaFacetState.summary : undefined
                          }
                          facetStatus={
                            item.mega.kind === "accessories"
                              ? "ready"
                              : (openMegaFacetState?.status ?? "loading")
                          }
                        />
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>

            <div className="flex shrink-0 items-center sm:gap-2">
              <button
                ref={mobileChatTrigger}
                type="button"
                onClick={() => { closeSearch(); setMobileChat(!mobileChatOpen); }}
                className="grid min-h-11 min-w-11 place-items-center hover:text-brand lg:hidden"
                aria-label="Связаться"
                aria-expanded={mobileChatOpen}
                aria-controls="mobile-support-panel"
              >
                <MessageCircle className="h-5 w-5" />
              </button>
              <button
                ref={searchTrigger}
                type="button"
                onClick={() => { setSearchOpen((value) => !value); setOpenMegaHref(null); setMobileOpen(false); setMobileChatOpen(false); }}
                className="p-2 transition-colors hover:text-brand"
                aria-label="Поиск"
                aria-expanded={searchOpen}
                aria-controls={searchOpen ? "header-search" : undefined}
              >
                <Search className="h-5 w-5" />
              </button>

              <Link
                to="/personal"
                className="p-2 transition-colors hover:text-brand"
                aria-label="Кабинет"
              >
                <User className="h-5 w-5" />
              </Link>

              <Link
                to="/personal/favorites"
                className="relative p-2 transition-colors hover:text-brand"
                aria-label="Избранное"
              >
                <Heart className="h-5 w-5" />
                {mounted && saved.length > 0 && (
                  <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] text-brand-foreground">
                    {saved.length}
                  </span>
                )}
              </Link>

              <button
                onClick={openCart}
                className="relative p-2 transition-colors hover:text-brand"
                aria-label="Корзина"
              >
                <ShoppingBag className="h-5 w-5" />
                {mounted && count > 0 && (
                  <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-brand px-1 text-[10px] text-brand-foreground">
                    {count}
                  </span>
                )}
              </button>
            </div>

          </div>
        </div>
        {searchOpen && <div id="header-search"><HeaderSearch onClose={closeSearch} trigger={searchTrigger.current} /></div>}
      </header>
      <MessengerFAB mobileOpen={mobileChatOpen} onMobileOpenChange={setMobileChat} />

      {mobileOpen && (
        <div className="fixed inset-0 z-50 bg-foreground/40" onClick={() => setMobileOpen(false)}>
          <div
            className="absolute left-0 top-0 h-full w-[85%] max-w-sm overflow-y-auto bg-background p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-8 flex items-center justify-between">
              <SiteLogo onClick={() => setMobileOpen(false)} imageClassName="h-9" />
              <button onClick={() => setMobileOpen(false)} aria-label="Закрыть">
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className={cn("flex flex-col gap-1", editing && "rounded outline outline-1 outline-offset-4 outline-muted-foreground")}>
              {navigationItems.map((item) => (
                <a
                  key={item.href}
                  href={regionalHref(item.href)}
                  onClick={() => setMobileOpen(false)}
                  className="border-b border-border py-3 text-lg"
                >
                  {item.label}
                </a>
              ))}
            </nav>

            <div className="mt-8 space-y-3 text-sm text-muted-foreground">
              <p>{localSalon.routeQuery}</p>
              <a href={contact.email.href} className="block">
                {contact.email.label}
              </a>
            </div>
          </div>
        </div>
      )}
      <AppointmentModal open={appointmentOpen} onOpenChange={setAppointmentOpen} defaultService="contacts" />
    </>
  );
}
