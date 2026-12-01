import { AppError } from "@/lib/errors";
import type { SaveResult } from "@/features/vault/service";
import type { DraftStore } from "./drafts";

export type SyncStatus = "saved" | "dirty" | "saving" | "offline" | "error" | "conflict";

export interface SyncState {
  status: SyncStatus;
  /** Última versão confirmada pelo servidor. */
  version: number;
  /** Versão do servidor quando há conflito. */
  remoteVersion: number | null;
  lastSavedAt: number | null;
  errorMessage: string | null;
  /** Incrementa quando o conteúdo é substituído externamente (o editor deve recarregar). */
  revision: number;
}

export interface SyncOptions {
  noteId: string;
  version: number;
  content: string;
  save: (input: { id: string; content: string; expectedVersion: number }) => Promise<SaveResult>;
  drafts: DraftStore;
  debounceMs?: number;
  maxWaitMs?: number;
  maxRetryDelayMs?: number;
  onSaved?: (result: { version: number; updated_at: string; content: string }) => void;
}

/**
 * Controla o salvamento de UMA nota aberta:
 * - debounce com espera máxima durante digitação contínua;
 * - um save por vez; edições durante o save geram um novo save com a versão nova;
 * - retry com backoff exponencial em falhas de rede; tenta de novo ao voltar online;
 * - conflito (versão do servidor mudou) pausa o autosave até o usuário decidir;
 * - rascunho local em cada alteração, removido quando o servidor confirma.
 */
export class NoteSyncController {
  private readonly opts: Required<Omit<SyncOptions, "onSaved">> & Pick<SyncOptions, "onSaved">;
  private content: string;
  private savedContent: string;
  private state: SyncState;
  private listeners = new Set<(s: SyncState) => void>();
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private maxWaitTimer: ReturnType<typeof setTimeout> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retryAttempt = 0;
  private inFlight: Promise<void> | null = null;
  private disposed = false;

  constructor(options: SyncOptions) {
    this.opts = {
      debounceMs: 800,
      maxWaitMs: 5000,
      maxRetryDelayMs: 30_000,
      ...options,
    };
    this.content = options.content;
    this.savedContent = options.content;
    this.state = {
      status: "saved",
      version: options.version,
      remoteVersion: null,
      lastSavedAt: null,
      errorMessage: null,
      revision: 0,
    };
    if (typeof window !== "undefined") window.addEventListener("online", this.handleOnline);
  }

  get snapshot(): SyncState {
    return this.state;
  }

  get currentContent(): string {
    return this.content;
  }

  /** Lê o status sem o estreitamento de tipo do TS (o status muda durante awaits). */
  private currentStatus(): SyncStatus {
    return this.state.status;
  }

  get hasUnsavedChanges(): boolean {
    return this.content !== this.savedContent;
  }

  subscribe = (listener: (s: SyncState) => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private setState(patch: Partial<SyncState>) {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l(this.state);
  }

  /** Registra uma edição do usuário. */
  change(content: string) {
    if (this.disposed) return;
    this.content = content;
    void this.opts.drafts.put({
      noteId: this.opts.noteId,
      content,
      baseVersion: this.state.version,
      updatedAt: Date.now(),
    });
    if (this.state.status === "conflict") return;
    if (!this.hasUnsavedChanges) {
      this.clearTimers();
      if (this.state.status !== "saving") this.setState({ status: "saved" });
      return;
    }
    if (this.state.status !== "saving" && this.state.status !== "offline") {
      this.setState({ status: "dirty" });
    }
    this.schedule();
  }

  private schedule() {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => void this.flush(), this.opts.debounceMs);
    this.maxWaitTimer ??= setTimeout(() => void this.flush(), this.opts.maxWaitMs);
  }

  private clearTimers() {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    if (this.maxWaitTimer) clearTimeout(this.maxWaitTimer);
    this.debounceTimer = null;
    this.maxWaitTimer = null;
  }

  /** Salva imediatamente (troca de nota, aba oculta, Ctrl+S). Resolve quando não há save pendente. */
  async flush(): Promise<void> {
    this.clearTimers();
    if (this.disposed || this.state.status === "conflict") return;
    if (this.inFlight) {
      await this.inFlight;
      if (this.hasUnsavedChanges && this.currentStatus() !== "conflict") return this.flush();
      return;
    }
    if (!this.hasUnsavedChanges) return;
    this.inFlight = this.performSave();
    try {
      await this.inFlight;
    } finally {
      this.inFlight = null;
    }
    if (this.hasUnsavedChanges && this.state.status === "dirty") this.schedule();
  }

  private async performSave(): Promise<void> {
    const content = this.content;
    const expectedVersion = this.state.version;
    this.setState({ status: "saving", errorMessage: null });
    try {
      const result = await this.opts.save({ id: this.opts.noteId, content, expectedVersion });
      if (this.disposed) return;
      if (result.status === "conflict") {
        this.setState({ status: "conflict", remoteVersion: result.version });
        return;
      }
      this.retryAttempt = 0;
      this.savedContent = content;
      this.setState({
        status: this.content === content ? "saved" : "dirty",
        version: result.version,
        lastSavedAt: Date.now(),
      });
      if (this.content === content) void this.opts.drafts.delete(this.opts.noteId);
      this.opts.onSaved?.({ version: result.version, updated_at: result.updated_at, content });
    } catch (error) {
      if (this.disposed) return;
      const appError = error instanceof AppError ? error : null;
      const isNetwork =
        !appError ||
        appError.code === "network" ||
        (typeof navigator !== "undefined" && !navigator.onLine);
      if (
        appError?.code === "not_found" ||
        appError?.code === "unauthorized" ||
        appError?.code === "invalid"
      ) {
        this.setState({ status: "error", errorMessage: appError.message });
        return;
      }
      this.setState({
        status: isNetwork ? "offline" : "error",
        errorMessage: appError?.message ?? "Falha ao salvar.",
      });
      this.scheduleRetry();
    }
  }

  private scheduleRetry() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    const delay = Math.min(1000 * 2 ** this.retryAttempt, this.opts.maxRetryDelayMs);
    this.retryAttempt += 1;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      void this.flush();
    }, delay);
  }

  private handleOnline = () => {
    if (this.state.status === "offline" || this.state.status === "error") {
      this.retryAttempt = 0;
      void this.flush();
    }
  };

  // ── Resolução de conflito ───────────────────────────────────

  /** Mantém o conteúdo local, gravando-o sobre a versão remota informada (decisão consciente). */
  async resolveKeepMine(remoteVersion: number): Promise<void> {
    this.setState({ status: "dirty", version: remoteVersion, remoteVersion: null });
    this.savedContent = "\u0000"; // força o save mesmo se o texto coincidir
    await this.flush();
  }

  /** Descarta o conteúdo local e adota o do servidor. */
  resolveUseServer(serverContent: string, serverVersion: number) {
    this.clearTimers();
    this.content = serverContent;
    this.savedContent = serverContent;
    this.setState({
      status: "saved",
      version: serverVersion,
      remoteVersion: null,
      errorMessage: null,
      revision: this.state.revision + 1,
    });
    void this.opts.drafts.delete(this.opts.noteId);
  }

  dispose() {
    this.disposed = true;
    this.clearTimers();
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.listeners.clear();
    if (typeof window !== "undefined") window.removeEventListener("online", this.handleOnline);
  }
}
