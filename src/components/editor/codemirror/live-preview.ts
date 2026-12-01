import { syntaxTree } from "@codemirror/language";
import type { EditorState, Range } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  type EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from "@codemirror/view";
import type { SyntaxNodeRef } from "@lezer/common";
import { parseWikilinkInner } from "@/lib/markdown/parse";
import { CALLOUT_LABELS } from "@/lib/markdown/remark-nimbo";
import { editorHost } from "./context";

const WIKILINK_RE = /(!?)\[\[([^[\]\n]+?)\]\]/g;
const TAG_RE = /(^|[\s(])#([\p{L}\p{N}_\-/]*[\p{L}_\-/][\p{L}\p{N}_\-/]*)/gu;
const HIGHLIGHT_RE = /==([^=\n]+)==/g;
// Linha de título de callout: prefixo "> " (1), marcador "[!tipo]" (2), tipo (3), título (4).
const CALLOUT_RE = /^(\s*>\s*)(\[!([A-Za-z][\w-]*)\][+-]?)([^\n]*)$/gm;
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i;
const CODE_NODES = new Set([
  "InlineCode",
  "FencedCode",
  "CodeBlock",
  "CodeText",
  "Frontmatter",
  "FrontmatterContent",
  "URL",
  "Autolink",
  "HTMLTag",
  "HTMLBlock",
  "Comment",
]);

const hidden = Decoration.replace({});

// ── Widgets ─────────────────────────────────────────────────────

class CheckboxWidget extends WidgetType {
  constructor(
    readonly checked: boolean,
    readonly pos: number,
  ) {
    super();
  }
  override eq(other: CheckboxWidget) {
    return other.checked === this.checked && other.pos === this.pos;
  }
  toDOM(view: EditorView) {
    const input = document.createElement("input");
    input.type = "checkbox";
    input.className = "cm-lp-checkbox";
    input.checked = this.checked;
    input.setAttribute("aria-label", this.checked ? "Tarefa concluída" : "Tarefa pendente");
    input.addEventListener("mousedown", (e) => e.preventDefault());
    input.addEventListener("click", (e) => {
      e.preventDefault();
      // TaskMarker = "[ ]" / "[x]": o caractere do meio fica em pos + 1.
      view.dispatch({
        changes: { from: this.pos + 1, to: this.pos + 2, insert: this.checked ? " " : "x" },
      });
    });
    return input;
  }
  override ignoreEvent() {
    return false;
  }
}

class BulletWidget extends WidgetType {
  override eq() {
    return true;
  }
  toDOM() {
    const span = document.createElement("span");
    span.className = "cm-lp-bullet";
    span.textContent = "•";
    return span;
  }
}

class CalloutTitleWidget extends WidgetType {
  constructor(
    readonly label: string,
    readonly cls: string,
  ) {
    super();
  }
  override eq(other: CalloutTitleWidget) {
    return other.label === this.label && other.cls === this.cls;
  }
  toDOM() {
    const span = document.createElement("span");
    span.className = this.cls;
    span.textContent = this.label;
    return span;
  }
}

class HrWidget extends WidgetType {
  override eq() {
    return true;
  }
  toDOM() {
    const span = document.createElement("span");
    span.className = "cm-lp-hr";
    span.setAttribute("role", "separator");
    return span;
  }
}

class ImageWidget extends WidgetType {
  constructor(
    readonly src: string,
    readonly alt: string,
    readonly resolve: (src: string) => Promise<string | null>,
  ) {
    super();
  }
  override eq(other: ImageWidget) {
    return other.src === this.src && other.alt === this.alt;
  }
  toDOM() {
    const wrapper = document.createElement("span");
    const img = document.createElement("img");
    img.className = "cm-lp-image";
    img.alt = this.alt;
    img.loading = "lazy";
    img.referrerPolicy = "no-referrer";
    void this.resolve(this.src).then((url) => {
      if (url) {
        img.src = url;
        wrapper.append(img);
      } else {
        const missing = document.createElement("span");
        missing.className = "cm-lp-image-missing";
        missing.textContent = `Imagem não encontrada: ${this.src}`;
        wrapper.append(missing);
      }
    });
    return wrapper;
  }
  override get estimatedHeight() {
    return 200;
  }
}

// ── Construção das decorações ──────────────────────────────────

/**
 * A marcação só reaparece onde está o cursor — e apenas com o editor focado
 * (sem foco, a nota inteira aparece renderizada).
 */
let editorFocused = false;

function selectionTouches(state: EditorState, from: number, to: number): boolean {
  if (!editorFocused) return false;
  return state.selection.ranges.some((r) => r.from <= to && r.to >= from);
}

function lineTouched(state: EditorState, pos: number): boolean {
  const line = state.doc.lineAt(pos);
  return selectionTouches(state, line.from, line.to);
}

function isInsideCode(state: EditorState, pos: number): boolean {
  let node: { name: string; parent: unknown } | null = syntaxTree(state).resolveInner(pos, 1);
  while (node) {
    if (CODE_NODES.has(node.name)) return true;
    node = node.parent as typeof node;
  }
  return false;
}

function buildDecorations(view: EditorView): DecorationSet {
  const { state } = view;
  editorFocused = view.hasFocus;
  const host = state.facet(editorHost);
  const ranges: Range<Decoration>[] = [];

  for (const { from, to } of view.visibleRanges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter: (node: SyntaxNodeRef) => {
        const parent = node.node.parent;
        switch (node.name) {
          case "HeaderMark": {
            if (parent?.name.startsWith("ATXHeading") && !lineTouched(state, node.from)) {
              const next = state.doc.sliceString(node.to, node.to + 1);
              ranges.push(hidden.range(node.from, next === " " ? node.to + 1 : node.to));
            }
            break;
          }
          case "EmphasisMark":
          case "StrikethroughMark": {
            if (parent && !selectionTouches(state, parent.from, parent.to)) {
              ranges.push(hidden.range(node.from, node.to));
            }
            break;
          }
          case "InlineCode": {
            const touched = selectionTouches(state, node.from, node.to);
            const marks = node.node.getChildren("CodeMark");
            const open = marks[0];
            const close = marks[marks.length - 1];
            if (!touched && open && close && open !== close) {
              ranges.push(hidden.range(open.from, open.to));
              ranges.push(hidden.range(close.from, close.to));
              if (open.to < close.from) {
                ranges.push(
                  Decoration.mark({ class: "cm-lp-inline-code" }).range(open.to, close.from),
                );
              }
            }
            return false;
          }
          case "Link": {
            if (selectionTouches(state, node.from, node.to)) return false;
            const marks = node.node.getChildren("LinkMark");
            const url = node.node.getChild("URL");
            const openBracket = marks[0];
            const closeBracket = marks[1];
            if (!openBracket || !closeBracket || !url) return false;
            ranges.push(hidden.range(openBracket.from, openBracket.to));
            if (openBracket.to < closeBracket.from) {
              ranges.push(
                Decoration.mark({
                  class: "cm-lp-link",
                  attributes: { "data-href": state.doc.sliceString(url.from, url.to) },
                }).range(openBracket.to, closeBracket.from),
              );
            }
            ranges.push(hidden.range(closeBracket.from, node.to));
            return false;
          }
          case "Image": {
            if (selectionTouches(state, node.from, node.to)) return false;
            const url = node.node.getChild("URL");
            if (!url) return false;
            const marks = node.node.getChildren("LinkMark");
            const altFrom = marks[0]?.to ?? node.from;
            const altTo = marks[1]?.from ?? altFrom;
            ranges.push(
              Decoration.replace({
                widget: new ImageWidget(
                  state.doc.sliceString(url.from, url.to),
                  state.doc.sliceString(altFrom, altTo),
                  host.resolveImage,
                ),
              }).range(node.from, node.to),
            );
            return false;
          }
          case "ListMark": {
            if (lineTouched(state, node.from)) break;
            const listItem = parent;
            const task = listItem?.getChild("Task");
            const next = state.doc.sliceString(node.to, node.to + 1);
            const end = next === " " ? node.to + 1 : node.to;
            if (task) {
              ranges.push(hidden.range(node.from, end));
            } else if (listItem?.parent?.name === "BulletList") {
              ranges.push(Decoration.replace({ widget: new BulletWidget() }).range(node.from, end));
            }
            break;
          }
          case "TaskMarker": {
            const checked = /x/i.test(state.doc.sliceString(node.from, node.to));
            if (!lineTouched(state, node.from)) {
              const next = state.doc.sliceString(node.to, node.to + 1);
              ranges.push(
                Decoration.replace({ widget: new CheckboxWidget(checked, node.from) }).range(
                  node.from,
                  next === " " ? node.to + 1 : node.to,
                ),
              );
            }
            if (checked && parent && node.to + 1 < parent.to) {
              ranges.push(
                Decoration.mark({ class: "cm-lp-task-done" }).range(node.to + 1, parent.to),
              );
            }
            break;
          }
          case "QuoteMark": {
            if (!lineTouched(state, node.from)) {
              const next = state.doc.sliceString(node.to, node.to + 1);
              ranges.push(hidden.range(node.from, next === " " ? node.to + 1 : node.to));
            }
            break;
          }
          case "HorizontalRule": {
            if (!lineTouched(state, node.from)) {
              ranges.push(Decoration.replace({ widget: new HrWidget() }).range(node.from, node.to));
            }
            break;
          }
          case "FencedCode":
          case "CodeBlock":
          case "Frontmatter":
            return false;
        }
        return undefined;
      },
    });

    // Wikilinks, tags e ==destaque== (não fazem parte da gramática Markdown).
    const text = state.doc.sliceString(from, to);
    for (const m of text.matchAll(WIKILINK_RE)) {
      const start = from + (m.index ?? 0);
      const end = start + m[0].length;
      if (isInsideCode(state, start)) continue;
      const parsed = parseWikilinkInner(m[2] ?? "");
      if (!parsed) continue;
      const isEmbed = m[1] === "!";
      const touched = selectionTouches(state, start, end);
      const attrs = {
        "data-target": parsed.target,
        ...(parsed.heading ? { "data-heading": parsed.heading } : {}),
      };
      if (touched) {
        ranges.push(
          Decoration.mark({ class: "cm-wikilink-src", attributes: attrs }).range(start, end),
        );
        continue;
      }
      if (isEmbed && IMAGE_EXT.test(parsed.target)) {
        ranges.push(
          Decoration.replace({
            widget: new ImageWidget(
              parsed.target,
              parsed.alias ?? parsed.target,
              host.resolveImage,
            ),
          }).range(start, end),
        );
        continue;
      }
      const innerStart = start + m[1]!.length + 2;
      const innerEnd = end - 2;
      const pipe = (m[2] ?? "").indexOf("|");
      const labelStart = pipe >= 0 ? innerStart + pipe + 1 : innerStart;
      ranges.push(hidden.range(start, labelStart));
      if (labelStart < innerEnd) {
        const resolved = host.noteExists(parsed.target);
        ranges.push(
          Decoration.mark({
            class: resolved ? "cm-lp-wikilink" : "cm-lp-wikilink is-unresolved",
            attributes: attrs,
          }).range(labelStart, innerEnd),
        );
      }
      ranges.push(hidden.range(innerEnd, end));
    }

    for (const m of text.matchAll(TAG_RE)) {
      const start = from + (m.index ?? 0) + (m[1]?.length ?? 0);
      const end = start + 1 + (m[2]?.length ?? 0);
      if (isInsideCode(state, start)) continue;
      ranges.push(
        Decoration.mark({ class: "cm-lp-tag", attributes: { "data-tag": m[2] ?? "" } }).range(
          start,
          end,
        ),
      );
    }

    // Callouts: `> [!tip] Título` → título destacado, marcador oculto fora do cursor.
    for (const m of text.matchAll(CALLOUT_RE)) {
      const lineStart = from + (m.index ?? 0);
      const markerStart = lineStart + (m[1]?.length ?? 0);
      const markerEnd = markerStart + (m[2]?.length ?? 0);
      const lineEnd = lineStart + m[0].length;
      const type = (m[3] ?? "note").toLowerCase();
      const title = (m[4] ?? "").trim();
      const cls = `cm-lp-callout-title cm-callout-${type}`;
      if (selectionTouches(state, lineStart, lineEnd)) {
        ranges.push(Decoration.mark({ class: cls }).range(markerStart, lineEnd));
        continue;
      }
      if (title) {
        ranges.push(
          hidden.range(
            markerStart,
            markerEnd + (state.doc.sliceString(markerEnd, markerEnd + 1) === " " ? 1 : 0),
          ),
        );
        const titleStart = lineEnd - (m[4] ?? "").trimStart().length;
        if (titleStart < lineEnd)
          ranges.push(Decoration.mark({ class: cls }).range(titleStart, lineEnd));
      } else {
        ranges.push(
          Decoration.replace({
            widget: new CalloutTitleWidget(CALLOUT_LABELS[type] ?? type, cls),
          }).range(markerStart, lineEnd),
        );
      }
    }

    for (const m of text.matchAll(HIGHLIGHT_RE)) {
      const start = from + (m.index ?? 0);
      const end = start + m[0].length;
      if (isInsideCode(state, start)) continue;
      if (selectionTouches(state, start, end)) {
        ranges.push(Decoration.mark({ class: "cm-lp-mark" }).range(start, end));
      } else {
        ranges.push(hidden.range(start, start + 2));
        ranges.push(Decoration.mark({ class: "cm-lp-mark" }).range(start + 2, end - 2));
        ranges.push(hidden.range(end - 2, end));
      }
    }
  }

  return Decoration.set(ranges, true);
}

/** Live Preview: oculta a marcação fora do cursor e troca elementos por widgets. */
export const livePreview = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = buildDecorations(view);
    }
    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.viewportChanged ||
        update.selectionSet ||
        update.focusChanged ||
        syntaxTree(update.startState) !== syntaxTree(update.state)
      ) {
        this.decorations = buildDecorations(update.view);
      }
    }
  },
  { decorations: (v) => v.decorations },
);
