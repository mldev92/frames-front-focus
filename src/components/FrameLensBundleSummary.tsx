import { StellestTintWarning } from "@/components/StellestTintNotice";
import { formatPrice, type FrameLensBundle } from "@/lib/store/cart";

export function FrameLensBundleSummary({ bundle }: { bundle: FrameLensBundle }) {
  const { frame, selection } = bundle.draft;
  return (
    <div>
      <p className="font-medium">{frame.brand} {frame.name}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Оправа {frame.color && `· ${frame.color} `}· 1 шт. · {formatPrice(frame.price)}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">Линзы · 2 шт. · {selection.chosenOffer}</p>
      <p className="mt-1 text-sm font-medium">
        {bundle.lensUnitPrice === null
          ? "Стоимость комплекта уточнит специалист"
          : `Ориентир за комплект: ${formatPrice(frame.price + bundle.lensUnitPrice * 2)}`}
      </p>
      <StellestTintWarning line={selection.chosenOffer ?? ""} />
    </div>
  );
}
