import { strFromU8, unzip } from "fflate";
import { sanitizeItemName } from "@/features/vault/domain";
import { resolveMimeType } from "@/features/attachments/service";

export interface ImportFile {
  path: string;
  data: Uint8Array;
}

export interface ImportPlan {
  /** Caminhos de pastas a garantir, ordenados do mais raso ao mais profundo. */
  folders: string[][];
  notes: { folder: string[]; title: string; content: string }[];
  attachments: { name: string; data: Uint8Array; type: string }[];
  skipped: string[];
}

const IGNORED_SEGMENTS = new Set([".obsidian", ".trash", ".git", "__MACOSX", ".DS_Store"]);
const MAX_NOTE_BYTES = 2 * 1024 * 1024;

/** Converte a lista de arquivos (de .zip ou seleção) num plano de criação. Função pura. */
export function planImport(files: ImportFile[]): ImportPlan {
  const plan: ImportPlan = { folders: [], notes: [], attachments: [], skipped: [] };
  const folderKeys = new Set<string>();

  for (const file of files) {
    const raw = file.path.replace(/\\/g, "/").replace(/^\/+/, "");
    if (!raw || raw.endsWith("/")) continue;
    const segments = raw.split("/").filter(Boolean);
    if (segments.some((s) => IGNORED_SEGMENTS.has(s) || s.startsWith("."))) continue;

    const fileName = segments.pop()!;
    const isMarkdown = /\.(md|markdown)$/i.test(fileName);

    if (isMarkdown) {
      if (file.data.byteLength > MAX_NOTE_BYTES) {
        plan.skipped.push(`${raw} (maior que 2 MB)`);
        continue;
      }
      const folder = segments.map((s) => sanitizeItemName(s, "Pasta"));
      for (let i = 1; i <= folder.length; i++) {
        const key = folder.slice(0, i).join("/").toLowerCase();
        if (!folderKeys.has(key)) {
          folderKeys.add(key);
          plan.folders.push(folder.slice(0, i));
        }
      }
      const title = sanitizeItemName(fileName.replace(/\.(md|markdown)$/i, ""));
      const content = strFromU8(file.data).replace(/^﻿/, "").replace(/\r\n/g, "\n");
      plan.notes.push({ folder, title, content });
      continue;
    }

    const type = resolveMimeType({ name: fileName, type: "" });
    if (type && type !== "text/markdown") {
      plan.attachments.push({ name: sanitizeItemName(fileName, "anexo"), data: file.data, type });
    } else {
      plan.skipped.push(raw);
    }
  }

  plan.folders.sort((a, b) => a.length - b.length);
  return plan;
}

function unzipAsync(data: Uint8Array): Promise<Record<string, Uint8Array>> {
  return new Promise((resolve, reject) =>
    unzip(data, (err, out) => (err ? reject(err) : resolve(out))),
  );
}

const MAX_ZIP_BYTES = 200 * 1024 * 1024;

/** Lê arquivos escolhidos pelo usuário (`.md`, vários, pasta via webkitdirectory ou `.zip`). */
export async function readImportFiles(fileList: File[]): Promise<ImportFile[]> {
  const out: ImportFile[] = [];
  for (const file of fileList) {
    const relative =
      (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
    if (/\.zip$/i.test(file.name)) {
      if (file.size > MAX_ZIP_BYTES) throw new Error("O arquivo .zip excede 200 MB.");
      const entries = await unzipAsync(new Uint8Array(await file.arrayBuffer()));
      for (const [path, data] of Object.entries(entries)) out.push({ path, data });
    } else {
      out.push({ path: relative, data: new Uint8Array(await file.arrayBuffer()) });
    }
  }
  return out;
}
