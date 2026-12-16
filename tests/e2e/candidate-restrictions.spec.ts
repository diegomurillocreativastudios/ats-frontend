import { expect, test, type Page } from "@playwright/test"
import { loginAsDemoUser } from "./helpers/auth"
import { readE2EAuthState } from "./helpers/e2e-auth-state"

/**
 * docs/candidate-restrictions.md (ats-backend) — flujo principal de punta a punta:
 * CA-29, CA-33, CA-37, CA-38 (lista y pipeline). Necesita API y FE corriendo con datos demo.
 */

const e2eAuth = readE2EAuthState()

test.describe("Candidatos restringidos E2E", () => {
  test.beforeEach(async ({ page }) => {
    if (process.env.CI) {
      expect(e2eAuth.isAuthAvailable, e2eAuth.message || "Auth E2E no disponible en CI (fail-closed)").toBe(true)
    } else {
      test.skip(!e2eAuth.isAuthAvailable, e2eAuth.message)
    }
    await loginAsDemoUser(page)
  })

  async function restrictWithConduct(page: Page) {
    const dialog = page.getByRole("dialog", { name: "Restringir candidato" })
    await dialog.getByLabel("Motivo").selectOption({ label: "Conducta" })
    await dialog.getByLabel("Nota (opcional)").fill(`E2E ${Date.now()}`)
    await dialog.getByRole("button", { name: "Restringir" }).click()
    await expect(page.getByText("Candidato restringido").first()).toBeVisible()
  }

  async function unrestrictFromRestrictedView(page: Page, name: string) {
    await page.getByRole("link", { name: "Restringidos" }).first().click()
    await expect(page).toHaveURL(/\/portal-rrhh\/candidatos\/restringidos/)
    const row = page.getByRole("row", { name: new RegExp(name) }).first()
    await expect(row).toBeVisible()
    await row.getByRole("button", { name: "Quitar restricción" }).click()
    const dialog = page.getByRole("dialog", { name: "Quitar restricción" })
    await dialog.getByRole("button", { name: "Quitar restricción" }).click()
    await expect(page.getByText("Restricción quitada").first()).toBeVisible()
  }

  test("lista: restringir oculta, aparece en Restringidos y al quitarla vuelve", async ({ page }) => {
    await page.goto("/portal-rrhh/candidatos")
    const firstRow = page.locator("tbody tr").first()
    await expect(firstRow).toBeVisible()
    // La fila se llama "Candidato {name}", sin dos puntos. El nombre sale del botón.
    const restrictButton = firstRow.getByRole("button", { name: /^Restringir a / })
    await expect(restrictButton).toBeVisible()
    const name =
      (await restrictButton.getAttribute("aria-label"))?.replace(/^Restringir a\s+/, "") ?? ""
    expect(name).not.toBe("")

    await restrictButton.click()
    await restrictWithConduct(page)
    await expect(page.locator("tbody tr", { hasText: name })).toHaveCount(0)

    await unrestrictFromRestrictedView(page, name)

    await page.goto("/portal-rrhh/candidatos")
    await page.getByRole("searchbox").first().fill(name)
    await expect(page.locator("tbody tr", { hasText: name }).first()).toBeVisible()
  })

  test("pipeline: restringir desde la tarjeta la quita del tablero", async ({ page }) => {
    await page.goto("/portal-rrhh/vacantes")
    const vacancyLink = page.locator('a[href^="/portal-rrhh/vacantes/"]').first()
    test.skip((await vacancyLink.count()) === 0, "Sin vacantes demo")
    await vacancyLink.click()

    const card = page.locator("[data-testid=pipeline-card]").first()
    test.skip((await card.count()) === 0, "Vacante sin candidatos en el pipeline")
    const name = (await card.getAttribute("data-candidate-name")) ?? ""

    await card.getByRole("button", { name: `Restringir a ${name}` }).click()
    await restrictWithConduct(page)
    await expect(page.locator(`[data-testid=pipeline-card][data-candidate-name="${name}"]`)).toHaveCount(0)

    await unrestrictFromRestrictedView(page, name)
  })
})
