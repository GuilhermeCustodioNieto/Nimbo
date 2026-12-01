import type { Blockquote, Image, Link, Paragraph, PhrasingContent, Root, Text } from "mdast";
import type { Plugin } from "unified";
import { SKIP, visit } from "unist-util-visit";
import { parseWikilinkInner } from "./parse";

const WIKILINK_RE = /(!?)\[\[([^[\]\n]+?)\]\]/g;
const TAG_RE = /(^|[\s(])#([\p{L}\p{N}_\-/]*[\p{L}_\-/][\p{L}\p{N}_\-/]*)/gu;
const CALLOUT_RE = /^\[!([A-Za-z][\w-]*)\]([+-]?)[ \t]*(.*)$/;
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|avif|svg|bmp)$/i;

function splitText(
  node: Text,
  re: RegExp,
  build: (match: RegExpMatchArray) => PhrasingContent[] | null,
): PhrasingContent[] | null {
  const out: PhrasingContent[] = [];
  let last = 0;
  let changed = false;
  for (const match of node.value.matchAll(re)) {
    const replacement = build(match);
    if (!replacement) continue;
    const start = match.index ?? 0;
    if (start > last) out.push({ type: "text", value: node.value.slice(last, start) });
    out.push(...replacement);
    last = start + match[0].length;
    changed = true;
  }
  if (!changed) return null;
  if (last < node.value.length) out.push({ type: "text", value: node.value.slice(last) });
  return out;
}

/** `[[Nota]]`, `[[Nota|alias]]`, `[[Nota#Seção]]` → link interno; `![[img.png]]` → imagem. */
export const remarkWikilinks: Plugin<[], Root> = () => (tree) => {
  visit(tree, "text", (node, index, parent) => {
    if (!parent || index === undefined || parent.type === "link") return;
    const parts = splitText(node, WIKILINK_RE, (m) => {
      const parsed = parseWikilinkInner(m[2] ?? "");
      if (!parsed) return null;
      const isEmbed = m[1] === "!";
      if (isEmbed && IMAGE_EXT.test(parsed.target)) {
        const image: Image = {
          type: "image",
          url: parsed.target,
          alt: parsed.alias ?? parsed.target,
          data: { hProperties: { dataAttachment: parsed.target } },
        };
        return [image];
      }
      const label =
        parsed.alias ?? (parsed.heading ? `${parsed.target} › ${parsed.heading}` : parsed.target);
      const link: Link = {
        type: "link",
        url: "#",
        children: [{ type: "text", value: label }],
        data: {
          hProperties: {
            className: isEmbed ? ["internal-link", "is-embed"] : ["internal-link"],
            dataNoteTarget: parsed.target,
            ...(parsed.heading ? { dataHeading: parsed.heading } : {}),
          },
        },
      };
      return [link];
    });
    if (!parts) return;
    parent.children.splice(index, 1, ...parts);
    return [SKIP, index + parts.length];
  });
};

/** `#tag` → link de tag (navegação por tag). Ignora texto dentro de links. */
export const remarkTags: Plugin<[], Root> = () => (tree) => {
  visit(tree, "text", (node, index, parent) => {
    if (!parent || index === undefined || parent.type === "link") return;
    const parts = splitText(node, TAG_RE, (m) => {
      const tag = (m[2] ?? "").replace(/\/+$/, "");
      if (!tag) return null;
      const out: PhrasingContent[] = [];
      if (m[1]) out.push({ type: "text", value: m[1] });
      out.push({
        type: "link",
        url: "#",
        children: [{ type: "text", value: `#${tag}` }],
        data: { hProperties: { className: ["tag"], dataTag: tag } },
      });
      return out;
    });
    if (!parts) return;
    parent.children.splice(index, 1, ...parts);
    return [SKIP, index + parts.length];
  });
};

const HIGHLIGHT_RE = /==([^=\n]+)==/g;

/** `==texto==` → <mark> (sintaxe do Obsidian). */
export const remarkHighlight: Plugin<[], Root> = () => (tree) => {
  visit(tree, "text", (node, index, parent) => {
    if (!parent || index === undefined) return;
    const parts = splitText(node, HIGHLIGHT_RE, (m) => [
      {
        type: "emphasis",
        children: [{ type: "text", value: m[1] ?? "" }],
        data: { hName: "mark" },
      },
    ]);
    if (!parts) return;
    parent.children.splice(index, 1, ...parts);
    return [SKIP, index + parts.length];
  });
};

export const CALLOUT_LABELS: Record<string, string> = {
  note: "Nota",
  info: "Info",
  tip: "Dica",
  hint: "Dica",
  important: "Importante",
  success: "Sucesso",
  check: "Sucesso",
  done: "Concluído",
  question: "Pergunta",
  help: "Ajuda",
  faq: "FAQ",
  warning: "Atenção",
  caution: "Cuidado",
  attention: "Atenção",
  failure: "Falha",
  fail: "Falha",
  danger: "Perigo",
  error: "Erro",
  bug: "Bug",
  example: "Exemplo",
  quote: "Citação",
  cite: "Citação",
  abstract: "Resumo",
  summary: "Resumo",
  tldr: "TL;DR",
  todo: "A fazer",
};

/** Callouts estilo Obsidian: `> [!warning] Título` → div.callout. */
export const remarkCallouts: Plugin<[], Root> = () => (tree) => {
  visit(tree, "blockquote", (node: Blockquote) => {
    const first = node.children[0];
    if (first?.type !== "paragraph") return;
    const head = first.children[0];
    if (head?.type !== "text") return;
    const newline = head.value.indexOf("\n");
    const firstLine = newline >= 0 ? head.value.slice(0, newline) : head.value;
    const match = CALLOUT_RE.exec(firstLine);
    if (!match) return;

    const type = (match[1] ?? "note").toLowerCase();
    const customTitle = match[3]?.trim();
    const rest = newline >= 0 ? head.value.slice(newline + 1) : "";

    // Conteúdo restante do primeiro parágrafo (após a linha do título).
    const remainder: PhrasingContent[] = [
      ...(rest ? [{ type: "text", value: rest } as Text] : []),
      ...first.children.slice(1),
    ];
    // Se o título personalizado continua em nós inline (ex.: **negrito**), mantemos simples.
    const titleNode: Paragraph = {
      type: "paragraph",
      children: [{ type: "text", value: customTitle || CALLOUT_LABELS[type] || type }],
      data: { hName: "div", hProperties: { className: ["callout-title"] } },
    };
    const contentChildren = [
      ...(remainder.length ? [{ type: "paragraph", children: remainder } as Paragraph] : []),
      ...node.children.slice(1),
    ];

    node.data = {
      hName: "div",
      hProperties: { className: ["callout"], dataCallout: type },
    };
    node.children = [
      titleNode,
      {
        type: "blockquote",
        children: contentChildren,
        data: { hName: "div", hProperties: { className: ["callout-content"] } },
      },
    ];
  });
};
