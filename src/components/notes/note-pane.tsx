"use client";

import { useQueryClient } from "@tanstack/react-query";
import { FileWarning, History } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { MarkdownEditor, type MarkdownEditorHandle } from "@/components/editor/markdown-editor";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useUploadAttachments } from "@/features/attachments/hooks";
import { ALLOWED_MIME_TYPES, attachmentMarkdown } from "@/features/attachments/service";
import { indexedDbDrafts } from "@/features/notes/drafts";
import { getSession, type NoteSession, openSession } from "@/features/notes/sessions";
import type { SyncState } from "@/features/notes/sync-controller";
import { editorPrefsSchema, useSettings } from "@/features/settings/hooks";
import { uniqueName } from "@/features/vault/domain";
import { queryKeys, useCreateNote, useNote } from "@/features/vault/hooks";
import { useWorkspace } from "@/features/workspace/store";
import { toAppError } from "@/lib/errors";
import { ConflictDialog } from "./conflict-dialog";
import { MarkdownView } from "./markdown-view";
import { NoteHeader } from "./note-header";
import { useNoteHost } from "./use-note-host";

const IDLE: SyncState = {
  status: "saved",
  version: 0,
  remoteVersion: null,
  lastSavedAt: null,
  errorMessage: null,
  revision: 0,
};
const noopSubscribe = () => () => {};
const DEFAULT_PREFS = editorPrefsSchema.parse({});

export function NotePane({ noteId }: { noteId: string }) {
  const qc = useQueryClient();
  const noteQuery = useNote(noteId);
  const note = noteQuery.data;
  const mode = useWorkspace((s) => s.editorMode);
  const closeTab = useWorkspace((s) => s.closeTab);
  const { data: settings } = useSettings();
  const prefs = settings?.editor ?? DEFAULT_PREFS;
  const host = useNoteHost();
  const upload = useUploadAttachments();
  const createNote = useCreateNote();
  const editorRef = useRef<MarkdownEditorHandle>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [session, setSession] = useState<NoteSession | null>(() => getSession(noteId) ?? null);
  const [staleDismissed, setStaleDismissed] = useState(false);

  useEffect(() => {
    if (!note || session) return;
    let cancelled = false;
    void openSession(note, qc).then((s) => {
      if (cancelled) return;
      setSession(s);
      if (s.restoredDraft) {
        toast.info("Recuperamos alterações locais que ainda não tinham sido salvas.");
        s.restoredDraft = false;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [note, session, qc]);

  const controller = session?.controller;
  const state = useSyncExternalStore(
    controller?.subscribe ?? noopSubscribe,
    () => controller?.snapshot ?? IDLE,
    () => IDLE,
  );

  const onChange = useCallback((content: string) => controller?.change(content), [controller]);
  const onSave = useCallback(() => void controller?.flush(), [controller]);

  const onPasteFiles = useCallback(
    async (files: File[]) => {
      const uploaded = await upload.mutateAsync({ files, noteId });
      if (uploaded.length) {
        editorRef.current?.insertText(
          uploaded.map((a) => attachmentMarkdown(a.file_name)).join("\n"),
        );
        toast.success(
          uploaded.length === 1 ? "Anexo enviado." : `${uploaded.length} anexos enviados.`,
        );
      }
    },
    [upload, noteId],
  );

  // Salva ao sair da nota (troca de aba/desmontagem).
  useEffect(() => () => void controller?.flush(), [controller]);

  if (noteQuery.isError) {
    const error = toAppError(noteQuery.error);
    return (
      <PaneMessage
        icon={<FileWarning className="size-8" />}
        title={
          error.code === "not_found" ? "Esta nota não existe mais" : "Não foi possível abrir a nota"
        }
        description={
          error.code === "not_found"
            ? "Ela pode ter sido excluída em outro dispositivo."
            : error.message
        }
        action={
          error.code === "not_found" ? (
            <Button variant="secondary" onClick={() => closeTab(noteId)}>
              Fechar aba
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => void noteQuery.refetch()}>
              Tentar novamente
            </Button>
          )
        }
      />
    );
  }

  if (!note || !session || !controller) {
    return (
      <div className="flex h-full items-center justify-center text-subtle" aria-busy="true">
        <Spinner className="size-5" />
      </div>
    );
  }

  const discardStaleDraft = () => {
    setStaleDismissed(true);
    // Remove o rascunho antigo, mas preserva um rascunho novo (edições feitas depois).
    void indexedDbDrafts.get(noteId).then((d) => {
      if (d && d.baseVersion !== controller.snapshot.version) void indexedDbDrafts.delete(noteId);
    });
  };

  const restoreStaleDraftAsCopy = async () => {
    const draft = session.staleDraft;
    if (!draft) return;
    const tree = qc.getQueryData<{ notes: { title: string; folder_id: string | null }[] }>(
      queryKeys.tree,
    );
    const siblings =
      tree?.notes.filter((n) => n.folder_id === note.folder_id).map((n) => n.title) ?? [];
    await createNote.mutateAsync({
      folderId: note.folder_id,
      title: uniqueName(`${note.title} (recuperada)`, siblings),
      content: draft.content,
      open: "newTab",
    });
    discardStaleDraft();
  };

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="note-pane">
      <NoteHeader
        note={note}
        state={state}
        onAttach={mode === "reading" ? undefined : () => fileInputRef.current?.click()}
      />
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="attach-input"
        accept={ALLOWED_MIME_TYPES.join(",")}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length) void onPasteFiles(files);
        }}
      />
      {session.staleDraft && !staleDismissed && (
        <div
          role="alert"
          className="mx-auto mt-2 flex w-[calc(100%-2rem)] max-w-3xl flex-wrap items-center gap-3 rounded-lg border border-warning/30 bg-warning/10 px-3.5 py-2.5 text-sm"
        >
          <History className="size-4 shrink-0 text-warning" />
          <span className="min-w-0 flex-1 text-foreground">
            Há alterações locais não salvas, feitas sobre uma versão anterior desta nota.
          </span>
          <Button size="sm" variant="secondary" onClick={() => void restoreStaleDraftAsCopy()}>
            Recuperar como cópia
          </Button>
          <Button size="sm" variant="ghost" onClick={discardStaleDraft}>
            Descartar
          </Button>
        </div>
      )}
      <div className="relative min-h-0 flex-1">
        {mode === "reading" ? (
          <div className="h-full overflow-y-auto">
            <div className="mx-auto max-w-[780px] px-[clamp(16px,5vw,48px)] pt-7 pb-[30vh]">
              <MarkdownView content={controller.currentContent} host={host} />
              {!controller.currentContent.trim() && (
                <p className="text-subtle">Esta nota está vazia.</p>
              )}
            </div>
          </div>
        ) : (
          <MarkdownEditor
            key={`${noteId}:${state.revision}`}
            ref={editorRef}
            initialContent={controller.currentContent}
            mode={mode}
            prefs={prefs}
            host={host}
            onChange={onChange}
            onSaveShortcut={onSave}
            onPasteFiles={(files) => void onPasteFiles(files)}
            autoFocus={!controller.currentContent}
          />
        )}
      </div>
      {state.status === "conflict" && <ConflictDialog session={session} note={note} />}
    </div>
  );
}

function PaneMessage({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
      <div className="text-subtle">{icon}</div>
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      <p className="max-w-sm text-sm text-muted">{description}</p>
      {action}
    </div>
  );
}
