import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AuthFormState } from "@/features/auth/schemas";

const signupAction = vi.fn<(prev: AuthFormState, data: FormData) => Promise<AuthFormState>>();

vi.mock("@/features/auth/actions", () => ({
  loginAction: vi.fn(async () => ({ error: "E-mail ou senha incorretos." })),
  signupAction: (prev: AuthFormState, data: FormData) => signupAction(prev, data),
  forgotPasswordAction: vi.fn(async () => ({
    success: "Se existir uma conta com este e-mail, você receberá um link.",
  })),
  resetPasswordAction: vi.fn(async () => ({
    fieldErrors: { confirm: "As senhas não coincidem." },
  })),
}));

const { ForgotPasswordForm, LoginForm, ResetPasswordForm, SignupForm } =
  await import("./auth-forms");

describe("formulários de autenticação", () => {
  it("login mostra o erro retornado pela action", async () => {
    render(<LoginForm />);
    await userEvent.type(screen.getByLabelText("E-mail"), "a@b.com");
    await userEvent.type(screen.getByLabelText("Senha"), "x");
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("E-mail ou senha incorretos.");
  });

  it("cadastro exibe erros por campo e preserva os valores", async () => {
    signupAction.mockResolvedValueOnce({
      fieldErrors: { password: "A senha precisa ter pelo menos 8 caracteres." },
      values: { displayName: "Ana", email: "ana@x.com" },
    });
    render(<SignupForm />);
    await userEvent.type(screen.getByLabelText("Nome"), "Ana");
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    expect(
      await screen.findByText("A senha precisa ter pelo menos 8 caracteres."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Senha")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("E-mail")).toHaveValue("ana@x.com");
  });

  it("cadastro com confirmação por e-mail mostra a mensagem de sucesso", async () => {
    signupAction.mockResolvedValueOnce({
      success: "Enviamos um link de confirmação para ana@x.com.",
    });
    render(<SignupForm />);
    await userEvent.click(screen.getByRole("button", { name: "Criar conta" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Enviamos um link de confirmação");
  });

  it("recuperação de senha mostra confirmação genérica", async () => {
    render(<ForgotPasswordForm />);
    await userEvent.type(screen.getByLabelText("E-mail"), "a@b.com");
    await userEvent.click(screen.getByRole("button", { name: "Enviar link" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Se existir uma conta");
  });

  it("redefinição valida a confirmação", async () => {
    render(<ResetPasswordForm />);
    await userEvent.click(screen.getByRole("button", { name: "Salvar nova senha" }));
    expect(await screen.findByText("As senhas não coincidem.")).toBeInTheDocument();
  });
});
