"use server";

import { env } from "@/lib/env";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  type AuthFormState,
  authErrorMessage,
  forgotPasswordSchema,
  loginSchema,
  resetPasswordSchema,
  signupSchema,
  toFieldErrors,
} from "./schemas";

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function loginAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const values = { email: field(formData, "email") };
  const parsed = loginSchema.safeParse({ ...values, password: field(formData, "password") });
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error), values };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: authErrorMessage(error.code), values };

  return { redirectTo: safeRedirectPath(field(formData, "next")) };
}

export async function signupAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const values = { displayName: field(formData, "displayName"), email: field(formData, "email") };
  const parsed = signupSchema.safeParse({ ...values, password: field(formData, "password") });
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error), values };

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.displayName },
      emailRedirectTo: `${env.siteUrl}/auth/confirm?next=/vault`,
    },
  });
  if (error) return { error: authErrorMessage(error.code), values };

  // Com confirmação de e-mail ativa não há sessão ainda.
  if (!data.session) {
    return {
      success: `Enviamos um link de confirmação para ${parsed.data.email}. Abra-o para ativar sua conta.`,
    };
  }
  return { redirectTo: "/vault" };
}

export async function forgotPasswordAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const values = { email: field(formData, "email") };
  const parsed = forgotPasswordSchema.safeParse(values);
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error), values };

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${env.siteUrl}/auth/confirm?next=/auth/reset-password`,
  });
  // Rate limit é o único erro relevante para o usuário; os demais não revelam se o e-mail existe.
  if (error?.code === "over_email_send_rate_limit" || error?.code === "over_request_rate_limit") {
    return { error: authErrorMessage(error.code), values };
  }
  return {
    success:
      "Se existir uma conta com este e-mail, você receberá um link para redefinir a senha em instantes.",
  };
}

export async function resetPasswordAction(
  _prev: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = resetPasswordSchema.safeParse({
    password: field(formData, "password"),
    confirm: field(formData, "confirm"),
  });
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims.sub) {
    return { error: "O link expirou. Solicite uma nova redefinição de senha." };
  }
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { error: authErrorMessage(error.code) };

  return { redirectTo: "/vault" };
}

/** Encerra a sessão (cookies). O cliente faz uma navegação completa para limpar a memória da página. */
export async function logoutAction(): Promise<void> {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut({ scope: "local" });
}
