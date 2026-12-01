"use client";

import {
  ChevronRight,
  Copy,
  ExternalLink,
  FilePlus2,
  FileText,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Pencil,
  Trash2,
} from "lucide-react";
import { type DragEvent, type KeyboardEvent, memo, useMemo, useRef, useState } from "react";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/menu";
import { Spinner } from "@/components/ui/spinner";
import { buildTree, canMoveFolder, flattenVisible, type TreeNode } from "@/features/vault/domain";
import { useMoveItem, useRenameItem, useTree } from "@/features/vault/hooks";
import { useVaultActions } from "@/features/vault/use-vault-actions";
import { useWorkspace } from "@/features/workspace/store";
import { cn } from "@/lib/utils/cn";
import { InlineRename } from "./inline-rename";
import { type MoveTarget, MoveDialog } from "./move-dialog";

const DRAG_TYPE = "application/x-nimbo-item";
const INDENT = 14;

interface DragItem {
  kind: "note" | "folder";
  id: string;
}

function readDrag(e: DragEvent): DragItem | null {
  try {
    const raw = e.dataTransfer.getData(DRAG_TYPE);
    return raw ? (JSON.parse(raw) as DragItem) : null;
  } catch {
    return null;
  }
}

export function FileTree() {
  const { data, isLoading, isError, refetch } = useTree();
  const sort = useWorkspace((s) => s.sort);
  const expandedList = useWorkspace((s) => s.expanded);
  const activeId = useWorkspace((s) => s.activeId);
  const toggleFolder = useWorkspace((s) => s.toggleFolder);
  const openNote = useWorkspace((s) => s.openNote);
  const setSidebarOpen = useWorkspace((s) => s.setSidebarOpen);
  const actions = useVaultActions();
  const rename = useRenameItem();
  const move = useMoveItem();

  const renaming = useWorkspace((s) => s.renamingId);
  const setRenaming = useWorkspace((s) => s.setRenaming);
  const [focused, setFocused] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | "root" | null>(null);
  const [moving, setMoving] = useState<MoveTarget | null>(null);
  const treeRef = useRef<HTMLDivElement>(null);

  const expanded = useMemo(() => new Set(expandedList), [expandedList]);
  const tree = useMemo(() => (data ? buildTree(data.folders, data.notes, sort) : []), [data, sort]);
  const visible = useMemo(() => flattenVisible(tree, expanded), [tree, expanded]);

  const open = (node: TreeNode, newTab = false) => {
    if (node.kind === "folder") toggleFolder(node.id);
    else {
      openNote(node.id, { newTab });
      if (window.matchMedia("(max-width: 767px)").matches) setSidebarOpen(false);
    }
  };

  const submitRename = (node: TreeNode, name: string) => {
    setRenaming(null);
    rename.mutate({ kind: node.kind, id: node.id, name });
  };

  const handleDrop = (e: DragEvent, targetFolderId: string | null) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTarget(null);
    const item = readDrag(e);
    if (!item || !data) return;
    if (item.kind === "folder" && !canMoveFolder(item.id, targetFolderId, data.folders)) return;
    const current =
      item.kind === "note"
        ? data.notes.find((n) => n.id === item.id)?.folder_id
        : data.folders.find((f) => f.id === item.id)?.parent_id;
    if (current === targetFolderId) return;
    move.mutate({ kind: item.kind, id: item.id, targetFolderId });
  };

  const focusItem = (id: string) => {
    setFocused(id);
    treeRef.current?.querySelector<HTMLElement>(`[data-node-id="${CSS.escape(id)}"]`)?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (renaming) return;
    const index = visible.findIndex((n) => n.id === focused);
    const node = visible[index];
    switch (e.key) {
      case "ArrowDown": {
        e.preventDefault();
        const next = visible[Math.min(index + 1, visible.length - 1)];
        if (next) focusItem(next.id);
        break;
      }
      case "ArrowUp": {
        e.preventDefault();
        const prev = visible[Math.max(index - 1, 0)];
        if (prev) focusItem(prev.id);
        break;
      }
      case "ArrowRight":
        if (node?.kind === "folder") {
          e.preventDefault();
          if (!expanded.has(node.id)) toggleFolder(node.id, true);
          else if (node.children[0]) focusItem(node.children[0].id);
        }
        break;
      case "ArrowLeft":
        if (node) {
          e.preventDefault();
          if (node.kind === "folder" && expanded.has(node.id)) toggleFolder(node.id, false);
          else if (node.parentId) focusItem(node.parentId);
        }
        break;
      case "Enter":
        if (node) {
          e.preventDefault();
          open(node, e.ctrlKey || e.metaKey);
        }
        break;
      case "F2":
        if (node) {
          e.preventDefault();
          setRenaming(node.id);
        }
        break;
      case "Delete":
        if (node) {
          e.preventDefault();
          if (node.kind === "note") void actions.removeNote({ id: node.id, title: node.name });
          else void actions.removeFolder({ id: node.id, name: node.name });
        }
        break;
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-10 text-subtle">
        <Spinner />
      </div>
    );
  }
  if (isError) {
    return (
      <div className="px-4 py-8 text-center text-sm text-muted">
        Não foi possível carregar o vault.
        <button
          className="mt-2 block w-full text-accent hover:underline"
          onClick={() => void refetch()}
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <>
      <div
        ref={treeRef}
        role="tree"
        aria-label="Arquivos do vault"
        onKeyDown={onKeyDown}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes(DRAG_TYPE)) {
            e.preventDefault();
            setDropTarget("root");
          }
        }}
        onDragLeave={(e) => {
          if (e.currentTarget === e.target) setDropTarget(null);
        }}
        onDrop={(e) => handleDrop(e, null)}
        className={cn(
          "min-h-full px-1.5 pt-1 pb-24 transition-colors",
          dropTarget === "root" && "bg-accent-soft/50",
        )}
      >
        {tree.length === 0 ? (
          <EmptyTree onCreate={() => actions.newNote(null)} />
        ) : (
          tree.map((node) => (
            <TreeItem
              key={node.id}
              node={node}
              expanded={expanded}
              activeId={activeId}
              focusedId={focused ?? visible[0]?.id ?? null}
              renaming={renaming}
              dropTarget={dropTarget}
              onOpen={open}
              onFocus={setFocused}
              onStartRename={setRenaming}
              onSubmitRename={submitRename}
              onCancelRename={() => setRenaming(null)}
              onDropTarget={setDropTarget}
              onDrop={handleDrop}
              onMove={setMoving}
              actions={actions}
            />
          ))
        )}
      </div>
      <MoveDialog item={moving} onClose={() => setMoving(null)} />
    </>
  );
}

function EmptyTree({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="px-4 py-10 text-center">
      <p className="text-sm text-muted">Seu vault está vazio.</p>
      <button
        type="button"
        onClick={onCreate}
        className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline"
      >
        <FilePlus2 className="size-4" /> Criar a primeira nota
      </button>
    </div>
  );
}

interface ItemProps {
  node: TreeNode;
  expanded: Set<string>;
  activeId: string | null;
  focusedId: string | null;
  renaming: string | null;
  dropTarget: string | null;
  onOpen: (node: TreeNode, newTab?: boolean) => void;
  onFocus: (id: string) => void;
  onStartRename: (id: string) => void;
  onSubmitRename: (node: TreeNode, name: string) => void;
  onCancelRename: () => void;
  onDropTarget: (id: string | null) => void;
  onDrop: (e: DragEvent, folderId: string | null) => void;
  onMove: (item: MoveTarget) => void;
  actions: ReturnType<typeof useVaultActions>;
}

const TreeItem = memo(function TreeItem(props: ItemProps) {
  const { node, expanded, activeId, focusedId, renaming, dropTarget } = props;
  const isFolder = node.kind === "folder";
  const isOpen = isFolder && expanded.has(node.id);
  const isActive = node.id === activeId;
  const isRenaming = renaming === node.id;
  const isDropTarget = isFolder && dropTarget === node.id;

  const row = (
    <div
      role="treeitem"
      aria-level={node.depth + 1}
      aria-expanded={isFolder ? isOpen : undefined}
      aria-selected={isActive}
      tabIndex={focusedId === node.id ? 0 : -1}
      data-node-id={node.id}
      data-testid={`tree-${node.kind}`}
      draggable={!isRenaming}
      onDragStart={(e) => {
        e.dataTransfer.setData(DRAG_TYPE, JSON.stringify({ kind: node.kind, id: node.id }));
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={
        isFolder
          ? (e) => {
              if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
              e.preventDefault();
              e.stopPropagation();
              props.onDropTarget(node.id);
            }
          : undefined
      }
      onDrop={isFolder ? (e) => props.onDrop(e, node.id) : undefined}
      onFocus={() => props.onFocus(node.id)}
      onClick={(e) => !isRenaming && props.onOpen(node, e.ctrlKey || e.metaKey)}
      onAuxClick={(e) => {
        if (e.button === 1 && node.kind === "note") props.onOpen(node, true);
      }}
      style={{ paddingLeft: 6 + node.depth * INDENT }}
      className={cn(
        "group relative flex h-[30px] cursor-pointer items-center gap-1.5 rounded-md pr-2 text-[13.5px] outline-none select-none",
        "text-muted transition-colors duration-100 hover:bg-hover hover:text-foreground",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
        isActive && "bg-active text-foreground",
        isDropTarget && "bg-accent-soft ring-1 ring-accent",
      )}
    >
      {/* guias de indentação */}
      {Array.from({ length: node.depth }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="absolute top-0 bottom-0 w-px bg-border"
          style={{ left: 13 + i * INDENT }}
        />
      ))}
      {isFolder ? (
        <ChevronRight
          aria-hidden="true"
          className={cn(
            "size-3.5 shrink-0 text-subtle transition-transform duration-150",
            isOpen && "rotate-90",
          )}
        />
      ) : (
        <span className="w-3.5 shrink-0" />
      )}
      {isFolder ? (
        isOpen ? (
          <FolderOpen aria-hidden="true" className="size-4 shrink-0 text-accent/80" />
        ) : (
          <Folder aria-hidden="true" className="size-4 shrink-0 text-subtle" />
        )
      ) : (
        <FileText aria-hidden="true" className="size-4 shrink-0 text-subtle" />
      )}
      {isRenaming ? (
        <InlineRename
          initial={node.name}
          onSubmit={(name) => props.onSubmitRename(node, name)}
          onCancel={props.onCancelRename}
        />
      ) : (
        <span className="truncate">{node.name}</span>
      )}
    </div>
  );

  const moveTarget: MoveTarget = {
    kind: node.kind,
    id: node.id,
    name: node.name,
    currentParent: node.parentId,
  };

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>{row}</ContextMenuTrigger>
        <ContextMenuContent>
          {isFolder ? (
            <>
              <ContextMenuItem onSelect={() => props.actions.newNote(node.id)}>
                <FilePlus2 /> Nova nota
              </ContextMenuItem>
              <ContextMenuItem
                onSelect={async () => {
                  const folder = await props.actions.newFolder(node.id);
                  props.onStartRename(folder.id);
                }}
              >
                <FolderPlus /> Nova pasta
              </ContextMenuItem>
              <ContextMenuSeparator />
            </>
          ) : (
            <>
              <ContextMenuItem onSelect={() => props.onOpen(node, true)}>
                <ExternalLink /> Abrir em nova aba
              </ContextMenuItem>
              <ContextMenuItem onSelect={() => props.actions.duplicateNote(node.id)}>
                <Copy /> Duplicar
              </ContextMenuItem>
              <ContextMenuSeparator />
            </>
          )}
          <ContextMenuItem onSelect={() => setTimeout(() => props.onStartRename(node.id), 0)}>
            <Pencil /> Renomear
          </ContextMenuItem>
          <ContextMenuItem onSelect={() => props.onMove(moveTarget)}>
            <FolderInput /> Mover para…
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem
            variant="danger"
            onSelect={() =>
              isFolder
                ? void props.actions.removeFolder({ id: node.id, name: node.name })
                : void props.actions.removeNote({ id: node.id, title: node.name })
            }
          >
            <Trash2 /> Excluir
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      {isFolder && isOpen && (
        <div role="group" className="animate-fade-in">
          {node.children.map((child) => (
            <TreeItem key={child.id} {...props} node={child} />
          ))}
        </div>
      )}
    </>
  );
});
