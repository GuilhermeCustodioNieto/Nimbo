"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FileText, Hash, Search, X } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Spinner } from "@/components/ui/spinner";
import { searchNotes, splitHighlight } from "@/features/knowledge/service";
import { folderPath } from "@/features/vault/domain";
import { queryKeys, useTree } from "@/features/vault/hooks";
import { useWorkspace } from "@/features/workspace/store";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils/cn";

export function SearchPanel() {
  const query = useWorkspace((s) => s.searchQuery);
  const setQuery = (value: string) => useWorkspace.setState({ searchQuery: value });
  const tag = useWorkspace((s) => s.searchTag);
  const searchFor = useWorkspace((s) => s.searchFor);
  const openNote = useWorkspace((s) => s.openNote);
  const setSidebarOpen = useWorkspace((s) => s.setSidebarOpen);
  const [folderId, setFolderId] = useState<string | null>(null);
  const deferred = useDeferredValue(query.trim());
  const [debounced, setDebounced] = useState(deferred);
  const inputRef = useRef<HTMLInputElement>(null);
  const { data: tree } = useTree();

  useEffect(() => {
    const t = setTimeout(() => setDebounced(deferred), 180);
    return () => clearTimeout(t);
  }, [deferred]);
  useEffect(() => inputRef.current?.focus(), [tag]);

  const enabled = Boolean(debounced || tag);
  const { data, isFetching, isError } = useQuery({
    queryKey: queryKeys.search(debounced, tag, folderId),
    queryFn: () => searchNotes(getSupabaseBrowserClient(), { query: debounced, tag, folderId }),
    enabled,
    placeholderData: keepPreviousData,
    staleTime: 10_000,
  });

  const folders = useMemo(() => new Map((tree?.folders ?? []).map((f) => [f.id, f])), [tree]);
  const folderOptions = useMemo(
    () =>
      (tree?.folders ?? [])
        .map((f) => ({ id: f.id, path: folderPath(f.id, folders) }))
        .sort((a, b) => a.path.localeCompare(b.path, "pt-BR")),
    [tree, folders],
  );

  return (
    <div className="flex h-full flex-col">
      <div className="space-y-2 border-b border-border p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-subtle" />
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            placeholder="Buscar em títulos e conteúdo…"
            aria-label="Buscar notas"
            className="h-9 w-full rounded-md border border-border-strong bg-background pr-8 pl-8 text-sm outline-none placeholder:text-subtle focus:border-accent focus:ring-3 focus:ring-accent-soft"
          />
          {isFetching && (
            <Spinner className="absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-subtle" />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {tag && (
            <button
              type="button"
              onClick={() => searchFor(query, null)}
              className="inline-flex h-6 items-center gap-1 rounded-full bg-accent-soft px-2 text-xs text-accent hover:bg-active"
              aria-label={`Remover filtro da tag ${tag}`}
            >
              <Hash className="size-3" /> {tag} <X className="size-3" />
            </button>
          )}
          <select
            value={folderId ?? ""}
            onChange={(e) => setFolderId(e.target.value || null)}
            aria-label="Filtrar por pasta"
            className="h-6 max-w-full min-w-0 flex-1 truncate rounded-md border border-border bg-background px-1.5 text-xs text-muted outline-none focus:border-accent"
          >
            <option value="">Todas as pastas</option>
            {folderOptions.map((f) => (
              <option key={f.id} value={f.id}>
                {f.path}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-1.5" aria-live="polite">
        {!enabled && (
          <p className="px-3 py-8 text-center text-sm text-subtle">
            Digite para buscar. Use <code className="text-muted">#tag</code> na barra de tags para
            filtrar.
          </p>
        )}
        {enabled && isError && (
          <p className="px-3 py-8 text-center text-sm text-danger">
            Falha na busca. Tente novamente.
          </p>
        )}
        {enabled && data && data.length === 0 && !isFetching && (
          <p className="px-3 py-8 text-center text-sm text-subtle">Nenhum resultado.</p>
        )}
        {enabled && data && data.length > 0 && (
          <>
            <p className="px-2.5 pt-1 pb-2 text-xs text-subtle">
              {data.length === 1 ? "1 resultado" : `${data.length} resultados`}
            </p>
            <ul className={cn("space-y-0.5", isFetching && "opacity-70")}>
              {data.map((r) => {
                const path = r.folder_id ? folderPath(r.folder_id, folders) : "";
                return (
                  <li key={r.id}>
                    <button
                      type="button"
                      onClick={(e) => {
                        openNote(r.id, { newTab: e.ctrlKey || e.metaKey });
                        if (window.matchMedia("(max-width: 767px)").matches) setSidebarOpen(false);
                      }}
                      className="w-full rounded-md px-2.5 py-2 text-left transition-colors hover:bg-hover"
                    >
                      <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                        <FileText className="size-3.5 shrink-0 text-subtle" />
                        <span className="truncate">
                          <Highlighted text={r.title} query={debounced} />
                        </span>
                      </span>
                      {path && (
                        <span className="mt-0.5 block truncate pl-5 text-[11px] text-subtle">
                          {path}
                        </span>
                      )}
                      {r.snippet && (
                        <span className="mt-1 line-clamp-3 block pl-5 text-xs leading-relaxed text-muted">
                          {splitHighlight(r.snippet).map((part, i) =>
                            part.match ? (
                              <mark
                                key={i}
                                className="rounded-sm bg-[var(--md-mark-bg)] px-0.5 text-foreground"
                              >
                                {part.text}
                              </mark>
                            ) : (
                              <span key={i}>{part.text}</span>
                            ),
                          )}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

/** Destaca ocorrências de `query` em `text` sem interpretar HTML. */
export function Highlighted({ text, query }: { text: string; query: string }) {
  const q = query.trim().toLowerCase();
  if (!q) return <>{text}</>;
  const index = text.toLowerCase().indexOf(q);
  if (index < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded-sm bg-[var(--md-mark-bg)] px-0.5 text-foreground">
        {text.slice(index, index + q.length)}
      </mark>
      {text.slice(index + q.length)}
    </>
  );
}
