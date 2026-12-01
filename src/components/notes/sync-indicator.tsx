"use client";

import { AlertTriangle, Check, CloudOff, GitMerge, LoaderCircle, PenLine } from "lucide-react";
import { Tooltip } from "@/components/ui/tooltip";
import type { SyncState } from "@/features/notes/sync-controller";
import { cn } from "@/lib/utils/cn";

const LABELS: Record<SyncState["status"], string> = {
  saved: "Salvo",
  dirty: "Editando…",
  saving: "Salvando…",
  offline: "Offline",
  error: "Erro ao salvar",
  conflict: "Conflito",
};

const DETAILS: Record<SyncState["status"], string> = {
  saved: "Todas as alterações foram salvas na nuvem.",
  dirty: "As alterações serão salvas em instantes.",
  saving: "Enviando alterações…",
  offline:
    "Sem conexão. Suas alterações estão guardadas neste navegador e serão enviadas ao reconectar.",
  error: "Não foi possível salvar.",
  conflict: "Esta nota foi alterada em outro lugar. Escolha qual versão manter.",
};

export function SyncIndicator({ state }: { state: SyncState }) {
  const { status } = state;
  const Icon =
    status === "saved"
      ? Check
      : status === "saving"
        ? LoaderCircle
        : status === "dirty"
          ? PenLine
          : status === "offline"
            ? CloudOff
            : status === "conflict"
              ? GitMerge
              : AlertTriangle;
  return (
    <Tooltip
      content={state.errorMessage && status === "error" ? state.errorMessage : DETAILS[status]}
    >
      <span
        role="status"
        aria-live="polite"
        data-testid="sync-status"
        data-status={status}
        className={cn(
          "inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors",
          status === "saved" && "text-subtle",
          (status === "dirty" || status === "saving") && "text-muted",
          status === "offline" && "text-warning",
          (status === "error" || status === "conflict") && "bg-danger-soft text-danger",
        )}
      >
        <Icon
          className={cn("size-3.5", status === "saving" && "animate-spin")}
          aria-hidden="true"
        />
        <span className="hidden sm:inline">{LABELS[status]}</span>
      </span>
    </Tooltip>
  );
}
