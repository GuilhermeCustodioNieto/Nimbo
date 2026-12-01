import { expect, test } from "@playwright/test";
import { createNote, signUp, waitSaved } from "./helpers";

// PNG 1x1 válido
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test("anexa imagem, insere a referência e exibe no modo leitura", async ({ page }) => {
  await signUp(page);
  await createNote(page, "Com imagem");
  await page.locator(".cm-content").click();

  await page
    .getByTestId("attach-input")
    .setInputFiles({ name: "diagrama.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByText("Anexo enviado.")).toBeVisible({ timeout: 15_000 });
  await waitSaved(page);

  await page.getByRole("radio", { name: "Leitura" }).click();
  const img = page.locator(".nimbo-prose img");
  await expect(img).toHaveAttribute("src", /\/storage\/v1\/object\/sign\/attachments\//);
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(1);
});

test("rejeita tipo de arquivo não permitido", async ({ page }) => {
  await signUp(page);
  await createNote(page, "Sem anexo");
  await page.getByTestId("attach-input").setInputFiles({
    name: "malicioso.html",
    mimeType: "text/html",
    buffer: Buffer.from("<script>alert(1)</script>"),
  });
  await expect(page.getByText(/Tipo de arquivo não suportado/)).toBeVisible();
});
