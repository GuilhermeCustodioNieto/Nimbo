"use client";

import {
  Check,
  Database,
  Download,
  FolderUp,
  LogOut,
  Palette,
  PenLine,
  Upload,
  User,
} from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { signOut } from "@/components/workspace/user-menu";
import { exportVaultZip, downloadBlob } from "@/features/portability/export";
import { useImport } from "@/features/portability/use-import";
import {
  type EditorPrefs,
  editorPrefsSchema,
  useProfile,
  useSettings,
  useUpdateSettings,
} from "@/features/settings/hooks";
import { THEMES } from "@/features/settings/themes";
import { type EditorMode, useWorkspace } from "@/features/workspace/store";
import { toAppError } from "@/lib/errors";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils/cn";

type Section = "appearance" | "editor" | "data" | "account";

const SECTIONS: { id: Section; label: string; icon: typeof Palette }[] = [
  { id: "appearance", label: "Aparência", icon: Palette },
  { id: "editor", label: "Editor", icon: PenLine },
  { id: "data", label: "Importar e exportar", icon: Database },
  { id: "account", label: "Conta", icon: User },
];

export function SettingsDialog() {
  const open = useWorkspace((s) => s.settingsOpen);
  const setOpen = useWorkspace((s) => s.setSettingsOpen);
  const [section, setSection] = useState<Section>("appearance");

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-elevated outline-none data-[state=open]:animate-scale-in sm:inset-auto sm:top-1/2 sm:left-1/2 sm:h-[min(620px,88vh)] sm:w-[min(860px,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:flex-row sm:rounded-xl sm:border sm:border-border-strong sm:shadow-dialog"
        >
          <DialogPrimitive.Title className="sr-only">Configurações</DialogPrimitive.Title>
          <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-border bg-surface p-2 sm:w-52 sm:flex-col sm:border-r sm:border-b-0 sm:p-3">
            <p className="hidden px-2 pt-1 pb-3 text-xs font-semibold tracking-wider text-subtle uppercase sm:block">
              Configurações
            </p>
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setSection(s.id)}
                aria-current={section === s.id}
                className={cn(
                  "flex h-9 shrink-0 items-center gap-2.5 rounded-md px-2.5 text-sm text-muted transition-colors hover:bg-hover hover:text-foreground",
                  section === s.id && "bg-active text-foreground",
                )}
              >
                <s.icon className="size-4" />
                {s.label}
              </button>
            ))}
          </nav>
          <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-7">
            {section === "appearance" && <AppearanceSection />}
            {section === "editor" && <EditorSection />}
            {section === "data" && <DataSection />}
            {section === "account" && <AccountSection />}
          </div>
          <DialogPrimitive.Close asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              className="absolute top-2.5 right-2.5"
              aria-label="Fechar configurações"
            >
              ✕
            </Button>
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function SectionTitle({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-5">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      {description && <p className="mt-1 text-sm text-muted">{description}</p>}
    </div>
  );
}

function AppearanceSection() {
  const { data: settings } = useSettings();
  const update = useUpdateSettings();
  return (
    <>
      <SectionTitle
        title="Tema"
        description="O tema é salvo na sua conta e aplicado em qualquer navegador."
      />
      <div role="radiogroup" aria-label="Tema" className="grid gap-3 sm:grid-cols-2">
        {THEMES.map((t) => {
          const active = settings?.theme === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={active}
              data-testid={`theme-${t.id}`}
              onClick={() => update.mutate({ theme: t.id })}
              className={cn(
                "group overflow-hidden rounded-xl border text-left transition-all",
                active
                  ? "border-accent ring-2 ring-accent-soft"
                  : "border-border hover:border-border-strong",
              )}
            >
              <div className="flex h-20 gap-1.5 p-2.5" style={{ background: t.swatch[0] }}>
                <div className="w-1/4 rounded-md" style={{ background: t.swatch[1] }} />
                <div
                  className="flex flex-1 flex-col gap-1.5 rounded-md p-2"
                  style={{ background: t.swatch[1] }}
                >
                  <div className="h-1.5 w-2/3 rounded-full" style={{ background: t.swatch[3] }} />
                  <div
                    className="h-1.5 w-1/2 rounded-full opacity-50"
                    style={{ background: t.swatch[3] }}
                  />
                  <div
                    className="mt-auto h-2 w-1/3 rounded-full"
                    style={{ background: t.swatch[2] }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-2 border-t border-border px-3 py-2.5">
                <div>
                  <div className="text-sm font-medium text-foreground">{t.label}</div>
                  <div className="text-xs text-subtle">{t.description}</div>
                </div>
                {active && <Check className="ml-auto size-4 text-accent" />}
              </div>
            </button>
          );
        })}
      </div>
    </>
  );
}

function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-4 border-b border-border py-3.5 last:border-0">
      <span className="flex-1">
        <span className="block text-sm text-foreground">{label}</span>
        {description && <span className="mt-0.5 block text-xs text-subtle">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors",
          checked ? "bg-primary" : "bg-border-strong",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform",
            checked && "translate-x-4",
          )}
        />
      </button>
    </label>
  );
}

function EditorSection() {
  const { data: settings } = useSettings();
  const update = useUpdateSettings();
  const mode = useWorkspace((s) => s.editorMode);
  const setMode = useWorkspace((s) => s.setEditorMode);
  const prefs: EditorPrefs = settings?.editor ?? editorPrefsSchema.parse({});
  const set = (patch: Partial<EditorPrefs>) => update.mutate({ editor: { ...prefs, ...patch } });

  return (
    <>
      <SectionTitle title="Editor" />
      <div className="mb-6">
        <span className="mb-2 block text-sm text-foreground">Modo padrão</span>
        <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
          {(
            [
              ["live", "Live Preview"],
              ["source", "Código-fonte"],
              ["reading", "Leitura"],
            ] as [EditorMode, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setMode(id)}
              aria-pressed={mode === id}
              className={cn(
                "h-8 rounded-md px-3 text-sm text-muted transition-colors",
                mode === id && "bg-active text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="mb-6">
        <label htmlFor="font-size" className="mb-2 flex justify-between text-sm text-foreground">
          Tamanho da fonte <span className="text-muted tabular-nums">{prefs.fontSize}px</span>
        </label>
        <input
          id="font-size"
          type="range"
          min={12}
          max={24}
          value={prefs.fontSize}
          onChange={(e) => set({ fontSize: Number(e.target.value) })}
          className="w-full accent-[var(--primary)]"
        />
      </div>
      <Toggle
        label="Largura de leitura"
        description="Limita a largura do texto para facilitar a leitura."
        checked={prefs.readableLineLength}
        onChange={(v) => set({ readableLineLength: v })}
      />
      <Toggle
        label="Números de linha"
        checked={prefs.lineNumbers}
        onChange={(v) => set({ lineNumbers: v })}
      />
      <Toggle
        label="Corretor ortográfico"
        checked={prefs.spellcheck}
        onChange={(v) => set({ spellcheck: v })}
      />
    </>
  );
}

function DataSection() {
  const [exporting, setExporting] = useState<string | null>(null);
  const importer = useImport();
  const filesRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);

  const doExport = async () => {
    setExporting("Preparando…");
    try {
      const { blob, noteCount } = await exportVaultZip(getSupabaseBrowserClient(), {
        onProgress: setExporting,
      });
      const stamp = new Date().toISOString().slice(0, 10);
      downloadBlob(blob, `nimbo-vault-${stamp}.zip`);
      toast.success(
        `${noteCount} nota${noteCount === 1 ? "" : "s"} exportada${noteCount === 1 ? "" : "s"}.`,
      );
    } catch (error) {
      toast.error(toAppError(error, "Falha ao exportar o vault.").message);
    } finally {
      setExporting(null);
    }
  };

  const doImport = async (list: FileList | null) => {
    if (!list?.length) return;
    try {
      const summary = await importer.run([...list]);
      const parts = [
        `${summary.notes} nota${summary.notes === 1 ? "" : "s"}`,
        summary.folders ? `${summary.folders} pasta${summary.folders === 1 ? "" : "s"}` : null,
        summary.attachments
          ? `${summary.attachments} anexo${summary.attachments === 1 ? "" : "s"}`
          : null,
      ].filter(Boolean);
      toast.success(`Importado: ${parts.join(", ")}.`, {
        description: [
          summary.skipped.length ? `${summary.skipped.length} arquivo(s) ignorado(s).` : "",
          summary.errors.length
            ? `${summary.errors.length} erro(s): ${summary.errors.slice(0, 3).join("; ")}`
            : "",
        ]
          .filter(Boolean)
          .join(" "),
      });
    } catch (error) {
      toast.error(toAppError(error, "Falha ao importar os arquivos.").message);
    } finally {
      if (filesRef.current) filesRef.current.value = "";
      if (folderRef.current) folderRef.current.value = "";
    }
  };

  return (
    <>
      <SectionTitle
        title="Importar e exportar"
        description="Seus dados são Markdown puro. Exporte a qualquer momento e abra no Obsidian ou em qualquer editor."
      />
      <div className="space-y-3">
        <Card
          icon={<Download className="size-5 text-accent" />}
          title="Exportar vault"
          description="Baixa um .zip com todas as notas (.md), pastas e anexos."
          action={
            <Button
              variant="secondary"
              onClick={() => void doExport()}
              disabled={Boolean(exporting)}
              data-testid="export-vault"
            >
              {exporting ? <Spinner /> : <Download />}
              {exporting ?? "Exportar .zip"}
            </Button>
          }
        />
        <Card
          icon={<Upload className="size-5 text-accent" />}
          title="Importar arquivos"
          description="Arquivos .md ou um .zip (por exemplo, um vault do Obsidian). Pastas são recriadas."
          action={
            <>
              <input
                ref={filesRef}
                type="file"
                multiple
                accept=".md,.markdown,.zip,text/markdown,application/zip"
                className="sr-only"
                data-testid="import-input"
                onChange={(e) => void doImport(e.target.files)}
              />
              <Button
                variant="secondary"
                onClick={() => filesRef.current?.click()}
                disabled={importer.busy}
              >
                {importer.busy ? <Spinner /> : <Upload />}
                {importer.progress ?? "Escolher arquivos"}
              </Button>
            </>
          }
        />
        <Card
          icon={<FolderUp className="size-5 text-accent" />}
          title="Importar pasta"
          description="Selecione uma pasta do computador com notas Markdown."
          action={
            <>
              <input
                ref={folderRef}
                type="file"
                multiple
                className="sr-only"
                {...({ webkitdirectory: "" } as Record<string, string>)}
                onChange={(e) => void doImport(e.target.files)}
              />
              <Button
                variant="secondary"
                onClick={() => folderRef.current?.click()}
                disabled={importer.busy}
              >
                <FolderUp /> Escolher pasta
              </Button>
            </>
          }
        />
      </div>
    </>
  );
}

function Card({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center">
      <div className="flex flex-1 items-start gap-3">
        <div className="mt-0.5">{icon}</div>
        <div>
          <div className="text-sm font-medium text-foreground">{title}</div>
          <div className="mt-0.5 text-xs text-muted">{description}</div>
        </div>
      </div>
      <div className="shrink-0">{action}</div>
    </div>
  );
}

function AccountSection() {
  const { data: profile } = useProfile();
  return (
    <>
      <SectionTitle title="Conta" />
      <dl className="space-y-3 text-sm">
        <div>
          <dt className="text-xs text-subtle">Nome</dt>
          <dd className="text-foreground">{profile?.display_name ?? "—"}</dd>
        </div>
        <div>
          <dt className="text-xs text-subtle">E-mail</dt>
          <dd className="text-foreground">{profile?.email ?? "—"}</dd>
        </div>
      </dl>
      <Button variant="danger" className="mt-6" onClick={() => void signOut()}>
        <LogOut /> Sair da conta
      </Button>
    </>
  );
}
