"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { SortMode } from "@/features/vault/domain";

export type EditorMode = "live" | "source" | "reading";
export type SidebarView = "files" | "search" | "tags";
export type RightPanel = "links" | "outline" | null;

interface WorkspaceState {
  tabs: string[];
  activeId: string | null;
  expanded: string[];
  sidebarView: SidebarView;
  sidebarWidth: number;
  sidebarOpen: boolean; // desktop: colapsado/expandido; mobile: gaveta
  rightPanel: RightPanel;
  editorMode: EditorMode;
  sort: SortMode;
  paletteOpen: "commands" | "switcher" | null;
  settingsOpen: boolean;
  searchQuery: string;
  searchTag: string | null;
  /** Item da árvore em modo de renomear (não persistido). */
  renamingId: string | null;

  setRenaming: (id: string | null) => void;
  openNote: (id: string, opts?: { newTab?: boolean }) => void;
  closeTab: (id: string) => void;
  closeOtherTabs: (id: string) => void;
  removeNotes: (ids: string[]) => void;
  setActive: (id: string | null) => void;
  moveTab: (from: number, to: number) => void;
  toggleFolder: (id: string, open?: boolean) => void;
  expandFolders: (ids: string[]) => void;
  setSidebarView: (view: SidebarView) => void;
  setSidebarWidth: (width: number) => void;
  setSidebarOpen: (open: boolean) => void;
  setRightPanel: (panel: RightPanel) => void;
  setEditorMode: (mode: EditorMode) => void;
  setSort: (sort: SortMode) => void;
  setPalette: (palette: "commands" | "switcher" | null) => void;
  setSettingsOpen: (open: boolean) => void;
  searchFor: (query: string, tag?: string | null) => void;
  reset: () => void;
}

const initial = {
  tabs: [] as string[],
  activeId: null as string | null,
  expanded: [] as string[],
  sidebarView: "files" as SidebarView,
  sidebarWidth: 272,
  sidebarOpen: true,
  rightPanel: null as RightPanel,
  editorMode: "live" as EditorMode,
  sort: "name-asc" as SortMode,
  paletteOpen: null as "commands" | "switcher" | null,
  settingsOpen: false,
  searchQuery: "",
  searchTag: null as string | null,
  renamingId: null as string | null,
};

export const MAX_TABS = 12;

export const useWorkspace = create<WorkspaceState>()(
  persist(
    (set) => ({
      ...initial,

      setRenaming: (renamingId) => set({ renamingId }),

      openNote: (id, opts) =>
        set((s) => {
          if (s.tabs.includes(id)) return { activeId: id };
          // Sem newTab, substitui a aba ativa (comportamento do Obsidian).
          let tabs: string[];
          if (opts?.newTab || !s.activeId) {
            tabs = [...s.tabs, id];
          } else {
            tabs = s.tabs.map((t) => (t === s.activeId ? id : t));
            if (!tabs.includes(id)) tabs.push(id);
          }
          if (tabs.length > MAX_TABS) tabs = tabs.slice(tabs.length - MAX_TABS);
          return { tabs, activeId: id };
        }),

      closeTab: (id) =>
        set((s) => {
          const index = s.tabs.indexOf(id);
          if (index < 0) return {};
          const tabs = s.tabs.filter((t) => t !== id);
          const activeId =
            s.activeId === id ? (tabs[index] ?? tabs[index - 1] ?? null) : s.activeId;
          return { tabs, activeId };
        }),

      closeOtherTabs: (id) => set({ tabs: [id], activeId: id }),

      removeNotes: (ids) =>
        set((s) => {
          const removed = new Set(ids);
          const tabs = s.tabs.filter((t) => !removed.has(t));
          const activeId =
            s.activeId && removed.has(s.activeId) ? (tabs[tabs.length - 1] ?? null) : s.activeId;
          return { tabs, activeId };
        }),

      setActive: (id) => set({ activeId: id }),

      moveTab: (from, to) =>
        set((s) => {
          const tabs = [...s.tabs];
          const [item] = tabs.splice(from, 1);
          if (item === undefined) return {};
          tabs.splice(to, 0, item);
          return { tabs };
        }),

      toggleFolder: (id, open) =>
        set((s) => {
          const isOpen = s.expanded.includes(id);
          const next = open ?? !isOpen;
          if (next === isOpen) return {};
          return { expanded: next ? [...s.expanded, id] : s.expanded.filter((e) => e !== id) };
        }),

      expandFolders: (ids) => set((s) => ({ expanded: [...new Set([...s.expanded, ...ids])] })),

      setSidebarView: (sidebarView) => set({ sidebarView, sidebarOpen: true }),
      setSidebarWidth: (width) => set({ sidebarWidth: Math.min(Math.max(width, 200), 520) }),
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
      setRightPanel: (rightPanel) => set({ rightPanel }),
      setEditorMode: (editorMode) => set({ editorMode }),
      setSort: (sort) => set({ sort }),
      setPalette: (paletteOpen) => set({ paletteOpen }),
      setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
      searchFor: (searchQuery, tag = null) =>
        set({ searchQuery, searchTag: tag, sidebarView: "search", sidebarOpen: true }),
      reset: () => set(initial),
    }),
    {
      name: "nimbo:workspace",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        tabs: s.tabs,
        activeId: s.activeId,
        expanded: s.expanded,
        sidebarView: s.sidebarView,
        sidebarWidth: s.sidebarWidth,
        rightPanel: s.rightPanel,
        editorMode: s.editorMode,
        sort: s.sort,
      }),
    },
  ),
);
