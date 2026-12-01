import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/lib/errors";
import type { SaveResult } from "@/features/vault/service";
import type { Draft, DraftStore } from "./drafts";
import { NoteSyncController } from "./sync-controller";

function memoryDrafts() {
  const map = new Map<string, Draft>();
  const store: DraftStore = {
    get: async (id) => map.get(id),
    put: async (d) => void map.set(d.noteId, d),
    delete: async (id) => void map.delete(id),
  };
  return { map, store };
}

/** Servidor falso com versionamento otimista. */
function fakeServer(initial = { content: "", version: 1 }) {
  const server = { ...initial };
  const save = vi.fn(
    async (input: {
      id: string;
      content: string;
      expectedVersion: number;
    }): Promise<SaveResult> => {
      if (input.expectedVersion !== server.version) {
        return { status: "conflict", version: server.version, updated_at: "t" };
      }
      if (input.content !== server.content) server.version += 1;
      server.content = input.content;
      return { status: "saved", version: server.version, updated_at: "t" };
    },
  );
  return { server, save };
}

describe("NoteSyncController", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("salva após o debounce e limpa o rascunho", async () => {
    const { server, save } = fakeServer();
    const drafts = memoryDrafts();
    const c = new NoteSyncController({
      noteId: "n",
      version: 1,
      content: "",
      save,
      drafts: drafts.store,
    });

    c.change("a");
    c.change("ab");
    expect(c.snapshot.status).toBe("dirty");
    expect(drafts.map.get("n")?.content).toBe("ab");

    await vi.advanceTimersByTimeAsync(799);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);

    expect(save).toHaveBeenCalledTimes(1);
    expect(server.content).toBe("ab");
    expect(c.snapshot).toMatchObject({ status: "saved", version: 2 });
    expect(drafts.map.has("n")).toBe(false);
    c.dispose();
  });

  it("respeita a espera máxima durante digitação contínua", async () => {
    const { save } = fakeServer();
    const c = new NoteSyncController({
      noteId: "n",
      version: 1,
      content: "",
      save,
      drafts: memoryDrafts().store,
    });
    for (let i = 0; i < 12; i++) {
      c.change(`x${i}`);
      await vi.advanceTimersByTimeAsync(500);
    }
    expect(save).toHaveBeenCalledTimes(1);
    c.dispose();
  });

  it("edições durante um save geram novo save com a versão atualizada", async () => {
    const { server, save } = fakeServer();
    let release!: () => void;
    save.mockImplementationOnce(async (input) => {
      await new Promise<void>((r) => (release = r));
      server.version += 1;
      server.content = input.content;
      return { status: "saved", version: server.version, updated_at: "t" };
    });
    const c = new NoteSyncController({
      noteId: "n",
      version: 1,
      content: "",
      save,
      drafts: memoryDrafts().store,
    });

    c.change("1");
    const first = c.flush();
    c.change("12");
    release();
    await first;
    expect(c.snapshot.status).toBe("dirty");

    await vi.advanceTimersByTimeAsync(800);
    expect(server.content).toBe("12");
    expect(c.snapshot).toMatchObject({ status: "saved", version: 3 });
    c.dispose();
  });

  it("detecta conflito e não sobrescreve até o usuário decidir", async () => {
    const { server, save } = fakeServer({ content: "base", version: 1 });
    const c = new NoteSyncController({
      noteId: "n",
      version: 1,
      content: "base",
      save,
      drafts: memoryDrafts().store,
    });

    // Outra sessão salvou antes.
    server.content = "remoto";
    server.version = 2;

    c.change("local");
    await c.flush();
    expect(c.snapshot).toMatchObject({ status: "conflict", remoteVersion: 2 });
    expect(server.content).toBe("remoto");

    // Novas edições não disparam save enquanto em conflito.
    c.change("local 2");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(server.content).toBe("remoto");

    await c.resolveKeepMine(2);
    expect(server.content).toBe("local 2");
    expect(c.snapshot).toMatchObject({ status: "saved", version: 3 });
    c.dispose();
  });

  it("resolveUseServer adota o conteúdo remoto", async () => {
    const { save } = fakeServer();
    const drafts = memoryDrafts();
    const c = new NoteSyncController({
      noteId: "n",
      version: 1,
      content: "",
      save,
      drafts: drafts.store,
    });
    c.change("local");
    c.resolveUseServer("remoto", 5);
    expect(c.currentContent).toBe("remoto");
    expect(c.snapshot).toMatchObject({ status: "saved", version: 5 });
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).not.toHaveBeenCalled();
    c.dispose();
  });

  it("fica offline em falha de rede e tenta de novo com backoff", async () => {
    const { server, save } = fakeServer();
    save.mockRejectedValueOnce(new AppError("Sem conexão", "network"));
    save.mockRejectedValueOnce(new AppError("Sem conexão", "network"));
    const c = new NoteSyncController({
      noteId: "n",
      version: 1,
      content: "",
      save,
      drafts: memoryDrafts().store,
    });

    c.change("texto");
    await c.flush();
    expect(c.snapshot.status).toBe("offline");

    await vi.advanceTimersByTimeAsync(1000); // 1ª retentativa (falha)
    expect(save).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(2000); // 2ª retentativa (sucesso)
    expect(save).toHaveBeenCalledTimes(3);
    expect(server.content).toBe("texto");
    expect(c.snapshot.status).toBe("saved");
    c.dispose();
  });

  it("não tenta de novo em erros definitivos", async () => {
    const { save } = fakeServer();
    save.mockRejectedValue(new AppError("Este item não existe mais.", "not_found"));
    const c = new NoteSyncController({
      noteId: "n",
      version: 1,
      content: "",
      save,
      drafts: memoryDrafts().store,
    });
    c.change("x");
    await c.flush();
    expect(c.snapshot).toMatchObject({
      status: "error",
      errorMessage: "Este item não existe mais.",
    });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(save).toHaveBeenCalledTimes(1);
    c.dispose();
  });

  it("voltar ao conteúdo salvo cancela o save pendente", async () => {
    const { save } = fakeServer({ content: "a", version: 1 });
    const c = new NoteSyncController({
      noteId: "n",
      version: 1,
      content: "a",
      save,
      drafts: memoryDrafts().store,
    });
    c.change("ab");
    c.change("a");
    expect(c.snapshot.status).toBe("saved");
    await vi.advanceTimersByTimeAsync(6000);
    expect(save).not.toHaveBeenCalled();
    c.dispose();
  });
});
