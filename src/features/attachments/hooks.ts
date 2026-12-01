"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { toast } from "sonner";
import { queryKeys } from "@/features/vault/hooks";
import { toAppError } from "@/lib/errors";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { type Attachment, listAttachments, signedUrl, uploadAttachment } from "./service";

const sb = () => getSupabaseBrowserClient();

export function useAttachments() {
  return useQuery({
    queryKey: queryKeys.attachments,
    queryFn: () => listAttachments(sb()),
    staleTime: 60_000,
  });
}

/** Resolve `src` de imagem (nome de anexo, caminho relativo ou URL externa) para uma URL exibível. */
export function useResolveImage() {
  const qc = useQueryClient();
  return useCallback(
    async (src: string): Promise<string | null> => {
      if (/^https?:\/\//i.test(src)) return src;
      if (/^data:image\/(png|jpe?g|gif|webp|avif);/i.test(src)) return src;
      let name: string;
      try {
        name = decodeURIComponent(src.split("/").pop() ?? src).toLowerCase();
      } catch {
        name = (src.split("/").pop() ?? src).toLowerCase();
      }
      const list = await qc.ensureQueryData({
        queryKey: queryKeys.attachments,
        queryFn: () => listAttachments(sb()),
      });
      const found = list.find((a) => a.file_name.toLowerCase() === name);
      return found ? signedUrl(sb(), found.storage_path) : null;
    },
    [qc],
  );
}

export function useUploadAttachments() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ files, noteId }: { files: File[]; noteId: string | null }) => {
      const uploaded: Attachment[] = [];
      for (const file of files) {
        const existing = await qc.ensureQueryData({
          queryKey: queryKeys.attachments,
          queryFn: () => listAttachments(sb()),
        });
        const taken = [...existing, ...uploaded].map((a) => a.file_name);
        try {
          const att = await uploadAttachment(sb(), file, { noteId, takenNames: taken });
          uploaded.push(att);
          qc.setQueryData<Attachment[]>(queryKeys.attachments, (old) => [att, ...(old ?? [])]);
        } catch (error) {
          toast.error(`${file.name}: ${toAppError(error).message}`);
        }
      }
      return uploaded;
    },
  });
}
