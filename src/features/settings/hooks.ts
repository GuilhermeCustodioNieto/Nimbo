"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";
import { z } from "zod";
import { queryKeys } from "@/features/vault/hooks";
import { toAppError } from "@/lib/errors";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import type { Json } from "@/types/database";
import { DEFAULT_THEME, type ThemeId, applyTheme, isThemeId } from "./themes";

export const editorPrefsSchema = z.object({
  lineNumbers: z.boolean().catch(false),
  readableLineLength: z.boolean().catch(true),
  fontSize: z.number().int().min(12).max(24).catch(16),
  spellcheck: z.boolean().catch(true),
});

export type EditorPrefs = z.infer<typeof editorPrefsSchema>;

export interface Settings {
  theme: ThemeId;
  editor: EditorPrefs;
}

const sb = () => getSupabaseBrowserClient();

async function fetchSettings(): Promise<Settings> {
  const { data, error } = await sb().from("user_settings").select("theme, editor").maybeSingle();
  if (error) throw toAppError(error);
  return {
    theme: isThemeId(data?.theme) ? data.theme : DEFAULT_THEME,
    editor: editorPrefsSchema.parse(data?.editor ?? {}),
  };
}

export function useSettings() {
  const query = useQuery({
    queryKey: queryKeys.settings,
    queryFn: fetchSettings,
    staleTime: 5 * 60_000,
  });
  const theme = query.data?.theme;
  useEffect(() => {
    if (theme) applyTheme(theme);
  }, [theme]);
  return query;
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Settings>) => {
      const current = qc.getQueryData<Settings>(queryKeys.settings);
      const next = {
        ...(patch.theme ? { theme: patch.theme } : {}),
        ...(patch.editor
          ? { editor: { ...current?.editor, ...patch.editor } as { [key: string]: Json } }
          : {}),
      };
      const { data: claims } = await sb().auth.getClaims();
      const userId = claims?.claims.sub;
      if (!userId) throw toAppError({ code: "42501", message: "unauthorized" });
      const { error } = await sb().from("user_settings").update(next).eq("user_id", userId);
      if (error) throw toAppError(error);
    },
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: queryKeys.settings });
      const previous = qc.getQueryData<Settings>(queryKeys.settings);
      if (previous) {
        qc.setQueryData<Settings>(queryKeys.settings, {
          theme: patch.theme ?? previous.theme,
          editor: { ...previous.editor, ...patch.editor },
        });
      }
      if (patch.theme) applyTheme(patch.theme);
      return { previous };
    },
    onError: (error, _patch, context) => {
      if (context?.previous) {
        qc.setQueryData(queryKeys.settings, context.previous);
        applyTheme(context.previous.theme);
      }
      toast.error(toAppError(error).message);
    },
  });
}

export interface Profile {
  id: string;
  display_name: string | null;
  email: string | null;
}

export function useProfile() {
  return useQuery({
    queryKey: queryKeys.profile,
    staleTime: Infinity,
    queryFn: async (): Promise<Profile | null> => {
      const { data: userData } = await sb().auth.getUser();
      const user = userData.user;
      if (!user) return null;
      const { data } = await sb()
        .from("profiles")
        .select("id, display_name")
        .eq("id", user.id)
        .maybeSingle();
      return { id: user.id, display_name: data?.display_name ?? null, email: user.email ?? null };
    },
  });
}
