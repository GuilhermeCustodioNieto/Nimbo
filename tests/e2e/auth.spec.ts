import { expect, test } from "@playwright/test";
import { logIn, logOut, signUp } from "./helpers";

test("rotas protegidas redirecionam para o login", async ({ page }) => {
  await page.goto("/vault");
  await expect(page).toHaveURL(/\/login\?next=%2Fvault/);
  await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
});

test("cadastro, logout e login", async ({ page }) => {
  const email = await signUp(page);
  await logOut(page);
  await page.goto("/vault");
  await expect(page).toHaveURL(/\/login/);
  await logIn(page, email);
  await expect(page.getByRole("tree", { name: "Arquivos do vault" })).toBeVisible();
});

test("login com senha errada mostra erro", async ({ page }) => {
  const email = await signUp(page);
  await logOut(page);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill("errada123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "E-mail ou senha incorretos" }),
  ).toBeVisible();
});

test("cadastro valida senha fraca", async ({ page }) => {
  await page.goto("/signup");
  await page.getByLabel("Nome").fill("X");
  await page.getByLabel("E-mail").fill("x@test.dev");
  await page.getByLabel("Senha").fill("curta");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByText("pelo menos 8 caracteres")).toBeVisible();
});

test("recuperação de senha confirma o envio sem revelar se o e-mail existe", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("E-mail").fill("ninguem@test.dev");
  await page.getByRole("button", { name: "Enviar link" }).click();
  await expect(page.getByRole("status")).toContainText("Se existir uma conta");
});
