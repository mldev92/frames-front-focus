import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export function TBankWidget({ className }: { className?: string }) {
  return (
    <Link
      to="/tinkoff"
      className={cn("mt-3 inline-flex min-h-12 max-w-full items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2.5 text-red-950 transition-colors hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand", className)}
    >
      <img src="/t_icon_red.webp" alt="" className="h-9 w-8 shrink-0" />
      <span className="text-sm font-semibold">
        Рассрочка от Т-Банка
        <span className="block text-xs font-medium underline">Подробнее</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-4 shrink-0" />
    </Link>
  );
}
