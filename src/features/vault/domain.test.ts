import { describe, expect, it } from "vitest";
import {
  buildTree,
  canMoveFolder,
  descendantFolderIds,
  type FolderMeta,
  flattenVisible,
  folderPath,
  type NoteMeta,
  sanitizeItemName,
  uniqueName,
  validateItemName,
} from "./domain";

const t = (n: number) => `2026-11-${String(n).padStart(2, "0")}T00:00:00Z`;
const folder = (id: string, name: string, parent: string | null = null, d = 1): FolderMeta => ({
  id,
  name,
  parent_id: parent,
  created_at: t(d),
  updated_at: t(d),
});
const note = (id: string, title: string, folderId: string | null = null, d = 1): NoteMeta => ({
  id,
  title,
  folder_id: folderId,
  created_at: t(d),
  updated_at: t(d),
});

describe("validateItemName", () => {
  it("aceita nomes comuns com acentos e espaços internos", () => {
    expect(validateItemName("Bases Matemáticas (2026)")).toBeNull();
  });
  it.each(["", "   ", "a/b", "a\\b", "x#y", "[[x]]", "a|b", "..", "a\u0001"])("rejeita %j", (n) => {
    expect(validateItemName(n)).not.toBeNull();
  });
  it("rejeita nomes muito longos", () => {
    expect(validateItemName("a".repeat(256))).not.toBeNull();
  });
});

describe("sanitizeItemName", () => {
  it("substitui caracteres proibidos", () => {
    expect(sanitizeItemName("a/b:c#d")).toBe("a-b-c-d");
  });
  it("usa fallback para nomes vazios", () => {
    expect(sanitizeItemName("  ")).toBe("Sem título");
  });
});

describe("uniqueName", () => {
  it("numera nomes repetidos ignorando maiúsculas", () => {
    expect(uniqueName("Sem título", [])).toBe("Sem título");
    expect(uniqueName("Sem título", ["sem título", "Sem título 1"])).toBe("Sem título 2");
  });
});

describe("buildTree", () => {
  const folders = [folder("f1", "Zeta"), folder("f2", "alfa"), folder("f3", "Sub", "f1")];
  const notes = [
    note("n1", "Nota 10", null, 2),
    note("n2", "Nota 2", null, 3),
    note("n3", "Dentro", "f3"),
  ];

  it("ordena pastas antes de notas, por nome natural", () => {
    const tree = buildTree(folders, notes);
    expect(tree.map((n) => n.name)).toEqual(["alfa", "Zeta", "Nota 2", "Nota 10"]);
  });

  it("aninha filhos e calcula profundidade", () => {
    const tree = buildTree(folders, notes);
    const zeta = tree.find((n) => n.id === "f1");
    expect(zeta?.kind).toBe("folder");
    if (zeta?.kind !== "folder") return;
    const sub = zeta.children[0];
    expect(sub?.depth).toBe(1);
    expect(sub?.kind === "folder" && sub.children[0]?.name).toBe("Dentro");
  });

  it("ordena por atualização", () => {
    const tree = buildTree([], notes.slice(0, 2), "updated-desc");
    expect(tree.map((n) => n.name)).toEqual(["Nota 2", "Nota 10"]);
  });

  it("coloca órfãos na raiz", () => {
    const tree = buildTree([], [note("x", "Órfã", "nao-existe")]);
    expect(tree[0]?.name).toBe("Órfã");
  });
});

describe("flattenVisible", () => {
  it("inclui filhos apenas de pastas expandidas", () => {
    const tree = buildTree([folder("a", "A"), folder("b", "B", "a")], [note("n", "N", "b")]);
    expect(flattenVisible(tree, new Set()).map((n) => n.id)).toEqual(["a"]);
    expect(flattenVisible(tree, new Set(["a", "b"])).map((n) => n.id)).toEqual(["a", "b", "n"]);
  });
});

describe("hierarquia", () => {
  const folders = [
    folder("a", "A"),
    folder("b", "B", "a"),
    folder("c", "C", "b"),
    folder("d", "D"),
  ];

  it("calcula caminho", () => {
    expect(folderPath("c", new Map(folders.map((f) => [f.id, f])))).toBe("A/B/C");
    expect(folderPath(null, new Map())).toBe("");
  });

  it("lista descendentes", () => {
    expect([...descendantFolderIds("a", folders)].sort()).toEqual(["a", "b", "c"]);
  });

  it("impede mover pasta para dentro de si", () => {
    expect(canMoveFolder("a", "c", folders)).toBe(false);
    expect(canMoveFolder("a", "a", folders)).toBe(false);
    expect(canMoveFolder("c", "d", folders)).toBe(true);
    expect(canMoveFolder("c", null, folders)).toBe(true);
  });
});
