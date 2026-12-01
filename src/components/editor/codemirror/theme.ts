import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { EditorView } from "@codemirror/view";
import { tags as t } from "@lezer/highlight";

/** Tema do editor 100% baseado em tokens CSS — troca de tema não recria o editor. */
export const nimboEditorTheme = EditorView.theme({
  "&": {
    color: "var(--foreground)",
    backgroundColor: "transparent",
    fontSize: "var(--editor-font-size, 16px)",
    height: "100%",
  },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": {
    fontFamily: "var(--font-sans)",
    lineHeight: "1.7",
    overflow: "auto",
  },
  ".cm-content": {
    padding: "28px 0 40vh",
    caretColor: "var(--accent)",
  },
  ".cm-line": { padding: "0 clamp(16px, 5vw, 48px)" },
  "&.nimbo-readable .cm-content": { maxWidth: "780px", margin: "0 auto" },
  ".cm-cursor, .cm-dropCursor": { borderLeftColor: "var(--accent)", borderLeftWidth: "2px" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection":
    { backgroundColor: "var(--selection) !important" },
  ".cm-activeLine": { backgroundColor: "transparent" },
  ".cm-gutters": {
    backgroundColor: "transparent",
    color: "var(--subtle)",
    border: "none",
    fontFamily: "var(--font-mono)",
    fontSize: "0.75em",
  },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--muted)" },
  ".cm-placeholder": { color: "var(--subtle)", fontStyle: "normal" },
  ".cm-panels": {
    backgroundColor: "var(--surface)",
    color: "var(--foreground)",
    borderColor: "var(--border)",
  },
  ".cm-panels.cm-panels-top": { borderBottom: "1px solid var(--border)" },
  ".cm-search": { fontFamily: "var(--font-sans)", fontSize: "13px", padding: "8px 12px" },
  ".cm-search input, .cm-search button": {
    borderRadius: "6px",
    border: "1px solid var(--border-strong)",
    backgroundColor: "var(--surface-2)",
    color: "var(--foreground)",
    padding: "3px 8px",
    backgroundImage: "none",
  },
  ".cm-search label": { color: "var(--muted)" },
  ".cm-searchMatch": {
    backgroundColor: "var(--md-mark-bg)",
    outline: "1px solid color-mix(in srgb, var(--warning) 40%, transparent)",
  },
  ".cm-searchMatch.cm-searchMatch-selected": { backgroundColor: "var(--active)" },
  ".cm-tooltip": {
    backgroundColor: "var(--elevated)",
    border: "1px solid var(--border-strong)",
    borderRadius: "8px",
    boxShadow: "var(--shadow-popover)",
    overflow: "hidden",
  },
  ".cm-tooltip-autocomplete > ul": {
    fontFamily: "var(--font-sans)",
    fontSize: "13px",
    maxHeight: "16em",
  },
  ".cm-tooltip-autocomplete > ul > li": { padding: "4px 10px !important" },
  ".cm-tooltip-autocomplete > ul > li[aria-selected]": {
    backgroundColor: "var(--active)",
    color: "var(--foreground)",
  },
  ".cm-completionIcon": { display: "none" },
  ".cm-completionDetail": { color: "var(--subtle)", fontStyle: "normal", marginLeft: "8px" },

  // Linhas especiais
  ".cm-md-h1": {
    fontSize: "1.85em",
    fontWeight: "700",
    lineHeight: "1.3",
    letterSpacing: "-0.02em",
  },
  ".cm-md-h2": {
    fontSize: "1.45em",
    fontWeight: "650",
    lineHeight: "1.35",
    letterSpacing: "-0.015em",
  },
  ".cm-md-h3": { fontSize: "1.2em", fontWeight: "650" },
  ".cm-md-h4": { fontSize: "1.05em", fontWeight: "650" },
  ".cm-md-h5, .cm-md-h6": { fontWeight: "650", color: "var(--muted)" },
  ".cm-md-h1, .cm-md-h2": { paddingTop: "0.6em !important" },
  ".cm-md-quote": {
    borderLeft: "3px solid var(--md-quote-border)",
    color: "var(--muted)",
    paddingLeft: "calc(clamp(16px, 5vw, 48px) + 12px) !important",
    backgroundClip: "content-box",
  },
  "&.nimbo-readable .cm-md-quote": {
    marginLeft: "clamp(16px, 5vw, 48px)",
    paddingLeft: "12px !important",
  },
  ".cm-md-codeblock": {
    fontFamily: "var(--font-mono)",
    fontSize: "0.86em",
    backgroundColor: "var(--md-code-bg)",
  },
  ".cm-md-frontmatter": {
    fontFamily: "var(--font-mono)",
    fontSize: "0.82em",
    color: "var(--muted)",
    backgroundColor: "var(--surface)",
  },

  // Live Preview
  ".cm-lp-inline-code": {
    fontFamily: "var(--font-mono)",
    fontSize: "0.88em",
    backgroundColor: "var(--md-code-bg)",
    color: "var(--md-code-fg)",
    borderRadius: "4px",
    padding: "0.1em 0.3em",
  },
  ".cm-lp-link, .cm-lp-wikilink": {
    color: "var(--md-link)",
    textDecoration: "underline",
    textDecorationColor: "color-mix(in srgb, var(--md-link) 40%, transparent)",
    textUnderlineOffset: "3px",
    cursor: "pointer",
  },
  ".cm-lp-wikilink.is-unresolved": { opacity: "0.65", textDecorationStyle: "dashed" },
  ".cm-wikilink-src": { color: "var(--md-link)" },
  ".cm-lp-tag": {
    backgroundColor: "var(--md-tag-bg)",
    color: "var(--md-tag-fg)",
    borderRadius: "999px",
    padding: "0 0.45em",
    fontSize: "0.9em",
    cursor: "pointer",
  },
  ".cm-lp-bullet": { color: "var(--subtle)", padding: "0 0.35em 0 0.1em", fontWeight: "700" },
  ".cm-lp-checkbox": {
    accentColor: "var(--primary)",
    width: "1em",
    height: "1em",
    margin: "0 0.45em 0 0",
    verticalAlign: "-0.12em",
    cursor: "pointer",
  },
  ".cm-lp-task-done": { color: "var(--muted)", textDecoration: "line-through" },
  ".cm-lp-hr": {
    display: "inline-block",
    width: "100%",
    height: "1px",
    backgroundColor: "var(--border-strong)",
    verticalAlign: "middle",
  },
  ".cm-lp-image": {
    display: "block",
    maxWidth: "100%",
    maxHeight: "480px",
    borderRadius: "10px",
    margin: "6px 0",
  },
  ".cm-lp-image-missing": {
    display: "inline-block",
    color: "var(--muted)",
    border: "1px dashed var(--border-strong)",
    borderRadius: "6px",
    padding: "2px 8px",
    fontSize: "0.9em",
  },
  ".cm-lp-mark": { backgroundColor: "var(--md-mark-bg)", borderRadius: "2px" },
  ".cm-lp-callout-title": { fontWeight: "600", color: "var(--accent)" },
  ".cm-callout-tip, .cm-callout-success, .cm-callout-check, .cm-callout-done": {
    color: "var(--success)",
  },
  ".cm-callout-warning, .cm-callout-caution, .cm-callout-attention, .cm-callout-question, .cm-callout-help, .cm-callout-faq":
    { color: "var(--warning)" },
  ".cm-callout-danger, .cm-callout-error, .cm-callout-bug, .cm-callout-failure, .cm-callout-fail": {
    color: "var(--danger)",
  },
  ".cm-callout-quote, .cm-callout-cite, .cm-callout-example": { color: "var(--muted)" },
});

export const nimboHighlightStyle = HighlightStyle.define([
  { tag: t.heading, color: "var(--md-heading)", fontWeight: "650" },
  { tag: t.strong, fontWeight: "700", color: "var(--md-heading)" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.strikethrough, textDecoration: "line-through", color: "var(--muted)" },
  { tag: t.link, color: "var(--md-link)" },
  { tag: t.url, color: "var(--subtle)" },
  {
    tag: t.monospace,
    fontFamily: "var(--font-mono)",
    color: "var(--md-code-fg)",
    fontSize: "0.9em",
  },
  { tag: t.quote, color: "var(--muted)" },
  { tag: [t.processingInstruction, t.meta, t.contentSeparator], color: "var(--md-syntax)" },
  // Código dentro de blocos e YAML do frontmatter
  { tag: [t.keyword, t.modifier, t.operatorKeyword], color: "var(--accent)" },
  { tag: [t.string, t.special(t.string), t.regexp], color: "var(--success)" },
  { tag: [t.number, t.bool, t.null, t.atom], color: "var(--warning)" },
  { tag: [t.comment, t.lineComment, t.blockComment], color: "var(--subtle)", fontStyle: "italic" },
  {
    tag: [t.function(t.variableName), t.function(t.propertyName), t.className, t.typeName],
    color: "var(--md-link)",
  },
  {
    tag: [t.propertyName, t.attributeName, t.definition(t.propertyName)],
    color: "var(--md-code-fg)",
  },
  { tag: t.invalid, color: "var(--danger)" },
]);

export const nimboHighlighting = syntaxHighlighting(nimboHighlightStyle);
