import { useQuery } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { useCallback, useState, type ReactNode } from "react";
import { AdminEditMode, adminActionClass, adminProductEditHref, adminShortcutsUrl } from "@/lib/admin-edit-mode";
import type { ResolvedCatalogRoute } from "@/lib/catalog-route";
import { NativeBitrixPanel } from "./NativeBitrixPanel";

const editModeKey = "o100-admin-edit-mode";

export function AdminShortcuts({ children }: { children: ReactNode }) {
  const [nativeReady, setNativeReady] = useState(false);
  const [editing, setEditing] = useState(() => {
    try {
      return typeof window === "undefined" || window.sessionStorage.getItem(editModeKey) !== "off";
    } catch {
      return true;
    }
  });
  const { data: isAdmin, isError } = useQuery({
    queryKey: ["storefront-admin-session"],
    enabled: !import.meta.env.SSR,
    retry: false,
    queryFn: async ({ signal }) => {
      const response = await fetch(adminShortcutsUrl, { cache: "no-store", signal });
      if (!response.ok) return false;
      const session = await response.json();
      return session?.isAdmin === true;
    },
  });
  const productId = useRouterState({
    select: ({ matches }) => {
      const route = matches.at(-1)?.loaderData as ResolvedCatalogRoute | undefined;
      return route?.kind === "product" ? route.data.product.id : undefined;
    },
  });
  const page = useRouterState({ select: (state) => state.location.pathname });
  const href = useRouterState({ select: (state) => state.location.href });
  const showToolbar = isAdmin === true && !isError;
  const editProductHref = adminProductEditHref(productId);

  const updateEditing = useCallback((next: boolean) => {
    setEditing(next);
    try {
      window.sessionStorage.setItem(editModeKey, next ? "on" : "off");
    } catch {
      // Режим правки доступен и при отключённом хранилище.
    }
  }, []);

  return (
    <AdminEditMode.Provider value={showToolbar && editing}>
      {showToolbar && (
        <NativeBitrixPanel page={page} href={href} productId={productId} onReady={setNativeReady} onEditModeChange={updateEditing} />
      )}
      {showToolbar && !nativeReady && (
        <nav
          aria-label="Управление сайтом"
          className="flex flex-wrap items-center gap-1 border-b border-border bg-muted px-2 py-1 lg:px-8"
        >
          <a className={adminActionClass} href="/bitrix/admin/">Админка Битрикс</a>
          <button
            type="button"
            className={`${adminActionClass} border border-border aria-pressed:bg-background aria-pressed:font-semibold`}
            aria-pressed={editing}
            onClick={() => updateEditing(!editing)}
          >
            Режим правки
          </button>
          {editing && page === "/" && (
            <a className={adminActionClass} href="/bitrix/admin/o100_homepage.php">Редактировать главную</a>
          )}
          {editing && editProductHref && (
            <a className={adminActionClass} href={editProductHref}>Редактировать товар</a>
          )}
        </nav>
      )}
      {children}
    </AdminEditMode.Provider>
  );
}
