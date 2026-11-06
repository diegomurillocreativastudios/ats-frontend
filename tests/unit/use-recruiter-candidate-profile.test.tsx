import { describe, it, expect, vi, beforeEach } from "vitest"
import { act, renderHook, waitFor } from "@testing-library/react"
import type { ReactNode } from "react"
import { NextIntlClientProvider } from "next-intl"
import { apiClient } from "@/lib/api"
import { useRecruiterCandidateProfile } from "@/hooks/use-recruiter-candidate-profile"
import esMessages from "@/messages/es.json"

vi.mock("@/lib/api", () => ({
  apiClient: {
    get: vi.fn(),
    put: vi.fn(),
  },
}))

const candidateId = "48cbf750-f8b7-4ffa-8ed6-0a7987939291"

const detailPayload = {
  id: candidateId,
  normalizedData: {
    FirstName: "Ana",
    LastName: "Pérez",
  },
}

function wrapper({ children }: { children: ReactNode }) {
  return (
    <NextIntlClientProvider locale="es" messages={esMessages}>
      {children}
    </NextIntlClientProvider>
  )
}

describe("useRecruiterCandidateProfile", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(apiClient.get).mockImplementation(async (path: string) => {
      if (String(path).includes("/profile")) {
        return {
          firstName: "Ana",
          lastName: "Pérez",
          email: "ana@example.com",
        }
      }
      return detailPayload
    })
  })

  it("carga el perfil al montar y deja loading en false", async () => {
    const { result } = renderHook(
      () => useRecruiterCandidateProfile(candidateId),
      { wrapper }
    )

    expect(result.current.loading).toBe(true)

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
    })

    expect(result.current.profile?.id).toBe(candidateId)
    expect(result.current.fetchError).toBeNull()
  })

  it("refetch silencioso no pone loading=true y conserva el perfil durante el fetch", async () => {
    let resolveSilent: ((value: unknown) => void) | null = null
    const silentDetail = new Promise((resolve) => {
      resolveSilent = resolve
    })

    const { result } = renderHook(
      () => useRecruiterCandidateProfile(candidateId),
      { wrapper }
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
      expect(result.current.profile?.id).toBe(candidateId)
    })

    const profileBefore = result.current.profile

    vi.mocked(apiClient.get).mockImplementation(async (path: string) => {
      if (String(path).includes("/profile")) {
        return {
          firstName: "Ana",
          lastName: "Actualizada",
          email: "ana@example.com",
        }
      }
      return silentDetail.then(() => ({
        id: candidateId,
        normalizedData: {
          FirstName: "Ana",
          LastName: "Actualizada",
        },
      }))
    })

    await act(async () => {
      void result.current.refetch()
    })

    expect(result.current.loading).toBe(false)
    expect(result.current.profile).toBe(profileBefore)

    await act(async () => {
      resolveSilent?.(null)
    })

    await waitFor(() => {
      expect(result.current.profile?.normalizedData?.LastName).toBe("Actualizada")
    })
    expect(result.current.loading).toBe(false)
  })

  it("si refetch silencioso falla, no limpia el perfil ni pone fetchError", async () => {
    const { result } = renderHook(
      () => useRecruiterCandidateProfile(candidateId),
      { wrapper }
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
      expect(result.current.profile?.id).toBe(candidateId)
    })

    const profileBefore = result.current.profile

    vi.mocked(apiClient.get).mockRejectedValue(
      Object.assign(new Error("server down"), { status: 500 })
    )

    await act(async () => {
      await result.current.refetch()
    })

    expect(result.current.loading).toBe(false)
    expect(result.current.profile).toBe(profileBefore)
    expect(result.current.fetchError).toBeNull()
  })

  it("reload no silencioso limpia el perfil y setea fetchError si falla", async () => {
    const { result } = renderHook(
      () => useRecruiterCandidateProfile(candidateId),
      { wrapper }
    )

    await waitFor(() => {
      expect(result.current.loading).toBe(false)
      expect(result.current.profile?.id).toBe(candidateId)
    })

    vi.mocked(apiClient.get).mockRejectedValue(
      Object.assign(new Error("server down"), { status: 500 })
    )

    await act(async () => {
      await result.current.reload()
    })

    expect(result.current.loading).toBe(false)
    expect(result.current.profile).toBeNull()
    expect(result.current.fetchError?.canRetry).toBe(true)
  })
})

