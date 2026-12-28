import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

vi.mock("@/lib/server-backend-url", () => ({
  getServerBackendBaseUrl: () => "https://backend.test",
}))

vi.mock("@/lib/resolve-platform-locale", () => ({
  resolvePlatformLocale: async () => "es",
}))

import { POST } from "@/app/api/bff/[...path]/route"

describe("T2799 BFF reenvía el dispositivo del candidato", () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    fetchMock.mockReset()
    fetchMock.mockResolvedValue(new Response("{}", { status: 202, headers: { "content-type": "application/json" } }))
    vi.stubGlobal("fetch", fetchMock)
  })
  afterEach(() => vi.unstubAllGlobals())

  it("pasa X-Take-Device y User-Agent, pero nunca cookies ni authorization del navegador", async () => {
    const request = new NextRequest("http://localhost/api/bff/api/assessments/take/tok/integrity-events", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-take-device": "dev-123",
        "user-agent": "Mozilla/5.0 candidato",
        cookie: "a=b",
        authorization: "Bearer robado",
      },
      body: JSON.stringify({ events: [{ type: "copy" }] }),
    })
    const response = await POST(request, {
      params: Promise.resolve({ path: ["api", "assessments", "take", "tok", "integrity-events"] }),
    })
    expect(response.status).toBe(202)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe("https://backend.test/api/assessments/take/tok/integrity-events")
    const headers = new Headers(init.headers)
    expect(headers.get("x-take-device")).toBe("dev-123")
    expect(headers.get("user-agent")).toBe("Mozilla/5.0 candidato")
    expect(headers.get("cookie")).toBeNull()
    expect(headers.get("authorization")).toBeNull()
  })
})
