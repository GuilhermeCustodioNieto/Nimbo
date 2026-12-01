"use client";

import { Folder, FolderRoot } from "lucide-react";
import { useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { canMoveFolder, type FolderMeta, folderPath } from "@/features/vault/domain";
import { useMoveItem, useTree } from "@/features/vault/hooks";
import { cn } from "@/lib/utils/cn";

export interface MoveTarget {
  kind: "note" | "folder";
  id: string;
  name: string;
  currentParent: string | null;
}

/** "Mover para…": escolhe a pasta de destino com filtro por texto. */
export function MoveDialog({ item, onClose }: { item: MoveTarget | null; onClose: () => void }) {
  const { data } = useTree();
  const move = useMoveItem();
  const [filter, setFilter] = useState("");

  const options = useMemo(() => {
    const folders = data?.folders ?? [];
    const byId = new Map<string, FolderMeta>(folders.map((f) => [f.id, f]));
    const list = folders
      .filter((f) => !item || item.kind !== "folder" || canMoveFolder(item.id, f.id, folders))
      .map((f) => ({ id: f.id as string | null, path: folderPath(f.id, byId) }))
      .sort((a, b) => a.path.localeCompare(b.path, "pt-BR"));
    const all = [{ id: null as string | null, path: "" }, ...list];
    const q = filter.trim().toLowerCase();
    return q ? all.filter((o) => (o.path || "raiz do vault").toLowerCase().includes(q)) : all;
  }, [data, item, filter]);

  const choose = (folderId: string | null) => {
    if (!item) return;
    if (folderId !== item.currentParent) {
      move.mutate({ kind: item.kind, id: item.id, targetFolderId: folderId });
    }
    setFilter("");
    onClose();
  };

  return (
    <Dialog open={Boolean(item)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md p-0">
        <div className="p-5 pb-3">
          <DialogHeader title={`Mover “${item?.name ?? ""}”`} />
          <Input
            autoFocus
            placeholder="Filtrar pastas…"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && options[0]) choose(options[0].id);
            }}
          />
        </div>
        <ul className="max-h-72 overflow-y-auto border-t border-border p-1.5" role="listbox">
          {options.map((o) => {
            const current = o.id === item?.currentParent;
            return (
              <li key={o.id ?? "root"}>
                <button
                  type="button"
                  role="option"
                  aria-selected={current}
                  onClick={() => choose(o.id)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-hover",
                    current && "text-accent",
                  )}
                >
                  {o.id ? (
                    <Folder className="size-4 shrink-0 text-subtle" />
                  ) : (
                    <FolderRoot className="size-4 shrink-0 text-subtle" />
                  )}
                  <span className="truncate">{o.path || "Raiz do vault"}</span>
                  {current && <span className="ml-auto text-xs text-subtle">atual</span>}
                </button>
              </li>
            );
          })}
          {options.length === 0 && (
            <li className="px-3 py-6 text-center text-sm text-subtle">Nenhuma pasta encontrada.</li>
          )}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
