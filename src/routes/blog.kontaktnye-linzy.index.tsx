import { createFileRoute } from "@tanstack/react-router";
import { ContactLensCare } from "@/components/ContactLensCatalogSeo";

const title = "Гид по уходу за контактными линзами";

export const Route = createFileRoute("/blog/kontaktnye-linzy/")({
  head: () => ({
    meta: [
      { title: `${title} · ОПТИКА 100%` },
      {
        name: "description",
        content: "Как обращаться с однодневными контактными линзами, чем очищать линзы плановой замены и как их хранить.",
      },
    ],
    links: [{ rel: "canonical", href: "https://optika100.com/blog/kontaktnye-linzy/" }],
  }),
  component: ContactLensCarePage,
});

function ContactLensCarePage() {
  return (
    <article className="mx-auto max-w-5xl space-y-8 px-4 py-12 text-[15px] leading-7 lg:px-8">
      <h1 className="font-serif text-4xl leading-tight lg:text-5xl">{title}</h1>
      <section>
        <h2 className="font-serif text-3xl leading-tight">Однодневные и линзы плановой замены</h2>
        <ContactLensCare />
      </section>
    </article>
  );
}
