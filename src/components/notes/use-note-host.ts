"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import type { EditorHost } from "@/components/editor/codemirror/context";
import { useResolveImage } from "@/features/attachments/hooks";
import type { NoteMeta } from "@/features/vault/domain";
import { queryKeys } from "@/features/vault/hooks";
import { useVaultActions } from "@/features/vault/use-vault-actions";
import { useWorkspace } from "@/features/workspace/store";
import { toKey } from "@/lib/markdown/parse";

/** Integração editor/leitor ↔ vault. Lê a árvore do cache no momento da chamada. */
export function useNoteHost(): EditorHost {
  const qc = useQueryClient();
  const actions = useVaultActions();
  const resolveImage = useResolveImage();
  const searchFor = useWorkspace((s) => s.searchFor);

  return useMemo<EditorHost>(() => {
    const notes = () => qc.getQueryData<{ notes: NoteMeta[] }>(queryKeys.tree)?.notes ?? [];
    return {
      noteTitles: () =>
        [...new Set(notes().map((n) => n.title))].sort((a, b) => a.localeCompare(b, "pt-BR")),
      noteExists: (target) => {
        const key = toKey(target);
        return notes().some((n) => toKey(n.title) === key);
      },
      resolveImage,
      openLink: (target, opts) => void actions.openLink(target, { newTab: opts.newTab }),
      openTag: (tag) => searchFor("", tag),
    };
  }, [qc, actions, resolveImage, searchFor]);
}
