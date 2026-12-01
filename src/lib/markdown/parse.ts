import { parse as parseYaml } from "yaml";

export interface ParsedLink {
  /** Nome da nota alvo como escrito (sem `.md`, sem caminho). */
  target: string;
  heading: string | null;
  alias: string | null;
  embed: boolean;
}

export type NoteProperties = Record<string, unknown>;

export interface NoteRefs {
  properties: NoteProperties;
  links: ParsedLink[];
  tags: string[];
}

const FRONTMATTER_RE = /^---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;
const WIKILINK_RE = /(!?)\[\[([^[\]\n]+?)\]\]/g;
// Tag estilo Obsidian: precedida por início/espaço; precisa conter ao menos um caractere não numérico.
const TAG_RE = /(^|[\s(])#([\p{L}\p{N}_\-/]*[\p{L}_\-/][\p{L}\p{N}_\-/]*)/gu;

/** Separa o frontmatter YAML do corpo. `bodyStart` é o índice onde o corpo começa no texto original. */
export function splitFrontmatter(content: string): {
  frontmatter: string | null;
  body: string;
  bodyStart: number;
} {
  const match = FRONTMATTER_RE.exec(content);
  if (!match) return { frontmatter: null, body: content, bodyStart: 0 };
  const bodyStart = match[0].length;
  return { frontmatter: match[1] ?? "", body: content.slice(bodyStart), bodyStart };
}

/** Lê o frontmatter como objeto. YAML inválido ou não-objeto resulta em `{}` (nunca lança). */
export function parseProperties(content: string): NoteProperties {
  const { frontmatter } = splitFrontmatter(content);
  if (!frontmatter?.trim()) return {};
  try {
    const data: unknown = parseYaml(frontmatter, { schema: "core", maxAliasCount: 50 });
    if (!data || typeof data !== "object" || Array.isArray(data)) return {};
    // Garante um objeto JSON puro (sem Date, Map etc.) para gravar em jsonb.
    return JSON.parse(JSON.stringify(data)) as NoteProperties;
  } catch {
    return {};
  }
}

/**
 * Substitui blocos de código cercados e código inline por espaços, preservando o comprimento
 * e as quebras de linha, para que links/tags dentro de código sejam ignorados.
 */
export function maskCode(text: string): string {
  const lines = text.split("\n");
  let fence: string | null = null;
  const masked = lines.map((line) => {
    const fenceMatch = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (fence) {
      if (
        fenceMatch?.[1] &&
        fenceMatch[1][0] === fence[0] &&
        fenceMatch[1].length >= fence.length
      ) {
        fence = null;
      }
      return " ".repeat(line.length);
    }
    if (fenceMatch?.[1]) {
      fence = fenceMatch[1];
      return " ".repeat(line.length);
    }
    return line.replace(/(`+)(?!`)([\s\S]*?[^`])\1(?!`)/g, (m) => " ".repeat(m.length));
  });
  return masked.join("\n");
}

/** Normaliza o nome do alvo de um wikilink: remove caminho e extensão `.md`. */
export function normalizeLinkTarget(raw: string): string {
  const trimmed = raw.trim();
  const base = trimmed.split("/").pop() ?? trimmed;
  return base.replace(/\.md$/i, "").trim();
}

/** Chave de comparação usada no banco (`note_links.target_key` / `notes.title_key`). */
export function toKey(name: string): string {
  return name.trim().toLowerCase();
}

export function parseWikilinkInner(inner: string): Omit<ParsedLink, "embed"> | null {
  const pipe = inner.indexOf("|");
  const targetPart = pipe >= 0 ? inner.slice(0, pipe) : inner;
  const alias = pipe >= 0 ? inner.slice(pipe + 1).trim() || null : null;
  const hash = targetPart.indexOf("#");
  const name = hash >= 0 ? targetPart.slice(0, hash) : targetPart;
  const heading = hash >= 0 ? targetPart.slice(hash + 1).trim() || null : null;
  const target = normalizeLinkTarget(name);
  if (!target) return null;
  return { target, heading, alias };
}

export function extractLinks(content: string): ParsedLink[] {
  const { body } = splitFrontmatter(content);
  const text = maskCode(body);
  const links: ParsedLink[] = [];
  for (const match of text.matchAll(WIKILINK_RE)) {
    const parsed = parseWikilinkInner(match[2] ?? "");
    if (parsed) links.push({ ...parsed, embed: match[1] === "!" });
  }
  return links;
}

function normalizeTag(raw: string): string | null {
  const tag = raw.trim().replace(/^#/, "").replace(/\/+$/, "");
  if (!tag || /[\s#,]/.test(tag) || /^\d+$/.test(tag) || tag.length > 200) return null;
  return tag;
}

function tagsFromProperties(properties: NoteProperties): string[] {
  const raw = properties.tags ?? properties.tag;
  const values = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/[,\s]+/) : [];
  return values.filter((v): v is string => typeof v === "string");
}

/** Tags inline (`#tag`, `#area/sub`) e do frontmatter (`tags:`), sem duplicatas (case-insensitive). */
export function extractTags(content: string, properties = parseProperties(content)): string[] {
  const { body } = splitFrontmatter(content);
  const text = maskCode(body).replace(WIKILINK_RE, (m) => " ".repeat(m.length));
  const found = [...tagsFromProperties(properties)];
  for (const match of text.matchAll(TAG_RE)) {
    if (match[2]) found.push(match[2]);
  }
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of found) {
    const tag = normalizeTag(raw);
    if (tag && !seen.has(tag.toLowerCase())) {
      seen.add(tag.toLowerCase());
      result.push(tag);
    }
  }
  return result;
}

/** Tudo o que precisa ser sincronizado com o banco ao salvar uma nota. */
export function extractNoteRefs(content: string): NoteRefs {
  const properties = parseProperties(content);
  return { properties, links: extractLinks(content), tags: extractTags(content, properties) };
}
