"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { toast } from "sonner";
import { confirmAction } from "@/components/ui/confirm-dialog";
import { closeSession } from "@/features/notes/sessions";
import { useWorkspace } from "@/features/workspace/store";
import { toKey } from "@/lib/markdown/parse";
import { descendantFolderIds, type FolderMeta, type NoteMeta, sanitizeItemName } from "./domain";
import {
  draftFolder,
  queryKeys,
  useCreateFolder,
  useCreateNote,
  useDeleteItem,
  useDuplicateNote,
} from "./hooks";

type Tree = { folders: FolderMeta[]; notes: NoteMeta[] };

/** Ações de alto nível usadas pelo explorador, abas, paleta de comandos e editor. */
export function useVaultActions() {
  const qc = useQueryClient();
  const createNote = useCreateNote();
  const createFolder = useCreateFolder();
  const deleteItem = useDeleteItem();
  const duplicate = useDuplicateNote();
  const openNote = useWorkspace((s) => s.openNote);

  const getTree = useCallback(() => qc.getQueryData<Tree>(queryKeys.tree), [qc]);

  /** Encontra a nota de um wikilink: mesmo título (sem caixa), preferindo a pasta mais rasa. */
  const findByTitle = useCallback(
    (target: string): NoteMeta | undefined => {
      const tree = getTree();
      if (!tree) return undefined;
      const key = toKey(target);
      const folders = new Map(tree.folders.map((f) => [f.id, f]));
      const depth = (id: string | null) => {
        let d = 0;
        let cur = id;
        while (cur && d < 100) {
          d++;
          cur = folders.get(cur)?.parent_id ?? null;
        }
        return d;
      };
      return tree.notes
        .filter((n) => toKey(n.title) === key)
        .sort(
          (a, b) =>
            depth(a.folder_id) - depth(b.folder_id) || a.created_at.localeCompare(b.created_at),
        )[0];
    },
    [getTree],
  );

  /** Abre a nota de um link; se não existir, cria na raiz (como o Obsidian). */
  const openLink = useCallback(
    async (target: string, opts: { newTab?: boolean } = {}) => {
      const existing = findByTitle(target);
      if (existing) {
        openNote(existing.id, { newTab: opts.newTab });
        return;
      }
      createNote.mutate({
        folderId: null,
        title: sanitizeItemName(target),
        open: opts.newTab ? "newTab" : "replace",
      });
    },
    [createNote, findByTitle, openNote],
  );

  /** Cria a pasta (otimista) e retorna imediatamente; erros viram toast. */
  const newFolder = useCallback(
    (parentId: string | null = null): FolderMeta => {
      const folder = draftFolder(getTree(), parentId);
      createFolder.mutate(folder);
      return folder;
    },
    [createFolder, getTree],
  );

  const newNote = useCallback(
    (folderId: string | null = null) => {
      createNote.mutate({ folderId });
    },
    [createNote],
  );

  const removeNote = useCallback(
    async (note: { id: string; title: string }) => {
      const ok = await confirmAction({
        title: `Excluir “${note.title}”?`,
        description: "A nota será excluída permanentemente. Esta ação não pode ser desfeita.",
        confirmLabel: "Excluir",
        variant: "danger",
      });
      if (!ok) return;
      await closeSession(note.id, { discard: true });
      deleteItem.mutate(
        { kind: "note", id: note.id },
        { onSuccess: () => toast.success("Nota excluída.") },
      );
    },
    [deleteItem],
  );

  const removeFolder = useCallback(
    async (folder: { id: string; name: string }) => {
      const tree = getTree();
      const ids = tree ? descendantFolderIds(folder.id, tree.folders) : new Set([folder.id]);
      const noteIds =
        tree?.notes.filter((n) => n.folder_id && ids.has(n.folder_id)).map((n) => n.id) ?? [];
      const subfolders = ids.size - 1;
      const parts = [
        noteIds.length ? `${noteIds.length} nota${noteIds.length > 1 ? "s" : ""}` : null,
        subfolders ? `${subfolders} subpasta${subfolders > 1 ? "s" : ""}` : null,
      ].filter(Boolean);
      const ok = await confirmAction({
        title: `Excluir a pasta “${folder.name}”?`,
        description: parts.length
          ? `Isso também excluirá ${parts.join(" e ")}. Esta ação não pode ser desfeita.`
          : "A pasta está vazia.",
        confirmLabel: "Excluir",
        variant: "danger",
      });
      if (!ok) return;
      await Promise.all(noteIds.map((id) => closeSession(id, { discard: true })));
      deleteItem.mutate(
        { kind: "folder", id: folder.id },
        { onSuccess: () => toast.success("Pasta excluída.") },
      );
    },
    [deleteItem, getTree],
  );

  return {
    findByTitle,
    openLink,
    newNote,
    newFolder,
    removeNote,
    removeFolder,
    duplicateNote: (id: string) => duplicate.mutate(id),
    creating: createNote.isPending,
  };
}
