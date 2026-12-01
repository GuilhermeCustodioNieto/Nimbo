"use client";

import {
  ArrowDownAZ,
  ArrowUpDown,
  ChevronsDownUp,
  FilePlus2,
  Files,
  FolderPlus,
  Hash,
  Search,
  X,
} from "lucide-react";
import { type PointerEvent as ReactPointerEvent, useRef } from "react";
import { FileTree } from "@/components/explorer/file-tree";
import { SearchPanel } from "@/components/search/search-panel";
import { TagsPanel } from "@/components/search/tags-panel";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/menu";
import { Tooltip } from "@/components/ui/tooltip";
import type { SortMode } from "@/features/vault/domain";
import { useVaultActions } from "@/features/vault/use-vault-actions";
import { type SidebarView, useWorkspace } from "@/features/workspace/store";
import { cn } from "@/lib/utils/cn";
import { UserMenu } from "./user-menu";

const SORTS: { id: SortMode; label: string }[] = [
  { id: "name-asc", label: "Nome (A → Z)" },
  { id: "name-desc", label: "Nome (Z → A)" },
  { id: "updated-desc", label: "Editadas recentemente" },
  { id: "created-desc", label: "Criadas recentemente" },
];

const TITLES: Record<SidebarView, string> = { files: "Arquivos", search: "Buscar", tags: "Tags" };

export function Sidebar() {
  const view = useWorkspace((s) => s.sidebarView);
  const width = useWorkspace((s) => s.sidebarWidth);
  const open = useWorkspace((s) => s.sidebarOpen);
  const setWidth = useWorkspace((s) => s.setSidebarWidth);
  const setOpen = useWorkspace((s) => s.setSidebarOpen);

  return (
    <>
      {/* Fundo da gaveta (mobile) */}
      <div
        aria-hidden="true"
        onClick={() => setOpen(false)}
        className={cn(
          "fixed inset-0 z-30 bg-black/50 backdrop-blur-[1px] md:hidden",
          open ? "animate-fade-in" : "hidden",
        )}
      />
      <aside
        aria-label="Barra lateral"
        style={{ "--sidebar-w": `${width}px` } as React.CSSProperties}
        className={cn(
          "z-40 flex flex-col border-r border-border bg-surface",
          // mobile: gaveta
          "fixed inset-y-0 left-0 w-[86vw] max-w-[340px] animate-slide-in-left shadow-dialog",
          // desktop: coluna redimensionável
          "md:relative md:w-[var(--sidebar-w)] md:max-w-none md:animate-none md:shadow-none",
          !open && "hidden",
        )}
      >
        <SidebarHeader view={view} />
        <div className="min-h-0 flex-1 overflow-y-auto">
          {view === "files" && <FileTree />}
          {view === "search" && <SearchPanel />}
          {view === "tags" && <TagsPanel />}
        </div>
        <MobileViewSwitcher />
        <ResizeHandle width={width} onResize={setWidth} />
      </aside>
    </>
  );
}

function SidebarHeader({ view }: { view: SidebarView }) {
  const actions = useVaultActions();
  const sort = useWorkspace((s) => s.sort);
  const setSort = useWorkspace((s) => s.setSort);
  const setOpen = useWorkspace((s) => s.setSidebarOpen);
  const setRenaming = useWorkspace((s) => s.setRenaming);
  const collapseAll = () => useWorkspace.setState({ expanded: [] });

  return (
    <div className="flex h-12 shrink-0 items-center gap-0.5 border-b border-border pr-1.5 pl-3.5">
      <h2 className="flex-1 text-[13px] font-semibold tracking-wide text-muted uppercase">
        {TITLES[view]}
      </h2>
      {view === "files" && (
        <>
          <Tooltip content="Nova nota">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Nova nota"
              data-testid="new-note"
              onClick={() => actions.newNote(null)}
            >
              <FilePlus2 />
            </Button>
          </Tooltip>
          <Tooltip content="Nova pasta">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Nova pasta"
              data-testid="new-folder"
              onClick={async () => {
                const folder = await actions.newFolder(null);
                setRenaming(folder.id);
              }}
            >
              <FolderPlus />
            </Button>
          </Tooltip>
          <DropdownMenu>
            <Tooltip content="Ordenar">
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" aria-label="Ordenar">
                  <ArrowUpDown />
                </Button>
              </DropdownMenuTrigger>
            </Tooltip>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Ordenar por</DropdownMenuLabel>
              {SORTS.map((s) => (
                <DropdownMenuItem key={s.id} onSelect={() => setSort(s.id)}>
                  <ArrowDownAZ className={cn(sort !== s.id && "opacity-0")} />
                  {s.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Tooltip content="Recolher tudo">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Recolher todas as pastas"
              onClick={collapseAll}
            >
              <ChevronsDownUp />
            </Button>
          </Tooltip>
        </>
      )}
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Fechar barra lateral"
        className="md:hidden"
        onClick={() => setOpen(false)}
      >
        <X />
      </Button>
    </div>
  );
}

function MobileViewSwitcher() {
  const view = useWorkspace((s) => s.sidebarView);
  const setView = useWorkspace((s) => s.setSidebarView);
  const items: { id: SidebarView; icon: typeof Files; label: string }[] = [
    { id: "files", icon: Files, label: "Arquivos" },
    { id: "search", icon: Search, label: "Buscar" },
    { id: "tags", icon: Hash, label: "Tags" },
  ];
  return (
    <div className="flex items-center gap-1 border-t border-border px-2 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden">
      {items.map((i) => (
        <button
          key={i.id}
          type="button"
          aria-label={i.label}
          aria-pressed={view === i.id}
          onClick={() => setView(i.id)}
          className={cn(
            "flex h-10 flex-1 items-center justify-center rounded-lg text-subtle",
            view === i.id && "bg-active text-foreground",
          )}
        >
          <i.icon className="size-5" />
        </button>
      ))}
      <div className="flex h-10 flex-1 items-center justify-center">
        <UserMenu compact />
      </div>
    </div>
  );
}

function ResizeHandle({ width, onResize }: { width: number; onResize: (w: number) => void }) {
  const start = useRef<{ x: number; w: number } | null>(null);
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    start.current = { x: e.clientX, w: width };
    document.body.style.cursor = "col-resize";
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!start.current) return;
    onResize(start.current.w + e.clientX - start.current.x);
  };
  const onPointerUp = () => {
    start.current = null;
    document.body.style.cursor = "";
  };
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Redimensionar barra lateral"
      aria-valuenow={width}
      aria-valuemin={200}
      aria-valuemax={520}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") onResize(width - 16);
        if (e.key === "ArrowRight") onResize(width + 16);
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      className="absolute top-0 -right-1 bottom-0 hidden w-2 cursor-col-resize transition-colors hover:bg-primary/40 focus-visible:bg-primary/40 md:block"
    />
  );
}
