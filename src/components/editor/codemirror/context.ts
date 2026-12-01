import { Facet } from "@codemirror/state";

/** Integração do editor com o vault (links, anexos, tags). Valores lidos sob demanda (refs). */
export interface EditorHost {
  /** Títulos de todas as notas (para autocompletar `[[`). */
  noteTitles: () => string[];
  /** Existe nota com esse nome (case-insensitive)? */
  noteExists: (target: string) => boolean;
  /** URL exibível de um anexo pelo nome (ou URL externa), ou null. */
  resolveImage: (src: string) => Promise<string | null>;
  openLink: (target: string, opts: { heading: string | null; newTab: boolean }) => void;
  openTag: (tag: string) => void;
}

const noop: EditorHost = {
  noteTitles: () => [],
  noteExists: () => true,
  resolveImage: async (src) => (/^https?:\/\//i.test(src) ? src : null),
  openLink: () => {},
  openTag: () => {},
};

export const editorHost = Facet.define<EditorHost, EditorHost>({
  combine: (values) => values[0] ?? noop,
});
