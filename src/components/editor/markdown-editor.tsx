"use client";

import { closeBrackets, closeBracketsKeymap, completionKeymap } from "@codemirror/autocomplete";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { markdown, markdownKeymap, markdownLanguage } from "@codemirror/lang-markdown";
import { languages } from "@codemirror/language-data";
import { yamlFrontmatter } from "@codemirror/lang-yaml";
import { bracketMatching } from "@codemirror/language";
import { highlightSelectionMatches, search, searchKeymap } from "@codemirror/search";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import {
  EditorView,
  drawSelection,
  dropCursor,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  placeholder,
  rectangularSelection,
} from "@codemirror/view";
import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { EditorPrefs } from "@/features/settings/hooks";
import { type EditorHost, editorHost } from "./codemirror/context";
import {
  insertLink,
  linkClickHandler,
  markdownLines,
  nimboAutocomplete,
  toggleTask,
  toggleWrap,
} from "./codemirror/extensions";
import { livePreview } from "./codemirror/live-preview";
import { nimboEditorTheme, nimboHighlighting } from "./codemirror/theme";

export interface MarkdownEditorHandle {
  focus: () => void;
  insertText: (text: string) => void;
  getView: () => EditorView | null;
}

interface Props {
  initialContent: string;
  mode: "live" | "source";
  prefs: EditorPrefs;
  host: EditorHost;
  onChange: (content: string) => void;
  onSaveShortcut: () => void;
  onPasteFiles?: (files: File[]) => void;
  autoFocus?: boolean;
}

function modeExtensions(mode: "live" | "source"): Extension {
  return mode === "live" ? [livePreview, linkClickHandler(true)] : [linkClickHandler(false)];
}

function prefExtensions(prefs: EditorPrefs): Extension {
  return [
    prefs.lineNumbers ? [lineNumbers(), highlightActiveLineGutter()] : [],
    EditorView.editorAttributes.of({
      class: prefs.readableLineLength ? "nimbo-readable" : "",
      style: `--editor-font-size: ${prefs.fontSize}px`,
    }),
    EditorView.contentAttributes.of({
      spellcheck: prefs.spellcheck ? "true" : "false",
      lang: "pt-BR",
    }),
  ];
}

/**
 * Editor Markdown (CodeMirror 6). O documento é criado uma vez por nota: o componente pai
 * deve usar `key={noteId}`. Mudanças de modo/preferências são aplicadas via Compartments.
 */
export const MarkdownEditor = forwardRef<MarkdownEditorHandle, Props>(function MarkdownEditor(
  { initialContent, mode, prefs, host, onChange, onSaveShortcut, onPasteFiles, autoFocus },
  ref,
) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const modeCompartment = useRef(new Compartment());
  const prefsCompartment = useRef(new Compartment());
  const callbacks = useRef({ onChange, onSaveShortcut, onPasteFiles });
  callbacks.current = { onChange, onSaveShortcut, onPasteFiles };
  const hostRef = useRef(host);
  hostRef.current = host;

  useImperativeHandle(ref, () => ({
    focus: () => viewRef.current?.focus(),
    insertText: (text) => {
      const view = viewRef.current;
      if (!view) return;
      const { from, to } = view.state.selection.main;
      view.dispatch({
        changes: { from, to, insert: text },
        selection: { anchor: from + text.length },
        scrollIntoView: true,
        userEvent: "input",
      });
      view.focus();
    },
    getView: () => viewRef.current,
  }));

  // Criação do editor (uma vez por montagem).
  useEffect(() => {
    if (!containerRef.current) return;
    const stableHost: EditorHost = {
      noteTitles: () => hostRef.current.noteTitles(),
      noteExists: (t) => hostRef.current.noteExists(t),
      resolveImage: (s) => hostRef.current.resolveImage(s),
      openLink: (t, o) => hostRef.current.openLink(t, o),
      openTag: (t) => hostRef.current.openTag(t),
    };

    const state = EditorState.create({
      doc: initialContent,
      extensions: [
        editorHost.of(stableHost),
        history(),
        drawSelection(),
        dropCursor(),
        EditorState.allowMultipleSelections.of(true),
        bracketMatching(),
        closeBrackets(),
        rectangularSelection(),
        highlightSelectionMatches(),
        search({ top: true }),
        EditorView.lineWrapping,
        yamlFrontmatter({
          content: markdown({ base: markdownLanguage, codeLanguages: languages, addKeymap: false }),
        }),
        nimboHighlighting,
        nimboEditorTheme,
        markdownLines,
        nimboAutocomplete,
        placeholder("Comece a escrever…"),
        keymap.of([
          {
            key: "Mod-s",
            preventDefault: true,
            run: () => (callbacks.current.onSaveShortcut(), true),
          },
          { key: "Mod-b", run: toggleWrap("**") },
          { key: "Mod-i", run: toggleWrap("*") },
          { key: "Mod-Shift-x", run: toggleWrap("~~") },
          { key: "Mod-e", run: toggleWrap("`") },
          { key: "Mod-Shift-h", run: toggleWrap("==") },
          { key: "Mod-k", run: insertLink },
          { key: "Mod-Enter", run: toggleTask },
          ...closeBracketsKeymap,
          ...markdownKeymap,
          ...completionKeymap,
          ...searchKeymap,
          ...historyKeymap,
          ...defaultKeymap,
          indentWithTab,
        ]),
        modeCompartment.current.of(modeExtensions(mode)),
        prefsCompartment.current.of(prefExtensions(prefs)),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) callbacks.current.onChange(update.state.doc.toString());
        }),
        EditorView.domEventHandlers({
          paste(event) {
            const files = [...(event.clipboardData?.files ?? [])];
            if (files.length && callbacks.current.onPasteFiles) {
              event.preventDefault();
              callbacks.current.onPasteFiles(files);
              return true;
            }
            return false;
          },
          drop(event) {
            const files = [...(event.dataTransfer?.files ?? [])];
            if (files.length && callbacks.current.onPasteFiles) {
              event.preventDefault();
              callbacks.current.onPasteFiles(files);
              return true;
            }
            return false;
          },
        }),
        EditorView.contentAttributes.of({
          "aria-label": "Editor da nota",
          "aria-multiline": "true",
        }),
      ],
    });

    const view = new EditorView({ state, parent: containerRef.current });
    viewRef.current = view;
    if (autoFocus) view.focus();
    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // O conteúdo inicial só importa na montagem (key={noteId} no pai).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: modeCompartment.current.reconfigure(modeExtensions(mode)),
    });
  }, [mode]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: prefsCompartment.current.reconfigure(prefExtensions(prefs)),
    });
  }, [prefs]);

  return <div ref={containerRef} className="h-full min-h-0" data-testid="markdown-editor" />;
});
