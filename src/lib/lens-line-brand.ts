import { brandDisplayLabel } from "@/components/LensWizard/LensWizard";
import type { LensLineCard } from "@/lib/api/lens-recommend";

const LENS_BRAND_MARKS: Record<string, string> = {
  essilor: "/lens-brands/essilor.png",
  hoya: "/lens-brands/hoya.svg",
  zeiss: "/lens-brands/zeiss.svg",
  synchrony: "/lens-brands/synchrony.png",
};

const LENS_LINE_BRAND_MARKS = [
  { matches: /stellest/i, src: "/lens-brands/stellest.png", alt: "Stellest" },
  { matches: /elements/i, src: "/lens-brands/elements.png", alt: "Elements" },
];

export function lensLineBrandMark(card: Pick<LensLineCard, "title" | "supplier">): { src: string; alt: string } {
  return (
    LENS_LINE_BRAND_MARKS.find(({ matches }) => matches.test(card.title)) ?? {
      src: LENS_BRAND_MARKS[card.supplier],
      alt: brandDisplayLabel(card.supplier),
    }
  );
}
