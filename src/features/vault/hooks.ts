"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useWorkspace } from "@/features/workspace/store";
import { toAppError } from "@/lib/errors";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { type FolderMeta, type NoteMeta, descendantFolderIds, uniqueName } from "./domain";
import * as service from "./service";

export const queryKeys = {
  tree: ["tree"] as const,
  note: (id: string) => ["note", id] as const,
  backlinks: (id: string) => ["backlinks", id] as const,
  outgoing: (id: string) => ["outgoing", id] as const,
  tags: ["tags"] as const,
  search: (q: string, tag: string | null, folder: string | null) =>
    ["search", q, tag, folder] as const,
  settings: ["settings"] as const,
  profile: ["profile"] as const,
  attachments: ["attachments"] as const,
};

type Tree = { folders: FolderMeta[]; notes: NoteMeta[] };

const sb = () => getSupabaseBrowserClient();

/** Pastas criadas de forma otimista cujo INSERT ainda está em andamento. */
const pendingFolders = new Map<string, Promise<unknown>>();

/** Aguarda a criação de uma pasta otimista antes de usá-la como referência. */
async function waitForFolder(id: string | null | undefined) {
  const pending = id ? pendingFolders.get(id) : undefined;
  if (pending) await pending.catch(() => undefined);
}

function notifyError(error: unknown) {
  toast.error(toAppError(error).message);
}

export function useTree() {
  return useQuery({ queryKey: queryKeys.tree, queryFn: () => service.fetchTree(sb()) });
}

export function useNote(id: string | null) {
  return useQuery({
    queryKey: queryKeys.note(id ?? "none"),
    queryFn: () => service.fetchNote(sb(), id!),
    enabled: Boolean(id),
    // O editor é a fonte local; o refetch só acontece em ações explícitas (conflito, reabrir).
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    retry: (count, error) => toAppError(error).code !== "not_found" && count < 2,
  });
}

/** Atualiza a árvore em cache sem refetch. */
function useTreeUpdater() {
  const qc = useQueryClient();
  return (fn: (tree: Tree) => Tree) =>
    qc.setQueryData<Tree>(queryKeys.tree, (old) => (old ? fn(old) : old));
}

export interface CreateNoteInput {
  folderId: string | null;
  title?: string;
  content?: string;
  open?: "replace" | "newTab" | false;
}

/** Notas criadas de forma otimista cujo INSERT ainda está em andamento. */
const pendingNotes = new Map<string, Promise<unknown>>();

/** Aguarda a criação de uma nota otimista (usado antes do primeiro save). */
export async function waitForNote(id: string) {
  const pending = pendingNotes.get(id);
  if (pending) await pending.catch(() => undefined);
}

/**
 * Criação otimista: a nota abre na hora com id gerado no cliente. O primeiro save aguarda o
 * INSERT; se o servidor recusar, a nota some do cache e a aba é fechada.
 */
export function useCreateNote() {
  const qc = useQueryClient();
  const update = useTreeUpdater();
  const openNote = useWorkspace((s) => s.openNote);
  const removeNotes = useWorkspace((s) => s.removeNotes);
  const expandFolders = useWorkspace((s) => s.expandFolders);

  const mutation = useMutation({
    mutationFn: async ({ note }: { note: service.Note; open: CreateNoteInput["open"] }) => {
      const promise = (async () => {
        await waitForFolder(note.folder_id);
        return service.createNote(sb(), {
          id: note.id,
          title: note.title,
          folderId: note.folder_id,
          content: note.content,
        });
      })();
      pendingNotes.set(note.id, promise);
      try {
        return await promise;
      } finally {
        pendingNotes.delete(note.id);
      }
    },
    onMutate: ({ note, open }) => {
      update((t) => ({ ...t, notes: [...t.notes, note] }));
      qc.setQueryData(queryKeys.note(note.id), note);
      if (note.folder_id) expandFolders([note.folder_id]);
      if (open) openNote(note.id, { newTab: open === "newTab" });
    },
    onSuccess: (saved) => {
      update((t) => ({
        ...t,
        notes: t.notes.map((n) => (n.id === saved.id ? { ...n, created_at: saved.created_at } : n)),
      }));
      void qc.invalidateQueries({ queryKey: ["backlinks"] });
      void qc.invalidateQueries({ queryKey: ["outgoing"] });
    },
    onError: (error, { note }) => {
      update((t) => ({ ...t, notes: t.notes.filter((n) => n.id !== note.id) }));
      qc.removeQueries({ queryKey: queryKeys.note(note.id) });
      removeNotes([note.id]);
      notifyError(error);
    },
  });

  const build = (input: CreateNoteInput): service.Note => {
    const tree = qc.getQueryData<Tree>(queryKeys.tree);
    const siblings =
      tree?.notes.filter((n) => n.folder_id === input.folderId).map((n) => n.title) ?? [];
    const now = new Date().toISOString();
    const content = input.content ?? "";
    return {
      id: crypto.randomUUID(),
      folder_id: input.folderId,
      title: input.title ?? uniqueName("Sem título", siblings),
      content,
      version: 1,
      properties: {},
      created_at: now,
      updated_at: now,
    };
  };

  return {
    isPending: mutation.isPending,
    /** Cria e retorna a nota otimista imediatamente (erros viram toast). */
    mutate: (input: CreateNoteInput): service.Note => {
      const note = build(input);
      mutation.mutate({ note, open: input.open ?? "replace" });
      return note;
    },
    /** Cria e aguarda a confirmação do servidor. */
    mutateAsync: async (input: CreateNoteInput): Promise<service.Note> => {
      const note = build(input);
      await mutation.mutateAsync({ note, open: input.open ?? "replace" });
      return note;
    },
  };
}

/**
 * Criação otimista: a pasta aparece na hora (id gerado no cliente) e entra em modo de renomear;
 * se o servidor recusar, ela é removida do cache.
 */
export function useCreateFolder() {
  const update = useTreeUpdater();
  const expandFolders = useWorkspace((s) => s.expandFolders);
  return useMutation({
    mutationFn: async (folder: FolderMeta) => {
      await waitForFolder(folder.parent_id);
      const promise = service.createFolder(sb(), {
        id: folder.id,
        name: folder.name,
        parentId: folder.parent_id,
      });
      pendingFolders.set(folder.id, promise);
      try {
        return await promise;
      } finally {
        pendingFolders.delete(folder.id);
      }
    },
    onMutate: (folder) => {
      update((t) => ({ ...t, folders: [...t.folders, folder] }));
      if (folder.parent_id) expandFolders([folder.parent_id]);
    },
    onSuccess: (saved) => {
      update((t) => ({ ...t, folders: t.folders.map((f) => (f.id === saved.id ? saved : f)) }));
    },
    onError: (error, folder) => {
      update((t) => ({ ...t, folders: t.folders.filter((f) => f.id !== folder.id) }));
      notifyError(error);
    },
  });
}

/** Monta a pasta otimista com nome livre no nível de destino. */
export function draftFolder(
  tree: Tree | undefined,
  parentId: string | null,
  name?: string,
): FolderMeta {
  const siblings = tree?.folders.filter((f) => f.parent_id === parentId).map((f) => f.name) ?? [];
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    parent_id: parentId,
    name: name ?? uniqueName("Nova pasta", siblings),
    created_at: now,
    updated_at: now,
  };
}

export function useRenameItem() {
  const qc = useQueryClient();
  const update = useTreeUpdater();
  return useMutation({
    mutationFn: async (input: { kind: "note" | "folder"; id: string; name: string }) => {
      await Promise.all([waitForFolder(input.id), waitForNote(input.id)]);
      return input.kind === "note"
        ? { kind: "note" as const, row: await service.renameNote(sb(), input.id, input.name) }
        : { kind: "folder" as const, row: await service.renameFolder(sb(), input.id, input.name) };
    },
    onSuccess: (result) => {
      if (result.kind === "note") {
        const row = result.row;
        update((t) => ({ ...t, notes: t.notes.map((n) => (n.id === row.id ? row : n)) }));
        qc.setQueryData<service.Note>(queryKeys.note(row.id), (old) =>
          old ? { ...old, title: row.title, updated_at: row.updated_at } : old,
        );
        // Links por nome: renomear muda o que está resolvido.
        void qc.invalidateQueries({ queryKey: ["backlinks"] });
        void qc.invalidateQueries({ queryKey: ["outgoing"] });
      } else {
        const row = result.row;
        update((t) => ({ ...t, folders: t.folders.map((f) => (f.id === row.id ? row : f)) }));
      }
    },
    onError: notifyError,
  });
}

export function useMoveItem() {
  const update = useTreeUpdater();
  const expandFolders = useWorkspace((s) => s.expandFolders);
  return useMutation({
    mutationFn: async (input: {
      kind: "note" | "folder";
      id: string;
      targetFolderId: string | null;
    }) => {
      await Promise.all([
        waitForFolder(input.id),
        waitForNote(input.id),
        waitForFolder(input.targetFolderId),
      ]);
      return input.kind === "note"
        ? {
            kind: "note" as const,
            row: await service.moveNote(sb(), input.id, input.targetFolderId),
          }
        : {
            kind: "folder" as const,
            row: await service.moveFolder(sb(), input.id, input.targetFolderId),
          };
    },
    onSuccess: (result) => {
      if (result.kind === "note") {
        const row = result.row;
        update((t) => ({ ...t, notes: t.notes.map((n) => (n.id === row.id ? row : n)) }));
        if (row.folder_id) expandFolders([row.folder_id]);
      } else {
        const row = result.row;
        update((t) => ({ ...t, folders: t.folders.map((f) => (f.id === row.id ? row : f)) }));
        if (row.parent_id) expandFolders([row.parent_id]);
      }
    },
    onError: notifyError,
  });
}

export function useDeleteItem() {
  const qc = useQueryClient();
  const update = useTreeUpdater();
  const removeNotes = useWorkspace((s) => s.removeNotes);
  return useMutation({
    mutationFn: async (input: { kind: "note" | "folder"; id: string }) => {
      await Promise.all([waitForFolder(input.id), waitForNote(input.id)]);
      if (input.kind === "note") await service.deleteNote(sb(), input.id);
      else await service.deleteFolder(sb(), input.id);
      return input;
    },
    onSuccess: (input) => {
      const tree = qc.getQueryData<Tree>(queryKeys.tree);
      let removedNotes = [input.id];
      let removedFolders = new Set<string>();
      if (input.kind === "folder" && tree) {
        removedFolders = descendantFolderIds(input.id, tree.folders);
        removedNotes = tree.notes
          .filter((n) => n.folder_id && removedFolders.has(n.folder_id))
          .map((n) => n.id);
      }
      const removed = new Set(removedNotes);
      update((t) => ({
        folders: t.folders.filter((f) => !removedFolders.has(f.id)),
        notes: t.notes.filter((n) => !removed.has(n.id)),
      }));
      removeNotes(removedNotes);
      for (const id of removedNotes) qc.removeQueries({ queryKey: queryKeys.note(id) });
      void qc.invalidateQueries({ queryKey: ["backlinks"] });
      void qc.invalidateQueries({ queryKey: queryKeys.tags });
    },
    onError: notifyError,
  });
}

export function useDuplicateNote() {
  const qc = useQueryClient();
  const create = useCreateNote();
  return useMutation({
    mutationFn: async (noteId: string) => {
      const source = await qc.fetchQuery({
        queryKey: queryKeys.note(noteId),
        queryFn: () => service.fetchNote(sb(), noteId),
      });
      const tree = qc.getQueryData<Tree>(queryKeys.tree);
      const siblings =
        tree?.notes.filter((n) => n.folder_id === source.folder_id).map((n) => n.title) ?? [];
      return create.mutateAsync({
        folderId: source.folder_id,
        title: uniqueName(`${source.title} (cópia)`, siblings),
        content: source.content,
      });
    },
    onError: notifyError,
  });
}
