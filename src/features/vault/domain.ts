/** Regras puras do sistema de arquivos lógico (pastas e notas). Espelham as constraints do banco. */

export interface FolderMeta {
  id: string;
  parent_id: string | null;
  name: string;
  created_at: string;
  updated_at: string;
}

export interface NoteMeta {
  id: string;
  folder_id: string | null;
  title: string;
  created_at: string;
  updated_at: string;
}

export type SortMode = "name-asc" | "name-desc" | "updated-desc" | "created-desc";

export interface FolderNode {
  kind: "folder";
  id: string;
  name: string;
  parentId: string | null;
  depth: number;
  children: TreeNode[];
  meta: FolderMeta;
}

export interface NoteNode {
  kind: "note";
  id: string;
  name: string;
  parentId: string | null;
  depth: number;
  meta: NoteMeta;
}

export type TreeNode = FolderNode | NoteNode;

const FORBIDDEN_CHARS = /[\\/:*?"<>|#^[\]]/;
const CONTROL_CHARS = /[\u0000-\u001f\u007f]/;

/** Valida nome de pasta/nota. Retorna a mensagem de erro ou null se válido. */
export function validateItemName(raw: string): string | null {
  const name = raw.trim();
  if (!name) return "O nome não pode ficar vazio.";
  if (name.length > 255) return "O nome pode ter no máximo 255 caracteres.";
  if (name === "." || name === "..") return "Nome inválido.";
  if (CONTROL_CHARS.test(name)) return "O nome contém caracteres inválidos.";
  if (FORBIDDEN_CHARS.test(name)) return 'O nome não pode conter \\ / : * ? " < > | # ^ [ ]';
  return null;
}

/** Remove caracteres proibidos (usado na importação de arquivos com nomes arbitrários). */
export function sanitizeItemName(raw: string, fallback = "Sem título"): string {
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[\\/:*?"<>|#^[\]]/g, "-")
    .trim()
    .slice(0, 255)
    .trim();
  return cleaned && cleaned !== "." && cleaned !== ".." ? cleaned : fallback;
}

/** Gera um nome livre no mesmo nível: "Sem título", "Sem título 1", "Sem título 2"... */
export function uniqueName(base: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((n) => n.toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  for (let i = 1; ; i++) {
    const candidate = `${base} ${i}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
}

const collator = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });

function compare(a: TreeNode, b: TreeNode, sort: SortMode): number {
  // Pastas sempre antes de notas, como no Obsidian.
  if (a.kind !== b.kind) return a.kind === "folder" ? -1 : 1;
  switch (sort) {
    case "name-desc":
      return collator.compare(b.name, a.name);
    case "updated-desc":
      return b.meta.updated_at.localeCompare(a.meta.updated_at) || collator.compare(a.name, b.name);
    case "created-desc":
      return b.meta.created_at.localeCompare(a.meta.created_at) || collator.compare(a.name, b.name);
    default:
      return collator.compare(a.name, b.name);
  }
}

/** Monta a árvore a partir das listas planas. Itens órfãos (pai inexistente) vão para a raiz. */
export function buildTree(
  folders: FolderMeta[],
  notes: NoteMeta[],
  sort: SortMode = "name-asc",
): TreeNode[] {
  const folderIds = new Set(folders.map((f) => f.id));
  const childrenOf = new Map<string | null, TreeNode[]>();
  const push = (parent: string | null, node: TreeNode) => {
    const key = parent && folderIds.has(parent) ? parent : null;
    const list = childrenOf.get(key);
    if (list) list.push(node);
    else childrenOf.set(key, [node]);
  };

  const folderNodes = new Map<string, FolderNode>();
  for (const f of folders) {
    const node: FolderNode = {
      kind: "folder",
      id: f.id,
      name: f.name,
      parentId: f.parent_id,
      depth: 0,
      children: [],
      meta: f,
    };
    folderNodes.set(f.id, node);
    push(f.parent_id, node);
  }
  for (const n of notes) {
    push(n.folder_id, {
      kind: "note",
      id: n.id,
      name: n.title,
      parentId: n.folder_id,
      depth: 0,
      meta: n,
    });
  }

  const visited = new Set<string>();
  const assemble = (parent: string | null, depth: number): TreeNode[] => {
    const list = (childrenOf.get(parent) ?? []).slice().sort((a, b) => compare(a, b, sort));
    for (const node of list) {
      node.depth = depth;
      if (node.kind === "folder" && !visited.has(node.id)) {
        visited.add(node.id);
        node.children = assemble(node.id, depth + 1);
      }
    }
    return list;
  };
  return assemble(null, 0);
}

/** Lista ordenada de itens visíveis considerando pastas expandidas (para navegação por teclado). */
export function flattenVisible(tree: TreeNode[], expanded: ReadonlySet<string>): TreeNode[] {
  const out: TreeNode[] = [];
  const walk = (nodes: TreeNode[]) => {
    for (const node of nodes) {
      out.push(node);
      if (node.kind === "folder" && expanded.has(node.id)) walk(node.children);
    }
  };
  walk(tree);
  return out;
}

/** Caminho "Pasta/Sub" de uma pasta (raiz = ""). */
export function folderPath(folderId: string | null, folders: Map<string, FolderMeta>): string {
  const parts: string[] = [];
  const seen = new Set<string>();
  let current = folderId;
  while (current && !seen.has(current)) {
    seen.add(current);
    const folder = folders.get(current);
    if (!folder) break;
    parts.unshift(folder.name);
    current = folder.parent_id;
  }
  return parts.join("/");
}

/** IDs da pasta e de todas as descendentes. */
export function descendantFolderIds(rootId: string, folders: FolderMeta[]): Set<string> {
  const result = new Set([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const f of folders) {
      if (f.parent_id && result.has(f.parent_id) && !result.has(f.id)) {
        result.add(f.id);
        changed = true;
      }
    }
  }
  return result;
}

/** Pode mover a pasta `folderId` para `targetParentId`? (não para si mesma nem para descendente) */
export function canMoveFolder(
  folderId: string,
  targetParentId: string | null,
  folders: FolderMeta[],
): boolean {
  if (targetParentId === null) return true;
  return !descendantFolderIds(folderId, folders).has(targetParentId);
}
