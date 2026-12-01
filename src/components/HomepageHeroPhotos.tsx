import { useEffect, useRef, useState } from "react";
import { Images } from "lucide-react";

export function HomepageHeroPhotos({ first, second }: { first: string; second: string }) {
  const [showSecond, setShowSecond] = useState(false);
  const [loadedSecond, setLoadedSecond] = useState("");
  const secondPhoto = useRef<HTMLImageElement>(null);
  const hasSecond = Boolean(second && first !== second);
  const canSwitch = hasSecond && loadedSecond === second;

  useEffect(() => {
    if (secondPhoto.current?.complete && secondPhoto.current.naturalWidth > 0) {
      setLoadedSecond(second);
    }
  }, [second]);

  const selected = canSwitch && showSecond ? 1 : 0;
  return (
    <div className="o100-hero-media relative isolate overflow-hidden">
      {(hasSecond ? [first, second] : [first]).map((src, index) => (
        <img
          key={index}
          src={src}
          alt=""
          fetchPriority={index === 0 ? "high" : "low"}
          ref={index === 1 ? secondPhoto : undefined}
          onLoad={index === 1 ? () => setLoadedSecond(src) : undefined}
          className="o100-hero-banner absolute inset-0 size-full object-cover"
          data-active={selected === index}
        />
      ))}
      {canSwitch && (
        <button
          type="button"
          className="o100-hero-photo-switch absolute z-10 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-foreground/15 bg-cream/90 px-4 text-xs font-medium text-foreground hover:bg-cream focus-visible:outline-2 focus-visible:outline-offset-2"
          onClick={() => setShowSecond((current) => !current)}
        >
          <Images aria-hidden="true" size={15} strokeWidth={1.7} />
          Сменить фото
        </button>
      )}
    </div>
  );
}
