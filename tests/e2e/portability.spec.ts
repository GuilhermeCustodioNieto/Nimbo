import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { unzipSync, strFromU8 } from "fflate";
import { signUp } from "./helpers";

test("importa Markdown e exporta o vault em .zip", async ({ page }) => {
  await signUp(page);
  await page.keyboard.press("Control+,");
  await page.getByRole("button", { name: "Importar e exportar" }).click();

  await page.getByTestId("import-input").setInputFiles([
    {
      name: "Aula 1.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("# Aula 1\n\nLink para [[Aula 2]] #curso\n"),
    },
    {
      name: "Aula 2.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("---\ntags: [curso]\n---\nConteúdo da aula 2"),
    },
  ]);
  await expect(page.getByText(/Importado: 2 notas/)).toBeVisible({ timeout: 20_000 });

  const downloadPromise = page.waitForEvent("download");
  await page.getByTestId("export-vault").click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^nimbo-vault-\d{4}-\d{2}-\d{2}\.zip$/);
  const files = unzipSync(new Uint8Array(readFileSync((await download.path())!)));
  expect(Object.keys(files).sort()).toEqual(["Aula 1.md", "Aula 2.md"]);
  expect(strFromU8(files["Aula 2.md"]!)).toBe("---\ntags: [curso]\n---\nConteúdo da aula 2");

  // Links e backlinks foram resolvidos após a importação
  await page.keyboard.press("Escape");
  await page.getByRole("treeitem", { name: "Aula 2" }).click();
  await page.getByRole("button", { name: "Alternar painel de links" }).click();
  const panel = page.getByRole("complementary", { name: "Painel da nota" });
  await expect(panel.getByRole("button", { name: /^Aula 1/ })).toBeVisible();
});
