import { describe, expect, it } from "vitest"

import {
  buildActiveLinkedVersionOptions,
  buildAssignmentCandidateRows,
  canAssignFromLink,
  defaultExpiresAtYmd,
  expiresAtIsoFromYmd,
  isAllowedAttemptsValid,
  isExpiresAtValid,
} from "@/lib/pruebas/assignments"
import { MOCK_IDS, MOCK_NOW, createMockFixtures } from "@/lib/pruebas/mock-fixtures"

describe("buildActiveLinkedVersionOptions", () => {
  it("includes only active links for the vacancy", () => {
    const store = createMockFixtures()
    const options = buildActiveLinkedVersionOptions(
      MOCK_IDS.vacancyOpen,
      store.links,
      store.tests,
      store.versions,
    )
    const ids = options.map((item) => item.versionId)

    expect(ids).toEqual([MOCK_IDS.versionTechnicalV1])
    expect(ids).not.toContain(MOCK_IDS.versionPsychoV1)
  })
})

describe("canAssignFromLink", () => {
  it("allows the active technical link on an open vacancy", () => {
    const store = createMockFixtures()
    const link = store.links.find((item) => item.id === MOCK_IDS.linkActive)!
    const vacancy = store.vacancies.find((item) => item.id === link.vacancyId)
    const version = store.versions.find((item) => item.id === link.testVersionId)
    const test = version
      ? store.tests.find((item) => item.id === version.testId)
      : undefined

    expect(canAssignFromLink({ link, vacancy, version, test })).toBe(true)
  })

  it("rejects an inactive link", () => {
    const store = createMockFixtures()
    const link = {
      ...store.links.find((item) => item.id === MOCK_IDS.linkActive)!,
      active: false,
    }
    const vacancy = store.vacancies.find((item) => item.id === link.vacancyId)
    const version = store.versions.find((item) => item.id === link.testVersionId)
    const test = version
      ? store.tests.find((item) => item.id === version.testId)
      : undefined

    expect(canAssignFromLink({ link, vacancy, version, test })).toBe(false)
  })
})

describe("buildAssignmentCandidateRows", () => {
  it("keeps only evaluation-stage applications and classifies eligibility", () => {
    const store = createMockFixtures()
    const rows = buildAssignmentCandidateRows({
      vacancyId: MOCK_IDS.vacancyOpen,
      testVersionId: MOCK_IDS.versionTechnicalV1,
      applications: store.applications,
      candidates: store.candidates,
      vacancies: store.vacancies,
      links: store.links,
      tests: store.tests,
      versions: store.versions,
      assignments: store.assignments,
      stages: store.stages,
    })

    const byId = new Map(rows.map((row) => [row.applicationId, row]))
    expect(rows.map((row) => row.applicationId).sort()).toEqual(
      [
        MOCK_IDS.appMaria,
        MOCK_IDS.appSofia,
        MOCK_IDS.appAna,
        MOCK_IDS.appLucia,
        MOCK_IDS.appNora,
      ].sort(),
    )
    expect(byId.get(MOCK_IDS.appSofia)?.isEligible).toBe(true)
    expect(byId.get(MOCK_IDS.appNora)?.isEligible).toBe(true)
    expect(byId.get(MOCK_IDS.appMaria)?.reason).toBe("duplicate_assignment")
    expect(byId.has(MOCK_IDS.appCarlos)).toBe(false)
  })
})

describe("assignment expiry helpers", () => {
  it("defaults to 14 days after the provided now", () => {
    expect(defaultExpiresAtYmd(MOCK_NOW)).toBe("2026-10-27")
    expect(expiresAtIsoFromYmd("2026-10-27", MOCK_NOW)).toBe(
      "2026-10-27T18:00:00.000Z",
    )
    expect(isExpiresAtValid("2026-10-27", MOCK_NOW)).toBe(true)
    expect(isExpiresAtValid("2026-10-12", MOCK_NOW)).toBe(false)
    expect(isAllowedAttemptsValid(1)).toBe(true)
    expect(isAllowedAttemptsValid(0)).toBe(false)
  })
})
