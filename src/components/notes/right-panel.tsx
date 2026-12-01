"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowDownLeft, ArrowUpRight, FileText, Link2Off, X } from "lucide-react";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { getSession } from "@/features/notes/sessions";
import { getBacklinks, getOutgoingLinks } from "@/features/knowledge/service";
import { queryKeys, useNote } from "@/features/vault/hooks";
import { useVaultActions } from "@/features/vault/use-vault-actions";
import { useWorkspace } from "@/features/workspace/store";
import { splitFrontmatter } from "@/lib/markdown/parse";
import { maskCode } from "@/lib/markdown/parse";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils/cn";

export function RightPanel() {
  const panel = useWorkspace((s) => s.rightPanel);
  const setPanel = useWorkspace((s) => s.setRightPanel);
  const activeId = useWorkspace((s) => s.activeId);
  if (!panel) return null;

  return (
    <aside
      aria-label="Painel da nota"
      className="hidden w-72 shrink-0 flex-col border-l border-border bg-surface lg:flex xl:w-80"
    >
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-border px-2">
        {(["links", "outline"] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPanel(p)}
            aria-pressed={panel === p}
            className={cn(
              "h-7 rounded-md px-2.5 text-xs font-medium text-subtle transition-colors hover:text-foreground",
              panel === p && "bg-active text-foreground",
            )}
          >
            {p === "links" ? "Links" : "Sumário"}
          </button>
        ))}
        <Button
          variant="ghost"
          size="icon-sm"
          className="ml-auto"
          aria-label="Fechar painel"
          onClick={() => setPanel(null)}
        >
          <X />
        </Button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {!activeId ? (
          <p className="px-3 py-8 text-center text-sm text-subtle">Nenhuma nota aberta.</p>
        ) : panel === "links" ? (
          <LinksPanel noteId={activeId} />
        ) : (
          <OutlinePanel noteId={activeId} />
        )}
      </div>
    </aside>
  );
}

function Section({
  title,
  icon,
  count,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  count?: number;
  children: React.ReactNode;
}) {
  return (
    <section className="mb-4">
      <h3 className="mb-1 flex items-center gap-1.5 px-2 text-[11px] font-semibold tracking-wider text-subtle uppercase">
        {icon}
        {title}
        {count !== undefined && <span className="ml-auto font-normal tabular-nums">{count}</span>}
      </h3>
      {children}
    </section>
  );
}

function LinksPanel({ noteId }: { noteId: string }) {
  const sb = getSupabaseBrowserClient();
  const openNote = useWorkspace((s) => s.openNote);
  const actions = useVaultActions();
  const backlinks = useQuery({
    queryKey: queryKeys.backlinks(noteId),
    queryFn: () => getBacklinks(sb, noteId),
  });
  const outgoing = useQuery({
    queryKey: queryKeys.outgoing(noteId),
    queryFn: () => getOutgoingLinks(sb, noteId),
  });

  return (
    <>
      <Section
        title="Backlinks"
        icon={<ArrowDownLeft className="size-3.5" />}
        count={backlinks.data?.length}
      >
        {backlinks.isLoading ? (
          <Spinner className="mx-3 my-2 text-subtle" />
        ) : backlinks.data?.length ? (
          <ul className="space-y-0.5">
            {backlinks.data.map((b) => (
              <li key={b.note_id}>
                <button
                  type="button"
                  onClick={(e) => openNote(b.note_id, { newTab: e.ctrlKey || e.metaKey })}
                  className="w-full rounded-md px-2 py-1.5 text-left hover:bg-hover"
                >
                  <span className="flex items-center gap-1.5 text-sm text-foreground">
                    <FileText className="size-3.5 shrink-0 text-subtle" />
                    <span className="truncate">{b.title}</span>
                  </span>
                  {b.snippet && (
                    <span className="mt-0.5 line-clamp-2 block pl-5 text-xs text-muted">
                      {b.snippet.replace(/\s+/g, " ")}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-2 text-xs text-subtle">Nenhuma nota aponta para esta.</p>
        )}
      </Section>

      <Section
        title="Links de saída"
        icon={<ArrowUpRight className="size-3.5" />}
        count={outgoing.data?.length}
      >
        {outgoing.isLoading ? (
          <Spinner className="mx-3 my-2 text-subtle" />
        ) : outgoing.data?.length ? (
          <ul className="space-y-0.5">
            {outgoing.data.map((l) => (
              <li key={`${l.target_key}#${l.target_heading ?? ""}#${l.is_embed}`}>
                <button
                  type="button"
                  onClick={(e) =>
                    l.resolved_note_id
                      ? openNote(l.resolved_note_id, { newTab: e.ctrlKey || e.metaKey })
                      : void actions.openLink(l.target_key)
                  }
                  title={
                    l.resolved_note_id ? undefined : "Nota ainda não existe — clique para criar"
                  }
                  className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-hover"
                >
                  {l.resolved_note_id ? (
                    <FileText className="size-3.5 shrink-0 text-subtle" />
                  ) : (
                    <Link2Off className="size-3.5 shrink-0 text-subtle" />
                  )}
                  <span
                    className={cn(
                      "truncate",
                      l.resolved_note_id ? "text-foreground" : "text-subtle italic",
                    )}
                  >
                    {l.resolved_title ?? l.target_key}
                    {l.target_heading && <span className="text-subtle"> › {l.target_heading}</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-2 text-xs text-subtle">Esta nota não tem links. Use [[Nome da nota]].</p>
        )}
      </Section>
    </>
  );
}

function OutlinePanel({ noteId }: { noteId: string }) {
  const { data: note } = useNote(noteId);
  // Lê o conteúdo mais recente (inclui o que ainda não foi salvo).
  const content = getSession(noteId)?.controller.currentContent ?? note?.content ?? "";
  const headings = useMemo(() => {
    const { body } = splitFrontmatter(content);
    return maskCode(body)
      .split("\n")
      .map((line) => /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line))
      .filter((m): m is RegExpExecArray => Boolean(m))
      .map((m) => ({ level: m[1]!.length, text: m[2]! }));
  }, [content]);

  if (!headings.length)
    return <p className="px-3 py-8 text-center text-sm text-subtle">Sem títulos nesta nota.</p>;
  const min = Math.min(...headings.map((h) => h.level));
  return (
    <ul className="space-y-px">
      {headings.map((h, i) => (
        <li
          key={i}
          style={{ paddingLeft: 8 + (h.level - min) * 14 }}
          className="truncate rounded-md py-1 pr-2 text-sm text-muted"
        >
          {h.text}
        </li>
      ))}
    </ul>
  );
}
