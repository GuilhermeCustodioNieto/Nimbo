import type { Root as HastRoot } from "hast";
import rehypeHighlight from "rehype-highlight";
import rehypeKatex from "rehype-katex";
import rehypeRaw from "rehype-raw";
import rehypeSanitize, { defaultSchema, type Options as SanitizeSchema } from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";
import { splitFrontmatter } from "./parse";
import { remarkCallouts, remarkHighlight, remarkTags, remarkWikilinks } from "./remark-nimbo";

type AttributeDef = NonNullable<NonNullable<SanitizeSchema["attributes"]>[string]>[number];

/** Junta as classes permitidas pelo schema padrão com as do Nimbo (a primeira regra de className vence). */
function withAttributes(
  tag: string,
  classNames: (string | RegExp)[],
  extra: string[] = [],
): AttributeDef[] {
  const base = defaultSchema.attributes?.[tag] ?? [];
  const baseClasses: (string | RegExp)[] = [];
  const others: AttributeDef[] = [];
  for (const def of base) {
    if (Array.isArray(def) && def[0] === "className") {
      baseClasses.push(...(def.slice(1) as (string | RegExp)[]));
    } else if (def !== "className") {
      others.push(def);
    }
  }
  return [...others, ["className", ...baseClasses, ...classNames], ...extra];
}

/**
 * Schema de sanitização: parte do padrão do GitHub e libera apenas o que os plugins
 * do Nimbo geram. Roda ANTES do KaTeX e do highlight (que produzem HTML confiável).
 */
export const sanitizeSchema: SanitizeSchema = {
  ...defaultSchema,
  tagNames: [...new Set([...(defaultSchema.tagNames ?? []), "mark", "u", "kbd", "abbr"])],
  protocols: {
    ...defaultSchema.protocols,
    href: ["http", "https", "mailto"],
    src: ["http", "https", "data"],
  },
  attributes: {
    ...defaultSchema.attributes,
    a: withAttributes(
      "a",
      ["internal-link", "is-embed", "tag"],
      ["dataNoteTarget", "dataHeading", "dataTag"],
    ),
    img: [...(defaultSchema.attributes?.img ?? []), "dataAttachment"],
    div: withAttributes("div", ["callout", "callout-title", "callout-content"], ["dataCallout"]),
    code: withAttributes("code", [/^language-./, "math-inline", "math-display"]),
  },
};

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath)
  .use(remarkCallouts)
  .use(remarkWikilinks)
  .use(remarkTags)
  .use(remarkHighlight)
  // HTML embutido é interpretado (rehype-raw) e em seguida filtrado pela allowlist do sanitize:
  // scripts, handlers on*, style e protocolos perigosos são removidos.
  .use(remarkRehype, { allowDangerousHtml: true })
  .use(rehypeRaw)
  .use(rehypeSanitize, sanitizeSchema)
  .use(rehypeKatex, { strict: "ignore", trust: false })
  .use(rehypeHighlight, {
    detect: false,
    ignoreMissing: true,
    plainText: ["mermaid", "txt", "text"],
  });

/** Converte Markdown (com frontmatter) em HAST seguro. */
export function markdownToHast(content: string): HastRoot {
  const { body } = splitFrontmatter(content);
  const mdast = processor.parse(body);
  return processor.runSync(mdast) as HastRoot;
}
