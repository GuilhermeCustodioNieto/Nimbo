import { describe, expect, it } from "vitest";
import { attachmentMarkdown, resolveMimeType, validateAttachment } from "./service";

describe("anexos", () => {
  it("aceita tipos permitidos", () => {
    expect(validateAttachment({ name: "a.png", type: "image/png", size: 10 })).toBeNull();
    expect(validateAttachment({ name: "doc.pdf", type: "application/pdf", size: 10 })).toBeNull();
  });

  it("deduz o MIME pela extensão quando o navegador não informa", () => {
    expect(resolveMimeType({ name: "nota.md", type: "" })).toBe("text/markdown");
  });

  it.each([
    [{ name: "x.svg", type: "image/svg+xml", size: 10 }, "Tipo"],
    [{ name: "x.html", type: "text/html", size: 10 }, "Tipo"],
    [{ name: "x.exe", type: "application/octet-stream", size: 10 }, "Tipo"],
    [{ name: "x.png", type: "image/png", size: 11 * 1024 * 1024 }, "10 MB"],
    [{ name: "x.png", type: "image/png", size: 0 }, "vazio"],
    [{ name: "x.png", type: "application/pdf", size: 10 }, "Tipo"],
  ])("rejeita %o", (file, message) => {
    expect(validateAttachment(file)).toContain(message);
  });

  it("gera markdown no estilo Obsidian", () => {
    expect(attachmentMarkdown("foto.png")).toBe("![[foto.png]]");
    expect(attachmentMarkdown("doc.pdf")).toBe("[[doc.pdf]]");
  });
});
