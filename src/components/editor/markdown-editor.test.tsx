import { act, render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { editorPrefsSchema } from "@/features/settings/hooks";
import type { EditorHost } from "./codemirror/context";
import { toggleWrap } from "./codemirror/extensions";
import { MarkdownEditor, type MarkdownEditorHandle } from "./markdown-editor";

vi.mock("@/lib/supabase/client", () => ({ getSupabaseBrowserClient: () => ({}) }));

const host: EditorHost = {
  noteTitles: () => ["Alfa", "Beta"],
  noteExists: () => true,
  resolveImage: async () => null,
  openLink: vi.fn(),
  openTag: vi.fn(),
};

function setup(content = "# Olá\n\ntexto") {
  const onChange = vi.fn();
  const onSave = vi.fn();
  const ref = createRef<MarkdownEditorHandle>();
  render(
    <MarkdownEditor
      ref={ref}
      initialContent={content}
      mode="source"
      prefs={editorPrefsSchema.parse({})}
      host={host}
      onChange={onChange}
      onSaveShortcut={onSave}
    />,
  );
  return { onChange, onSave, ref };
}

describe("MarkdownEditor", () => {
  it("monta o CodeMirror com o conteúdo inicial", () => {
    setup();
    expect(screen.getByTestId("markdown-editor")).toHaveTextContent("# Olá");
    expect(screen.getByRole("textbox", { name: "Editor da nota" })).toBeInTheDocument();
  });

  it("emite onChange com o documento completo", () => {
    const { onChange, ref } = setup("abc");
    act(() => ref.current?.insertText("!"));
    expect(onChange).toHaveBeenLastCalledWith("!abc");
  });

  it("alterna negrito (comando do atalho Mod-b)", () => {
    const { onChange, ref } = setup("palavra");
    const view = ref.current!.getView()!;
    act(() => {
      view.dispatch({ selection: { anchor: 0, head: 7 } });
      toggleWrap("**")(view);
    });
    expect(onChange).toHaveBeenLastCalledWith("**palavra**");
  });
});
