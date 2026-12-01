"use client";

import { FileText, Menu, Plus, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/menu";
import { closeSession } from "@/features/notes/sessions";
import { useTree } from "@/features/vault/hooks";
import { useVaultActions } from "@/features/vault/use-vault-actions";
import { useWorkspace } from "@/features/workspace/store";
import { cn } from "@/lib/utils/cn";

export function closeTabAndSession(id: string) {
  useWorkspace.getState().closeTab(id);
  void closeSession(id);
}

export function TabBar() {
  const tabs = useWorkspace((s) => s.tabs);
  const activeId = useWorkspace((s) => s.activeId);
  const setActive = useWorkspace((s) => s.setActive);
  const moveTab = useWorkspace((s) => s.moveTab);
  const sidebarOpen = useWorkspace((s) => s.sidebarOpen);
  const setSidebarOpen = useWorkspace((s) => s.setSidebarOpen);
  const { data: tree } = useTree();
  const actions = useVaultActions();
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  const titleOf = (id: string) => tree?.notes.find((n) => n.id === id)?.title ?? "…";

  return (
    <div className="flex h-10 shrink-0 items-end gap-0.5 border-b border-border bg-surface pr-1.5 pl-1.5">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={sidebarOpen ? "Ocultar barra lateral" : "Mostrar barra lateral"}
        className="mb-1.5 shrink-0"
        onClick={() => setSidebarOpen(!sidebarOpen)}
      >
        <Menu />
      </Button>
      <div
        role="tablist"
        aria-label="Notas abertas"
        className="flex min-w-0 flex-1 items-end gap-0.5 overflow-x-auto"
      >
        {tabs.map((id, index) => {
          const active = id === activeId;
          return (
            <ContextMenu key={id}>
              <ContextMenuTrigger asChild>
                <div
                  role="tab"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  draggable
                  onDragStart={() => setDragIndex(index)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragIndex !== null && dragIndex !== index) moveTab(dragIndex, index);
                    setDragIndex(null);
                  }}
                  onClick={() => setActive(id)}
                  onAuxClick={(e) => e.button === 1 && closeTabAndSession(id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") setActive(id);
                  }}
                  className={cn(
                    "group relative flex h-[34px] max-w-[220px] min-w-[120px] cursor-pointer items-center gap-2 rounded-t-lg border border-b-0 px-3 text-[13px] transition-colors select-none",
                    active
                      ? "border-border bg-background text-foreground"
                      : "border-transparent text-subtle hover:bg-hover hover:text-muted",
                  )}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute right-0 -bottom-px left-0 h-px bg-background"
                    />
                  )}
                  <FileText className="size-3.5 shrink-0 opacity-70" />
                  <span className="min-w-0 flex-1 truncate">{titleOf(id)}</span>
                  <button
                    type="button"
                    aria-label={`Fechar ${titleOf(id)}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      closeTabAndSession(id);
                    }}
                    className={cn(
                      "-mr-1 rounded p-0.5 text-subtle hover:bg-hover hover:text-foreground",
                      !active && "opacity-0 group-hover:opacity-100",
                    )}
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </ContextMenuTrigger>
              <ContextMenuContent>
                <ContextMenuItem onSelect={() => closeTabAndSession(id)}>Fechar</ContextMenuItem>
                <ContextMenuItem
                  onSelect={() => {
                    for (const other of tabs) if (other !== id) void closeSession(other);
                    useWorkspace.getState().closeOtherTabs(id);
                  }}
                >
                  Fechar as outras
                </ContextMenuItem>
              </ContextMenuContent>
            </ContextMenu>
          );
        })}
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Nova nota"
        className="mb-1.5 shrink-0"
        onClick={() => actions.newNote(null)}
      >
        <Plus />
      </Button>
    </div>
  );
}
