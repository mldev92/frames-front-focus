import { cn } from "@/lib/utils";

/** Условные схемы оптических дизайнов: показывают принцип, а не размеры зон. */
const C = 120;
const round = (value: number) => Math.round(value * 10) / 10;

const honeycomb = (() => {
  const dots: [number, number][] = [];
  const step = 11;
  for (let row = -8; row <= 8; row += 1) {
    for (let col = -8; col <= 8; col += 1) {
      const x = (col + (row % 2 ? 0.5 : 0)) * step;
      const y = row * step * 0.866;
      const distance = Math.hypot(x, y);
      if (distance > 27 && distance < 80) dots.push([round(C + x), round(C + y)]);
    }
  }
  return dots;
})();

const constellation = Array.from({ length: 7 }, (_, ring) => {
  const radius = 30 + ring * 9;
  const count = Math.round((2 * Math.PI * radius) / 9);
  return Array.from({ length: count }, (_, index): [number, number] => {
    const angle = (2 * Math.PI * index) / count;
    return [round(C + radius * Math.cos(angle)), round(C + radius * Math.sin(angle))];
  });
}).flat();

const dots = (points: [number, number][], r: number) =>
  points.map(([cx, cy]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={r} className="fill-brand" />);

const ring = (r: number, width: number, opacity = 1) => (
  <circle
    key={r}
    cx={C}
    cy={C}
    r={r}
    fill="none"
    strokeWidth={width}
    strokeOpacity={opacity}
    className="stroke-brand"
  />
);

function Optics({ slug }: { slug: string }) {
  switch (slug) {
    case "stellest":
      return dots(constellation, 2.6);
    case "miyosmart":
      return dots(honeycomb, 3.7);
    case "myocare":
      return [32, 41, 50, 59, 68, 77, 86, 95].map((r) => ring(r, 3.4, 0.85));
    case "myopilux-plus":
      return (
        <>
          <path
            d="M58 206 C70 168 104 160 108 122 H132 C136 160 170 168 182 206 A106 106 0 0 1 58 206Z"
            className="fill-brand"
            fillOpacity={0.8}
          />
          <path d="M20 116 H220" className="stroke-foreground" strokeOpacity={0.35} strokeDasharray="4 5" />
        </>
      );
    case "misight":
      return [44, 86].map((r) => ring(r, 19, 0.8));
    case "seed-1-day-pure-edof":
      return [12, 24, 36, 48, 60, 72, 84, 96].map((r, index) => ring(r, 12.4, 0.82 - index * 0.1));
    case "prima-bio-bi-focal":
      return ring(66, 48, 0.75);
    default:
      return null;
  }
}

export function MyopiaLensDiagram({
  slug,
  label,
  className,
}: {
  slug: string;
  label?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 240 240"
      className={cn("block", className)}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <circle cx={C} cy={C} r={112} className="fill-card stroke-border" strokeWidth={2} />
      <Optics slug={slug} />
    </svg>
  );
}
