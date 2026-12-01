import type { ComponentProps } from "react";
import { cn } from "@/lib/utils/cn";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-10 w-full min-w-0 rounded-md border border-border-strong bg-surface px-3 text-sm text-foreground transition-[border-color,box-shadow] duration-150 outline-none placeholder:text-subtle",
        "focus-visible:border-accent focus-visible:ring-3 focus-visible:ring-accent-soft focus-visible:outline-none",
        "disabled:opacity-50 aria-invalid:border-danger aria-invalid:ring-danger-soft",
        className,
      )}
      {...props}
    />
  );
}
