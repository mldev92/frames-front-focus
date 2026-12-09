import { useEffect, useRef, useState } from "react";

export function HomepageHeroPhotos({ first, second }: { first: string; second: string }) {
  const [loadedSecond, setLoadedSecond] = useState("");
  const secondPhoto = useRef<HTMLImageElement>(null);
  const hasSecond = Boolean(second && first !== second);
  const secondReady = hasSecond && loadedSecond === second;

  useEffect(() => {
    if (secondPhoto.current?.complete && secondPhoto.current.naturalWidth > 0) {
      setLoadedSecond(second);
    }
  }, [second]);

  return (
    <div className="o100-hero-media relative isolate overflow-hidden" data-second-ready={secondReady}>
      {(hasSecond ? [first, second] : [first]).map((src, index) => (
        <img
          key={index}
          src={src}
          alt=""
          fetchPriority={index === 0 ? "high" : "low"}
          ref={index === 1 ? secondPhoto : undefined}
          onLoad={index === 1 ? () => setLoadedSecond(src) : undefined}
          className="o100-hero-banner absolute inset-0 size-full object-cover"
        />
      ))}
    </div>
  );
}
