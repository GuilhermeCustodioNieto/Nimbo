import { AppError, toAppError } from "@/lib/errors";
import type { NimboClient } from "@/lib/supabase/client";
import { sanitizeItemName, uniqueName } from "@/features/vault/domain";

export const BUCKET = "attachments";
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

/** Deve ser idêntica à lista do bucket e da constraint `attachments.mime_type`. */
export const ALLOWED_MIME_TYPES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "application/pdf",
  "text/plain",
  "text/markdown",
  "audio/mpeg",
  "audio/wav",
  "video/mp4",
  "video/webm",
] as const;

const EXTENSION_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  avif: "image/avif",
  pdf: "application/pdf",
  txt: "text/plain",
  md: "text/markdown",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  mp4: "video/mp4",
  webm: "video/webm",
};

export interface Attachment {
  id: string;
  file_name: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  note_id: string | null;
  created_at: string;
}

/** MIME efetivo: o informado pelo navegador, ou deduzido pela extensão. */
export function resolveMimeType(file: { name: string; type: string }): string | null {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const byExt = EXTENSION_MIME[ext];
  const declared = file.type || byExt || "";
  if (!(ALLOWED_MIME_TYPES as readonly string[]).includes(declared)) return null;
  // Extensão e tipo precisam concordar (evita "foto.png" com conteúdo declarado como outra coisa).
  if (byExt && byExt !== declared) return null;
  return declared;
}

export function validateAttachment(file: {
  name: string;
  type: string;
  size: number;
}): string | null {
  if (file.size <= 0) return "O arquivo está vazio.";
  if (file.size > MAX_ATTACHMENT_BYTES) return "O arquivo excede o limite de 10 MB.";
  if (!resolveMimeType(file)) {
    return "Tipo de arquivo não suportado. Use imagens, PDF, texto, áudio ou vídeo.";
  }
  return null;
}

export function isImageName(name: string): boolean {
  return /\.(png|jpe?g|gif|webp|avif)$/i.test(name);
}

/** Markdown para referenciar o anexo (sintaxe do Obsidian). */
export function attachmentMarkdown(fileName: string): string {
  return isImageName(fileName) ? `![[${fileName}]]` : `[[${fileName}]]`;
}

export async function listAttachments(sb: NimboClient): Promise<Attachment[]> {
  const { data, error } = await sb
    .from("attachments")
    .select("id, file_name, storage_path, mime_type, size_bytes, note_id, created_at")
    .order("created_at", { ascending: false });
  if (error) throw toAppError(error);
  return data ?? [];
}

export async function uploadAttachment(
  sb: NimboClient,
  file: File,
  opts: { noteId: string | null; takenNames: string[] },
): Promise<Attachment> {
  const invalid = validateAttachment(file);
  if (invalid) throw new AppError(invalid, "invalid");
  const mime = resolveMimeType(file)!;

  const { data: claims } = await sb.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) throw new AppError("Sua sessão expirou. Entre novamente.", "unauthorized");

  const safe = sanitizeItemName(file.name, "anexo");
  const dot = safe.lastIndexOf(".");
  const base = dot > 0 ? safe.slice(0, dot) : safe;
  const ext = dot > 0 ? safe.slice(dot) : "";
  const taken = opts.takenNames.map((n) => n.toLowerCase());
  let fileName = safe;
  if (taken.includes(fileName.toLowerCase())) {
    const unique = uniqueName(
      base,
      taken.map((n) => (n.endsWith(ext.toLowerCase()) ? n.slice(0, n.length - ext.length) : n)),
    );
    fileName = `${unique}${ext}`;
  }

  const id = crypto.randomUUID();
  // A chave no Storage usa só caracteres seguros; o nome real fica em `file_name`.
  const storageName =
    fileName
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^A-Za-z0-9._-]+/g, "_")
      .slice(-120) || "arquivo";
  const path = `${userId}/${id}/${storageName}`;
  const upload = await sb.storage
    .from(BUCKET)
    .upload(path, file, { contentType: mime, upsert: false });
  if (upload.error) throw new AppError("Falha ao enviar o arquivo.", "upload", upload.error);

  const { data, error } = await sb
    .from("attachments")
    .insert({
      id,
      file_name: fileName,
      storage_path: path,
      mime_type: mime,
      size_bytes: file.size,
      note_id: opts.noteId,
    })
    .select("id, file_name, storage_path, mime_type, size_bytes, note_id, created_at")
    .single();
  if (error) {
    // Mantém Storage e banco consistentes.
    await sb.storage.from(BUCKET).remove([path]);
    throw toAppError(error);
  }
  return data;
}

export async function deleteAttachment(sb: NimboClient, attachment: Attachment): Promise<void> {
  const { error } = await sb.from("attachments").delete().eq("id", attachment.id);
  if (error) throw toAppError(error);
  await sb.storage.from(BUCKET).remove([attachment.storage_path]);
}

// ── URLs assinadas com cache em memória ─────────────────────────

const SIGNED_TTL_SECONDS = 60 * 60;
const signedCache = new Map<string, { url: string; expires: number }>();

export async function signedUrl(sb: NimboClient, storagePath: string): Promise<string | null> {
  const cached = signedCache.get(storagePath);
  if (cached && cached.expires > Date.now() + 60_000) return cached.url;
  const { data, error } = await sb.storage
    .from(BUCKET)
    .createSignedUrl(storagePath, SIGNED_TTL_SECONDS);
  if (error || !data) return null;
  signedCache.set(storagePath, {
    url: data.signedUrl,
    expires: Date.now() + SIGNED_TTL_SECONDS * 1000,
  });
  return data.signedUrl;
}

export async function downloadAttachment(sb: NimboClient, storagePath: string): Promise<Blob> {
  const { data, error } = await sb.storage.from(BUCKET).download(storagePath);
  if (error || !data) throw new AppError("Falha ao baixar o anexo.", "download", error);
  return data;
}
