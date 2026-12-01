"use client";

import { useEffect, useRef, useState } from "react";
import { validateItemName } from "@/features/vault/domain";
import { cn } from "@/lib/utils/cn";

/** Campo de renomear inline. Enter confirma, Esc cancela, blur confirma. */
export function InlineRename({
  initial,
  onSubmit,
  onCancel,
  className,
}: {
  initial: string;
  onSubmit: (value: string) => void;
  onCancel: () => void;
  className?: string;
}) {
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  const done = useRef(false);
  const error = validateItemName(value);

  useEffect(() => {
    const input = ref.current;
    if (!input) return;
    input.focus();
    input.select();
  }, []);

  const finish = (commit: boolean) => {
    if (done.current) return;
    done.current = true;
    const trimmed = value.trim();
    if (commit && !error && trimmed !== initial) onSubmit(trimmed);
    else onCancel();
  };

  return (
    <input
      ref={ref}
      value={value}
      aria-label="Novo nome"
      aria-invalid={Boolean(error)}
      title={error ?? undefined}
      onChange={(e) => setValue(e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") finish(true);
        if (e.key === "Escape") finish(false);
      }}
      onBlur={() => finish(true)}
      className={cn(
        "h-6 w-full min-w-0 rounded-sm border border-accent bg-background px-1.5 text-[13px] text-foreground outline-none",
        error && "border-danger",
        className,
      )}
    />
  );
}
