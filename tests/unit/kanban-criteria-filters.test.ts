import { describe, expect, it } from "vitest"
import {
  EMPTY_KANBAN_CRITERIA_FILTERS,
  buildKanbanCriteriaSearchParams,
  countActiveKanbanCriteria,
  kanbanCriteriaTone,
  readCriteriaMatch,
  readKanbanCriteriaFromUrl,
  writeKanbanCriteriaToUrl,
} from "@/lib/vacancies/kanban-criteria-filters"

describe("buildKanbanCriteriaSearchParams", () => {
  it("no manda nada cuando no hay criterios activos", () => {
    expect(buildKanbanCriteriaSearchParams(EMPTY_KANBAN_CRITERIA_FILTERS).toString()).toBe("")
    expect(
      buildKanbanCriteriaSearchParams({
        ...EMPTY_KANBAN_CRITERIA_FILTERS,
        countryCode: "  ",
        salaryNearVacancy: false,
        languages: ["", " "],
      }).toString()
    ).toBe("")
  })

  it("convierte el porcentaje a 0-1 y repite languages", () => {
    const params = buildKanbanCriteriaSearchParams({
      countryCode: "sv",
      salaryNearVacancy: true,
      minScorePercent: 60,
      minYearsExperience: 3,
      languages: ["ingles", "frances"],
      educationLevel: "University",
    })
    expect(params.get("countryCode")).toBe("SV")
    expect(params.get("salaryNearVacancy")).toBe("true")
    expect(params.get("minScore")).toBe("0.6")
    expect(params.get("minYearsExperience")).toBe("3")
    expect(params.getAll("languages")).toEqual(["ingles", "frances"])
    expect(params.get("educationLevel")).toBe("University")
  })

  it("acepta 0 como valor válido de score y experiencia", () => {
    const params = buildKanbanCriteriaSearchParams({
      ...EMPTY_KANBAN_CRITERIA_FILTERS,
      minScorePercent: 0,
      minYearsExperience: 0,
    })
    expect(params.get("minScore")).toBe("0")
    expect(params.get("minYearsExperience")).toBe("0")
  })
})

describe("url persistence", () => {
  it("hace round-trip y conserva otros parámetros", () => {
    const filters = {
      countryCode: "SV",
      salaryNearVacancy: true,
      minScorePercent: 60,
      minYearsExperience: 2,
      languages: ["ingles"],
      educationLevel: "Technical" as const,
    }
    const url = writeKanbanCriteriaToUrl(new URLSearchParams("candidato=abc"), filters)
    expect(url.get("candidato")).toBe("abc")
    expect(readKanbanCriteriaFromUrl(url)).toEqual(filters)
    expect(
      writeKanbanCriteriaToUrl(url, EMPTY_KANBAN_CRITERIA_FILTERS).toString()
    ).toBe("candidato=abc")
  })

  it("ignora un educationLevel desconocido", () => {
    expect(readKanbanCriteriaFromUrl(new URLSearchParams("kfEdu=Wizard")).educationLevel).toBe("")
  })
})

describe("criteriaMatch", () => {
  it("devuelve null sin criterios y filtra claves desconocidas", () => {
    expect(readCriteriaMatch({ criteriaMatch: null })).toBeNull()
    expect(readCriteriaMatch({})).toBeNull()
    const match = readCriteriaMatch({
      criteriaMatch: { matchedCount: 2, totalCount: 4, matchedCriteria: ["country", "x", "salary"] },
    })
    expect(match).toEqual({ matchedCount: 2, totalCount: 4, matchedCriteria: ["country", "salary"] })
    expect(kanbanCriteriaTone(match!)).toBe("some")
    expect(kanbanCriteriaTone({ matchedCount: 4, totalCount: 4, matchedCriteria: [] })).toBe("all")
    expect(kanbanCriteriaTone({ matchedCount: 0, totalCount: 4, matchedCriteria: [] })).toBe("none")
  })

  it("cuenta criterios activos", () => {
    expect(countActiveKanbanCriteria({ ...EMPTY_KANBAN_CRITERIA_FILTERS, languages: ["ingles"], salaryNearVacancy: true })).toBe(2)
  })
})
