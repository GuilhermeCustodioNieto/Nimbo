import { describe, expect, it } from "vitest";
import {
  extractLinks,
  extractNoteRefs,
  extractTags,
  maskCode,
  normalizeLinkTarget,
  parseProperties,
  splitFrontmatter,
} from "./parse";

describe("splitFrontmatter", () => {
  it("separa frontmatter do corpo", () => {
    const content = "---\ntitle: A\n---\n# Corpo";
    const result = splitFrontmatter(content);
    expect(result.frontmatter).toBe("title: A");
    expect(result.body).toBe("# Corpo");
    expect(content.slice(result.bodyStart)).toBe("# Corpo");
  });

  it("aceita CRLF", () => {
    expect(splitFrontmatter("---\r\na: 1\r\n---\r\nx").body).toBe("x");
  });

  it("não trata --- no meio do texto como frontmatter", () => {
    expect(splitFrontmatter("texto\n---\na: 1\n---").frontmatter).toBeNull();
  });
});

describe("parseProperties", () => {
  it("lê YAML como objeto JSON puro", () => {
    const props = parseProperties(
      "---\ntitle: Bases Matemáticas\ntags:\n  - UFABC\n  - Matemática\ncreated: 2026-11-30\nstatus: studying\n---\n",
    );
    expect(props).toEqual({
      title: "Bases Matemáticas",
      tags: ["UFABC", "Matemática"],
      created: "2026-11-30",
      status: "studying",
    });
  });

  it("retorna {} para YAML inválido ou não-objeto", () => {
    expect(parseProperties("---\n: : :\n  - [\n---\n")).toEqual({});
    expect(parseProperties("---\n- a\n- b\n---\n")).toEqual({});
    expect(parseProperties("sem frontmatter")).toEqual({});
  });
});

describe("maskCode", () => {
  it("mascara blocos cercados e código inline preservando o tamanho", () => {
    const text = "a `[[x]]` b\n```\n[[y]]\n```\n[[z]]";
    const masked = maskCode(text);
    expect(masked).toHaveLength(text.length);
    expect(masked).not.toContain("[[x]]");
    expect(masked).not.toContain("[[y]]");
    expect(masked).toContain("[[z]]");
  });

  it("bloco não fechado mascara até o fim", () => {
    expect(maskCode("~~~\n[[a]]")).not.toContain("[[a]]");
  });
});

describe("extractLinks", () => {
  it("extrai alvo, heading, alias e embed", () => {
    expect(
      extractLinks("Ver [[Nota A]], [[Nota B|texto]], [[pasta/Nota C#Seção]] e ![[imagem.png]]"),
    ).toEqual([
      { target: "Nota A", heading: null, alias: null, embed: false },
      { target: "Nota B", heading: null, alias: "texto", embed: false },
      { target: "Nota C", heading: "Seção", alias: null, embed: false },
      { target: "imagem.png", heading: null, alias: null, embed: true },
    ]);
  });

  it("ignora links em código e alvos vazios", () => {
    expect(extractLinks("`[[a]]`\n```\n[[b]]\n```\n[[ ]] [[#só heading]]")).toEqual([]);
  });

  it("remove extensão .md", () => {
    expect(normalizeLinkTarget(" Nota.md ")).toBe("Nota");
  });
});

describe("extractTags", () => {
  it("extrai tags inline e hierárquicas", () => {
    expect(extractTags("#UFABC estudo #Programacao/Backend fim")).toEqual([
      "UFABC",
      "Programacao/Backend",
    ]);
  });

  it("ignora headings, números, âncoras de URL e código", () => {
    expect(extractTags("# Título\n#123 http://x.com/#ancora `#code` [[Nota#Sec]]")).toEqual([]);
  });

  it("une tags do frontmatter sem duplicar", () => {
    expect(extractTags("---\ntags: [estudo, Fisica]\n---\n#Estudo #nova")).toEqual([
      "estudo",
      "Fisica",
      "nova",
    ]);
  });

  it("aceita acentos", () => {
    expect(extractTags("texto #matemática")).toEqual(["matemática"]);
  });
});

describe("extractNoteRefs", () => {
  it("combina propriedades, links e tags", () => {
    const refs = extractNoteRefs("---\nstatus: ok\n---\n[[A]] #t");
    expect(refs.properties).toEqual({ status: "ok" });
    expect(refs.links).toHaveLength(1);
    expect(refs.tags).toEqual(["t"]);
  });
});
