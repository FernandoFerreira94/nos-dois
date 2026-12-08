import { test, expect, type Page } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"

const CODIGO = "codigo-e2e-nos-dois-xyz"
const nbsp = (s: string) => s.replace(/ /g, "[\\s\\u00a0]")

async function entrar(page: Page, pessoa: "fernando" | "fernanda" = "fernando") {
  await page.goto("/entrar")
  await page.evaluate(([c, p]) => localStorage.setItem("nd-sessao", JSON.stringify({ codigo: c, pessoa: p })), [CODIGO, pessoa])
}

test.beforeAll(async ({ request }) => {
  await request.post("/__e2e/zerar")
})

test("Início de dezembro com os totais reais", async ({ page }) => {
  await entrar(page)
  await page.goto("/?mes=2026-12")
  await expect(page.getByTestId("total")).toHaveText(new RegExp(nbsp("R\\$ 737,24")))
  await expect(page.getByText(new RegExp(nbsp("Pago R\\$ 170,24")))).toBeVisible()
  await expect(page.getByText(new RegExp(nbsp("Fernando deve para Fernanda R\\$ 56,62")))).toBeVisible()
  await page.getByRole("button", { name: "Próximo mês" }).click()
  await expect(page.getByTestId("total")).toHaveText(new RegExp(nbsp("R\\$ 897,13")))
})

test("chave Pix da Fernanda editada em Ajustes fica salva", async ({ page }) => {
  await entrar(page)
  await page.goto("/ajustes")
  const campo = page.getByLabel("Chave Pix de Fernanda")
  await expect(campo).toHaveValue("fernanda@exemplo.com")
  await campo.fill("11999998888")
  await page.getByRole("button", { name: "Salvar chaves" }).click()
  await expect(page.getByRole("status").filter({ hasText: "Chaves Pix salvas" })).toBeAttached()
  await page.reload()
  await expect(page.getByLabel("Chave Pix de Fernanda")).toHaveValue("11999998888")
})

test("nova conta aparece em Contas como Pendente", async ({ page }) => {
  await entrar(page)
  await page.goto("/nova?mes=2026-12")
  await page.getByLabel("Valor", { exact: true }).fill("5000")
  await page.getByLabel("Descrição").fill("Mercado")
  // Padrão: sem dividir e quem paga é quem está logado.
  await expect(page.getByRole("switch", { name: "Dividir com Fernanda" })).not.toBeChecked()
  await expect(page.getByRole("radio", { name: /Fernando/ }).first()).toBeChecked()
  await page.getByRole("button", { name: "Salvar conta" }).click()
  await expect(page).toHaveURL(/\/contas\?mes=2026-12/)
  const linha = page.getByRole("button", { name: /^Mercado\b/ })
  await expect(linha).toContainText(/R\$\s50,00/)
  await expect(linha).toContainText("Pendente")
})

test("pagar parte do Nubank mostra o que falta e avisa a Fernanda", async ({ page, request }) => {
  await entrar(page)
  await page.goto("/contas?mes=2026-12")
  await page.getByRole("button", { name: /^Nubank\b/ }).click()
  const valor = page.getByLabel("Valor pago")
  await valor.fill("3000")
  await page.getByRole("button", { name: /Confirmar pagamento/ }).click()
  await expect(page.getByRole("button", { name: /^Nubank\b/ })).toContainText(/Falta R\$\s37,00/)
  const avisos = await (await request.get("/__e2e/avisos")).json()
  expect(avisos.map((a: { aviso: { titulo: string } }) => a.aviso.titulo)).toContain("Fernando pagou Nubank")
})

test("fechar dezembro leva fixas e parcelas para janeiro", async ({ page }) => {
  await entrar(page)
  await page.goto("/resumo?mes=2026-12")
  await page.getByRole("button", { name: "Fechar dezembro" }).click()
  await page.getByRole("button", { name: "Fechar mês" }).click()
  await expect(page.getByText("Dezembro fechado").first()).toBeVisible()
  await page.goto("/contas?mes=2027-01")
  await page.getByRole("radio", { name: "Todas" }).click() // o Empréstimo é da Fernanda
  await expect(page.getByRole("button", { name: /^Empréstimo\b/ })).toContainText("parcela 4 de 10")
})

test("código trocado num aparelho configurado volta para Quem é você", async ({ page }) => {
  await page.goto("/entrar")
  await page.evaluate(() => localStorage.setItem("nd-sessao", JSON.stringify({ codigo: "velho", pessoa: "fernanda" })))
  await page.goto("/")
  await expect(page.getByRole("heading", { name: "Quem é você?" })).toBeVisible()
  expect(await page.evaluate(() => localStorage.getItem("nd-sessao"))).toBeNull()
})

for (const modo of ["dark", "light"] as const) {
  for (const rota of ["/entrar", "/?mes=2026-12", "/contas?mes=2026-12", "/nova?mes=2026-12", "/resumo?mes=2026-12", "/ajustes"]) {
    test(`acessível e sem rolagem lateral: ${rota} (${modo})`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: modo, reducedMotion: "reduce" })
      if (rota !== "/entrar") await entrar(page)
      await page.goto(rota)
      await page.waitForLoadState("networkidle")
      await page.waitForTimeout(300)
      const r = await new AxeBuilder({ page: page as never }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze()
      expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([])
      const largura = await page.evaluate(() => document.documentElement.scrollWidth)
      expect(largura).toBeLessThanOrEqual(390)
    })
  }
}

test("conta parcelada: o total vira parcelas e a conta dividida mostra a parte de cada um", async ({ page }) => {
  await entrar(page)
  await page.goto("/nova?mes=2026-12")
  // Escolhe o mês pelo próprio formulário: dezembro → março.
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Próximo mês" }).click()
  await page.getByLabel("Valor", { exact: true }).fill("400000")
  await page.getByLabel("Descrição").fill("Lava-louças")
  await page.getByRole("button", { name: /Repetir/ }).click()
  await page.getByRole("radio", { name: /Parcelada/ }).click()
  await page.getByRole("switch", { name: "Dividir com Fernanda" }).click()
  await expect(page.getByText(new RegExp(nbsp("10x de R\\$ 400,00")))).toBeVisible()
  await page.screenshot({ path: ".screens/nova-parcelada.png", fullPage: true })
  await page.getByRole("button", { name: "Salvar conta" }).click()
  await expect(page).toHaveURL(/\/contas\?mes=2027-03/)
  const linha = page.getByRole("button", { name: /^Lava-louças\b/ })
  // Cada um fica com a sua parte: R$ 200,00 por parcela para o Fernando e o mesmo para a Fernanda.
  await expect(linha).toContainText(new RegExp(nbsp("R\\$ 200,00")))
  await expect(linha).toContainText("parcela 1 de 10")
  await expect(linha).toContainText(new RegExp(nbsp("parte de R\\$ 400,00")))
  await page.getByRole("radio", { name: /Fernanda/ }).click()
  const dela = page.getByRole("button", { name: /^Lava-louças\b/ })
  await expect(dela).toContainText(new RegExp(nbsp("R\\$ 200,00")))
  await expect(dela).toContainText("só Fernanda paga")
})

test("nova conta já marcada como paga", async ({ page }) => {
  await entrar(page)
  await page.goto("/nova?mes=2027-04")
  await page.getByLabel("Valor", { exact: true }).fill("1000")
  await page.getByLabel("Descrição").fill("Padaria")
  await page.getByRole("switch", { name: /Já (está paga|paguei)/ }).click()
  await page.getByRole("button", { name: "Salvar conta" }).click()
  await expect(page).toHaveURL(/\/contas\?mes=2027-04/)
  await expect(page.getByRole("button", { name: /^Padaria\b/ })).toContainText("Pago")
})

test("tema: trocar para claro e escuro em Ajustes e lembrar depois de recarregar", async ({ page }) => {
  await entrar(page)
  await page.goto("/ajustes")
  const escuro = () => page.evaluate(() => document.documentElement.classList.contains("dark"))
  await page.getByRole("radio", { name: "Claro" }).click()
  expect(await escuro()).toBe(false)
  await page.reload()
  expect(await escuro()).toBe(false)
  await expect(page.getByRole("radio", { name: "Claro" })).toBeChecked()
  await page.getByRole("radio", { name: "Escuro" }).click()
  expect(await escuro()).toBe(true)
  await page.reload()
  expect(await escuro()).toBe(true)
  await page.getByRole("radio", { name: "Aparelho" }).click()
})

test("conta dividida: cada um vê e paga só a sua parte, no próprio login", async ({ page }) => {
  await entrar(page) // Fernando
  await page.goto("/nova?mes=2027-06")
  await page.getByLabel("Valor", { exact: true }).fill("400000")
  await page.getByLabel("Descrição").fill("Robô elétrico")
  await page.getByRole("switch", { name: "Dividir com Fernanda" }).click()
  await expect(page.getByText("Quem paga", { exact: true })).toHaveCount(0) // dividida: cada um paga a sua parte
  await page.getByRole("button", { name: "Salvar conta" }).click()
  await expect(page).toHaveURL(/\/contas\?mes=2027-06/)
  const dele = page.getByRole("button", { name: /^Robô elétrico\b/ })
  await expect(dele).toContainText(new RegExp(nbsp("R\\$ 2.000,00")))
  await expect(dele).toContainText(new RegExp(nbsp("parte de R\\$ 4.000,00")))
  await expect(dele).toContainText("Toque para marcar como paga")
  // A parte da Fernanda aparece só para ver: sem botão de pagar.
  await page.getByRole("radio", { name: /Fernanda/ }).click()
  const dela = page.getByRole("button", { name: /^Robô elétrico\b/ })
  await expect(dela).toContainText("só Fernanda paga")
  await expect(dela).not.toContainText("Toque para marcar como paga")

  // A Fernanda entra no celular dela e paga a parte dela.
  await entrar(page, "fernanda")
  await page.goto("/contas?mes=2027-06")
  const minha = page.getByRole("button", { name: /^Robô elétrico\b/ })
  await expect(minha).toContainText(new RegExp(nbsp("R\\$ 2.000,00")))
  await minha.click()
  await page.getByRole("button", { name: /Confirmar pagamento/ }).click()
  await expect(page.getByRole("button", { name: /^Robô elétrico\b/ })).toContainText("Pago")
})

test("conta apontada para a Fernanda: os dois veem quem criou e só ela paga", async ({ page, request }) => {
  await entrar(page) // Fernando
  await page.goto("/nova?mes=2027-07")
  await page.getByLabel("Valor", { exact: true }).fill("15000")
  await page.getByLabel("Descrição").fill("Farmácia")
  await page.getByRole("radio", { name: /Fernanda/ }).first().click()
  await expect(page.getByText("Vai para a lista de Fernanda, com o seu nome.")).toBeVisible()
  await page.screenshot({ path: ".screens/nova-apontada.png", fullPage: true })
  await page.getByRole("button", { name: "Salvar conta" }).click()
  await expect(page).toHaveURL(/\/contas\?mes=2027-07/)
  await page.getByRole("radio", { name: /Fernanda/ }).click()
  const dele = page.getByRole("button", { name: /^Farmácia\b/ })
  await expect(dele).toContainText("você criou · só Fernanda paga")
  await expect(dele).not.toContainText("Toque para marcar como paga")
  const avisos = (await (await request.get("/__e2e/avisos")).json()) as { aviso: { titulo: string } }[]
  expect(avisos.map((a) => a.aviso.titulo)).toContain("Fernando pôs Farmácia para você pagar")

  await entrar(page, "fernanda")
  await page.goto("/?mes=2027-07")
  // Fixas e parcelas de outros meses também chegam a julho: a lista do Início pode vir resumida.
  const verTodas = page.getByRole("button", { name: /^Ver todas/ })
  if (await verTodas.isVisible()) await verTodas.click()
  await expect(page.getByRole("button", { name: /^Farmácia criada por Fernando/ })).toBeVisible()
  await page.screenshot({ path: ".screens/inicio-apontada.png", fullPage: true })
  await page.goto("/contas?mes=2027-07")
  const dela = page.getByRole("button", { name: /^Farmácia\b/ })
  await expect(dela).toContainText("criada por Fernando")
  await dela.click()
  await page.getByRole("button", { name: /Confirmar pagamento/ }).click()
  await expect(page.getByRole("button", { name: /^Farmácia\b/ })).toContainText("Pago")
})

test("trocar o mês depois de digitar a descrição não sai da tela", async ({ page }) => {
  await entrar(page)
  await page.goto("/nova?mes=2027-08")
  await page.getByLabel("Valor", { exact: true }).fill("1500")
  await page.getByLabel("Descrição").fill("Farmácia")
  await page.getByRole("button", { name: "Próximo mês" }).click()
  await page.getByRole("button", { name: "Mês anterior" }).click()
  await page.getByRole("button", { name: "Próximo mês" }).click()
  await expect(page).toHaveURL(/\/nova/)
  await expect(page.getByText(/Setembro/)).toBeVisible()
  await expect(page.getByLabel("Descrição")).toHaveValue("Farmácia")
})

test("conta particular: só eu vejo, numa aba separada das contas do casal", async ({ page }) => {
  await entrar(page) // Fernando
  // A aba Particular já diz que a conta é particular: o "+" abre a Nova conta assim, sem chave.
  await page.goto("/contas?mes=2027-09")
  await page.getByRole("radio", { name: /Particular/ }).click()
  await page.getByRole("link", { name: "Nova conta" }).click()
  await expect(page).toHaveURL(/particular=1/)
  await page.getByLabel("Valor", { exact: true }).fill("9900")
  await page.getByLabel("Descrição").fill("Academia")
  await expect(page.getByText("Conta particular.")).toBeVisible()
  await expect(page.getByRole("switch", { name: /Dividir|particular/i })).toHaveCount(0)
  await expect(page.getByText("Quem paga", { exact: true })).toHaveCount(0)
  await page.screenshot({ path: ".screens/nova-particular.png", fullPage: true })
  await page.getByRole("button", { name: "Salvar conta" }).click()
  await expect(page).toHaveURL(/\/contas\?mes=2027-09/)
  await expect(page.getByRole("button", { name: /^Academia\b/ })).toHaveCount(0) // fora de "Minhas"
  await page.getByRole("radio", { name: /Particular/ }).click()
  await expect(page.getByRole("button", { name: /^Academia\b/ })).toContainText(new RegExp(nbsp("R\\$ 99,00")))
  await page.waitForTimeout(600)
  await page.screenshot({ path: ".screens/contas-particular.png", fullPage: true })
  await page.goto("/?mes=2027-09")
  await expect(page.getByRole("heading", { name: "Suas particulares" })).toBeVisible()

  await entrar(page, "fernanda")
  await page.goto("/contas?mes=2027-09")
  await page.getByRole("radio", { name: "Todas" }).click()
  await expect(page.getByRole("button", { name: /^Academia\b/ })).toHaveCount(0)
  await page.getByRole("radio", { name: /Particular/ }).click()
  await expect(page.getByRole("button", { name: /^Academia\b/ })).toHaveCount(0)
})

test("pagar com um toque no Início e desfazer", async ({ page }) => {
  await request_zerar(page)
  await entrar(page)
  await page.goto("/?mes=2026-12")
  await page.getByRole("button", { name: /^Pagar Nubank/ }).click()
  await expect(page.getByText("Nubank paga", { exact: false }).first()).toBeVisible()
  await expect(page.getByRole("button", { name: /^Pagar Nubank/ })).toHaveCount(0)
  await page.getByRole("button", { name: "Desfazer" }).click()
  await expect(page.getByRole("button", { name: /^Pagar Nubank/ })).toBeVisible()
})

test("nova conta: repetir uma conta recente preenche tudo", async ({ page }) => {
  await request_zerar(page)
  await entrar(page)
  await page.goto("/nova?mes=2027-01")
  await page.getByRole("button", { name: /^Débito/ }).click()
  await expect(page.getByLabel("Descrição")).toHaveValue("Débito")
  await expect(page.getByLabel("Valor", { exact: true })).toHaveValue(/57,00/)
})

async function request_zerar(page: Page) {
  await page.request.post("/__e2e/zerar")
}

test("pagou por engano: na edição volta para não paga", async ({ page }) => {
  await entrar(page)
  await page.goto("/nova?mes=2027-09")
  await page.getByLabel("Valor", { exact: true }).fill("4500")
  await page.getByLabel("Descrição").fill("Padaria")
  await page.getByLabel("Já está paga").click()
  const criada = page.waitForResponse((r) => r.url().endsWith("/api/contas") && r.request().method() === "POST")
  await page.getByRole("button", { name: "Salvar conta" }).click()
  const { id } = (await (await criada).json()) as { id: string }
  await expect(page.getByRole("button", { name: /^Padaria\b/ })).toContainText("Pago")
  await page.goto(`/nova?mes=2027-09&editar=${id}`)
  await expect(page.getByText(/Paga · R\$/)).toBeVisible()
  await page.screenshot({ path: ".screens/editar-paga.png", fullPage: true })
  await page.getByRole("button", { name: "Marcar como não paga" }).click()
  await expect(page.getByText("Padaria voltou para não paga").first()).toBeVisible()
  await page.goto("/contas?mes=2027-09")
  await expect(page.getByRole("button", { name: /^Padaria\b/ })).toContainText("Pendente")
})
