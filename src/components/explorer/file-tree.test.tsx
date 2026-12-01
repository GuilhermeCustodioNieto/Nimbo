import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useWorkspace } from "@/features/workspace/store";

const t = "2026-11-30T00:00:00Z";
const tree = {
  folders: [
    { id: "f1", parent_id: null, name: "Estudos", created_at: t, updated_at: t },
    { id: "f2", parent_id: "f1", name: "UFABC", created_at: t, updated_at: t },
  ],
  notes: [
    { id: "n1", folder_id: null, title: "Raiz", created_at: t, updated_at: t },
    { id: "n2", folder_id: "f2", title: "Bases", created_at: t, updated_at: t },
  ],
};

const rename = vi.fn();
const removeNote = vi.fn();

vi.mock("@/features/vault/hooks", () => ({
  useTree: () => ({ data: tree, isLoading: false, isError: false, refetch: vi.fn() }),
  useMoveItem: () => ({ mutate: vi.fn() }),
  useRenameItem: () => ({ mutate: rename }),
}));
vi.mock("@/features/vault/use-vault-actions", () => ({
  useVaultActions: () => ({
    newNote: vi.fn(),
    newFolder: vi.fn(() => ({ id: "new" })),
    removeNote,
    removeFolder: vi.fn(),
    duplicateNote: vi.fn(),
  }),
}));

const { FileTree } = await import("./file-tree");

describe("FileTree", () => {
  beforeEach(() => {
    useWorkspace.getState().reset();
    rename.mockClear();
    removeNote.mockClear();
  });

  it("lista pastas antes de notas e expande ao clicar", async () => {
    render(<FileTree />);
    const items = screen.getAllByRole("treeitem");
    expect(items.map((i) => i.textContent)).toEqual(["Estudos", "Raiz"]);

    await userEvent.click(screen.getByRole("treeitem", { name: "Estudos" }));
    expect(screen.getByRole("treeitem", { name: "Estudos" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await userEvent.click(screen.getByRole("treeitem", { name: "UFABC" }));
    expect(screen.getByRole("treeitem", { name: "Bases" })).toHaveAttribute("aria-level", "3");
  });

  it("abre a nota ao clicar e marca como selecionada", async () => {
    render(<FileTree />);
    await userEvent.click(screen.getByRole("treeitem", { name: "Raiz" }));
    expect(useWorkspace.getState().activeId).toBe("n1");
    expect(screen.getByRole("treeitem", { name: "Raiz" })).toHaveAttribute("aria-selected", "true");
  });

  it("navega por teclado e renomeia com F2", async () => {
    render(<FileTree />);
    screen.getByRole("treeitem", { name: "Estudos" }).focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(screen.getByRole("treeitem", { name: "Raiz" })).toHaveFocus();
    await userEvent.keyboard("{F2}");
    const input = screen.getByLabelText("Novo nome");
    await userEvent.clear(input);
    await userEvent.type(input, "Renomeada{Enter}");
    expect(rename).toHaveBeenCalledWith({ kind: "note", id: "n1", name: "Renomeada" });
  });

  it("não aceita nome inválido ao renomear", async () => {
    render(<FileTree />);
    useWorkspace.getState().setRenaming("n1");
    const input = await screen.findByLabelText("Novo nome");
    await userEvent.clear(input);
    await userEvent.type(input, "a/b{Enter}");
    expect(rename).not.toHaveBeenCalled();
  });

  it("Delete pede exclusão da nota focada", async () => {
    render(<FileTree />);
    screen.getByRole("treeitem", { name: "Raiz" }).focus();
    await userEvent.keyboard("{Delete}");
    expect(removeNote).toHaveBeenCalledWith({ id: "n1", title: "Raiz" });
  });
});
