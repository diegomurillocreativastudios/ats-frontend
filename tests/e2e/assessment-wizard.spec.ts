import { expect, test } from "@playwright/test"

import { loginAsDemoUser } from "./helpers/auth"
import { readE2EAuthState } from "./helpers/e2e-auth-state"

const e2eAuth = readE2EAuthState()

test.describe("Wizard de evaluaciones con IA desde la vacante (ATS-PR-003)", () => {
  test.beforeEach(async ({ page }) => {
    if (process.env.CI) {
      expect(
        e2eAuth.isAuthAvailable,
        e2eAuth.message || "Auth E2E no disponible en CI (fail-closed)",
      ).toBe(true)
    } else {
      test.skip(!e2eAuth.isAuthAvailable, e2eAuth.message)
    }
    await loginAsDemoUser(page)
  })

  test("camino feliz: vacante -> Pruebas -> wizard 5 pasos -> publicada", async ({ page }) => {
    await page.goto("/portal-rrhh/vacantes")
    const openVacancyCard = page
      .locator("article, li, [data-testid]")
      .filter({ has: page.locator('a[href^="/portal-rrhh/vacantes/"]') })
      .filter({ hasNotText: /cerrada|closed/i })
      .first()
    const targetLink =
      (await openVacancyCard.count()) > 0
        ? openVacancyCard.locator('a[href^="/portal-rrhh/vacantes/"]').first()
        : page.locator('a[href^="/portal-rrhh/vacantes/"]').first()
    await expect(targetLink).toBeVisible()
    await targetLink.click()

    const pruebasLink = page.locator('a[href$="/pruebas"]').first()
    await expect(pruebasLink).toBeVisible()
    await pruebasLink.click()

    await expect(page.getByRole("heading", { name: /pruebas de la vacante|vacancy assessments/i })).toBeVisible()

    const newAiLink = page.getByRole("link", { name: /nueva evaluación con ia|new ai assessment/i }).first()
    await expect(newAiLink).toBeVisible()
    await newAiLink.click()

    await page.waitForURL(/\/portal-rrhh\/vacantes\/[^/]+\/pruebas\/nueva\?draft=/)
    const draftId = new URL(page.url()).searchParams.get("draft") ?? "e2e-draft"

    // Paso 1: Contexto (asegurar seniority seleccionado)
    const senioritySelect = page.getByLabel(/seniority/i)
    await expect(senioritySelect).toBeVisible()
    if ((await senioritySelect.inputValue()) === "") {
      await senioritySelect.selectOption("Mid")
    }
    await page.getByRole("button", { name: /siguiente/i }).click()

    // Paso 2: Configuración
    await expect(page.getByRole("heading", { name: /qué debe medir|what should the assessment/i })).toBeVisible()
    await page.getByRole("button", { name: /siguiente/i }).click()

    // Paso 3: Resumen y generación (interceptar confirm para no depender de PR-006 en test/CI)
    await expect(page.getByRole("heading", { name: /revisa antes de generar|review before generating/i })).toBeVisible()

    let capturedDraftConfig: unknown = null
    await page.route("**/assessment-wizard/drafts/*/confirm", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          draft: {
            id: draftId,
            vacancyId: "e2e-vacancy",
            status: "Confirmed",
            currentStep: 4,
            config: capturedDraftConfig ?? {
              context: { name: "E2E Evaluación", roleTitle: "Developer", area: "TI", seniority: "Mid", language: "es", requirements: "", technicalSheet: "" },
              configuration: {
                competencies: [{ key: "sql", name: "SQL", weight: 100 }],
                allowedQuestionTypes: ["SingleChoice"],
                questionCount: 5,
                difficulty: "Medium",
                theoryPercent: 50,
                durationMinutes: 30,
                maxAttempts: 1,
                validityDays: 7,
                passingScorePercent: 60,
                shuffleQuestions: true,
                instructions: "",
              },
              application: { sendNow: false, autoAssign: false },
            },
            stepErrors: {},
            assessmentTestId: "e2e-test-1",
            generationRunId: "e2e-run-1",
            updatedAtUtc: new Date().toISOString(),
            updatedByUserId: "e2e-user",
          },
          test: {
            id: "e2e-test-1",
            title: "E2E Evaluación",
            type: "Technical",
            origin: "AiGenerated",
            status: "Draft",
            versionNumber: 1,
            questionCount: 5,
          },
        }),
      })
    })

    await page.route("**/assessment-wizard/drafts/*/publish", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          test: {
            id: "e2e-test-1",
            title: "E2E Evaluación",
            type: "Technical",
            origin: "AiGenerated",
            status: "Published",
            versionNumber: 1,
            questionCount: 5,
          },
          vacancyLinkId: "e2e-link-1",
        }),
      })
    })

    // Capturar último config si el endpoint GET está disponible
    const draftResponse = await page.request.get(`/api/bff/recruiter/assessment-wizard/drafts/${draftId}`).catch(() => null)
    if (draftResponse?.ok()) {
      const json = (await draftResponse.json()) as { config?: unknown }
      capturedDraftConfig = json.config ?? null
    }

    await page.getByRole("button", { name: /generar evaluación|generate assessment/i }).click()

    // Paso 4: Revisión y publicación
    await expect(page.getByRole("heading", { name: /revisa y publica|review and publish/i })).toBeVisible()
    await page.getByRole("button", { name: /aprobar y publicar|approve and publish/i }).click()

    // Paso 5: Aplicación
    await expect(page.getByRole("heading", { name: /enviar a candidatos|send to candidates/i })).toBeVisible()
  })
})
