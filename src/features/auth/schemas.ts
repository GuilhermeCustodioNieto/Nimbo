import { z } from "zod";

const email = z.email("Informe um e-mail válido.").trim().toLowerCase().max(254);

export const passwordSchema = z
  .string()
  .min(8, "A senha precisa ter pelo menos 8 caracteres.")
  .max(72, "A senha pode ter no máximo 72 caracteres.")
  .regex(/[A-Za-z]/, "A senha precisa conter letras.")
  .regex(/\d/, "A senha precisa conter números.");

export const loginSchema = z.object({
  email,
  password: z.string().min(1, "Informe a senha.").max(72),
});

export const signupSchema = z.object({
  displayName: z.string().trim().min(1, "Informe seu nome.").max(80),
  email,
  password: passwordSchema,
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    message: "As senhas não coincidem.",
    path: ["confirm"],
  });

export type FieldErrors = Partial<Record<string, string>>;

export interface AuthFormState {
  error?: string;
  success?: string;
  /**
   * Destino após sucesso. O cliente navega com recarga completa (window.location) para que
   * nenhum estado da página anterior (formulários, notas de outro usuário) fique em memória —
   * o App Router preserva rotas visitadas ocultas.
   */
  redirectTo?: string;
  fieldErrors?: FieldErrors;
  values?: Record<string, string>;
}

export function toFieldErrors(error: z.ZodError): FieldErrors {
  const result: FieldErrors = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    result[key] ??= issue.message;
  }
  return result;
}

/** Traduz erros do Supabase Auth sem expor detalhes internos. */
export function authErrorMessage(code: string | undefined): string {
  switch (code) {
    case "invalid_credentials":
      return "E-mail ou senha incorretos.";
    case "email_not_confirmed":
      return "Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.";
    case "user_already_exists":
    case "email_exists":
      return "Já existe uma conta com este e-mail.";
    case "weak_password":
      return "Senha fraca. Use letras e números, com pelo menos 8 caracteres.";
    case "over_request_rate_limit":
    case "over_email_send_rate_limit":
      return "Muitas tentativas. Aguarde alguns minutos e tente novamente.";
    case "same_password":
      return "A nova senha precisa ser diferente da atual.";
    case "signup_disabled":
      return "Novos cadastros estão desativados.";
    default:
      return "Não foi possível concluir. Tente novamente em instantes.";
  }
}
