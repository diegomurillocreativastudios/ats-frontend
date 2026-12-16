import { beforeEach, describe, expect, it, vi } from "vitest"

const getMock = vi.fn()

vi.mock("@/lib/api", () => ({
  apiClient: { get: (...args: unknown[]) => getMock(...args) },
}))

import {
  CandidateNotFoundError,
  getCandidateApplicationHistory,
  type CandidateApplicationHistoryItem,
} from "@/lib/api/candidate-application-history"

const item: CandidateApplicationHistoryItem = {
  applicationId: "app-1",
  vacancyId: "vac-1",
  vacancyTitle: "Dev",
  companyId: "co-1",
  companyName: "Acme",
  stageId: "st-1",
  stageName: "Entrevista",
  statusId: "ss-1",
  statusName: "En proceso",
  isWithdrawn: false,
  isDiscarded: false,
  isHired: false,
  source: "Recruiter",
  matchScore: 82,
  appliedAt: "2026-01-01T10:00:00Z",
  updatedAt: "2026-01-02T10:00:00Z",
  hiredAtUtc: null,
}

describe("getCandidateApplicationHistory", () => {
  beforeEach(() => {
    getMock.mockReset()
  })

  it("arma la URL correcta y devuelve el arreglo", async () => {
    getMock.mockResolvedValue([item])
    const result = await getCandidateApplicationHistory("abc 1")
    expect(getMock).toHaveBeenCalledWith(
      "/api/recruiter/candidates/abc%201/applications"
    )
    expect(result).toEqual([item])
  })

  it("devuelve [] cuando no hay aplicaciones", async () => {
    getMock.mockResolvedValue([])
    await expect(getCandidateApplicationHistory("x")).resolves.toEqual([])
  })

  it("convierte el 404 en CandidateNotFoundError", async () => {
    getMock.mockImplementation(async () => {
      throw Object.assign(new Error("Candidate not found."), { status: 404 })
    })
    await expect(getCandidateApplicationHistory("x")).rejects.toBeInstanceOf(
      CandidateNotFoundError
    )
  })

  it("propaga otros errores sin convertirlos", async () => {
    const boom = Object.assign(new Error("boom"), { status: 500 })
    getMock.mockImplementation(async () => {
      throw boom
    })
    await expect(getCandidateApplicationHistory("x")).rejects.toBe(boom)
  })
})
