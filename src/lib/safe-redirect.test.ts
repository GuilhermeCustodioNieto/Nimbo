import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "./safe-redirect";

describe("safeRedirectPath", () => {
  it("aceita caminhos internos", () => {
    expect(safeRedirectPath("/vault/abc?x=1")).toBe("/vault/abc?x=1");
  });

  it.each([
    "//evil.com",
    "/\\evil.com",
    "https://evil.com",
    "javascript:alert(1)",
    "",
    null,
    "/a\nb",
  ])("rejeita %s", (value) => {
    expect(safeRedirectPath(value)).toBe("/vault");
  });
});
