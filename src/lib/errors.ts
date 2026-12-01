/** Erro de domínio com mensagem segura para exibir ao usuário. */
export class AppError extends Error {
  constructor(
    message: string,
    readonly code: string = "unknown",
    override readonly cause?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

interface PgLikeError {
  code?: string;
  message?: string;
  details?: string;
}

function isPgLike(value: unknown): value is PgLikeError {
  return typeof value === "object" && value !== null && "message" in value;
}

/** Converte erros do PostgREST/Postgres em mensagens amigáveis, sem detalhes internos. */
export function toAppError(
  error: unknown,
  fallback = "Não foi possível concluir a operação.",
): AppError {
  if (error instanceof AppError) return error;
  if (!isPgLike(error)) return new AppError(fallback, "unknown", error);

  const message = error.message ?? "";
  switch (error.code) {
    case "23505":
      return new AppError("Já existe um item com esse nome neste local.", "duplicate", error);
    case "23514":
      if (message.includes("folders_no_cycle") || message.includes("dentro de si")) {
        return new AppError(
          "Uma pasta não pode ser movida para dentro dela mesma.",
          "cycle",
          error,
        );
      }
      return new AppError("Nome inválido.", "invalid", error);
    case "23503":
      return new AppError("A pasta de destino não existe mais.", "missing_parent", error);
    case "P0002":
    case "PGRST116":
      return new AppError("Este item não existe mais.", "not_found", error);
    case "42501":
      return new AppError("Sua sessão expirou. Entre novamente.", "unauthorized", error);
    default:
      if (message.toLowerCase().includes("failed to fetch") || message.includes("NetworkError")) {
        return new AppError("Sem conexão com o servidor.", "network", error);
      }
      return new AppError(fallback, error.code ?? "unknown", error);
  }
}
