import { test, expect } from "@playwright/test"

const CODIGO = "codigo-e2e-nos-dois-xyz"

test("código certo leva ao Início", async ({ page }) => {
  await page.goto("/")
  await expect(page).toHaveURL(/\/entrar$/)
  await page.getByRole("radio", { name: /Fernanda/ }).click()
  await page.getByLabel("Código do casal").fill(CODIGO)
  await page.getByRole("button", { name: "Entrar como Fernanda" }).click()
  await expect(page.getByRole("heading", { name: "Início" })).toBeVisible()
})

test("código errado mostra o erro", async ({ page }) => {
  await page.goto("/entrar")
  await page.getByLabel("Código do casal").fill("errado")
  await page.getByRole("button", { name: "Entrar como Fernando" }).click()
  await expect(page.getByText("Código não confere. Confira com Fernanda.")).toBeVisible()
})

test("Ajustes: sair volta para Quem é você", async ({ page }) => {
  await page.goto("/entrar")
  await page.getByLabel("Código do casal").fill(CODIGO)
  await page.getByRole("button", { name: "Entrar como Fernando" }).click()
  await page.goto("/ajustes")
  await expect(page.getByText("Avisos de pagamento")).toBeVisible()
  await page.getByRole("button", { name: /Trocar aparelho/ }).click()
  await expect(page.getByRole("heading", { name: "Quem é você?" })).toBeVisible()
})
