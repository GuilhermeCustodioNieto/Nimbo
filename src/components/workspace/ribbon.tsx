"use client";

import { Command, Files, Hash, Search, Settings } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { Kbd } from "@/components/ui/kbd";
import { Tooltip } from "@/components/ui/tooltip";
import { type SidebarView, useWorkspace } from "@/features/workspace/store";
import { cn } from "@/lib/utils/cn";
import { UserMenu } from "./user-menu";

const VIEWS: { id: SidebarView; label: string; icon: typeof Files; shortcut?: string }[] = [
  { id: "files", label: "Arquivos", icon: Files, shortcut: "Ctrl+Shift+E" },
  { id: "search", label: "Buscar", icon: Search, shortcut: "Ctrl+Shift+F" },
  { id: "tags", label: "Tags", icon: Hash },
];

/** Barra vertical de navegação (desktop). */
export function Ribbon() {
  const view = useWorkspace((s) => s.sidebarView);
  const open = useWorkspace((s) => s.sidebarOpen);
  const setView = useWorkspace((s) => s.setSidebarView);
  const setOpen = useWorkspace((s) => s.setSidebarOpen);
  const setPalette = useWorkspace((s) => s.setPalette);
  const setSettingsOpen = useWorkspace((s) => s.setSettingsOpen);

  return (
    <nav
      aria-label="Navegação principal"
      className="hidden w-12 shrink-0 flex-col items-center gap-1 border-r border-border bg-surface py-2.5 md:flex"
    >
      <div className="mb-2 flex size-8 items-center justify-center">
        <LogoMark className="size-[22px]" />
      </div>
      {VIEWS.map((v) => {
        const active = open && view === v.id;
        return (
          <Tooltip
            key={v.id}
            side="right"
            content={
              <>
                {v.label}
                {v.shortcut && <Kbd>{v.shortcut}</Kbd>}
              </>
            }
          >
            <button
              type="button"
              aria-label={v.label}
              aria-pressed={active}
              onClick={() => (active ? setOpen(false) : setView(v.id))}
              className={cn(
                "relative flex size-9 items-center justify-center rounded-lg text-subtle transition-colors hover:bg-hover hover:text-foreground",
                active && "text-foreground",
              )}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-2 bottom-2 -left-[7px] w-[3px] rounded-r bg-primary"
                />
              )}
              <v.icon className="size-[18px]" />
            </button>
          </Tooltip>
        );
      })}
      <Tooltip
        side="right"
        content={
          <>
            Paleta de comandos <Kbd>Ctrl+P</Kbd>
          </>
        }
      >
        <button
          type="button"
          aria-label="Paleta de comandos"
          onClick={() => setPalette("commands")}
          className="flex size-9 items-center justify-center rounded-lg text-subtle transition-colors hover:bg-hover hover:text-foreground"
        >
          <Command className="size-[18px]" />
        </button>
      </Tooltip>
      <div className="mt-auto flex flex-col items-center gap-1">
        <Tooltip side="right" content="Configurações">
          <button
            type="button"
            aria-label="Configurações"
            onClick={() => setSettingsOpen(true)}
            className="flex size-9 items-center justify-center rounded-lg text-subtle transition-colors hover:bg-hover hover:text-foreground"
          >
            <Settings className="size-[18px]" />
          </button>
        </Tooltip>
        <UserMenu />
      </div>
    </nav>
  );
}
