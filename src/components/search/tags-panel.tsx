"use client";

import { useQuery } from "@tanstack/react-query";
import { Hash } from "lucide-react";
import { useMemo, useState } from "react";
import { Spinner } from "@/components/ui/spinner";
import { getTagCounts } from "@/features/knowledge/service";
import { queryKeys } from "@/features/vault/hooks";
import { useWorkspace } from "@/features/workspace/store";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

export function TagsPanel() {
  const searchFor = useWorkspace((s) => s.searchFor);
  const [filter, setFilter] = useState("");
  const { data, isLoading } = useQuery({
    queryKey: queryKeys.tags,
    queryFn: () => getTagCounts(getSupabaseBrowserClient()),
  });

  const tags = useMemo(() => {
    const q = filter.trim().toLowerCase().replace(/^#/, "");
    return (data ?? []).filter((t) => !q || t.name.toLowerCase().includes(q));
  }, [data, filter]);

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-border p-3">
        <input
          type="search"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder="Filtrar tags…"
          aria-label="Filtrar tags"
          className="h-9 w-full rounded-md border border-border-strong bg-background px-3 text-sm outline-none placeholder:text-subtle focus:border-accent focus:ring-3 focus:ring-accent-soft"
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
        {isLoading && (
          <div className="flex justify-center py-8 text-subtle">
            <Spinner />
          </div>
        )}
        {!isLoading && tags.length === 0 && (
          <p className="px-3 py-8 text-center text-sm text-subtle">
            {data?.length
              ? "Nenhuma tag encontrada."
              : "Nenhuma tag ainda. Escreva #tag em uma nota."}
          </p>
        )}
        <ul>
          {tags.map((t) => {
            const slash = t.name.lastIndexOf("/");
            return (
              <li key={t.name}>
                <button
                  type="button"
                  onClick={() => searchFor("", t.name)}
                  className="flex h-8 w-full items-center gap-2 rounded-md px-2.5 text-left text-sm text-muted transition-colors hover:bg-hover hover:text-foreground"
                >
                  <Hash className="size-3.5 shrink-0 text-subtle" />
                  <span className="truncate">
                    {slash > 0 && <span className="text-subtle">{t.name.slice(0, slash + 1)}</span>}
                    {t.name.slice(slash + 1)}
                  </span>
                  <span className="ml-auto rounded-full bg-surface-2 px-1.5 text-[11px] text-subtle tabular-nums">
                    {t.note_count}
                  </span>
                </button>
              </li>
            );
          })}
          {/* tags hierárquicas (#area/sub) aparecem com o prefixo esmaecido */}
        </ul>
      </div>
    </div>
  );
}
