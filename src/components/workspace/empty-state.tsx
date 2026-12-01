"use client";

import { CalendarDays, FilePlus2, Search } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { Kbd } from "@/components/ui/kbd";
import { useVaultActions } from "@/features/vault/use-vault-actions";
import { useWorkspace } from "@/features/workspace/store";
import { openDailyNote } from "./daily-note";

export function EmptyState() {
  const actions = useVaultActions();
  const setPalette = useWorkspace((s) => s.setPalette);

  const items = [
    { icon: FilePlus2, label: "Nova nota", keys: "Ctrl+N", onClick: () => actions.newNote(null) },
    { icon: Search, label: "Abrir nota", keys: "Ctrl+O", onClick: () => setPalette("switcher") },
    {
      icon: CalendarDays,
      label: "Nota do dia",
      keys: "Ctrl+Shift+D",
      onClick: () => void openDailyNote(actions),
    },
  ];

  return (
    <div className="flex h-full flex-col items-center justify-center px-6 text-center">
      <div className="animate-slide-up">
        <div className="mx-auto mb-5 flex size-14 items-center justify-center rounded-2xl border border-border bg-surface">
          <LogoMark className="size-8" />
        </div>
        <h1 className="text-lg font-semibold tracking-tight text-foreground">
          Nenhuma nota aberta
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          Escolha uma nota na barra lateral ou comece algo novo.
        </p>
        <div className="mx-auto mt-7 grid w-full max-w-xs gap-1.5">
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className="flex h-10 items-center gap-3 rounded-lg border border-border bg-surface px-3.5 text-sm text-foreground transition-colors hover:border-border-strong hover:bg-surface-2"
            >
              <item.icon className="size-4 text-accent" />
              {item.label}
              <Kbd className="ml-auto">{item.keys}</Kbd>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
