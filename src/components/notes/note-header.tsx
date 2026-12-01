"use client";

import {
  BookOpen,
  Code2,
  Copy,
  Download,
  Eye,
  FolderInput,
  Link2,
  ListTree,
  MoreHorizontal,
  PanelRight,
  Paperclip,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { MoveDialog, type MoveTarget } from "@/components/explorer/move-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/menu";
import { Tooltip } from "@/components/ui/tooltip";
import { Kbd } from "@/components/ui/kbd";
import type { SyncState } from "@/features/notes/sync-controller";
import { getSession } from "@/features/notes/sessions";
import { exportNoteFile } from "@/features/portability/export";
import { folderPath, validateItemName } from "@/features/vault/domain";
import { useRenameItem, useTree } from "@/features/vault/hooks";
import type { Note } from "@/features/vault/service";
import { useVaultActions } from "@/features/vault/use-vault-actions";
import { type EditorMode, useWorkspace } from "@/features/workspace/store";
import { cn } from "@/lib/utils/cn";
import { SyncIndicator } from "./sync-indicator";

const MODES: { id: EditorMode; label: string; icon: typeof Eye; shortcut: string }[] = [
  { id: "live", label: "Live Preview", icon: Eye, shortcut: "Ctrl+Alt+1" },
  { id: "source", label: "Código-fonte", icon: Code2, shortcut: "Ctrl+Alt+2" },
  { id: "reading", label: "Leitura", icon: BookOpen, shortcut: "Ctrl+Alt+3" },
];

export function NoteHeader({
  note,
  state,
  onAttach,
}: {
  note: Note;
  state: SyncState;
  onAttach?: () => void;
}) {
  const { data: tree } = useTree();
  const mode = useWorkspace((s) => s.editorMode);
  const setMode = useWorkspace((s) => s.setEditorMode);
  const rightPanel = useWorkspace((s) => s.rightPanel);
  const setRightPanel = useWorkspace((s) => s.setRightPanel);
  const rename = useRenameItem();
  const actions = useVaultActions();
  const [moving, setMoving] = useState<MoveTarget | null>(null);

  const meta = tree?.notes.find((n) => n.id === note.id);
  const title = meta?.title ?? note.title;
  const folderId = meta?.folder_id ?? note.folder_id;
  const path = useMemo(() => {
    if (!tree || !folderId) return "";
    return folderPath(folderId, new Map(tree.folders.map((f) => [f.id, f])));
  }, [tree, folderId]);

  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border px-3 sm:px-4">
      <div className="flex min-w-0 flex-1 items-center gap-1.5 text-sm">
        {path && (
          <span className="hidden max-w-[40%] truncate text-subtle md:inline" title={path}>
            {path.split("/").join(" / ")} /
          </span>
        )}
        <TitleInput
          key={`${note.id}:${title}`}
          title={title}
          onRename={(name) => rename.mutate({ kind: "note", id: note.id, name })}
        />
      </div>

      <SyncIndicator state={state} />

      <div
        role="radiogroup"
        aria-label="Modo de visualização"
        className="hidden items-center rounded-lg border border-border bg-surface p-0.5 sm:flex"
      >
        {MODES.map((m) => (
          <Tooltip
            key={m.id}
            content={
              <>
                {m.label} <Kbd>{m.shortcut}</Kbd>
              </>
            }
          >
            <button
              type="button"
              role="radio"
              aria-checked={mode === m.id}
              aria-label={m.label}
              onClick={() => setMode(m.id)}
              className={cn(
                "flex size-7 items-center justify-center rounded-md text-subtle transition-colors hover:text-foreground",
                mode === m.id && "bg-active text-foreground",
              )}
            >
              <m.icon className="size-4" />
            </button>
          </Tooltip>
        ))}
      </div>

      {onAttach && (
        <Tooltip content="Anexar arquivo">
          <Button variant="ghost" size="icon-sm" aria-label="Anexar arquivo" onClick={onAttach}>
            <Paperclip />
          </Button>
        </Tooltip>
      )}

      <Tooltip content="Painel de links">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Alternar painel de links"
          aria-pressed={rightPanel !== null}
          onClick={() => setRightPanel(rightPanel ? null : "links")}
          className={cn("hidden lg:inline-flex", rightPanel && "bg-active text-foreground")}
        >
          <PanelRight />
        </Button>
      </Tooltip>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Mais ações">
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <div className="sm:hidden">
            {MODES.map((m) => (
              <DropdownMenuItem key={m.id} onSelect={() => setMode(m.id)}>
                <m.icon /> {m.label}
                {mode === m.id && <span className="ml-auto text-xs text-accent">ativo</span>}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
          </div>
          <DropdownMenuItem onSelect={() => setRightPanel("links")}>
            <Link2 /> Backlinks e links
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setRightPanel("outline")}>
            <ListTree /> Sumário
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => actions.duplicateNote(note.id)}>
            <Copy /> Duplicar
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              setMoving({ kind: "note", id: note.id, name: title, currentParent: folderId })
            }
          >
            <FolderInput /> Mover para…
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              exportNoteFile(title, getSession(note.id)?.controller.currentContent ?? note.content)
            }
          >
            <Download /> Exportar como .md
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="danger"
            onSelect={() => void actions.removeNote({ id: note.id, title })}
          >
            <Trash2 /> Excluir nota
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <div className="px-2 py-1.5 text-[11px] leading-relaxed text-subtle">
            Criada em {formatDate(note.created_at)}
            <br />
            Editada em {formatDate(meta?.updated_at ?? note.updated_at)}
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
      <MoveDialog item={moving} onClose={() => setMoving(null)} />
    </header>
  );
}

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(iso),
  );
}

function TitleInput({ title, onRename }: { title: string; onRename: (name: string) => void }) {
  const [value, setValue] = useState(title);
  const error = validateItemName(value);
  const commit = () => {
    const trimmed = value.trim();
    if (!error && trimmed !== title) onRename(trimmed);
    else setValue(title);
  };
  return (
    <input
      value={value}
      aria-label="Título da nota"
      aria-invalid={Boolean(error)}
      title={error ?? undefined}
      onChange={(e) => setValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          setValue(title);
          requestAnimationFrame(() => (e.target as HTMLInputElement).blur());
        }
      }}
      className={cn(
        "min-w-0 flex-1 truncate rounded-md bg-transparent px-1.5 py-1 font-medium text-foreground outline-none",
        "hover:bg-hover focus:bg-surface-2 focus:ring-1 focus:ring-border-strong",
        error && "ring-1 ring-danger",
      )}
    />
  );
}
