import {
  type Completion,
  type CompletionContext,
  type CompletionResult,
  autocompletion,
} from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import { EditorSelection, type Range, type StateCommand } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
} from "@codemirror/view";
import { editorHost } from "./context";

// ── Estilo por linha (ambos os modos) ──────────────────────────

function lineDecorations(view: EditorView): DecorationSet {
  const { state } = view;
  const ranges: Range<Decoration>[] = [];
  const addLines = (from: number, to: number, cls: string) => {
    const deco = Decoration.line({ class: cls });
    // `to` pode cair no início da linha seguinte (nó termina com a quebra de linha).
    const last = state.doc.lineAt(to > from && state.doc.lineAt(to).from === to ? to - 1 : to);
    let pos = from;
    while (pos <= last.to) {
      const line = state.doc.lineAt(pos);
      ranges.push(deco.range(line.from));
      pos = line.to + 1;
    }
  };
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter: (node) => {
        const heading = /^ATXHeading(\d)$/.exec(node.name) ?? /^SetextHeading(\d)$/.exec(node.name);
        if (heading) {
          addLines(node.from, node.to, `cm-md-h${heading[1]}`);
          return false;
        }
        if (node.name === "Blockquote") addLines(node.from, node.to, "cm-md-quote");
        if (node.name === "FencedCode" || node.name === "CodeBlock") {
          addLines(node.from, node.to, "cm-md-codeblock");
          return false;
        }
        if (node.name === "Frontmatter") {
          addLines(node.from, node.to, "cm-md-frontmatter");
          return false;
        }
        return undefined;
      },
    });
  }
  return Decoration.set(ranges, true);
}

export const markdownLines = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = lineDecorations(view);
    }
    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.viewportChanged ||
        syntaxTree(update.startState) !== syntaxTree(update.state)
      ) {
        this.decorations = lineDecorations(update.view);
      }
    }
  },
  { decorations: (v) => v.decorations },
);

// ── Cliques em links e tags ─────────────────────────────────────

/**
 * Live Preview: clique simples abre o link. Source Mode (ou link em edição): Ctrl/Cmd + clique.
 * Links externos abrem em nova aba com noopener.
 */
export function linkClickHandler(livePreview: boolean) {
  return EditorView.domEventHandlers({
    mousedown(event, view) {
      if (event.button !== 0) return false;
      const target = event.target as HTMLElement | null;
      const el = target?.closest<HTMLElement>("[data-target], [data-tag], [data-href]");
      if (!el) return false;
      const isRendered =
        el.classList.contains("cm-lp-wikilink") ||
        el.classList.contains("cm-lp-link") ||
        el.classList.contains("cm-lp-tag");
      const mod = event.ctrlKey || event.metaKey;
      if (!(mod || (livePreview && isRendered))) return false;

      const host = view.state.facet(editorHost);
      event.preventDefault();
      if (el.dataset.target) {
        host.openLink(el.dataset.target, { heading: el.dataset.heading ?? null, newTab: mod });
      } else if (el.dataset.tag) {
        host.openTag(el.dataset.tag);
      } else if (el.dataset.href && /^(https?:|mailto:)/i.test(el.dataset.href)) {
        window.open(el.dataset.href, "_blank", "noopener,noreferrer");
      }
      return true;
    },
  });
}

// ── Autocompletar [[ ───────────────────────────────────────────

function wikilinkCompletions(context: CompletionContext): CompletionResult | null {
  const before = context.matchBefore(/\[\[[^[\]\n|#]*$/);
  if (!before) return null;
  const host = context.state.facet(editorHost);
  const query = before.text.slice(2);
  const after = context.state.sliceDoc(context.pos, context.pos + 2);
  const options: Completion[] = host.noteTitles().map((title) => ({
    label: title,
    apply: after === "]]" ? title : `${title}]]`,
    type: "text",
  }));
  if (query.trim() && !options.some((o) => o.label.toLowerCase() === query.trim().toLowerCase())) {
    options.push({
      label: query.trim(),
      detail: "nova nota",
      apply: after === "]]" ? query.trim() : `${query.trim()}]]`,
      boost: -99,
    });
  }
  return { from: before.from + 2, options, validFor: /^[^[\]\n|#]*$/ };
}

export const nimboAutocomplete = autocompletion({
  override: [wikilinkCompletions],
  icons: false,
  defaultKeymap: true,
  activateOnTyping: true,
});

// ── Comandos de formatação ─────────────────────────────────────

/** Alterna um marcador simétrico (`**`, `*`, `~~`, `` ` ``, `==`) em volta da seleção. */
export function toggleWrap(marker: string): StateCommand {
  return ({ state, dispatch }) => {
    const len = marker.length;
    const changes = state.changeByRange((range) => {
      const before = state.sliceDoc(range.from - len, range.from);
      const after = state.sliceDoc(range.to, range.to + len);
      if (before === marker && after === marker) {
        return {
          changes: [
            { from: range.from - len, to: range.from, insert: "" },
            { from: range.to, to: range.to + len, insert: "" },
          ],
          range: EditorSelection.range(range.from - len, range.to - len),
        };
      }
      const text = state.sliceDoc(range.from, range.to);
      if (text.startsWith(marker) && text.endsWith(marker) && text.length >= len * 2) {
        return {
          changes: { from: range.from, to: range.to, insert: text.slice(len, text.length - len) },
          range: EditorSelection.range(range.from, range.to - len * 2),
        };
      }
      return {
        changes: [
          { from: range.from, insert: marker },
          { from: range.to, insert: marker },
        ],
        range: EditorSelection.range(range.from + len, range.to + len),
      };
    });
    dispatch(state.update(changes, { scrollIntoView: true, userEvent: "input" }));
    return true;
  };
}

/** Mod-K: transforma a seleção em `[texto](url)` com o cursor no URL. */
export const insertLink: StateCommand = ({ state, dispatch }) => {
  const changes = state.changeByRange((range) => {
    const text = state.sliceDoc(range.from, range.to);
    const insert = `[${text}]()`;
    const cursor = range.from + text.length + 3;
    return {
      changes: { from: range.from, to: range.to, insert },
      range: text ? EditorSelection.cursor(cursor) : EditorSelection.cursor(range.from + 1),
    };
  });
  dispatch(state.update(changes, { scrollIntoView: true, userEvent: "input" }));
  return true;
};

/** Alterna `- [ ]` / `- [x]` na linha do cursor (ou cria a tarefa). */
export const toggleTask: StateCommand = ({ state, dispatch }) => {
  const changes = state.changeByRange((range) => {
    const line = state.doc.lineAt(range.head);
    const task = /^(\s*[-*+] )\[([ xX])\] /.exec(line.text);
    if (task) {
      const pos = line.from + (task[1]?.length ?? 0) + 1;
      return {
        changes: { from: pos, to: pos + 1, insert: task[2] === " " ? "x" : " " },
        range,
      };
    }
    const bullet = /^(\s*)([-*+] )?/.exec(line.text);
    const indent = bullet?.[1]?.length ?? 0;
    const existing = bullet?.[2]?.length ?? 0;
    const insert = "- [ ] ";
    return {
      changes: { from: line.from + indent, to: line.from + indent + existing, insert },
      range: EditorSelection.cursor(range.head + insert.length - existing),
    };
  });
  dispatch(state.update(changes, { userEvent: "input" }));
  return true;
};
