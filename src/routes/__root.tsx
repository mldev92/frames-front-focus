import { CartMigration } from "@/components/CartMigration";
import { LensPriceRefresh } from "@/components/LensPriceRefresh";
import { StorefrontFreshness } from "@/components/StorefrontFreshness";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { Toaster } from "sonner";

import appCss from "../styles.css?url";
import { AdminShortcuts } from "@/components/layout/AdminShortcuts";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { CartDrawer } from "@/components/layout/CartDrawer";
import { installClientErrorReporting } from "@/lib/monitoring";
import { useEffect } from "react";
import { useCityStore } from "@/lib/store/city";
import { GOOGLE_ANALYTICS_BOOTSTRAP, YANDEX_METRIKA_BOOTSTRAP, YANDEX_METRIKA_ID } from "@/lib/google-analytics";
import { catalogHref } from "@/data/categories";

function NotFoundComponent() {
  const city = useCityStore((state) => state.city);
  return (
    <div className="storefront-container py-16 sm:py-24" data-storefront-not-found>
      <div className="mx-auto max-w-xl rounded-2xl bg-cream px-6 py-10 text-center sm:px-12 sm:py-14">
        <p className="text-sm font-semibold text-brand">404</p>
        <h1 className="mt-3 font-serif text-4xl sm:text-5xl">Страница не найдена</h1>
        <p className="mt-4 text-base text-muted-foreground">
          Проверьте адрес или выберите нужный раздел каталога.
        </p>
        <div className="mt-7 flex flex-wrap justify-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
          >
            На главную
          </Link>
          <a
            href={catalogHref("opravy", city)}
            className="inline-flex items-center justify-center rounded-full border border-foreground px-5 py-2.5 text-sm font-semibold hover:bg-background"
          >
            В каталог
          </a>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="font-serif text-2xl">Что-то пошло не так</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Попробуйте обновить страницу или вернитесь на главную.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-sm bg-ink px-5 py-2.5 text-sm text-primary-foreground hover:opacity-90"
          >
            Попробовать снова
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-sm border border-border px-5 py-2.5 text-sm hover:bg-accent"
          >
            На главную
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "release", content: import.meta.env.VITE_RELEASE_SHA ?? "development" },
      { title: "ОПТИКА 100% — оправы, солнцезащитные очки и контактные линзы" },
      {
        name: "description",
        content:
          "Сеть оптических салонов и интернет-магазин ОПТИКА 100%: оправы, солнцезащитные очки, контактные линзы, услуги офтальмолога.",
      },
      { property: "og:type", content: "website" },
      { property: "og:title", content: "ОПТИКА 100%" },
      {
        property: "og:description",
        content: "Оправы, солнцезащитные очки, контактные линзы и услуги клиники зрения.",
      },
    ],
    links: [
      { rel: "icon", href: "/favicon.ico?v=2", type: "image/x-icon" },
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,500;9..144,600&family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap",
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

declare global {
  interface Window {
    ym?: (id: number, method: string, ...args: unknown[]) => void;
  }
}

const REGIONAL_REDIRECT_BOOTSTRAP = `(function(){try{
  var stored=JSON.parse(localStorage.getItem("o100-city-v2")||"null");
  if(!stored||!stored.state||stored.state.city!=="nvk")return;
  var path=location.pathname.endsWith("/")?location.pathname:location.pathname+"/";
  var fallbacks={
    "/optika-spb/":"/contacts/",
    "/tsvetnye-linzy-s-dioptriyami/":"/catalog_n/kontaktnye_linzy/tsvetnye/",
    "/biometriya-glaza/":"/kabinet-diagnostiki-nk/",
    "/kabinet-diagnostiki-spb/":"/kabinet-diagnostiki-nk/"
  };
  var target=fallbacks[path];
  if(target)location.replace(target+location.search+location.hash);
}catch(_error){}})();`;

function RootShell({ children }: { children: React.ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const hasCanonical = useRouterState({ select: (state) => state.matches.some((match) => match.links?.some((link) => link?.rel === "canonical")) });
  const privatePage = /^\/(?:basket|checkout|personal|search)(?:\/|$)/.test(pathname);
  const canonicalPath = pathname === "/" ? "/" : `${pathname.replace(/\/$/, "")}/`;
  return (
    <html lang="ru">
      <head>
        <HeadContent />
        {import.meta.env.VITE_PRIVATE_BETA === "false" && (
          <script dangerouslySetInnerHTML={{ __html: GOOGLE_ANALYTICS_BOOTSTRAP }} />
        )}
        {import.meta.env.VITE_PRIVATE_BETA === "false" && (
          <script dangerouslySetInnerHTML={{ __html: YANDEX_METRIKA_BOOTSTRAP }} />
        )}
        {!hasCanonical && <link rel="canonical" href={`https://optika100.com${canonicalPath}`} />}
        {privatePage && <meta name="robots" content="noindex, follow" />}
      </head>
      <body>
        <script dangerouslySetInnerHTML={{ __html: REGIONAL_REDIRECT_BOOTSTRAP }} />
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();
  const isHomepage = useRouterState({ select: (state) => state.location.pathname === "/" });
  useEffect(() => {
    installClientErrorReporting();
    void useCityStore.persist.rehydrate();
  }, []);
  // Метрика сама не видит переходы внутри React-сайта: первый просмотр отправляет init,
  // каждый следующий адрес — отдельный хит с прежним адресом как referer.
  useEffect(
    () =>
      router.subscribe("onResolved", ({ fromLocation, hrefChanged }) => {
        if (!fromLocation || !hrefChanged) return;
        window.ym?.(YANDEX_METRIKA_ID, "hit", window.location.href, {
          referer: new URL(fromLocation.href, window.location.origin).href,
        });
      }),
    [router],
  );
  return (
    <QueryClientProvider client={queryClient}>
      <div className="flex min-h-screen min-w-0 flex-col overflow-x-clip">
        <AdminShortcuts>
          <Header />
          <CartMigration />
          <StorefrontFreshness />
          <LensPriceRefresh />
          <main className="min-w-0 flex-1 overflow-x-clip">
            <Outlet />
          </main>
          <Footer showHomepagePanels={isHomepage} />
        </AdminShortcuts>
      </div>
      <CartDrawer />
      <Toaster position="bottom-right" />
    </QueryClientProvider>
  );
}
