import { describe, expect, it } from "vitest"

import {
  buildManualSearchResults,
  mapBankCandidateToMatchCard,
} from "@/lib/rrhh/manual-candidate-search"
import { getCandidateId } from "@/lib/rrhh/vacancy-pipeline-stats"

describe("mapBankCandidateToMatchCard", () => {
  it("maps nested bank payload to match-card fields", () => {
    const mapped = mapBankCandidateToMatchCard({
      id: "profile-1",
      document: { id: "doc-1", uploadedAt: "2026-10-27T18:34:00Z" },
      personalInfo: {
        name: "Ana Pérez",
        email: "ana@acme.com",
        phone: "70615725",
      },
      expectedSalaryUsd: 2500,
    })

    expect(mapped).toEqual(
      expect.objectContaining({
        candidateProfileId: "profile-1",
        candidateDocumentId: "doc-1",
        name: "Ana Pérez",
        email: "ana@acme.com",
        phone: "+503 7061 5725",
        uploadedAt: "2026-10-27T18:34:00Z",
        expectedSalaryUsd: 2500,
      })
    )
  })

  it("returns null when document id is missing", () => {
    expect(
      mapBankCandidateToMatchCard({
        id: "profile-1",
        personalInfo: { name: "Sin Doc" },
      })
    ).toBeNull()
  })

  it("reads flat documentId fallback and salary from personalInfo", () => {
    const mapped = mapBankCandidateToMatchCard({
      profileId: "profile-2",
      documentId: "doc-2",
      personalInfo: {
        name: "Bruno",
        ExpectedSalaryUsd: 1800,
      },
    })

    expect(mapped).toEqual(
      expect.objectContaining({
        candidateProfileId: "profile-2",
        candidateDocumentId: "doc-2",
        expectedSalaryUsd: 1800,
      })
    )
  })
})

describe("buildManualSearchResults", () => {
  const pool = [
    {
      candidateDocumentId: "doc-a",
      candidateProfileId: "p-a",
      name: "Ana Pérez",
      email: "ana@acme.com",
      phone: "+503 7000 0001",
    },
    {
      candidateDocumentId: "doc-b",
      candidateProfileId: "p-b",
      name: "Bruno Soto",
      email: "bruno@acme.com",
      phone: "+503 7000 0002",
    },
    {
      candidateDocumentId: "doc-c",
      candidateProfileId: "p-c",
      name: "Carla Díaz",
      email: "carla@acme.com",
      phone: "+503 7000 0003",
    },
  ]

  it("with empty query returns only selected sticky rows in selection order", () => {
    const selectedIds = new Set(["doc-c", "doc-a"])
    const results = buildManualSearchResults({
      pool,
      query: "",
      selectedIds,
      excludedKeys: new Set(),
    })

    expect(results.map((m, i) => getCandidateId(m, i))).toEqual([
      "doc-c",
      "doc-a",
    ])
  })

  it("keeps selected rows first then the rest of the server pool", () => {
    const selectedIds = new Set(["doc-b"])
    const results = buildManualSearchResults({
      pool,
      query: "server-already-filtered",
      selectedIds,
      excludedKeys: new Set(),
    })

    expect(results.map((m, i) => getCandidateId(m, i))).toEqual([
      "doc-b",
      "doc-a",
      "doc-c",
    ])
  })

  it("excludes people already in pipeline identity keys", () => {
    const results = buildManualSearchResults({
      pool,
      query: "Ana",
      selectedIds: new Set(),
      excludedKeys: new Set(["p-a", "doc-a"]),
    })

    expect(results.map((m, i) => getCandidateId(m, i))).toEqual([
      "doc-b",
      "doc-c",
    ])
  })

  it("does not re-filter the pool by email or phone locally", () => {
    const results = buildManualSearchResults({
      pool,
      query: "anything",
      selectedIds: new Set(),
      excludedKeys: new Set(),
    })

    expect(results).toHaveLength(3)
    expect(results.map((m, i) => getCandidateId(m, i))).toEqual([
      "doc-a",
      "doc-b",
      "doc-c",
    ])
  })
})
