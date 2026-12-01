import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MarkdownView, type MarkdownViewHost } from "./markdown-view";

function host(overrides: Partial<MarkdownViewHost> = {}): MarkdownViewHost {
  return {
    openLink: vi.fn(),
    openTag: vi.fn(),
    noteExists: (t) => t === "Existe",
    resolveImage: async (src) => (src.startsWith("http") ? src : null),
    ...overrides,
  };
}

describe("MarkdownView", () => {
  it("renderiza Markdown e abre wikilinks ao clicar", async () => {
    const h = host();
    render(<MarkdownView content={"# Título\n\nVeja [[Existe]] e [[Nova|apelido]]"} host={h} />);
    expect(screen.getByRole("heading", { level: 1, name: "Título" })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("link", { name: "Existe" }));
    expect(h.openLink).toHaveBeenCalledWith("Existe", { heading: null, newTab: false });

    const unresolved = screen.getByRole("link", { name: "apelido" });
    expect(unresolved).toHaveClass("is-unresolved");
  });

  it("abre a busca por tag", async () => {
    const h = host();
    render(<MarkdownView content="texto #estudo" host={h} />);
    await userEvent.click(screen.getByRole("link", { name: "#estudo" }));
    expect(h.openTag).toHaveBeenCalledWith("estudo");
  });

  it("links externos abrem em nova aba com noopener", () => {
    render(<MarkdownView content="[site](https://exemplo.com)" host={host()} />);
    const link = screen.getByRole("link", { name: "site" });
    expect(link).toHaveAttribute("target", "_blank");
    expect(link.getAttribute("rel")).toContain("noopener");
  });

  it("não executa HTML perigoso", () => {
    const { container } = render(
      <MarkdownView
        content={'<img src=x onerror="window.__xss=1"><script>window.__xss=1</script>'}
        host={host()}
      />,
    );
    expect(container.querySelector("script")).toBeNull();
    expect(container.innerHTML).not.toContain("onerror");
  });

  it("mostra aviso para imagem de anexo inexistente", async () => {
    render(<MarkdownView content="![[faltando.png]]" host={host()} />);
    expect(await screen.findByText(/Imagem não encontrada: faltando.png/)).toBeInTheDocument();
  });

  it("checkboxes de tarefas são somente leitura", () => {
    render(<MarkdownView content={"- [x] feito\n- [ ] pendente"} host={host()} />);
    const boxes = screen.getAllByRole("checkbox");
    expect(boxes).toHaveLength(2);
    expect(boxes[0]).toBeChecked();
    expect(boxes[0]).toBeDisabled();
  });
});
