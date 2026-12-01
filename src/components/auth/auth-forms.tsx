"use client";

import Link from "next/link";
import { useActionState, useEffect, useSyncExternalStore } from "react";
import {
  forgotPasswordAction,
  loginAction,
  resetPasswordAction,
  signupAction,
} from "@/features/auth/actions";
import type { AuthFormState } from "@/features/auth/schemas";
import { FormField, FormMessage, SubmitButton } from "./form-parts";

const initial: AuthFormState = {};

/** Navegação completa após login/cadastro/troca de senha (ver AuthFormState.redirectTo). */
function useHardRedirect(state: AuthFormState) {
  useEffect(() => {
    if (state.redirectTo) window.location.replace(state.redirectTo);
  }, [state.redirectTo]);
}

const noopSubscribe = () => () => {};

/** Lê a query string sem Suspense (no servidor, vazia): a página de login continua estática. */
function useLocationSearch() {
  return useSyncExternalStore(
    noopSubscribe,
    () => window.location.search,
    () => "",
  );
}

export function LoginForm() {
  const params = new URLSearchParams(useLocationSearch());
  const next = params.get("next") ?? "/vault";
  const linkError =
    params.get("error") === "link" ? "O link é inválido ou expirou. Tente novamente." : undefined;
  const [state, action] = useActionState(loginAction, initial);
  useHardRedirect(state);

  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage error={state.error ?? linkError} />
      <input type="hidden" name="next" value={next} />
      <FormField
        label="E-mail"
        name="email"
        type="email"
        autoComplete="email"
        required
        autoFocus
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <div className="space-y-1.5">
        <FormField
          label="Senha"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          error={state.fieldErrors?.password}
        />
        <div className="text-right">
          <Link
            href="/forgot-password"
            className="text-xs text-muted transition-colors hover:text-accent"
          >
            Esqueceu a senha?
          </Link>
        </div>
      </div>
      <SubmitButton>Entrar</SubmitButton>
    </form>
  );
}

export function SignupForm() {
  const [state, action] = useActionState(signupAction, initial);
  useHardRedirect(state);
  if (state.success) return <FormMessage success={state.success} />;
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage error={state.error} />
      <FormField
        label="Nome"
        name="displayName"
        autoComplete="name"
        required
        autoFocus
        defaultValue={state.values?.displayName}
        error={state.fieldErrors?.displayName}
      />
      <FormField
        label="E-mail"
        name="email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <FormField
        label="Senha"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        hint="Mínimo de 8 caracteres, com letras e números."
        error={state.fieldErrors?.password}
      />
      <SubmitButton>Criar conta</SubmitButton>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action] = useActionState(forgotPasswordAction, initial);
  if (state.success) return <FormMessage success={state.success} />;
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage error={state.error} />
      <FormField
        label="E-mail"
        name="email"
        type="email"
        autoComplete="email"
        required
        autoFocus
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <SubmitButton>Enviar link</SubmitButton>
    </form>
  );
}

export function ResetPasswordForm() {
  const [state, action] = useActionState(resetPasswordAction, initial);
  useHardRedirect(state);
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormMessage error={state.error} />
      <FormField
        label="Nova senha"
        name="password"
        type="password"
        autoComplete="new-password"
        required
        autoFocus
        hint="Mínimo de 8 caracteres, com letras e números."
        error={state.fieldErrors?.password}
      />
      <FormField
        label="Confirme a nova senha"
        name="confirm"
        type="password"
        autoComplete="new-password"
        required
        error={state.fieldErrors?.confirm}
      />
      <SubmitButton>Salvar nova senha</SubmitButton>
    </form>
  );
}
