"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import type { NoteSession } from "@/features/notes/sessions";
import { uniqueName } from "@/features/vault/domain";
import { queryKeys, useCreateNote } from "@/features/vault/hooks";
import { type Note, fetchNote } from "@/features/vault/service";
import { toAppError } from "@/lib/errors";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

/**
 * Resolução de conflito: a nota foi salva em outra sessão/dispositivo depois que esta
 * aba carregou. Nada é sobrescrito sem uma escolha explícita.
 */
export function ConflictDialog({ session, note }: { session: NoteSession; note: Note }) {
  const qc = useQueryClient();
  const createNote = useCreateNote();
  const [busy, setBusy] = useState<string | null>(null);
  const { controller } = session;
  const remoteVersion = controller.snapshot.remoteVersion;

  const loadServer = async () => {
    const fresh = await fetchNote(getSupabaseBrowserClient(), note.id);
    qc.setQueryData(queryKeys.note(note.id), fresh);
    return fresh;
  };

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (error) {
      toast.error(toAppError(error).message);
    } finally {
      setBusy(null);
    }
  };

  const keepMine = () =>
    run("mine", async () => {
      const fresh = await loadServer();
      await controller.resolveKeepMine(fresh.version);
      toast.success("Sua versão foi salva.");
    });

  const useServer = () =>
    run("server", async () => {
      const fresh = await loadServer();
      controller.resolveUseServer(fresh.content, fresh.version);
      toast.success("Versão do servidor carregada.");
    });

  const saveCopy = () =>
    run("copy", async () => {
      const local = controller.currentContent;
      const tree = qc.getQueryData<{ notes: { title: string; folder_id: string | null }[] }>(
        queryKeys.tree,
      );
      const siblings =
        tree?.notes.filter((n) => n.folder_id === note.folder_id).map((n) => n.title) ?? [];
      await createNote.mutateAsync({
        folderId: note.folder_id,
        title: uniqueName(`${note.title} (conflito)`, siblings),
        content: local,
        open: "newTab",
      });
      const fresh = await loadServer();
      controller.resolveUseServer(fresh.content, fresh.version);
      toast.success("Sua versão foi salva como uma nova nota.");
    });

  return (
    <Dialog open>
      <DialogContent
        hideClose
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
      >
        <DialogHeader
          title="Conflito de edição"
          description={`“${note.title}” foi alterada em outro dispositivo ou aba${
            remoteVersion ? ` (versão ${remoteVersion})` : ""
          } enquanto você editava. Escolha o que fazer — nada será perdido sem sua confirmação.`}
        />
        <div className="space-y-2">
          <ChoiceButton
            title="Salvar a minha como cópia"
            description="Mantém as duas versões: a sua vira uma nova nota e esta recebe a do servidor."
            busy={busy === "copy"}
            disabled={Boolean(busy)}
            onClick={saveCopy}
            recommended
          />
          <ChoiceButton
            title="Manter a minha versão"
            description="Substitui o conteúdo do servidor pelo que está neste editor."
            busy={busy === "mine"}
            disabled={Boolean(busy)}
            onClick={keepMine}
          />
          <ChoiceButton
            title="Usar a versão do servidor"
            description="Descarta as alterações feitas aqui desde o último salvamento."
            busy={busy === "server"}
            disabled={Boolean(busy)}
            onClick={useServer}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ChoiceButton({
  title,
  description,
  onClick,
  busy,
  disabled,
  recommended,
}: {
  title: string;
  description: string;
  onClick: () => void;
  busy: boolean;
  disabled: boolean;
  recommended?: boolean;
}) {
  return (
    <Button
      variant="secondary"
      onClick={onClick}
      disabled={disabled}
      className="h-auto w-full flex-col items-start gap-0.5 px-3.5 py-2.5 text-left whitespace-normal"
    >
      <span className="flex items-center gap-2 font-medium">
        {busy && <Spinner className="size-3.5" />}
        {title}
        {recommended && (
          <span className="rounded-full bg-accent-soft px-1.5 py-px text-[10.5px] text-accent">
            recomendado
          </span>
        )}
      </span>
      <span className="text-xs font-normal text-muted">{description}</span>
    </Button>
  );
}
