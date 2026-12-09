import { useState } from "react";
import { Calendar, Mail, MessageCircle, Phone, Send } from "lucide-react";
import { AdminEditAction, AdminEditableArea } from "@/components/AdminEditableArea";
import { CityCatalogNav } from "@/components/NovokuznetskCatalogNav";
import { AppointmentModal } from "@/components/AppointmentModal";
import { SiteLogo } from "./SiteLogo";
import { CookieConsentPreview } from "./CookieConsentPreview";
import { useCityStore } from "@/lib/store/city";
import { META_EXTREMIST_NOTE, NEWS_CHANNELS, NK_SALONS, PRIMARY_SALON } from "@/data/contact";
import { serviceHref } from "@/data/services";
import { regionalSiteHref } from "@/lib/city-routing";
import { PROGRESSIVE_CATALOG } from "@/lib/progressive-lenses";
import { siteContentEditor, storefrontContact, useStorefrontContent } from "@/lib/storefront-content";

const footerMenuKeys = ["catalog", "services", "company", "help"] as const;

export function Footer({ showHomepagePanels = false }: { showHomepagePanels?: boolean }) {
  const currentYear = new Date().getFullYear();
  const city = useCityStore((state) => state.city);
  const [appointmentOpen, setAppointmentOpen] = useState(false);
  const content = useStorefrontContent();
  const contact = storefrontContact(city, content);
  const cityColumns = footerMenuKeys.map((key) => {
    const column = content[key];
    const links = column.links.filter(
      ([, href]) =>
        city === "spb" ||
        ![
          "/catalog_s/linzy_dlya_ochkov/",
          PROGRESSIVE_CATALOG,
          "/linzy-spb/",
          "/biometriya-glaza/",
          "/linzy-dlya-kontrolya-miopii/",
          "/optika-spb/",
        ].includes(href),
    );

    if (key === "catalog" && city === "spb" && !links.some(([, href]) => href === PROGRESSIVE_CATALOG)) {
      const lensLinkIndex = links.findIndex(([, href]) => href === "/catalog_s/linzy_dlya_ochkov/");
      links.splice(lensLinkIndex === -1 ? links.length : lensLinkIndex + 1, 0, [
        "Прогрессивные линзы",
        PROGRESSIVE_CATALOG,
      ]);
    }

    return { ...column, key, links };
  });

  return (
    <footer className={showHomepagePanels ? "mt-8 pb-8" : "border-t border-border pb-8 pt-10 lg:pt-12"} style={{ background: "#FFFEFE" }}>
      {showHomepagePanels && (
        <section aria-label="Запись, контакты и новости" className="bg-cream py-7 lg:py-9">
          <div className="storefront-container">
            <div className="grid md:grid-cols-3 gap-5">
              <div
                className="rounded-2xl bg-background p-6 flex items-start justify-between gap-4"
                style={{ boxShadow: "0 1px 2px rgba(0,0,0,0.02), 0 8px 24px -16px rgba(0,0,0,0.08)" }}
              >
                <div className="flex-1">
                  <div className="font-serif text-lg" style={{ lineHeight: 1.2, marginBottom: 8 }}>
                    Запишитесь на проверку зрения
                  </div>
                  <p className="text-sm text-muted-foreground" style={{ marginBottom: 18 }}>
                    Выберите удобное время и приходите в ближайший салон.
                  </p>
                  <button
                    type="button"
                    onClick={() => setAppointmentOpen(true)}
                    className="inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white hover:opacity-90 transition-opacity cursor-pointer"
                    style={{ background: "var(--brand)" }}
                  >
                    Записаться
                  </button>
                </div>
                <span
                  className="flex items-center justify-center rounded-full shrink-0"
                  style={{
                    width: 56,
                    height: 56,
                    background: "color-mix(in oklab, var(--brand) 10%, transparent)",
                    color: "var(--brand)",
                  }}
                >
                  <Calendar size={24} strokeWidth={1.5} />
                </span>
              </div>

              <div
                className="rounded-2xl bg-background p-6 flex flex-col"
                style={{ boxShadow: "0 1px 2px rgba(0,0,0,0.02), 0 8px 24px -16px rgba(0,0,0,0.08)" }}
              >
                <div className="font-serif text-lg" style={{ lineHeight: 1.2, marginBottom: 8 }}>
                  Свяжитесь с нами
                </div>
                <a
                  href={contact.phone.href}
                  className="text-lg font-semibold text-foreground hover:text-brand transition-colors"
                >
                  {contact.phone.label}
                </a>
                <p className="text-xs text-muted-foreground mt-1 mb-4">
                  {city === "nvk" ? NK_SALONS[0].hours : PRIMARY_SALON.hours}
                </p>
                <a
                  href={city === "nvk" ? "/contacts/" : "/optika-spb/"}
                  className="mb-4 inline-flex text-xs font-medium text-brand transition-opacity hover:opacity-70"
                >
                  {city === "nvk" ? "Салоны в Новокузнецке →" : "Оптика в Санкт-Петербурге →"}
                </a>
                <div className="mt-auto flex flex-wrap items-center gap-2">
                  {[
                    { name: "Email", href: contact.email.href, icon: Mail },
                    { name: "Telegram", href: contact.telegram.href, icon: Send },
                    { name: "MAX", href: contact.max.href, icon: MessageCircle },
                  ].map((m) => (
                    <a
                      key={m.name}
                      href={m.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full text-xs font-medium border border-border px-3 py-1.5 hover:border-brand hover:text-brand transition-colors"
                    >
                      <m.icon aria-hidden="true" className="h-3 w-3" />
                      {m.name}
                    </a>
                  ))}
                </div>
              </div>

              <div
                className="rounded-2xl bg-background p-6 flex flex-col"
                style={{ boxShadow: "0 1px 2px rgba(0,0,0,0.02), 0 8px 24px -16px rgba(0,0,0,0.08)" }}
              >
                <div className="font-serif text-lg" style={{ lineHeight: 1.2, marginBottom: 8 }}>
                  Новости и акции
                </div>
                <p className="text-sm text-muted-foreground" style={{ marginBottom: 18 }}>
                  Публикуем актуальные предложения в наших официальных каналах.
                </p>
                <div className="mt-auto">
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={NEWS_CHANNELS.vk.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex flex-1 items-center justify-center rounded-full bg-brand px-4 py-3 text-sm font-semibold text-white"
                    >
                      {NEWS_CHANNELS.vk.label}
                    </a>
                    <a
                      href={NEWS_CHANNELS.instagram.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex flex-1 items-center justify-center rounded-full border border-brand px-4 py-3 text-sm font-semibold text-brand"
                    >
                      {NEWS_CHANNELS.instagram.label}*
                    </a>
                  </div>
                  <p className="mt-2 text-[10px] leading-snug text-muted-foreground">
                    {META_EXTREMIST_NOTE}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
      <div className={showHomepagePanels ? "storefront-container pt-8" : "storefront-container"}>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-10 mb-12">
          <AdminEditableArea className="col-span-2" href={siteContentEditor("intro")} label="Редактировать текст подвала" action="Редактировать текст">
            <SiteLogo imageClassName="h-10 sm:h-12" loading="lazy" />
            <p className="mt-4 text-sm text-muted-foreground max-w-xs">
              {content.intro.text}
            </p>
          </AdminEditableArea>

          {cityColumns.map((col) => (
            <AdminEditableArea key={col.key} href={siteContentEditor(col.key)} label={`Редактировать меню подвала: ${col.title}`} action="Редактировать меню">
              <div className="font-serif text-sm uppercase tracking-wider mb-4">{col.title}</div>
              <ul className="space-y-2 text-sm text-muted-foreground">
                {col.links.map(([label, href]) => {
                  const resolvedHref =
                    href === "/kabinet-diagnostiki-spb/" ? serviceHref("diagnostika", city) : href;

                  return (
                    <li key={`${label}-${href}`}>
                      {href === "/uslugi/priem-vracha" ? (
                        <button
                          type="button"
                          onClick={() => setAppointmentOpen(true)}
                          className="hover:text-foreground transition-colors"
                        >
                          {label}
                        </button>
                      ) : (
                        <a
                          href={regionalSiteHref(resolvedHref, city)}
                          className="hover:text-foreground transition-colors"
                        >
                          {label}
                        </a>
                      )}
                    </li>
                  );
                })}
              </ul>
            </AdminEditableArea>
          ))}
        </div>

        <CityCatalogNav className="mb-6" />

        <div className="border-t border-border pt-8 flex flex-col md:flex-row justify-between items-start md:items-center gap-4 text-xs text-muted-foreground">
          <div>
            <AdminEditAction className="mr-2" href={siteContentEditor("legal")} label="Редактировать подпись в подвале" action="Редактировать подпись" />
            © {currentYear} {content.legal.text} · {content.legal[city]} ·{" "}
            <a href={contact.email.href} className="hover:text-foreground">
              {contact.email.label}
            </a>
            {import.meta.env.DEV && <CookieConsentPreview />}
          </div>
          <div className="flex gap-4">
            <AdminEditAction href={siteContentEditor(`contact_${city}`)} label="Редактировать контакты региона" action="Редактировать контакты" />
            <a
              href={contact.phone.href}
              aria-label={`Позвонить: ${contact.phone.label}`}
              className="p-2 rounded-full bg-foreground/10 hover:bg-foreground/20 transition-colors"
            >
              <Phone className="h-5 w-5" />
            </a>
            <a
              href={contact.telegram.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Telegram"
              className="p-2 rounded-full bg-foreground/10 hover:bg-foreground/20 transition-colors"
            >
              <Send className="h-5 w-5" />
            </a>
            <a
              href={contact.max.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="MAX"
              className="p-2 rounded-full bg-foreground/10 hover:bg-foreground/20 transition-colors"
            >
              <MessageCircle className="h-5 w-5" />
            </a>
            <a
              href={contact.email.href}
              aria-label="Email"
              className="p-2 rounded-full bg-foreground/10 hover:bg-foreground/20 transition-colors"
            >
              <Mail className="h-5 w-5" />
            </a>
          </div>
        </div>
        {!showHomepagePanels && (
          <div className="mt-2 flex flex-wrap items-center gap-x-5 text-xs text-muted-foreground">
            <a href={NEWS_CHANNELS.vk.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center hover:text-foreground">
              {NEWS_CHANNELS.vk.label}
            </a>
            <a href={NEWS_CHANNELS.instagram.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center hover:text-foreground">
              {NEWS_CHANNELS.instagram.label}*
            </a>
            <span>{META_EXTREMIST_NOTE}</span>
          </div>
        )}
      </div>
      <AppointmentModal open={appointmentOpen} onOpenChange={setAppointmentOpen} />
    </footer>
  );
}
