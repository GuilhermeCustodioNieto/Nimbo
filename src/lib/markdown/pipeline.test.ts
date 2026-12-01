import { toHtml } from "hast-util-to-html";
import { describe, expect, it } from "vitest";
import { markdownToHast } from "./pipeline";

const render = (md: string) => toHtml(markdownToHast(md));

describe("segurança (XSS)", () => {
  it.each([
    ["<script>alert(1)</script>", "<script"],
    ['<img src="x" onerror="alert(1)">', "onerror"],
    ["[x](javascript:alert(1))", "javascript:"],
    ['<a href="javascript:alert(1)">x</a>', "javascript:"],
    ['<iframe src="https://evil.com"></iframe>', "<iframe"],
    ['<div style="position:fixed">x</div>', "style="],
    ["<svg><script>alert(1)</script></svg>", "<script"],
    ['<object data="x.swf"></object>', "<object"],
    ["![x](javascript:alert(1))", "javascript:"],
  ])("remove %s", (input, forbidden) => {
    expect(render(input).toLowerCase()).not.toContain(forbidden);
  });

  it("mantém HTML inofensivo", () => {
    expect(render("<mark>destaque</mark> e <kbd>Ctrl</kbd>")).toContain("<mark>destaque</mark>");
  });
});

describe("Markdown", () => {
  it("renderiza GFM: tabelas, tachado e checklists", () => {
    const html = render("| a | b |\n|---|---|\n| 1 | 2 |\n\n~~x~~\n\n- [x] feito\n- [ ] não");
    expect(html).toContain("<table>");
    expect(html).toContain("<del>x</del>");
    expect(html).toContain('type="checkbox"');
    expect(html).toContain("task-list-item");
  });

  it("ignora o frontmatter", () => {
    expect(render("---\ntitle: X\n---\n# Corpo")).not.toContain("title");
  });

  it("aplica syntax highlighting", () => {
    expect(render("```js\nconst a = 1;\n```")).toContain("hljs-keyword");
  });

  it("renderiza matemática com KaTeX", () => {
    expect(render("$x^2$ e\n\n$$\n\\int_0^1 x\\,dx\n$$")).toContain("katex");
  });

  it("mantém blocos mermaid como código para renderização posterior", () => {
    expect(render("```mermaid\ngraph TD; A-->B\n```")).toContain("language-mermaid");
  });
});

describe("extensões do Nimbo", () => {
  it("converte wikilinks", () => {
    const html = render("Veja [[Nota A]] e [[Nota B|outra]] e [[Nota C#Parte]]");
    expect(html).toContain('data-note-target="Nota A"');
    expect(html).toContain(">outra</a>");
    expect(html).toContain('data-heading="Parte"');
    expect(html).toContain('class="internal-link"');
  });

  it("converte embeds de imagem", () => {
    expect(render("![[foto.png]]")).toContain('data-attachment="foto.png"');
  });

  it("não converte wikilinks dentro de código", () => {
    expect(render("`[[x]]`")).not.toContain("internal-link");
  });

  it("converte tags", () => {
    const html = render("estudo #UFABC e #Programacao/Backend");
    expect(html).toContain('data-tag="UFABC"');
    expect(html).toContain('data-tag="Programacao/Backend"');
  });

  it("renderiza callouts", () => {
    const html = render("> [!warning] Cuidado\n> texto do callout");
    expect(html).toContain('class="callout"');
    expect(html).toContain('data-callout="warning"');
    expect(html).toContain("Cuidado");
    expect(html).toContain("texto do callout");
  });

  it("callout sem título usa o rótulo do tipo", () => {
    expect(render("> [!tip]\n> x")).toContain("Dica");
  });

  it("converte ==destaque== em <mark>", () => {
    expect(render("um ==termo importante== aqui")).toContain("<mark>termo importante</mark>");
    expect(render("`==código==`")).not.toContain("<mark>");
  });

  it("citação comum continua sendo blockquote", () => {
    expect(render("> só uma citação")).toContain("<blockquote>");
  });
});
