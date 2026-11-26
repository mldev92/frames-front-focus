import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

const photoInterval = 7000;
const reducedMotionQuery = "(prefers-reduced-motion: reduce)";

export function HomepageHeroPhotos({ first, second }: { first: string; second: string }) {
  const [active, setActive] = useState(0);
  const [rotation, setRotation] = useState<"automatic" | "paused" | "playing">("automatic");
  const [hasFocus, setHasFocus] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(true);
  const [loadedSecond, setLoadedSecond] = useState("");
  const secondPhoto = useRef<HTMLImageElement>(null);
  const canRotate = first !== second;
  const ready = canRotate && loadedSecond === second;

  useEffect(() => {
    const preference = window.matchMedia(reducedMotionQuery);
    const update = () => setReducedMotion(preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (secondPhoto.current?.complete && secondPhoto.current.naturalWidth > 0) {
      setLoadedSecond(second);
    }
  }, [second]);

  useEffect(() => {
    if (!ready || reducedMotion || rotation === "paused") return;
    if (rotation === "automatic" && (hasFocus || hovered)) return;
    const timer = window.setInterval(() => setActive((current) => 1 - current), photoInterval);
    return () => window.clearInterval(timer);
  }, [ready, rotation, hasFocus, hovered, reducedMotion]);

  const selected = ready ? active : 0;
  return (
    <div
      className="o100-hero-media relative overflow-hidden bg-cream"
      onPointerEnter={(event) => {
        if (event.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setHasFocus(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setHasFocus(false);
      }}
    >
      {(canRotate ? [first, second] : [first]).map((src, index) => (
        <img
          key={index}
          src={src}
          alt=""
          fetchPriority={index === 0 ? "high" : "low"}
          ref={index === 1 ? secondPhoto : undefined}
          onLoad={index === 1 ? () => setLoadedSecond(src) : undefined}
          className="o100-hero-banner absolute inset-0 size-full object-cover"
          style={{ objectPosition: index === 0 ? "right 24%" : "right 20%" }}
          data-active={selected === index}
        />
      ))}
      {canRotate && (
        <div
          role="group"
          aria-label="Фотографии главного баннера"
          className="absolute bottom-2 left-3 flex rounded-full bg-cream px-1 text-foreground md:bottom-4 md:left-4"
        >
          {[0, 1].map((index) => (
            <button
              key={index}
              type="button"
              aria-label={index === 0 ? "Первое фото" : "Второе фото"}
              aria-pressed={selected === index}
              disabled={index === 1 && !ready}
              className="grid size-11 cursor-pointer place-items-center rounded-full focus-visible:outline-2 focus-visible:-outline-offset-4 disabled:cursor-default disabled:opacity-40"
              onClick={() => {
                setActive(index);
                setRotation("paused");
              }}
            >
              <span
                aria-hidden="true"
                className={`size-2.5 rounded-full border border-current ${selected === index ? "bg-current" : ""}`}
              />
            </button>
          ))}
          <button
            type="button"
            aria-label={rotation === "paused" ? "Запустить смену фотографий" : "Приостановить смену фотографий"}
            disabled={!ready}
            className="grid size-11 cursor-pointer place-items-center rounded-full focus-visible:outline-2 focus-visible:-outline-offset-4 disabled:cursor-default disabled:opacity-40 motion-reduce:hidden"
            onClick={() => setRotation((current) => current === "paused" ? "playing" : "paused")}
          >
            {rotation === "paused" ? <Play aria-hidden="true" size={16} /> : <Pause aria-hidden="true" size={16} />}
          </button>
        </div>
      )}
    </div>
  );
}
