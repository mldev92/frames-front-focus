import { Link } from "@tanstack/react-router";
import { Search, User, Heart, ShoppingBag, Menu, X, ChevronDown, ChevronRight, MessageCircle, Pause, Play } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { HeaderSearch } from "./HeaderSearch";
import { useCart } from "@/lib/store/cart";
import { cartTotals } from "@/lib/cart-totals";
import { cn } from "@/lib/utils";
import { RoundedSelect } from "@/components/ui/rounded-select";
import { NK_SALONS, PRIMARY_SALON } from "@/data/contact";
import { HEADER_NAV_ITEMS, HeaderMegaPanel, HeaderFrameShapeGroups, isMegaNavItem, type HeaderNavItem } from "./HeaderMegaMenu";
import { AdminEditAction } from "@/components/AdminEditableArea";
import { useAdminEditMode } from "@/lib/admin-edit-mode";
import { siteContentEditor, storefrontContact, useStorefrontContent } from "@/lib/storefront-content";
import { SiteLogo } from "./SiteLogo";
import { useCityStore, type RegionCode, REGION_LABELS } from "@/lib/store/city";
import { regionalLocationHref, regionalSiteHref } from "@/lib/city-routing";
import { getCatalogFacetSummary, type CatalogFacetSummary } from "@/lib/api/bitrix";
import { availableHeaderMenuItems, catalogSegmentFromHref } from "@/lib/header-menu-facets";
import { fetchLensLines } from "@/lib/api/lens-recommend";
import { lensLineFacetSummary } from "@/lib/lens-lines-filter";
import { AppointmentModal } from "@/components/AppointmentModal";
import { MessengerFAB } from "@/components/MessengerFAB";
import { Sheet, SheetClose, SheetOverlay, SheetPortal, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Content as SheetPanel } from "@radix-ui/react-dialog";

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
  const [mobileFramesOpen, setMobileFramesOpen] = useState(false);
  const mobileCloseRef = useRef<HTMLButtonElement>(null);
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
  const [openMega, setOpenMega] = useState<{ href: string; activation: "hover" | "click" } | null>(null);
  const openMegaHref = openMega?.href;
  const promoBarRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const desktopNavRef = useRef<HTMLElement>(null);
  const megaPanelRef = useRef<HTMLDivElement>(null);
  const megaTriggerRef = useRef<HTMLButtonElement>(null);
  const [appointmentOpen, setAppointmentOpen] = useState(false);
  const [appointmentService, setAppointmentService] = useState<"contacts" | "glasses">("contacts");
  const [facetStates, setFacetStates] = useState<Record<string, FacetLoadState>>({});

  const {
    city: cityCode,
    region: regionCode,
    hydrated: cityHydrated,
    setRegion: setRegionCode,
  } = useCityStore();
  const [cityOpen, setCityOpen] = useState(false);
  const cityRef = useRef<HTMLDivElement>(null);
  const cityTrigger = useRef<HTMLButtonElement>(null);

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
    cityTrigger.current?.focus();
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
  const [promoPaused, setPromoPaused] = useState(false);
  const promoRef = useRef<HTMLDivElement>(null);
  const contact = storefrontContact(cityCode, content);
  // У каждого города свой список из админки: показываем ровно то, что в нём задано.
  const promoBlock = cityCode === "nvk" ? "header_promos_nvk" : "header_promos";
  const cityPromos = content[promoBlock].links;
  const currentPromo = cityPromos[promoIdx % cityPromos.length];
  const navigationItems: HeaderNavItem[] = content.header.links
    .map(([label, href]) => ({ label, href, mega: HEADER_NAV_ITEMS.find((item) => item.href === href)?.mega }))
    .filter((item) => cityCode !== "nvk" || item.mega?.kind !== "glasses");

  function handleMobileMenuChange(open: boolean) {
    if (open) {
      closeSearch();
      setMobileChatOpen(false);
      setMobileFramesOpen(false);
      setOpenMega(null);
    }
    setMobileOpen(open);
  }

  useEffect(() => {
    if (!mobileOpen) return;
    const desktop = window.matchMedia("(min-width: 80rem)");
    function closeAtDesktopWidth() {
      if (desktop.matches) setMobileOpen(false);
    }
    closeAtDesktopWidth();
    desktop.addEventListener("change", closeAtDesktopWidth);
    return () => desktop.removeEventListener("change", closeAtDesktopWidth);
  }, [mobileOpen]);

  useEffect(() => {
    if (promoPaused || cityPromos.length < 2) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const intervalId = setInterval(() => {
      const strip = promoRef.current;
      if (reducedMotion.matches || !strip?.getClientRects().length ||
          strip.matches(":hover") || strip.contains(document.activeElement)) return;
      setPromoIdx((index) => (index + 1) % cityPromos.length);
    }, 9000);

    return () => clearInterval(intervalId);
  }, [cityPromos.length, promoPaused]);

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
      panel.style.maxHeight = `${Math.max(0, spaceBelow)}px`;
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
      setOpenMega(null);
    }
    function dismissOnPointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !desktopNavRef.current?.contains(event.target)) {
        setOpenMega(null);
      }
    }
    document.addEventListener("keydown", dismissOnEscape);
    document.addEventListener("pointerdown", dismissOnPointerDown);
    return () => {
      document.removeEventListener("keydown", dismissOnEscape);
      document.removeEventListener("pointerdown", dismissOnPointerDown);
    };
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

  function facetStateFor(item: HeaderNavItem | undefined) {
    if (!item || !isMegaNavItem(item) || item.mega.kind === "accessories")
      return undefined;
    const segment = catalogSegmentFromHref(item.mega.allHref);
    return segment ? facetStates[`${cityCode}:${segment}`] : undefined;
  }

  const openMegaFacetState = facetStateFor(openMegaItem);

  return (
    <Sheet open={mobileOpen} onOpenChange={handleMobileMenuChange}>
      <div ref={promoBarRef} className="hidden bg-ink py-2 text-sm text-primary-foreground xl:block">
        <div className="storefront-container flex items-center justify-between gap-6">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div
              className="relative"
              ref={cityRef}
              onKeyDown={(event) => {
                if (!cityOpen || event.key !== "Escape") return;
                event.preventDefault();
                setCityOpen(false);
                cityTrigger.current?.focus();
              }}
            >
              <button
                type="button"
                ref={cityTrigger}
                aria-expanded={cityOpen}
                aria-controls={cityOpen ? "header-region-options" : undefined}
                onClick={() => setCityOpen((value) => !value)}
                className="flex shrink-0 items-center gap-1.5 font-medium hover:underline"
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
                  id="header-region-options"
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
                          "flex w-full items-center gap-2 px-3 py-2 text-left text-sm transition-colors hover:bg-white/10",
                          isActive && "font-semibold",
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

            <div ref={promoRef} className="ml-4 flex min-w-0 flex-1 items-center gap-2">
              {currentPromo && (
                <a href={currentPromo[1]} className="min-w-0 font-medium leading-snug [overflow-wrap:anywhere] hover:underline">
                  {currentPromo[0]}
                </a>
              )}
              {cityPromos.length > 1 && (
                <div className="flex shrink-0 items-center">
                  <button
                    type="button"
                    aria-label={promoPaused ? "Возобновить показ акций" : "Приостановить показ акций"}
                    onClick={() => setPromoPaused((paused) => !paused)}
                    className="rounded-full p-1.5 hover:bg-white/15 motion-reduce:hidden"
                  >
                    {promoPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    aria-label="Следующая акция"
                    onClick={() => setPromoIdx((index) => (index + 1) % cityPromos.length)}
                    className="rounded-full p-1.5 hover:bg-white/15"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
              <a
                href={regionalHref("/#promotions")}
                className="shrink-0 rounded-full bg-brand px-3 py-1.5 font-semibold text-brand-foreground hover:underline"
              >
                Все акции
              </a>
            </div>
          </div>

          <div className="hidden items-center gap-5 xl:flex">
            {cityCode !== "nvk" && (
              <button
                onClick={() => document.dispatchEvent(new CustomEvent("open-callback"))}
                type="button"
                className="rounded-full bg-brand px-3 py-1.5 font-semibold text-brand-foreground hover:underline"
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
        <div className="storefront-container">
          {editing && (
            <div className="flex flex-wrap gap-1 border-b border-border py-1">
              <AdminEditAction href={siteContentEditor("header")} label="Редактировать главное меню сайта" action="Редактировать меню" />
              <AdminEditAction href={siteContentEditor(promoBlock)} label="Редактировать акции в шапке" action="Редактировать акции" />
              <AdminEditAction href={siteContentEditor("phone")} label="Редактировать общий телефон" action="Редактировать телефон" />
              <AdminEditAction href={siteContentEditor(`contact_${cityCode}`)} label="Редактировать контакты региона" action="Редактировать контакты" />
            </div>
          )}
          <div
            className="relative flex h-16 items-center justify-between gap-2 lg:gap-4"
            onMouseLeave={() => {
              if (openMega?.activation === "click") return;
              const focused = document.activeElement;
              if (focused !== megaTriggerRef.current && !megaPanelRef.current?.contains(focused)) {
                setOpenMega(null);
              }
            }}
          >
            <SheetTrigger asChild>
              <button
                type="button"
                className="-ml-2 grid min-h-11 min-w-11 place-items-center xl:hidden"
                aria-label="Меню"
                aria-expanded={mobileOpen}
                aria-controls={mobileOpen ? "mobile-storefront-menu" : undefined}
              >
                <Menu aria-hidden="true" className="h-5 w-5" />
              </button>
            </SheetTrigger>

            <SiteLogo imageClassName="h-7 sm:h-9 xl:h-10" />

            <nav ref={desktopNavRef} className={cn("hidden h-full min-w-0 flex-1 items-stretch justify-center-safe gap-0 overflow-x-auto px-1 [scrollbar-width:none] xl:flex 2xl:gap-1 2xl:px-3", editing && "outline outline-1 -outline-offset-1 outline-muted-foreground")}>
              {navigationItems.map((item) => {
                const hasMega = isMegaNavItem(item);
                const isOpen = openMegaItem?.href === item.href;

                return (
                  <div
                    key={item.href}
                    className="flex shrink-0 items-stretch"
                    onPointerEnter={(event) => {
                      if (event.pointerType !== "mouse" || megaPanelRef.current?.contains(document.activeElement)) return;
                      closeSearch();
                      setOpenMega((current) => {
                        if (!hasMega) return null;
                        return current?.href === item.href ? current : { href: item.href, activation: "hover" };
                      });
                      loadMegaFacets(item);
                    }}
                    onBlur={(event) => {
                      if (isOpen && !event.currentTarget.contains(event.relatedTarget)) {
                        setOpenMega(null);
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
                          if (isOpen && openMega?.activation === "click") {
                            setOpenMega(null);
                          } else {
                            setOpenMega({ href: item.href, activation: "click" });
                            loadMegaFacets(item);
                          }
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
                        className="absolute inset-x-0 top-full z-50 mx-auto max-h-[calc(100dvh-4rem)] max-w-6xl overflow-y-auto overscroll-contain rounded-b-[28px] shadow-lg [&_a:focus-visible]:outline [&_a:focus-visible]:outline-2 [&_a:focus-visible]:-outline-offset-2 [&_a:focus-visible]:outline-brand"
                      >
                        <HeaderMegaPanel
                          menu={item.mega}
                          onBookAppointment={() => {
                            setOpenMega(null);
                            setAppointmentService(item.mega.kind === "glasses" ? "glasses" : "contacts");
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
                onClick={() => { setSearchOpen((value) => !value); setOpenMega(null); setMobileOpen(false); setMobileChatOpen(false); }}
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

      <SheetPortal>
        <SheetOverlay className="bg-foreground/40" />
        <SheetPanel
          id="mobile-storefront-menu"
          className="fixed inset-y-0 left-0 z-50 w-[85%] max-w-sm overflow-y-auto overscroll-contain bg-background p-6"
          aria-describedby={undefined}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            mobileCloseRef.current?.focus({ preventScroll: true });
          }}
        >
          <SheetTitle className="sr-only">Главное меню</SheetTitle>
          <div className="mb-5 flex items-center justify-between">
            <SiteLogo onClick={() => setMobileOpen(false)} imageClassName="h-9" />
            <SheetClose asChild>
              <button ref={mobileCloseRef} type="button" className="-mr-2 grid min-h-11 min-w-11 place-items-center" aria-label="Закрыть">
                <X aria-hidden="true" className="h-5 w-5" />
              </button>
            </SheetClose>
          </div>

          <div className="mb-4 space-y-3 border-b border-border pb-4">
            <div className="block text-sm font-semibold">
              <span>Регион</span>
              <div className="mt-1 font-normal">
                <RoundedSelect
                  ariaLabel="Регион"
                  value={regionCode}
                  onValueChange={(next) => selectCity(next as RegionCode)}
                  options={CITIES.map(({ code, label }) => ({ value: code, label }))}
                />
              </div>
            </div>
            {/* Верхняя строка на мобильных скрыта: показываем те же акции города списком, без ротации */}
            {cityPromos.length > 0 && (
              <ul aria-label="Акции" className="divide-y divide-border">
                {cityPromos.map(([label, href]) => (
                  <li key={`${label}|${href}`}>
                    <a
                      href={href}
                      onClick={() => setMobileOpen(false)}
                      className="flex min-h-11 items-center py-2 text-sm font-medium leading-snug [overflow-wrap:anywhere]"
                    >
                      {label}
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <a
              href={regionalHref("/#promotions")}
              onClick={() => setMobileOpen(false)}
              className="inline-flex min-h-11 items-center rounded-full bg-brand px-4 text-sm font-semibold text-brand-foreground"
            >
              Все акции
            </a>
          </div>

          <nav aria-label="Категории и услуги" className={cn("flex flex-col gap-1", editing && "rounded outline outline-1 outline-offset-4 outline-muted-foreground")}>
            {navigationItems.map((item) => {
              const frameMenu = item.mega?.kind === "frames" && item.mega.category === "opravy" ? item.mega : undefined;
              const frameFacets = frameMenu && mobileFramesOpen ? facetStateFor(item) : undefined;
              const frameLinks = frameMenu && frameFacets?.status === "ready"
                ? availableHeaderMenuItems(frameMenu.shapes, frameFacets.summary)
                : [];

              return (
                <div key={item.href} className="border-b border-border">
                  <div className="flex items-stretch">
                    <a href={regionalHref(item.href)} onClick={() => setMobileOpen(false)} className="min-w-0 flex-1 py-3 text-lg">
                      {item.label}
                    </a>
                    {frameMenu && (
                      <button
                        type="button"
                        className="grid min-h-11 min-w-11 place-items-center"
                        aria-label={`Подменю «${item.label}»`}
                        aria-expanded={mobileFramesOpen}
                        aria-controls="mobile-frame-filters"
                        onClick={() => {
                          if (!mobileFramesOpen) loadMegaFacets(item);
                          setMobileFramesOpen(!mobileFramesOpen);
                        }}
                      >
                        <ChevronDown aria-hidden="true" className={cn("size-5", mobileFramesOpen && "rotate-180")} />
                      </button>
                    )}
                  </div>
                  {frameMenu && (
                    <div id="mobile-frame-filters" hidden={!mobileFramesOpen} className="pb-4">
                      {mobileFramesOpen && (
                        frameLinks.length > 0 ? (
                          <HeaderFrameShapeGroups items={frameLinks} city={cityCode} onNavigate={() => setMobileOpen(false)} />
                        ) : (
                          <p role="status" className="text-sm text-muted-foreground">
                            {frameFacets?.status === "loading" ? "Проверяем наличие…" : "Фильтры по оправам пока недоступны"}
                          </p>
                        )
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          <div className="mt-8 space-y-3 text-sm text-muted-foreground">
            <p>{localSalon.routeQuery}</p>
              <a href={contact.phone.href} className="block">{contact.phone.label}</a>
            <a href={contact.email.href} className="block">
              {contact.email.label}
            </a>
          </div>
        </SheetPanel>
      </SheetPortal>
      <AppointmentModal key={appointmentService} open={appointmentOpen} onOpenChange={setAppointmentOpen} defaultService={appointmentService} />
    </Sheet>
  );
}
