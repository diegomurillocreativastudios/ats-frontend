import { describe, expect, it } from "vitest"

import {
  defaultDifficultyMixFor,
  difficultyMixTotal,
  fieldErrorsForStep,
  findInvalidDifficultyMixFields,
  initialStepForDraft,
  isBelowMinimumQuestions,
  isDifficultyMixValid,
  localizeFieldErrors,
  minimumQuestionCount,
  partialGeneration,
  isWeightTotalValid,
  suggestCompetencies,
  weightTotal,
  WIZARD_STEPS,
} from "@/lib/pruebas/assessment-wizard"

describe("assessment wizard logic (ATS-PR-003 FE)", () => {
  it("CAF6_HasFiveSteps", () => {
    expect(WIZARD_STEPS).toEqual(["context", "configuration", "summary", "review", "application"])
  })

  it("CAF6_OpensDraftOnTheStepItWasLeftAt", () => {
    expect(initialStepForDraft({ status: "InProgress", currentStep: 1 })).toBe("context")
    expect(initialStepForDraft({ status: "InProgress", currentStep: 2 })).toBe("configuration")
    expect(initialStepForDraft({ status: "InProgress", currentStep: 3 })).toBe("summary")
    expect(initialStepForDraft({ status: "Confirmed", currentStep: 3 })).toBe("review")
    expect(initialStepForDraft({ status: "Published", currentStep: 3 })).toBe("application")
  })

  it("CAF5_MapsBackendFieldErrorsToTheirStep", () => {
    const errors = [
      { field: "context.name", message: "Name is required." },
      { field: "configuration.competencies", message: "Weights must add up to 100." },
      { field: "configuration.maxAttempts", message: "Must be between 1 and 5." },
    ]
    expect(fieldErrorsForStep(errors, "context")).toEqual({ name: "Name is required." })
    expect(fieldErrorsForStep(errors, "configuration")).toEqual({
      competencies: "Weights must add up to 100.",
      maxAttempts: "Must be between 1 and 5.",
    })
  })

  it("CAF5_WeightTotalIsLiveAndToleratesRounding", () => {
    expect(weightTotal([{ weight: 40 }, { weight: 35 }, { weight: 25 }])).toBe(100)
    expect(isWeightTotalValid([{ weight: 50 }, { weight: 49.995 }])).toBe(true)
    expect(isWeightTotalValid([{ weight: 50 }, { weight: 40 }])).toBe(false)
    expect(isWeightTotalValid([])).toBe(false)
  })

  it("CAF3_SuggestsCompetenciesFromVacancyRequirementsSummingTo100", () => {
    const suggested = suggestCompetencies("SQL, Python, Airflow")
    expect(suggested.map((c) => c.name)).toEqual(["SQL", "Python", "Airflow"])
    expect(suggested.every((c) => c.fromRequirements)).toBe(true)
    expect(weightTotal(suggested)).toBe(100)
    expect(new Set(suggested.map((c) => c.key)).size).toBe(3)
    expect(suggestCompetencies("")).toEqual([])
    expect(suggestCompetencies("a, b, c, d, e, f").length).toBe(4)
  })

  it("CAF3_SuggestedCompetencyDropsTheRequiredLevel", () => {
    const suggested = suggestCompetencies("Cloud: AWS / Azure (Intermedio), Administración de bases de datos (Avanzado)")
    expect(suggested.map((c) => c.name)).toEqual(["Cloud: AWS / Azure", "Administración de bases de datos"])
    expect(suggested[1].key).toBe("administracion-de-bases-de-datos")
  })
})

describe("assessment wizard logic (ATS-PR-004 FE)", () => {
  it("CAF4_MinQuestionsPerCompetency", () => {
    const two = [{ key: "sql" }, { key: "python" }]
    expect(minimumQuestionCount(two)).toBe(2)
    expect(isBelowMinimumQuestions(1, two)).toBe(true)
    expect(isBelowMinimumQuestions(2, two)).toBe(false)
    expect(isBelowMinimumQuestions(null, two)).toBe(false)
    expect(isBelowMinimumQuestions(1, [])).toBe(false)
  })

  it("CAF5_PartialGenerationNotice", () => {
    expect(partialGeneration(9, 10)).toEqual({ generated: 9, requested: 10 })
    expect(partialGeneration(10, 10)).toBeNull()
    expect(partialGeneration(3, null)).toBeNull()
  })
})

describe("assessment wizard logic (ATS-PR-006 FE)", () => {
  it("validates per-competency difficulty mix sum and bounds", () => {
    expect(isDifficultyMixValid(null)).toBe(true)
    expect(isDifficultyMixValid(undefined)).toBe(true)
    expect(isDifficultyMixValid({ easyPercent: 0, mediumPercent: 30, hardPercent: 70 })).toBe(true)
    expect(difficultyMixTotal({ easyPercent: 20, mediumPercent: 30, hardPercent: 50 })).toBe(100)
    expect(isDifficultyMixValid({ easyPercent: 20, mediumPercent: 30, hardPercent: 40 })).toBe(false)
    expect(isDifficultyMixValid({ easyPercent: -10, mediumPercent: 60, hardPercent: 50 })).toBe(false)
    expect(isDifficultyMixValid({ easyPercent: 110, mediumPercent: 0, hardPercent: -10 })).toBe(false)
  })

  it("derives default difficulty mix from global difficulty", () => {
    expect(defaultDifficultyMixFor("Easy")).toEqual({ easyPercent: 100, mediumPercent: 0, hardPercent: 0 })
    expect(defaultDifficultyMixFor("Medium")).toEqual({ easyPercent: 0, mediumPercent: 100, hardPercent: 0 })
    expect(defaultDifficultyMixFor("Hard")).toEqual({ easyPercent: 0, mediumPercent: 0, hardPercent: 100 })
    expect(defaultDifficultyMixFor(null)).toEqual({ easyPercent: 0, mediumPercent: 100, hardPercent: 0 })
  })

  it("finds invalid competency difficulty mix fields and localizes backend errors", () => {
    const fields = findInvalidDifficultyMixFields([
      { key: "sql", name: "SQL", weight: 60, difficultyMix: { easyPercent: 20, mediumPercent: 30, hardPercent: 50 } },
      { key: "etl", name: "ETL", weight: 40, difficultyMix: { easyPercent: 20, mediumPercent: 20, hardPercent: 20 } },
    ])
    expect(fields).toEqual(["competencies[1].difficultyMix"])

    const localized = localizeFieldErrors(
      { "competencies[1].difficultyMix": "raw" },
      (key) => `localized:${key}`,
    )
    expect(localized).toEqual({ "competencies[1].difficultyMix": "localized:competencyDifficultyMix" })
  })
})
