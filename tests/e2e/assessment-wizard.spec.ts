import { expect, test } from "@playwright/test"

import { loginAsDemoUser } from "./helpers/auth"
import { readE2EAuthState } from "./helpers/e2e-auth-state"

const e2eAuth = readE2EAuthState()

const FALLBACK_CONFIG = {
  context: {
    name: "E2E Evaluación",
    roleTitle: "Developer",
    area: "TI",
    seniority: "Mid",
    language: "es",
    requirements: "",
    technicalSheet: "",
  },
  configuration: {
    competencies: [{ key: "sql", name: "SQL", weight: 100 }],
    allowedQuestionTypes: ["SingleChoice" as const],
    questionCount: 5,
    difficulty: "Medium" as const,
    theoryPercent: 50,
    durationMinutes: 30,
    maxAttempts: 1,
    validityDays: 7,
    passingScorePercent: 60,
    shuffleQuestions: true,
    instructions: "",
    generationNotes: null,
  },
  application: { sendNow: false, autoAssign: false },
}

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

  test("camino feliz: vacante -> Pruebas -> wizard -> publicada", async ({ page }) => {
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

    // The sidebar also links to /portal-rrhh/pruebas (evaluation dashboard).
    // Target the vacancy action, whose name is unique.
    const pruebasLink = page
      .getByRole("link", {
        name: /ver y crear las pruebas de esta vacante|view and create the assessments for this vacancy/i,
      })
      .first()
    await expect(pruebasLink).toBeVisible()
    await pruebasLink.click()

    await expect(page.getByRole("heading", { name: /pruebas de la vacante|vacancy assessments/i })).toBeVisible()

    const newAiLink = page.getByRole("link", { name: /nueva evaluación con ia|new ai assessment/i }).first()
    await expect(newAiLink).toBeVisible()
    await newAiLink.click()

    await page.waitForURL(/\/portal-rrhh\/vacantes\/[^/]+\/pruebas\/nueva\?draft=/)
    const draftId = new URL(page.url()).searchParams.get("draft") ?? "e2e-draft"

    // Prefer the live draft config for mocks; fall back if the GET is unavailable.
    let config = FALLBACK_CONFIG
    const draftResponse = await page.request.get(`/api/bff/recruiter/assessment-wizard/drafts/${draftId}`).catch(() => null)
    if (draftResponse?.ok()) {
      const json = (await draftResponse.json()) as { config?: typeof FALLBACK_CONFIG }
      if (json.config) config = json.config
    }

    // Intercept generation/summary/publish before leaving Paso 2 so CI never depends on PR-006.
    await page.route("**/assessment-wizard/drafts/*/summary", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          draftId,
          isConfirmed: false,
          configHash: "e2e-config-hash",
          name: config.context.name,
          roleTitle: config.context.roleTitle,
          area: config.context.area,
          seniority: config.context.seniority,
          language: config.context.language,
          allowedQuestionTypes: config.configuration.allowedQuestionTypes,
          questionCount: config.configuration.questionCount,
          difficulty: config.configuration.difficulty,
          theoryPercent: config.configuration.theoryPercent,
          durationMinutes: config.configuration.durationMinutes,
          maxAttempts: config.configuration.maxAttempts,
          validityDays: config.configuration.validityDays,
          passingScorePercent: config.configuration.passingScorePercent,
          shuffleQuestions: config.configuration.shuffleQuestions,
          hasGenerationNotes: false,
          competencies: config.configuration.competencies.map((item) => ({
            ...item,
            questionCount: config.configuration.questionCount,
            theoryCount: 0,
            difficultyMix: null,
            difficultySource: "global",
          })),
          suggestions: [],
          durationEstimate: null,
        }),
      })
    })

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
            config,
            stepErrors: {},
            assessmentTestId: "e2e-test-1",
            generationRunId: null,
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
          generationRunId: null,
        }),
      })
    })

    await page.route("**/assessment-wizard/drafts/*/publish", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          draft: {
            id: draftId,
            vacancyId: "e2e-vacancy",
            status: "Published",
            currentStep: 5,
            config,
            stepErrors: {},
            assessmentTestId: "e2e-test-1",
            generationRunId: null,
            updatedAtUtc: new Date().toISOString(),
            updatedByUserId: "e2e-user",
          },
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

    await page.route("**/assessments/tests/e2e-test-1**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          test: {
            id: "e2e-test-1",
            title: "E2E Evaluación",
            description: "",
            kind: "technical",
            lifecycleStatus: "draft",
            draftVersion: 1,
            createdAt: new Date().toISOString(),
          },
          openDraft: {
            id: "e2e-version-1",
            testId: "e2e-test-1",
            versionNumber: 1,
            instructions: "",
            durationMinutes: 30,
            maxAttempts: 1,
            questionIds: ["e2e-q-1"],
          },
          versions: [],
          currentQuestions: [
            {
              id: "e2e-q-1",
              kind: "true_false",
              prompt: "E2E pregunta",
              points: 1,
              correct: true,
            },
          ],
        }),
      })
    })

    // Paso 1: Contexto (asegurar seniority seleccionado)
    const senioritySelect = page.getByLabel(/seniority/i)
    await expect(senioritySelect).toBeVisible()
    if ((await senioritySelect.inputValue()) === "") {
      await senioritySelect.selectOption("Mid")
    }
    await page.getByRole("button", { name: /^(siguiente|next):/i }).click()

    // Paso 2: Competencias. El peso es un deslizador que siempre suma 100 %.
    // Con una sola competencia queda en 100 % y el control se deshabilita.
    // Sin competencias válidas el backend rechaza steps/2/complete.
    await expect(page.getByRole("heading", { name: /qué debe medir|what should the assessment/i })).toBeVisible()

    const competencyRows = page.locator("#wizard-competencies li")
    while ((await competencyRows.count()) > 0) {
      await competencyRows.first().getByRole("button", { name: /quitar|remove/i }).click()
    }
    await page.getByRole("button", { name: /agregar competencia|add competency/i }).click()
    // Role + anchored name: getByLabel(/competencia 1/) also matches weight + remove.
    await page.getByRole("textbox", { name: /^(competencia|competency) 1$/i }).fill("SQL")
    await expect(page.getByRole("slider", { name: /^(peso de|weight of) sql$/i })).toHaveValue("100")

    // Competencias y dificultad comparten el paso 2 del backend: el POST ocurre al salir de dificultad.
    await page.getByRole("button", { name: /^(siguiente|next):/i }).click()
    await expect(
      page.getByRole("heading", { name: /qué tan difícil debe ser|how hard should it be/i }),
    ).toBeVisible()
    const medium = page
      .getByRole("radiogroup", { name: /dificultad general|overall difficulty/i })
      .getByRole("radio", { name: /^media|^medium/i })
    if ((await medium.getAttribute("aria-checked")) !== "true") {
      await medium.click()
    }

    const completeStep2 = page.waitForResponse(
      (response) =>
        /\/assessment-wizard\/drafts\/[^/]+\/steps\/2\/complete(?:\?|$)/.test(response.url()) &&
        response.request().method() === "POST",
      { timeout: 20_000 },
    )
    await page.getByRole("button", { name: /^(siguiente|next):/i }).click()
    const step2Response = await completeStep2
    expect(
      step2Response.ok(),
      `complete step 2 failed: HTTP ${step2Response.status()}`,
    ).toBeTruthy()

    // Refresh mock config after step-2 save so confirm/publish see competencies.
    const savedDraft = await page.request.get(`/api/bff/recruiter/assessment-wizard/drafts/${draftId}`).catch(() => null)
    if (savedDraft?.ok()) {
      const json = (await savedDraft.json()) as { config?: typeof FALLBACK_CONFIG }
      if (json.config) config = json.config
    }

    // Paso 3: Resumen (EN copy is "Check before generating", not "Review…")
    await expect(
      page.getByRole("heading", { name: /revisa antes de generar|check before generating/i }),
    ).toBeVisible()

    const generateButton = page.getByRole("button", { name: /generar evaluación|generate assessment/i })
    await expect(generateButton).toBeEnabled({ timeout: 15_000 })
    await generateButton.click()

    // Paso 4: Revisión y publicación
    await expect(page.getByRole("heading", { name: /revisa y publica|review and publish/i })).toBeVisible()
    await page.getByRole("button", { name: /aprobar y publicar|approve and publish/i }).click()

    // Paso 5: Aplicación
    await expect(page.getByRole("heading", { name: /enviar a candidatos|send to candidates/i })).toBeVisible()
  })
})
