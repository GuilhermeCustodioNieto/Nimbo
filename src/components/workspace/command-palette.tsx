"use client";

import { Command } from "cmdk";
import {
  BookOpen,
  CalendarDays,
  Code2,
  Eye,
  FilePlus2,
  FileText,
  FolderPlus,
  LogOut,
  type LucideIcon,
  Palette,
  PanelLeft,
  PanelRight,
  Plus,
  Search,
  Settings,
} from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useMemo, useState } from "react";
import { Kbd } from "@/components/ui/kbd";
import { useUpdateSettings } from "@/features/settings/hooks";
import { THEMES } from "@/features/settings/themes";
import { folderPath } from "@/features/vault/domain";
import { useTree } from "@/features/vault/hooks";
import { useVaultActions } from "@/features/vault/use-vault-actions";
import { useWorkspace } from "@/features/workspace/store";
import { openDailyNote } from "./daily-note";
import { signOut } from "./user-menu";

interface PaletteCommand {
  id: string;
  label: string;
  icon: LucideIcon;
  keys?: string;
  run: () => void;
}

export function CommandPalette() {
  const palette = useWorkspace((s) => s.paletteOpen);
  const setPalette = useWorkspace((s) => s.setPalette);
  const close = () => setPalette(null);

  return (
    <DialogPrimitive.Root open={palette !== null} onOpenChange={(open) => !open && close()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/45 data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed top-[14vh] left-1/2 z-50 w-[calc(100vw-1.5rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border border-border-strong bg-elevated shadow-dialog outline-none data-[state=open]:animate-scale-in"
        >
          <DialogPrimitive.Title className="sr-only">
            {palette === "switcher" ? "Abrir nota" : "Paleta de comandos"}
          </DialogPrimitive.Title>
          {palette === "switcher" ? (
            <Switcher onDone={close} />
          ) : palette === "commands" ? (
            <Commands onDone={close} />
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

const inputClass =
  "h-12 w-full border-b border-border bg-transparent px-4 text-[15px] text-foreground outline-none placeholder:text-subtle";
const listClass = "max-h-[min(60vh,420px)] overflow-y-auto p-1.5";
const itemClass =
  "flex h-10 cursor-default items-center gap-3 rounded-lg px-3 text-sm text-foreground data-[selected=true]:bg-active [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-subtle";

function Footer({ hints }: { hints: [string, string][] }) {
  return (
    <div className="flex items-center gap-4 border-t border-border px-4 py-2 text-[11px] text-subtle">
      {hints.map(([k, label]) => (
        <span key={label} className="flex items-center gap-1.5">
          <Kbd>{k}</Kbd> {label}
        </span>
      ))}
    </div>
  );
}

/** Quick Switcher: busca fuzzy local nos títulos (sem ida ao servidor). */
function Switcher({ onDone }: { onDone: () => void }) {
  const { data } = useTree();
  const openNote = useWorkspace((s) => s.openNote);
  const actions = useVaultActions();
  const [query, setQuery] = useState("");

  const notes = useMemo(() => {
    const folders = new Map((data?.folders ?? []).map((f) => [f.id, f]));
    return (data?.notes ?? [])
      .slice()
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .map((n) => ({ ...n, path: n.folder_id ? folderPath(n.folder_id, folders) : "" }));
  }, [data]);

  const trimmed = query.trim();
  const exact = notes.some((n) => n.title.toLowerCase() === trimmed.toLowerCase());

  return (
    <Command label="Abrir nota" loop>
      <Command.Input
        value={query}
        onValueChange={setQuery}
        placeholder="Buscar nota pelo nome…"
        className={inputClass}
        autoFocus
      />
      <Command.List className={listClass}>
        <Command.Empty className="px-3 py-8 text-center text-sm text-subtle">
          Nenhuma nota encontrada.
        </Command.Empty>
        {notes.map((n) => (
          <Command.Item
            key={n.id}
            value={`${n.title} ${n.path} ${n.id}`}
            onSelect={() => {
              openNote(n.id);
              onDone();
            }}
            className={itemClass}
          >
            <FileText />
            <span className="truncate">{n.title}</span>
            {n.path && (
              <span className="ml-auto max-w-[45%] truncate text-xs text-subtle">{n.path}</span>
            )}
          </Command.Item>
        ))}
        {trimmed && !exact && (
          <Command.Item
            value={`__create__ ${trimmed}`}
            onSelect={() => {
              void actions.openLink(trimmed);
              onDone();
            }}
            className={itemClass}
            forceMount
          >
            <Plus />
            Criar nota “{trimmed}”
          </Command.Item>
        )}
      </Command.List>
      <Footer
        hints={[
          ["↑↓", "navegar"],
          ["Enter", "abrir"],
          ["Esc", "fechar"],
        ]}
      />
    </Command>
  );
}

function Commands({ onDone }: { onDone: () => void }) {
  const ws = useWorkspace();
  const actions = useVaultActions();
  const updateSettings = useUpdateSettings();

  const commands: PaletteCommand[] = [
    {
      id: "new-note",
      label: "Nova nota",
      icon: FilePlus2,
      keys: "Ctrl+N",
      run: () => actions.newNote(null),
    },
    {
      id: "new-folder",
      label: "Nova pasta",
      icon: FolderPlus,
      run: async () => {
        const folder = await actions.newFolder(null);
        ws.setSidebarView("files");
        ws.setRenaming(folder.id);
      },
    },
    {
      id: "daily",
      label: "Abrir nota do dia",
      icon: CalendarDays,
      keys: "Ctrl+Shift+D",
      run: () => void openDailyNote(actions),
    },
    {
      id: "switcher",
      label: "Abrir nota…",
      icon: FileText,
      keys: "Ctrl+O",
      run: () => ws.setPalette("switcher"),
    },
    {
      id: "search",
      label: "Buscar em todas as notas",
      icon: Search,
      keys: "Ctrl+Shift+F",
      run: () => ws.searchFor(""),
    },
    {
      id: "mode-live",
      label: "Modo: Live Preview",
      icon: Eye,
      keys: "Ctrl+Alt+1",
      run: () => ws.setEditorMode("live"),
    },
    {
      id: "mode-source",
      label: "Modo: Código-fonte",
      icon: Code2,
      keys: "Ctrl+Alt+2",
      run: () => ws.setEditorMode("source"),
    },
    {
      id: "mode-reading",
      label: "Modo: Leitura",
      icon: BookOpen,
      keys: "Ctrl+Alt+3",
      run: () => ws.setEditorMode("reading"),
    },
    {
      id: "sidebar",
      label: "Alternar barra lateral",
      icon: PanelLeft,
      keys: "Ctrl+\\",
      run: () => ws.setSidebarOpen(!ws.sidebarOpen),
    },
    {
      id: "links",
      label: "Alternar painel de links",
      icon: PanelRight,
      run: () => ws.setRightPanel(ws.rightPanel ? null : "links"),
    },
    ...THEMES.map((t) => ({
      id: `theme-${t.id}`,
      label: `Tema: ${t.label}`,
      icon: Palette,
      run: () => updateSettings.mutate({ theme: t.id }),
    })),
    {
      id: "settings",
      label: "Abrir configurações",
      icon: Settings,
      keys: "Ctrl+,",
      run: () => ws.setSettingsOpen(true),
    },
    { id: "logout", label: "Sair da conta", icon: LogOut, run: () => void signOut() },
  ];

  return (
    <Command label="Paleta de comandos" loop>
      <Command.Input placeholder="Digite um comando…" className={inputClass} autoFocus />
      <Command.List className={listClass}>
        <Command.Empty className="px-3 py-8 text-center text-sm text-subtle">
          Nenhum comando encontrado.
        </Command.Empty>
        {commands.map((c) => (
          <Command.Item
            key={c.id}
            value={c.label}
            onSelect={() => {
              onDone();
              // Executa após fechar para não conflitar com o foco do diálogo.
              setTimeout(() => void c.run(), 0);
            }}
            className={itemClass}
          >
            <c.icon />
            {c.label}
            {c.keys && <Kbd className="ml-auto">{c.keys}</Kbd>}
          </Command.Item>
        ))}
      </Command.List>
      <Footer
        hints={[
          ["↑↓", "navegar"],
          ["Enter", "executar"],
          ["Esc", "fechar"],
        ]}
      />
    </Command>
  );
}
