"use client";

import type { QueryClient } from "@tanstack/react-query";
import { queryKeys, waitForNote } from "@/features/vault/hooks";
import type { NoteMeta } from "@/features/vault/domain";
import { type Note, saveNote } from "@/features/vault/service";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { type Draft, indexedDbDrafts } from "./drafts";
import { NoteSyncController } from "./sync-controller";

export interface NoteSession {
  controller: NoteSyncController;
  /** Rascunho local escrito sobre uma versão antiga (servidor mudou depois). */
  staleDraft: Draft | null;
  /** Rascunho aplicado automaticamente ao abrir. */
  restoredDraft: boolean;
}

/**
 * Sessões ficam vivas enquanto a aba da nota estiver aberta, mesmo que o editor desmonte
 * (troca de aba). Assim nenhuma alteração pendente se perde.
 */
const sessions = new Map<string, NoteSession>();
const pending = new Map<string, Promise<NoteSession>>();

let relatedRefreshTimer: ReturnType<typeof setTimeout> | null = null;

function scheduleRelatedRefresh(qc: QueryClient) {
  if (relatedRefreshTimer) clearTimeout(relatedRefreshTimer);
  relatedRefreshTimer = setTimeout(() => {
    void qc.invalidateQueries({ queryKey: ["backlinks"] });
    void qc.invalidateQueries({ queryKey: ["outgoing"] });
    void qc.invalidateQueries({ queryKey: queryKeys.tags });
    void qc.invalidateQueries({ queryKey: ["search"] });
  }, 1500);
}

export function getSession(noteId: string): NoteSession | undefined {
  return sessions.get(noteId);
}

export async function openSession(note: Note, qc: QueryClient): Promise<NoteSession> {
  const existing = sessions.get(note.id);
  if (existing) return existing;
  const inFlight = pending.get(note.id);
  if (inFlight) return inFlight;

  const promise = (async () => {
    const draft = await indexedDbDrafts.get(note.id);
    let staleDraft: Draft | null = null;
    let restoredDraft = false;
    const hasLocalChanges = draft && draft.content !== note.content;

    const controller = new NoteSyncController({
      noteId: note.id,
      version: note.version,
      content: note.content,
      drafts: indexedDbDrafts,
      // Notas otimistas: o primeiro save espera o INSERT terminar.
      save: async (input) => {
        await waitForNote(note.id);
        return saveNote(getSupabaseBrowserClient(), input);
      },
      onSaved: ({ version, updated_at, content }) => {
        qc.setQueryData<Note>(queryKeys.note(note.id), (old) =>
          old ? { ...old, content, version, updated_at } : old,
        );
        qc.setQueryData<{ folders: unknown[]; notes: NoteMeta[] }>(queryKeys.tree, (old) =>
          old
            ? { ...old, notes: old.notes.map((n) => (n.id === note.id ? { ...n, updated_at } : n)) }
            : old,
        );
        scheduleRelatedRefresh(qc);
      },
    });

    if (draft && hasLocalChanges) {
      if (draft.baseVersion === note.version) {
        controller.change(draft.content);
        restoredDraft = true;
      } else {
        staleDraft = draft;
      }
    } else if (draft) {
      void indexedDbDrafts.delete(note.id);
    }

    const session: NoteSession = { controller, staleDraft, restoredDraft };
    sessions.set(note.id, session);
    return session;
  })();

  pending.set(note.id, promise);
  try {
    return await promise;
  } finally {
    pending.delete(note.id);
  }
}

/** Salva o que estiver pendente e descarta a sessão (aba fechada ou nota excluída). */
export async function closeSession(noteId: string, opts: { discard?: boolean } = {}) {
  const session = sessions.get(noteId);
  if (!session) return;
  sessions.delete(noteId);
  if (!opts.discard) await session.controller.flush();
  session.controller.dispose();
}

export async function flushAllSessions(): Promise<void> {
  await Promise.all([...sessions.values()].map((s) => s.controller.flush()));
}

export function hasUnsavedSessions(): boolean {
  return [...sessions.values()].some(
    (s) => s.controller.hasUnsavedChanges || s.controller.snapshot.status === "saving",
  );
}

export function disposeAllSessions() {
  for (const s of sessions.values()) s.controller.dispose();
  sessions.clear();
}
