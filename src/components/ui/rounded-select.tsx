import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Единый выпадающий список сайта. Нативный <select> рисует список средствами ОС
 * (квадратный, синий) и не стилизуется, поэтому везде используем этот компонент:
 * поле и список скруглены в одном стиле. Контракт близок к <select>: value —
 * строка, пустая строка допустима (Radix не принимает "" как значение пункта,
 * поэтому внутри она заменена служебным маркером).
 */
const EMPTY = "__empty__";

export type RoundedSelectOption = {
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
};

export function RoundedSelect({
  value,
  onValueChange,
  options,
  ariaLabel,
  disabled,
  className,
  id,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: RoundedSelectOption[];
  ariaLabel?: string;
  disabled?: boolean;
  /** Классы поля: ширина, высота, скругление, размер шрифта. */
  className?: string;
  id?: string;
}) {
  return (
    <SelectPrimitive.Root
      value={value === "" ? EMPTY : value}
      onValueChange={(next) => onValueChange(next === EMPTY ? "" : next)}
      disabled={disabled}
    >
      <SelectPrimitive.Trigger
        id={id}
        aria-label={ariaLabel}
        className={cn(
          "group flex min-h-10 w-full min-w-0 items-center justify-between gap-2 rounded-full border border-border bg-card px-4 text-left text-sm transition-colors",
          "hover:border-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand data-[state=open]:border-ink",
          "disabled:cursor-not-allowed disabled:bg-surface disabled:text-inactive disabled:hover:border-border",
          className,
        )}
      >
        <span className="min-w-0 flex-1 truncate">
          <SelectPrimitive.Value />
        </span>
        <SelectPrimitive.Icon asChild>
          <ChevronDown
            aria-hidden
            className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
          />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          collisionPadding={12}
          className={cn(
            "z-[100] max-h-[min(20rem,var(--radix-select-content-available-height))] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-lg",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0",
          )}
        >
          <SelectPrimitive.Viewport className="max-h-[inherit] overflow-y-auto p-1.5">
            {options.map((option) => (
              <SelectPrimitive.Item
                key={option.value === "" ? EMPTY : option.value}
                value={option.value === "" ? EMPTY : option.value}
                disabled={option.disabled}
                className="relative flex min-h-10 w-full cursor-pointer select-none items-center rounded-xl py-2 pl-3 pr-9 text-sm outline-none data-[highlighted]:bg-surface data-[state=checked]:font-medium data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
              >
                <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                <span className="absolute right-3 flex h-4 w-4 items-center justify-center text-brand">
                  <SelectPrimitive.ItemIndicator>
                    <Check className="h-4 w-4" />
                  </SelectPrimitive.ItemIndicator>
                </span>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

/** Сортировка каталога: один список для витрины и для линеек линз. */
export const SORT_OPTIONS: RoundedSelectOption[] = [
  { value: "default", label: "Популярные" },
  { value: "price_asc", label: "Сначала дешёвые" },
  { value: "price_desc", label: "Сначала дорогие" },
  { value: "name", label: "По названию" },
];
