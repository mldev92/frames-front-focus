import { useEffect, useRef, useState } from "react";

import { AppointmentModal } from "@/components/AppointmentModal";
import lensCoatingsCss from "@/content/pokrytiya-linz-dlya-ochkov.css?raw";
import lensCoatingsHtml from "@/content/pokrytiya-linz-dlya-ochkov.html?raw";

// Постоянный объект: иначе React 19 при перерисовке заменит разметку и отвяжет обработчики.
const LENS_COATINGS_HTML = { __html: lensCoatingsHtml };

// Аудит, № 66: блоки статьи видны сразу, без проявления при прокрутке, в том числе в готовом
// HTML без JavaScript. Правило стоит после стилей статьи и поэтому сильнее её .reveal.
const LENS_COATINGS_CSS = `${lensCoatingsCss}
.lens-coatings-page .reveal { opacity: 1; transform: none; transition: none; }
`;

export function LensCoatingsArticlePage() {
  const rootRef = useRef<HTMLDivElement>(null);
  const [appointmentOpen, setAppointmentOpen] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const cleanups: Array<() => void> = [];
    const handleTocClick = (event: Event) => {
      event.preventDefault();

      const link = event.currentTarget as HTMLAnchorElement;
      const href = link.getAttribute("href");
      if (!href) return;

      const target = root.querySelector<HTMLElement>(href);
      if (!target) return;

      const y = target.getBoundingClientRect().top + window.scrollY - 80;
      window.scrollTo({ top: y, behavior: "smooth" });
    };

    root.querySelectorAll<HTMLAnchorElement>('.toc-list a[href^="#"]').forEach((link) => {
      link.addEventListener("click", handleTocClick);
      cleanups.push(() => link.removeEventListener("click", handleTocClick));
    });

    const handleAppointmentClick = (event: Event) => {
      event.preventDefault();
      setAppointmentOpen(true);
    };

    root.querySelectorAll<HTMLElement>("[data-appointment-trigger]").forEach((trigger) => {
      trigger.addEventListener("click", handleAppointmentClick);
      cleanups.push(() => trigger.removeEventListener("click", handleAppointmentClick));
    });

    return () => cleanups.forEach((cleanup) => cleanup());
  }, []);

  return (
    <>
      <style>{LENS_COATINGS_CSS}</style>
      <article
        ref={rootRef}
        className="lens-coatings-page"
        dangerouslySetInnerHTML={LENS_COATINGS_HTML}
      />
      <AppointmentModal open={appointmentOpen} onOpenChange={setAppointmentOpen} />
    </>
  );
}
