import { z } from "zod";
import { AppError, toAppError } from "@/lib/errors";
import { extractNoteRefs } from "@/lib/markdown/parse";
import type { NimboClient } from "@/lib/supabase/client";
import type { Json } from "@/types/database";
import { type FolderMeta, type NoteMeta, validateItemName } from "./domain";

export interface Note extends NoteMeta {
  content: string;
  version: number;
  properties: Record<string, unknown>;
}

export type SaveResult =
  | { status: "saved"; version: number; updated_at: string }
  | { status: "conflict"; version: number; updated_at: string };

const uuid = z.uuid();
const content = z.string().max(2_000_000, "A nota excede o tamanho máximo (2 MB).");

function name(value: string): string {
  const trimmed = value.trim();
  const error = validateItemName(trimmed);
  if (error) throw new AppError(error, "invalid");
  return trimmed;
}

function id(value: string | null): string | null {
  if (value === null) return null;
  if (!uuid.safeParse(value).success) throw new AppError("Identificador inválido.", "invalid");
  return value;
}

function unwrap<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) throw toAppError(result.error);
  if (result.data === null) throw new AppError("Este item não existe mais.", "not_found");
  return result.data;
}

function refsPayload(text: string) {
  const refs = extractNoteRefs(text);
  return {
    p_properties: refs.properties as Json,
    p_links: refs.links as unknown as Json,
    p_tags: refs.tags,
  };
}

const NOTE_META = "id, folder_id, title, created_at, updated_at";
const NOTE_FULL = `${NOTE_META}, content, version, properties`;

function toNote(row: {
  id: string;
  folder_id: string | null;
  title: string;
  created_at: string;
  updated_at: string;
  content: string;
  version: number;
  properties: Json;
}): Note {
  const props =
    row.properties && typeof row.properties === "object" && !Array.isArray(row.properties)
      ? (row.properties as Record<string, unknown>)
      : {};
  return { ...row, properties: props };
}

// ── Árvore ────────────────────────────────────────────────────

/** Carrega apenas metadados (sem conteúdo) de pastas e notas. */
export async function fetchTree(
  sb: NimboClient,
): Promise<{ folders: FolderMeta[]; notes: NoteMeta[] }> {
  const [folders, notes] = await Promise.all([
    sb.from("folders").select("id, parent_id, name, created_at, updated_at"),
    sb.from("notes").select(NOTE_META),
  ]);
  return { folders: unwrap(folders), notes: unwrap(notes) };
}

// ── Pastas ────────────────────────────────────────────────────

export async function createFolder(
  sb: NimboClient,
  input: { name: string; parentId: string | null; id?: string },
): Promise<FolderMeta> {
  return unwrap(
    await sb
      .from("folders")
      .insert({
        name: name(input.name),
        parent_id: id(input.parentId),
        ...(input.id ? { id: id(input.id)! } : {}),
      })
      .select("id, parent_id, name, created_at, updated_at")
      .single(),
  );
}

export async function renameFolder(
  sb: NimboClient,
  folderId: string,
  newName: string,
): Promise<FolderMeta> {
  return unwrap(
    await sb
      .from("folders")
      .update({ name: name(newName) })
      .eq("id", id(folderId)!)
      .select("id, parent_id, name, created_at, updated_at")
      .single(),
  );
}

export async function moveFolder(
  sb: NimboClient,
  folderId: string,
  parentId: string | null,
): Promise<FolderMeta> {
  if (folderId === parentId) {
    throw new AppError("Uma pasta não pode ser movida para dentro dela mesma.", "cycle");
  }
  return unwrap(
    await sb
      .from("folders")
      .update({ parent_id: id(parentId) })
      .eq("id", id(folderId)!)
      .select("id, parent_id, name, created_at, updated_at")
      .single(),
  );
}

export async function deleteFolder(sb: NimboClient, folderId: string): Promise<void> {
  const { error } = await sb.from("folders").delete().eq("id", id(folderId)!);
  if (error) throw toAppError(error);
}

// ── Notas ─────────────────────────────────────────────────────

export async function fetchNote(sb: NimboClient, noteId: string): Promise<Note> {
  return toNote(unwrap(await sb.from("notes").select(NOTE_FULL).eq("id", id(noteId)!).single()));
}

export async function createNote(
  sb: NimboClient,
  input: { title: string; folderId: string | null; content?: string; id?: string },
): Promise<Note> {
  const text = content.parse(input.content ?? "");
  const row = unwrap(
    await sb.rpc("create_note", {
      p_title: name(input.title),
      p_folder_id: id(input.folderId) ?? undefined,
      p_content: text,
      ...(input.id ? { p_id: id(input.id)! } : {}),
      ...refsPayload(text),
    }),
  );
  return toNote(row);
}

export async function renameNote(
  sb: NimboClient,
  noteId: string,
  newTitle: string,
): Promise<NoteMeta> {
  return unwrap(
    await sb
      .from("notes")
      .update({ title: name(newTitle) })
      .eq("id", id(noteId)!)
      .select(NOTE_META)
      .single(),
  );
}

export async function moveNote(
  sb: NimboClient,
  noteId: string,
  folderId: string | null,
): Promise<NoteMeta> {
  return unwrap(
    await sb
      .from("notes")
      .update({ folder_id: id(folderId) })
      .eq("id", id(noteId)!)
      .select(NOTE_META)
      .single(),
  );
}

export async function deleteNote(sb: NimboClient, noteId: string): Promise<void> {
  const { error } = await sb.from("notes").delete().eq("id", id(noteId)!);
  if (error) throw toAppError(error);
}

/** Salva com concorrência otimista. Nunca sobrescreve uma versão mais nova do servidor. */
export async function saveNote(
  sb: NimboClient,
  input: { id: string; content: string; expectedVersion: number },
): Promise<SaveResult> {
  const text = content.parse(input.content);
  const { data, error } = await sb.rpc("save_note", {
    p_note_id: id(input.id)!,
    p_content: text,
    p_expected_version: input.expectedVersion,
    ...refsPayload(text),
  });
  if (error) throw toAppError(error);
  const result = z
    .object({
      status: z.enum(["saved", "conflict"]),
      version: z.number().int(),
      updated_at: z.string(),
    })
    .safeParse(data);
  if (!result.success) throw new AppError("Resposta inesperada do servidor.", "invalid_response");
  return result.data;
}
