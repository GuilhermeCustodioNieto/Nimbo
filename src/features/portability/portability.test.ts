import { strFromU8, strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import type { FolderMeta } from "@/features/vault/domain";
import { buildVaultEntries } from "./export";
import { planImport } from "./import";

const f = (id: string, name: string, parent: string | null = null): FolderMeta => ({
  id,
  name,
  parent_id: parent,
  created_at: "",
  updated_at: "",
});

describe("exportação", () => {
  const folders = [f("a", "Estudos"), f("b", "UFABC", "a"), f("c", "Vazia")];
  const notes = [
    { title: "Raiz", folder_id: null, content: "---\ntags: [x]\n---\n[[Bases]] #t" },
    { title: "Bases", folder_id: "b", content: "conteúdo" },
  ];

  it("gera caminhos no layout do Obsidian e preserva o conteúdo", () => {
    const entries = buildVaultEntries({ folders, notes });
    const paths = entries.map((e) => e.path).sort();
    expect(paths).toEqual(["Estudos/UFABC/Bases.md", "Raiz.md", "Vazia/"]);
    expect(strFromU8(entries.find((e) => e.path === "Raiz.md")!.data)).toBe(notes[0]!.content);
  });

  it("exporta apenas uma pasta", () => {
    const entries = buildVaultEntries({ folders, notes, rootFolderId: "a" });
    expect(entries.map((e) => e.path)).toEqual(["Estudos/UFABC/Bases.md"]);
  });

  it("evita colisão de nomes que diferem só na caixa", () => {
    const entries = buildVaultEntries({
      folders: [],
      notes: [
        { title: "Nota", folder_id: null, content: "" },
        { title: "nota", folder_id: null, content: "" },
      ],
    });
    expect(entries.map((e) => e.path)).toEqual(["Nota.md", "nota 1.md"]);
  });
});

describe("importação", () => {
  it("cria pastas, notas e anexos a partir de um vault do Obsidian", () => {
    const plan = planImport([
      { path: "Vault/Estudos/Aula 1.md", data: strToU8("﻿# Aula\r\n[[Outra]]") },
      { path: "Vault/Raiz.md", data: strToU8("x") },
      { path: "Vault/attachments/foto.png", data: new Uint8Array([1, 2]) },
      { path: "Vault/.obsidian/app.json", data: strToU8("{}") },
      { path: "Vault/script.exe", data: new Uint8Array([1]) },
      { path: "Vault/Estudos/", data: new Uint8Array() },
    ]);
    expect(plan.folders).toEqual([["Vault"], ["Vault", "Estudos"]]);
    expect(plan.notes).toEqual([
      { folder: ["Vault", "Estudos"], title: "Aula 1", content: "# Aula\n[[Outra]]" },
      { folder: ["Vault"], title: "Raiz", content: "x" },
    ]);
    expect(plan.attachments.map((a) => a.name)).toEqual(["foto.png"]);
    expect(plan.skipped).toEqual(["Vault/script.exe"]);
  });

  it("sanitiza nomes inválidos", () => {
    const plan = planImport([{ path: "a#b/c:d.md", data: strToU8("") }]);
    expect(plan.folders).toEqual([["a-b"]]);
    expect(plan.notes[0]?.title).toBe("c-d");
  });

  it("ida e volta: exportar e importar preserva estrutura e conteúdo", () => {
    const folders = [f("a", "Projetos"), f("b", "Nimbo", "a")];
    const notes = [
      { title: "Plano", folder_id: "b", content: "---\nstatus: ok\n---\n# Plano #ideia [[Outra]]" },
    ];
    const plan = planImport(buildVaultEntries({ folders, notes }));
    expect(plan.notes).toEqual([
      { folder: ["Projetos", "Nimbo"], title: "Plano", content: notes[0]!.content },
    ]);
  });
});
