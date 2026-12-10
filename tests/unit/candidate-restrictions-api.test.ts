import { beforeEach, describe, expect, it, vi } from "vitest"

/**
 * docs/candidate-restrictions.md (ats-backend) — cliente API de restricciones.
 * Soporta CA-31, CA-33, CA-36, CA-39, CA-42 y CA-45.
 */

const getMock = vi.fn()
const postMock = vi.fn()
const patchMock = vi.fn()

vi.mock("@/lib/api", () => ({
  apiClient: {
    get: (...args: unknown[]) => getMock(...args),
    post: (...args: unknown[]) => postMock(...args),
    patch: (...args: unknown[]) => patchMock(...args),
  },
}))

import {
  confirmRestrictionMatch,
  createCandidateRestriction,
  createRestrictionReason,
  dismissRestrictionMatch,
  getCandidateRestrictionHistory,
  listActiveRestrictionReasons,
  listAdminRestrictionReasons,
  listCandidateRestrictions,
  listRestrictionMatches,
  readRestrictionErrorCode,
  restrictCandidatesBulk,
  revokeCandidateRestriction,
  setRestrictionReasonActive,
} from "@/lib/api/candidate-restrictions"

function apiError(status: number, code: string) {
  return Object.assign(new Error("fail"), { status, body: { code } })
}

beforeEach(() => {
  getMock.mockReset()
  postMock.mockReset()
  patchMock.mockReset()
})

describe("listCandidateRestrictions (CA-31)", () => {
  it("pide el estado y el motivo y normaliza la fila", async () => {
    getMock.mockResolvedValue([
      {
        id: "r-1",
        candidateProfileId: null,
        candidateName: null,
        email: "PERSONA@EXAMPLE.COM",
        nationalId: null,
        phone: "50370000000",
        reasonId: "m-1",
        reasonName: "Conducta",
        effect: "Hide",
        note: null,
        endsOn: null,
        createdByUserId: "u-1",
        createdByName: "Rita Reclutadora",
        createdAt: "2026-12-10T15:00:00Z",
        isActive: true,
        revokedAt: null,
      },
    ])

    const rows = await listCandidateRestrictions({ status: "Expired", reasonId: "m-1" })

    expect(getMock).toHaveBeenCalledWith(
      "/api/recruiter/candidate-restrictions?status=Expired&reasonId=m-1",
    )
    expect(rows[0]).toMatchObject({
      id: "r-1",
      candidateProfileId: null,
      email: "PERSONA@EXAMPLE.COM",
      phone: "50370000000",
      effect: "Hide",
      createdByName: "Rita Reclutadora",
    })
  })

  it("sin motivo no manda reasonId", async () => {
    getMock.mockResolvedValue([])
    await listCandidateRestrictions({ status: "Active" })
    expect(getMock).toHaveBeenCalledWith("/api/recruiter/candidate-restrictions?status=Active")
  })
})

describe("acciones sobre restricciones", () => {
  it("CA-34: lista solo los motivos activos para el modal", async () => {
    getMock.mockResolvedValue([{ id: "m-1", name: "Conducta", effect: "Hide", requiresEndDate: false, isActive: true }])
    const reasons = await listActiveRestrictionReasons()
    expect(getMock).toHaveBeenCalledWith("/api/recruiter/candidate-restrictions/reasons")
    expect(reasons).toHaveLength(1)
  })

  it("crea la restricción sin campos vacíos", async () => {
    postMock.mockResolvedValue({ id: "r-9" })
    await createCandidateRestriction({
      candidateProfileId: "c-1",
      reasonId: "m-2",
      note: "",
      endsOn: "2027-03-31",
    })
    expect(postMock).toHaveBeenCalledWith("/api/recruiter/candidate-restrictions", {
      candidateProfileId: "c-1",
      reasonId: "m-2",
      endsOn: "2027-03-31",
    })
  })

  it("CA-33: revoca con nota", async () => {
    postMock.mockResolvedValue({ id: "r-1" })
    await revokeCandidateRestriction("r-1", "Aclarado")
    expect(postMock).toHaveBeenCalledWith("/api/recruiter/candidate-restrictions/r-1/revoke", { note: "Aclarado" })
  })

  it("CA-32: pide el historial", async () => {
    getMock.mockResolvedValue([{ type: "Created", actorUserId: "u-1", actorName: "Rita", at: "2026-12-10T15:00:00Z" }])
    const events = await getCandidateRestrictionHistory("r-1")
    expect(getMock).toHaveBeenCalledWith("/api/recruiter/candidate-restrictions/r-1/history")
    expect(events[0].type).toBe("Created")
  })

  it("CA-42: lista coincidencias y separa los campos coincidentes", async () => {
    getMock.mockResolvedValue([
      {
        id: "x-1",
        restrictionId: "r-1",
        candidateProfileId: "c-7",
        candidateName: "Nuevo Perfil",
        restrictionReasonName: "Conducta",
        matchedFields: "Email, Phone",
        strength: "Strong",
        status: "Pending",
      },
    ])
    const matches = await listRestrictionMatches("Pending")
    expect(getMock).toHaveBeenCalledWith("/api/recruiter/candidate-restrictions/matches?status=Pending")
    expect(matches[0].matchedFields).toEqual(["Email", "Phone"])
    expect(matches[0].strength).toBe("Strong")
  })

  it("CA-42: confirma y descarta", async () => {
    postMock.mockResolvedValue({})
    await confirmRestrictionMatch("x-1")
    await dismissRestrictionMatch("x-2")
    expect(postMock).toHaveBeenNthCalledWith(1, "/api/recruiter/candidate-restrictions/matches/x-1/confirm", {})
    expect(postMock).toHaveBeenNthCalledWith(2, "/api/recruiter/candidate-restrictions/matches/x-2/dismiss", {})
  })
})

describe("catálogo de motivos (CA-45)", () => {
  it("usa los endpoints de admin", async () => {
    getMock.mockResolvedValue([])
    postMock.mockResolvedValue({ id: "m-3" })
    patchMock.mockResolvedValue({ id: "m-3", isActive: false })

    await listAdminRestrictionReasons()
    await createRestrictionReason({ name: "Recontratable", effect: "Label", requiresEndDate: true })
    await setRestrictionReasonActive("m-3", false)

    expect(getMock).toHaveBeenCalledWith("/api/admin/restriction-reasons")
    expect(postMock).toHaveBeenCalledWith("/api/admin/restriction-reasons", {
      name: "Recontratable",
      effect: "Label",
      requiresEndDate: true,
    })
    expect(patchMock).toHaveBeenCalledWith("/api/admin/restriction-reasons/m-3/active", { isActive: false })
  })
})

describe("readRestrictionErrorCode (CA-36)", () => {
  it("lee el código del cuerpo del error", () => {
    expect(readRestrictionErrorCode(apiError(409, "restriction_already_active"))).toBe("restriction_already_active")
  })

  it("devuelve null si no hay código", () => {
    expect(readRestrictionErrorCode(new Error("red"))).toBeNull()
    expect(readRestrictionErrorCode(Object.assign(new Error("x"), { body: { message: "m" } }))).toBeNull()
  })
})

describe("restrictCandidatesBulk (CA-39)", () => {
  it("manda una alta por candidato y separa éxitos y fallos con su código", async () => {
    postMock
      .mockResolvedValueOnce({ id: "r-1" })
      .mockRejectedValueOnce(apiError(409, "restriction_already_active"))
      .mockResolvedValueOnce({ id: "r-3" })

    const result = await restrictCandidatesBulk(["c-1", "c-2", "c-3"], { reasonId: "m-1" })

    expect(postMock).toHaveBeenCalledTimes(3)
    expect(postMock).toHaveBeenCalledWith("/api/recruiter/candidate-restrictions", {
      candidateProfileId: "c-2",
      reasonId: "m-1",
    })
    expect(result.succeeded).toEqual(["c-1", "c-3"])
    expect(result.failed).toEqual([{ candidateProfileId: "c-2", code: "restriction_already_active" }])
  })
})
