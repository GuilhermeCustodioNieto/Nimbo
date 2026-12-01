import { describe, expect, it } from "vitest";
import { HIGHLIGHT_END as E, HIGHLIGHT_START as S, splitHighlight } from "./service";

describe("splitHighlight", () => {
  it("separa trechos destacados", () => {
    expect(splitHighlight(`a ${S}b${E} c ${S}d${E}`)).toEqual([
      { text: "a ", match: false },
      { text: "b", match: true },
      { text: " c ", match: false },
      { text: "d", match: true },
    ]);
  });

  it("trata HTML como texto puro", () => {
    expect(splitHighlight("<script>x</script>")).toEqual([
      { text: "<script>x</script>", match: false },
    ]);
  });

  it("tolera marcador não fechado", () => {
    expect(splitHighlight(`x${S}y`)).toEqual([
      { text: "x", match: false },
      { text: "y", match: true },
    ]);
  });
});
