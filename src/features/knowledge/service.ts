import { toAppError } from "@/lib/errors";
import type { NimboClient } from "@/lib/supabase/client";

export interface SearchResult {
  id: string;
  title: string;
  folder_id: string | null;
  updated_at: string;
  rank: number;
  snippet: string;
}

export interface Backlink {
  note_id: string;
  title: string;
  folder_id: string | null;
  link_count: number;
  snippet: string;
}

export interface OutgoingLink {
  target_key: string;
  target_heading: string | null;
  alias: string | null;
  is_embed: boolean;
  resolved_note_id: string | null;
  resolved_title: string | null;
}

export interface TagCount {
  name: string;
  note_count: number;
}

/** Marcadores usados pelo servidor em `ts_headline` (U+E000 / U+E001). */
export const HIGHLIGHT_START = "";
export const HIGHLIGHT_END = "";

export async function searchNotes(
  sb: NimboClient,
  input: { query: string; tag?: string | null; folderId?: string | null; limit?: number },
): Promise<SearchResult[]> {
  const { data, error } = await sb.rpc("search_notes", {
    p_query: input.query.slice(0, 200),
    p_tag: input.tag ?? undefined,
    p_folder_id: input.folderId ?? undefined,
    p_limit: input.limit ?? 50,
  });
  if (error) throw toAppError(error);
  return data ?? [];
}

export async function getBacklinks(sb: NimboClient, noteId: string): Promise<Backlink[]> {
  const { data, error } = await sb.rpc("get_backlinks", { p_note_id: noteId });
  if (error) throw toAppError(error);
  return data ?? [];
}

export async function getOutgoingLinks(sb: NimboClient, noteId: string): Promise<OutgoingLink[]> {
  const { data, error } = await sb.rpc("get_outgoing_links", { p_note_id: noteId });
  if (error) throw toAppError(error);
  return (data ?? []) as OutgoingLink[];
}

export async function getTagCounts(sb: NimboClient): Promise<TagCount[]> {
  const { data, error } = await sb.rpc("tag_counts");
  if (error) throw toAppError(error);
  return data ?? [];
}

/** Divide um trecho destacado em segmentos de texto puro (sem HTML), para renderização segura. */
export function splitHighlight(snippet: string): { text: string; match: boolean }[] {
  const parts: { text: string; match: boolean }[] = [];
  let rest = snippet;
  while (rest) {
    const start = rest.indexOf(HIGHLIGHT_START);
    if (start < 0) {
      parts.push({ text: rest, match: false });
      break;
    }
    if (start > 0) parts.push({ text: rest.slice(0, start), match: false });
    const end = rest.indexOf(HIGHLIGHT_END, start + 1);
    if (end < 0) {
      parts.push({ text: rest.slice(start + 1), match: true });
      break;
    }
    parts.push({ text: rest.slice(start + 1, end), match: true });
    rest = rest.slice(end + 1);
  }
  return parts.filter((p) => p.text);
}
