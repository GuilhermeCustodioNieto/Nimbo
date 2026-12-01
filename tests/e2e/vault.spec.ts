import { expect, test } from "@playwright/test";
import { createNote, logIn, logOut, signUp, typeInEditor, waitSaved } from "./helpers";

test("pastas e notas: criar, editar, salvar, recarregar, mover e excluir", async ({ page }) => {
  await signUp(page);

  // Criar pasta (entra em modo de renomear na hora)
  await page.getByTestId("new-folder").click();
  const rename = page.getByLabel("Novo nome");
  await expect(rename).toBeFocused();
  await rename.fill("Estudos");
  await rename.press("Enter");
  await expect(page.getByRole("treeitem", { name: "Estudos" })).toBeVisible();

  // Criar e editar nota
  await createNote(page, "Bases Matemáticas");
  await typeInEditor(
    page,
    "# Conjuntos\n\nUm **conjunto** é uma coleção. Veja [[Funções]] #UFABC\n",
  );
  await waitSaved(page);

  // Persistência após recarregar
  await page.reload();
  await expect(page.locator(".cm-content")).toContainText("Um conjunto é uma coleção");
  await expect(page.getByLabel("Título da nota")).toHaveValue("Bases Matemáticas");

  // Modo leitura renderiza Markdown
  await page.getByRole("radio", { name: "Leitura" }).click();
  await expect(page.locator(".nimbo-prose h1")).toHaveText("Conjuntos");
  await expect(page.locator(".nimbo-prose strong")).toHaveText("conjunto");
  await page.getByRole("radio", { name: "Live Preview" }).click();

  // Mover nota para a pasta
  await page.getByRole("treeitem", { name: "Bases Matemáticas" }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Mover para…" }).click();
  await page.getByRole("option", { name: "Estudos" }).click();
  const folder = page.getByRole("treeitem", { name: "Estudos" });
  await expect(folder).toHaveAttribute("aria-expanded", "true");
  await expect(
    page.locator('[role="group"] [role="treeitem"]', { hasText: "Bases Matemáticas" }),
  ).toBeVisible();

  // Busca por conteúdo
  await page.getByRole("button", { name: "Buscar" }).first().click();
  await page.getByLabel("Buscar notas").fill("coleção");
  await expect(page.getByRole("button", { name: /Bases Matemáticas/ })).toBeVisible();
  await page.getByRole("button", { name: "Arquivos" }).first().click();

  // Excluir nota
  await page.getByRole("treeitem", { name: "Bases Matemáticas" }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Excluir" }).click();
  await page.getByRole("button", { name: "Excluir" }).click();
  await expect(page.getByRole("treeitem", { name: "Bases Matemáticas" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("treeitem", { name: "Estudos" })).toBeVisible();
  await expect(page.getByRole("treeitem", { name: "Bases Matemáticas" })).toHaveCount(0);
});

test("isolamento: um usuário não vê nem abre notas de outro", async ({ page }) => {
  const emailA = await signUp(page, "Ana");
  await createNote(page, "Segredo da Ana");
  await typeInEditor(page, "conteúdo confidencial");
  await waitSaved(page);
  const noteUrl = page.url();
  await logOut(page);

  await signUp(page, "Bruno");
  await expect(page.getByRole("treeitem", { name: "Segredo da Ana" })).toHaveCount(0);
  // Tentar abrir a nota de A pela URL: o RLS não retorna nada e a aba é descartada.
  await page.goto(noteUrl.replace(/^https?:\/\/[^/]+/, ""));
  await expect(page.getByText("Nenhuma nota aberta")).toBeVisible();
  await expect(page.getByText("conteúdo confidencial")).toHaveCount(0);
  // Busca não encontra o conteúdo de A
  await page.getByRole("button", { name: "Buscar" }).first().click();
  await page.getByLabel("Buscar notas").fill("confidencial");
  await expect(page.getByText("Nenhum resultado.")).toBeVisible();
  await logOut(page);

  // A continua vendo a própria nota
  await logIn(page, emailA);
  await expect(page.getByRole("treeitem", { name: "Segredo da Ana" })).toBeVisible();
});

test("conflito entre duas abas não sobrescreve silenciosamente", async ({ browser }) => {
  const context = await browser.newContext();
  const page1 = await context.newPage();
  await signUp(page1);
  await createNote(page1, "Compartilhada");
  await typeInEditor(page1, "versão inicial");
  await waitSaved(page1);

  const page2 = await context.newPage();
  await page2.goto(page1.url());
  await expect(page2.locator(".cm-content")).toContainText("versão inicial");

  await typeInEditor(page1, " — editada na aba 1");
  await waitSaved(page1);

  await typeInEditor(page2, " — editada na aba 2");
  await expect(page2.getByRole("dialog", { name: "Conflito de edição" })).toBeVisible({
    timeout: 15_000,
  });
  await page2.getByRole("button", { name: /Salvar a minha como cópia/ }).click();
  await expect(page2.getByRole("treeitem", { name: "Compartilhada (conflito)" })).toBeVisible();

  await page1.reload();
  await expect(page1.locator(".cm-content")).toContainText("editada na aba 1");
  await expect(page1.locator(".cm-content")).not.toContainText("editada na aba 2");
  await context.close();
});

test("tema persiste na conta", async ({ page }) => {
  await signUp(page);
  await page.keyboard.press("Control+,");
  const saved = page.waitForResponse(
    (r) => r.url().includes("/rest/v1/user_settings") && r.request().method() === "PATCH",
  );
  await page.getByTestId("theme-crimson").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "crimson");
  expect((await saved).ok()).toBe(true);
  await page.keyboard.press("Escape");
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "crimson");
});
