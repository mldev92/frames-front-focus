import { Close, Content } from "@radix-ui/react-dialog";
import { ChevronLeft, ChevronRight, X, ZoomIn } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { TryOnBadge, TryOnIcon } from "@/components/TryOnIcon";
import {
  Dialog,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { galleryThumbnail } from "@/lib/characteristics";
import { cn } from "@/lib/utils";

export const missingProductPhoto = "/no-product-image.svg";

interface ProductDetailGalleryProps {
  name: string;
  images: string[];
  currentImage: string;
  onSelect: (image: string) => void;
  onImageError: (image: string) => void;
  compact?: boolean;
  onTryOn?: () => void;
}

export function ProductDetailGallery({
  name, images, currentImage, onSelect, onImageError, compact, onTryOn,
}: ProductDetailGalleryProps) {
  const currentIndex = images.indexOf(currentImage);
  const hasPhoto = currentIndex !== -1;
  const hasMultiplePhotos = images.length > 1;
  const hasRail = hasMultiplePhotos || Boolean(onTryOn);
  const photoCount = hasPhoto ? `Фото ${currentIndex + 1} из ${images.length}` : "Фото недоступно";
  const move = (step: number) => onSelect(images[(currentIndex + step + images.length) % images.length]);

  // Прокручиваем только ленту миниатюр, не страницу.
  const railRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const rail = railRef.current;
    const active = rail?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!rail || !active) return;
    rail.scrollTo({
      left: active.offsetLeft - (rail.clientWidth - active.offsetWidth) / 2,
      top: active.offsetTop - (rail.clientHeight - active.offsetHeight) / 2,
    });
  }, [currentIndex]);

  function handleArrows(event: KeyboardEvent) {
    if (!hasMultiplePhotos || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
    event.preventDefault();
    event.stopPropagation();
    move(event.key === "ArrowLeft" ? -1 : 1);
  }

  const navigation = hasMultiplePhotos && (
    <>
      <button type="button" aria-label="Предыдущее фото" onClick={() => move(-1)} className="grid size-11 place-items-center rounded-full border border-border hover:bg-surface">
        <ChevronLeft aria-hidden="true" className="size-5" />
      </button>
      <span aria-live="polite" className="whitespace-nowrap text-sm text-foreground">{photoCount}</span>
      <button type="button" aria-label="Следующее фото" onClick={() => move(1)} className="grid size-11 place-items-center rounded-full border border-border hover:bg-surface">
        <ChevronRight aria-hidden="true" className="size-5" />
      </button>
    </>
  );

  return (
    <section
      aria-label="Фотографии товара"
      onKeyDown={handleArrows}
      className={cn("grid gap-3", hasRail && "sm:grid-cols-[auto_minmax(0,1fr)]")}
    >
      <Dialog>
        <div className={cn("min-w-0", hasRail && "sm:col-start-2 sm:row-start-1")}>
          <div className={cn(
            "group relative flex items-center justify-center overflow-hidden rounded-xl bg-surface sm:min-h-[420px] sm:py-6 lg:min-h-[560px]",
            compact ? "h-56 sm:h-auto" : "min-h-[270px]",
          )}>
            <img
              key={currentImage}
              src={currentImage}
              alt={hasPhoto ? name : "Фото товара недоступно"}
              referrerPolicy="no-referrer"
              onError={hasPhoto ? () => onImageError(currentImage) : undefined}
              className={cn(
                "product-gallery-image max-h-[80%] max-w-[80%] object-contain mix-blend-multiply",
                // Высота блока не меняется при листании: фото вместе с отступами помещается в min-h.
                hasMultiplePhotos && "sm:max-h-[23rem] lg:max-h-[32rem]",
              )}
            />
            {onTryOn && (
              <TryOnBadge variant="pill" label="Примерить" className="absolute top-4 right-4" onClick={onTryOn} />
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1">
            {navigation}
            {hasPhoto ? (
              <DialogTrigger asChild>
                <button type="button" className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-3 text-sm font-medium hover:bg-surface">
                  <ZoomIn aria-hidden="true" className="size-4" />
                  Увеличить фото
                </button>
              </DialogTrigger>
            ) : (
              <p role="status" className="text-sm text-muted-foreground">Фото недоступно</p>
            )}
          </div>
        </div>
        <DialogPortal>
          <DialogOverlay className="motion-reduce:animate-none" />
          <Content
            onKeyDown={handleArrows}
            className="fixed left-1/2 top-1/2 z-[70] grid max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-5xl -translate-x-1/2 -translate-y-1/2 gap-3 overflow-auto rounded-xl bg-background p-4 shadow-lg sm:p-6"
          >
            <DialogTitle className="pr-12 text-lg">Фото товара</DialogTitle>
            <DialogDescription className="sr-only">{name}</DialogDescription>
            <Close aria-label="Закрыть фото" className="absolute right-2 top-2 grid size-11 place-items-center rounded-full border border-border hover:bg-surface">
              <X aria-hidden="true" className="size-5" />
            </Close>
            <img
              key={currentImage}
              src={currentImage}
              alt={hasPhoto ? name : "Фото товара недоступно"}
              referrerPolicy="no-referrer"
              onError={hasPhoto ? () => onImageError(currentImage) : undefined}
              className="mx-auto max-h-[min(65dvh,48rem)] w-full object-contain"
            />
            <div className="flex items-center justify-center gap-3">
              {navigation || <span aria-live="polite" className="text-sm">{photoCount}</span>}
            </div>
          </Content>
        </DialogPortal>
      </Dialog>

      {hasRail && (
        <div
          ref={railRef}
          className="relative flex gap-2 overflow-x-auto [scrollbar-width:thin] sm:col-start-1 sm:row-start-1 sm:max-h-[35rem] sm:flex-col sm:overflow-x-hidden sm:overflow-y-auto"
        >
          {images.map((image, index) => (
            <button
              key={image}
              type="button"
              aria-label={`Показать фото ${index + 1}`}
              aria-pressed={image === currentImage}
              onClick={() => onSelect(image)}
              className={cn(
                "grid size-12 shrink-0 grid-rows-[minmax(0,1fr)] place-items-center overflow-hidden rounded-md border-2 bg-surface sm:size-16",
                image === currentImage ? "border-brand" : "border-border hover:border-brand",
                !hasMultiplePhotos && "hidden",
              )}
            >
              <img
                src={galleryThumbnail(image)}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => onImageError(image)}
                className="size-full object-contain mix-blend-multiply"
              />
            </button>
          ))}
          {onTryOn && (
            <button
              type="button"
              onClick={onTryOn}
              aria-label="Примерить онлайн"
              className="hidden size-16 shrink-0 place-items-center rounded-md border-2 border-border bg-surface hover:border-brand sm:grid"
            >
              <TryOnIcon className="size-6" />
            </button>
          )}
        </div>
      )}
    </section>
  );
}
