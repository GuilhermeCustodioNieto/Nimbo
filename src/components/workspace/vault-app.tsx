"use client";

import { useEffect } from "react";
import { NotePane } from "@/components/notes/note-pane";
import { RightPanel } from "@/components/notes/right-panel";
import { SettingsDialog } from "@/components/settings/settings-dialog";
import { flushAllSessions, hasUnsavedSessions } from "@/features/notes/sessions";
import { useSettings } from "@/features/settings/hooks";
import { useTree } from "@/features/vault/hooks";
import { useVaultActions } from "@/features/vault/use-vault-actions";
import { useWorkspace } from "@/features/workspace/store";
import { CommandPalette } from "./command-palette";
import { openDailyNote } from "./daily-note";
import { EmptyState } from "./empty-state";
import { Ribbon } from "./ribbon";
import { Sidebar } from "./sidebar";
import { TabBar } from "./tab-bar";

export function VaultApp() {
  const activeId = useWorkspace((s) => s.activeId);
  const tabs = useWorkspace((s) => s.tabs);
  const { data: tree } = useTree();
  useSettings(); // aplica o tema salvo na conta
  useGlobalShortcuts();
  useUnloadProtection();
  useUrlSync();

  // Remove abas de notas que não existem mais (excluídas em outro dispositivo).
  useEffect(() => {
    if (!tree) return;
    const ids = new Set(tree.notes.map((n) => n.id));
    const missing = tabs.filter((t) => !ids.has(t));
    if (missing.length) useWorkspace.getState().removeNotes(missing);
  }, [tree, tabs]);

  // Em telas pequenas a barra lateral começa fechada (gaveta).
  useEffect(() => {
    if (window.matchMedia("(max-width: 767px)").matches)
      useWorkspace.getState().setSidebarOpen(false);
  }, []);

  return (
    <div className="flex h-dvh overflow-hidden bg-background text-foreground">
      <Ribbon />
      <Sidebar />
      <main className="flex min-w-0 flex-1 flex-col">
        <TabBar />
        <div className="min-h-0 flex-1">
          {activeId ? <NotePane key={activeId} noteId={activeId} /> : <EmptyState />}
        </div>
      </main>
      <RightPanel />
      <CommandPalette />
      <SettingsDialog />
    </div>
  );
}

function useGlobalShortcuts() {
  const actions = useVaultActions();
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const ws = useWorkspace.getState();
      const key = e.key.toLowerCase();
      const run = (fn: () => void) => {
        e.preventDefault();
        e.stopPropagation();
        fn();
      };
      if (e.altKey) {
        if (e.code === "Digit1") run(() => ws.setEditorMode("live"));
        if (e.code === "Digit2") run(() => ws.setEditorMode("source"));
        if (e.code === "Digit3") run(() => ws.setEditorMode("reading"));
        return;
      }
      if (e.shiftKey) {
        if (key === "f") run(() => ws.searchFor(ws.searchQuery));
        if (key === "e") run(() => ws.setSidebarView("files"));
        if (key === "d") run(() => void openDailyNote(actions));
        return;
      }
      if (key === "p") run(() => ws.setPalette(ws.paletteOpen === "commands" ? null : "commands"));
      else if (key === "o")
        run(() => ws.setPalette(ws.paletteOpen === "switcher" ? null : "switcher"));
      else if (key === "n") run(() => actions.newNote(null));
      else if (key === "\\") run(() => ws.setSidebarOpen(!ws.sidebarOpen));
      else if (key === ",") run(() => ws.setSettingsOpen(true));
    };
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [actions]);
}

/** Salva ao ocultar a aba e avisa antes de fechar com alterações pendentes. */
function useUnloadProtection() {
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "hidden") void flushAllSessions();
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!hasUnsavedSessions()) return;
      void flushAllSessions();
      e.preventDefault();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, []);
}

/** Mantém `?n=<id>` na URL (links compartilháveis entre abas do navegador e recarregamento). */
function useUrlSync() {
  const activeId = useWorkspace((s) => s.activeId);
  useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get("n");
    if (fromUrl && /^[0-9a-f-]{36}$/i.test(fromUrl)) useWorkspace.getState().openNote(fromUrl);
  }, []);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (activeId) url.searchParams.set("n", activeId);
    else url.searchParams.delete("n");
    window.history.replaceState(window.history.state, "", url);
  }, [activeId]);
}
