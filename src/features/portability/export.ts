import { strToU8, zip } from "fflate";
import type { NimboClient } from "@/lib/supabase/client";
import { downloadAttachment, listAttachments } from "@/features/attachments/service";
import { type FolderMeta, descendantFolderIds, folderPath } from "@/features/vault/domain";

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportNoteFile(title: string, content: string) {
  downloadBlob(new Blob([content], { type: "text/markdown;charset=utf-8" }), `${title}.md`);
}

export interface ExportEntry {
  path: string;
  data: Uint8Array;
}

/**
 * Monta a lista de arquivos do vault no layout do Obsidian:
 * `Pasta/Sub/Título.md` + anexos em `attachments/`.
 * Pura (exceto pelas leituras injetadas), para facilitar testes.
 */
export function buildVaultEntries(input: {
  folders: FolderMeta[];
  notes: { title: string; folder_id: string | null; content: string }[];
  rootFolderId?: string | null;
}): ExportEntry[] {
  const byId = new Map(input.folders.map((f) => [f.id, f]));
  const scope = input.rootFolderId ? descendantFolderIds(input.rootFolderId, input.folders) : null;
  const rootPath = input.rootFolderId ? folderPath(input.rootFolderId, byId) : "";
  const strip = (p: string) => {
    if (!rootPath) return p;
    const base = rootPath.split("/").pop() ?? rootPath;
    return p === rootPath ? base : `${base}${p.slice(rootPath.length)}`;
  };

  const entries: ExportEntry[] = [];
  const used = new Set<string>();
  for (const note of input.notes) {
    if (scope && (!note.folder_id || !scope.has(note.folder_id))) continue;
    const dir = note.folder_id ? strip(folderPath(note.folder_id, byId)) : "";
    let path = dir ? `${dir}/${note.title}.md` : `${note.title}.md`;
    // Nomes iguais com caixa diferente colidem em sistemas de arquivos case-insensitive.
    for (let i = 1; used.has(path.toLowerCase()); i++) {
      path = dir ? `${dir}/${note.title} ${i}.md` : `${note.title} ${i}.md`;
    }
    used.add(path.toLowerCase());
    entries.push({ path, data: strToU8(note.content) });
  }
  // Pastas vazias são preservadas com um diretório explícito.
  for (const folder of input.folders) {
    if (scope && !scope.has(folder.id)) continue;
    const p = strip(folderPath(folder.id, byId));
    if (!entries.some((e) => e.path.startsWith(`${p}/`)))
      entries.push({ path: `${p}/`, data: new Uint8Array() });
  }
  return entries;
}

function zipAsync(files: Record<string, Uint8Array>): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    zip(files, { level: 6 }, (err, data) => (err ? reject(err) : resolve(data)));
  });
}

/** Exporta o vault (ou uma pasta) como .zip, buscando o conteúdo das notas em lotes. */
export async function exportVaultZip(
  sb: NimboClient,
  opts: {
    rootFolderId?: string | null;
    includeAttachments?: boolean;
    onProgress?: (msg: string) => void;
  } = {},
): Promise<{ blob: Blob; noteCount: number }> {
  opts.onProgress?.("Lendo pastas…");
  const { data: folders, error: fErr } = await sb
    .from("folders")
    .select("id, parent_id, name, created_at, updated_at");
  if (fErr) throw fErr;

  const notes: { title: string; folder_id: string | null; content: string }[] = [];
  const PAGE = 200;
  for (let from = 0; ; from += PAGE) {
    opts.onProgress?.(`Lendo notas (${notes.length})…`);
    const { data, error } = await sb
      .from("notes")
      .select("title, folder_id, content")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    notes.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }

  const entries = buildVaultEntries({
    folders: folders ?? [],
    notes,
    rootFolderId: opts.rootFolderId,
  });
  const files: Record<string, Uint8Array> = {};
  for (const e of entries) files[e.path] = e.data;

  if (opts.includeAttachments !== false && !opts.rootFolderId) {
    const attachments = await listAttachments(sb);
    for (const [i, att] of attachments.entries()) {
      opts.onProgress?.(`Baixando anexos (${i + 1}/${attachments.length})…`);
      try {
        const blob = await downloadAttachment(sb, att.storage_path);
        files[`attachments/${att.file_name}`] = new Uint8Array(await blob.arrayBuffer());
      } catch {
        // Anexo indisponível não impede a exportação.
      }
    }
  }

  opts.onProgress?.("Compactando…");
  const zipped = await zipAsync(files);
  return {
    blob: new Blob([zipped.slice().buffer as ArrayBuffer], { type: "application/zip" }),
    noteCount: entries.filter((e) => e.path.endsWith(".md")).length,
  };
}
