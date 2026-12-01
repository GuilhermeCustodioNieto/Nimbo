import { type Page, expect } from "@playwright/test";

export const PASSWORD = "senha1234";

export function uniqueEmail(prefix = "e2e") {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@test.dev`;
}

export async function signUp(page: Page, name = "Usuária Teste") {
  const email = uniqueEmail();
  await page.goto("/signup");
  await page.getByLabel("Nome").fill(name);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Criar conta" }).click();
  await page.waitForURL(/\/vault/);
  await expect(page.getByRole("tree", { name: "Arquivos do vault" })).toBeVisible();
  return email;
}

export async function logIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(/\/vault/);
}

export async function logOut(page: Page) {
  await page.getByRole("button", { name: "Menu do usuário" }).first().click();
  await page.getByTestId("logout").click();
  await page.waitForURL(/\/login/);
}

/** Cria uma nota na raiz (ou na pasta selecionada pelo menu) e define o título. */
export async function createNote(page: Page, title: string) {
  await page.getByTestId("new-note").click();
  const titleInput = page.getByLabel("Título da nota");
  await expect(titleInput).toHaveValue(/Sem título/);
  await titleInput.fill(title);
  await titleInput.press("Enter");
  await expect(page.getByRole("treeitem", { name: title })).toBeVisible();
}

/** Insere texto no editor como uma única entrada (sem autocompletar de listas/colchetes). */
export async function typeInEditor(page: Page, text: string) {
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("Control+End");
  await page.keyboard.insertText(text);
}

export async function waitSaved(page: Page) {
  await expect(page.getByTestId("sync-status")).toHaveAttribute("data-status", "saved", {
    timeout: 15_000,
  });
}
