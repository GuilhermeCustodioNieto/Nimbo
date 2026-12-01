"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { listAttachments, uploadAttachment } from "@/features/attachments/service";
import { type FolderMeta, type NoteMeta, uniqueName } from "@/features/vault/domain";
import { queryKeys } from "@/features/vault/hooks";
import { createFolder, createNote } from "@/features/vault/service";
import { toAppError } from "@/lib/errors";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { planImport, readImportFiles } from "./import";

export interface ImportSummary {
  notes: number;
  folders: number;
  attachments: number;
  skipped: string[];
  errors: string[];
}

/** Importa arquivos Markdown/.zip para dentro de `targetFolderId` (ou raiz). */
export function useImport() {
  const qc = useQueryClient();
  const [progress, setProgress] = useState<string | null>(null);

  const run = useCallback(
    async (files: File[], targetFolderId: string | null = null): Promise<ImportSummary> => {
      const sb = getSupabaseBrowserClient();
      const summary: ImportSummary = {
        notes: 0,
        folders: 0,
        attachments: 0,
        skipped: [],
        errors: [],
      };
      try {
        setProgress("Lendo arquivos…");
        const plan = planImport(await readImportFiles(files));
        summary.skipped = plan.skipped;

        const tree = await qc.fetchQuery({
          queryKey: queryKeys.tree,
          queryFn: async () => {
            const [f, n] = await Promise.all([
              sb.from("folders").select("id, parent_id, name, created_at, updated_at"),
              sb.from("notes").select("id, folder_id, title, created_at, updated_at"),
            ]);
            return { folders: f.data ?? [], notes: n.data ?? [] } as {
              folders: FolderMeta[];
              notes: NoteMeta[];
            };
          },
          staleTime: 0,
        });
        const folders = [...tree.folders];
        const notes = [...tree.notes];

        // Pastas: reaproveita as existentes com o mesmo nome no mesmo nível.
        const folderIdByPath = new Map<string, string | null>([["", targetFolderId]]);
        for (const segments of plan.folders) {
          const key = segments.join("/").toLowerCase();
          const parentKey = segments.slice(0, -1).join("/").toLowerCase();
          const parentId = folderIdByPath.get(parentKey) ?? targetFolderId;
          const name = segments[segments.length - 1]!;
          const existing = folders.find(
            (f) => f.parent_id === parentId && f.name.toLowerCase() === name.toLowerCase(),
          );
          if (existing) {
            folderIdByPath.set(key, existing.id);
            continue;
          }
          setProgress(`Criando pastas (${summary.folders + 1})…`);
          const created = await createFolder(sb, { name, parentId });
          folders.push(created);
          folderIdByPath.set(key, created.id);
          summary.folders++;
        }

        for (const [i, note] of plan.notes.entries()) {
          setProgress(`Importando notas (${i + 1}/${plan.notes.length})…`);
          const folderId =
            folderIdByPath.get(note.folder.join("/").toLowerCase()) ?? targetFolderId;
          const siblings = notes.filter((n) => n.folder_id === folderId).map((n) => n.title);
          try {
            const created = await createNote(sb, {
              title: uniqueName(note.title, siblings),
              folderId,
              content: note.content,
            });
            notes.push(created);
            summary.notes++;
          } catch (error) {
            summary.errors.push(`${note.title}: ${toAppError(error).message}`);
          }
        }

        if (plan.attachments.length) {
          const existing = await listAttachments(sb);
          const taken = existing.map((a) => a.file_name);
          for (const [i, att] of plan.attachments.entries()) {
            setProgress(`Enviando anexos (${i + 1}/${plan.attachments.length})…`);
            if (taken.some((t) => t.toLowerCase() === att.name.toLowerCase())) {
              summary.skipped.push(`${att.name} (anexo já existe)`);
              continue;
            }
            try {
              const file = new File([att.data.slice().buffer as ArrayBuffer], att.name, {
                type: att.type,
              });
              await uploadAttachment(sb, file, { noteId: null, takenNames: taken });
              taken.push(att.name);
              summary.attachments++;
            } catch (error) {
              summary.errors.push(`${att.name}: ${toAppError(error).message}`);
            }
          }
        }
        return summary;
      } finally {
        setProgress(null);
        await Promise.all([
          qc.invalidateQueries({ queryKey: queryKeys.tree }),
          qc.invalidateQueries({ queryKey: queryKeys.attachments }),
          qc.invalidateQueries({ queryKey: queryKeys.tags }),
          qc.invalidateQueries({ queryKey: ["backlinks"] }),
        ]);
      }
    },
    [qc],
  );

  return { run, progress, busy: progress !== null };
}
