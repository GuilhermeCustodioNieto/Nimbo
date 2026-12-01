import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { SyncState } from "@/features/notes/sync-controller";
import { SyncIndicator } from "./sync-indicator";

const base: SyncState = {
  status: "saved",
  version: 1,
  remoteVersion: null,
  lastSavedAt: null,
  errorMessage: null,
  revision: 0,
};

describe("SyncIndicator", () => {
  it.each([
    ["saved", "Salvo"],
    ["saving", "Salvando…"],
    ["offline", "Offline"],
    ["conflict", "Conflito"],
    ["error", "Erro ao salvar"],
  ] as const)("mostra o estado %s", (status, label) => {
    render(
      <TooltipProvider>
        <SyncIndicator state={{ ...base, status }} />
      </TooltipProvider>,
    );
    const el = screen.getByRole("status");
    expect(el).toHaveAttribute("data-status", status);
    expect(el).toHaveTextContent(label);
  });
});
