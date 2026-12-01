"use client";

import { LogOut, Settings } from "lucide-react";
import { useTransition } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/menu";
import { logoutAction } from "@/features/auth/actions";
import { clearDrafts } from "@/features/notes/drafts";
import {
  disposeAllSessions,
  flushAllSessions,
  hasUnsavedSessions,
} from "@/features/notes/sessions";
import { useProfile } from "@/features/settings/hooks";
import { useWorkspace } from "@/features/workspace/store";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { cn } from "@/lib/utils/cn";

function initials(name: string | null | undefined, email: string | null | undefined) {
  const source = name?.trim() || email || "?";
  const parts = source.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

export async function signOut() {
  await flushAllSessions();
  if (hasUnsavedSessions()) {
    const ok = await confirmAction({
      title: "Sair sem salvar?",
      description: "Algumas alterações ainda não foram enviadas ao servidor e serão perdidas.",
      confirmLabel: "Sair mesmo assim",
      variant: "danger",
    });
    if (!ok) return;
  }
  disposeAllSessions();
  await clearDrafts();
  useWorkspace.getState().reset();
  try {
    localStorage.removeItem("nimbo:workspace");
  } catch {
    // ignora
  }
  await logoutAction();
  // Recarga completa: descarta o DOM e os caches em memória do usuário anterior.
  window.location.replace("/login");
}

export function UserMenu({ compact = false }: { compact?: boolean }) {
  const { data: profile } = useProfile();
  const setSettingsOpen = useWorkspace((s) => s.setSettingsOpen);
  const [pending, startTransition] = useTransition();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label="Menu do usuário"
          className={cn(
            "flex items-center justify-center rounded-full bg-accent-soft font-semibold text-accent ring-1 ring-border-strong transition-shadow hover:ring-accent",
            compact ? "size-7 text-[11px]" : "size-8 text-xs",
          )}
        >
          {initials(profile?.display_name, profile?.email)}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="right" align="end" className="w-60">
        <DropdownMenuLabel className="text-foreground">
          <div className="truncate text-sm font-medium">
            {profile?.display_name ?? "Minha conta"}
          </div>
          <div className="truncate text-xs font-normal text-subtle">{profile?.email}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => setSettingsOpen(true)}>
          <Settings /> Configurações
        </DropdownMenuItem>
        <DropdownMenuItem
          variant="danger"
          disabled={pending}
          onSelect={() => startTransition(() => signOut())}
          data-testid="logout"
        >
          <LogOut /> Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
