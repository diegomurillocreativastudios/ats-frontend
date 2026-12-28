import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  resetPlatformLocaleCache,
  resolvePlatformLocale,
} from "@/lib/resolve-platform-locale"

describe("resolvePlatformLocale", () => {
  beforeEach(() => {
    resetPlatformLocaleCache()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
    resetPlatformLocaleCache()
  })

  it("usa el locale del backend e ignora cookie y Accept-Language", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        locale: "en",
        enabledLocales: ["es", "en", "de", "fr", "it"],
        isConfigured: true,
      }),
    })
    vi.stubGlobal("fetch", fetchMock)

    await expect(
      resolvePlatformLocale({
        backendBaseUrl: "https://api.example.com",
      }),
    ).resolves.toBe("en")

    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.example.com/api/platform/locale",
      expect.objectContaining({
        cache: "no-store",
        signal: expect.any(AbortSignal),
      }),
    )
  })

  it("limita el fetch a 3 segundos", async () => {
    const timeoutSpy = vi.spyOn(AbortSignal, "timeout")
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          locale: "es",
          enabledLocales: ["es", "en", "de", "fr", "it"],
          isConfigured: false,
        }),
      }),
    )

    await resolvePlatformLocale({ backendBaseUrl: "https://api.example.com" })

    expect(timeoutSpy).toHaveBeenCalledWith(3000)
  })

  it("guarda en caché 60 segundos solo cuando isConfigured es true", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        locale: "en",
        enabledLocales: ["es", "en", "de", "fr", "it"],
        isConfigured: true,
      }),
    })
    vi.stubGlobal("fetch", fetchMock)

    await expect(
      resolvePlatformLocale({ backendBaseUrl: "https://api.example.com" }),
    ).resolves.toBe("en")
    await expect(
      resolvePlatformLocale({ backendBaseUrl: "https://api.example.com" }),
    ).resolves.toBe("en")
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("no cachea cuando el ambiente aún no está configurado", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        locale: "es",
        enabledLocales: ["es", "en", "de", "fr", "it"],
        isConfigured: false,
      }),
    })
    vi.stubGlobal("fetch", fetchMock)

    await resolvePlatformLocale({ backendBaseUrl: "https://api.example.com" })
    await resolvePlatformLocale({ backendBaseUrl: "https://api.example.com" })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it("cae a español si el backend no responde y no hay idioma conocido", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")))

    await expect(
      resolvePlatformLocale({ backendBaseUrl: "https://api.example.com" }),
    ).resolves.toBe("es")
  })

  it("si el backend falla usa el último idioma conocido", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          locale: "en",
          enabledLocales: ["es", "en"],
          isConfigured: true,
        }),
      }),
    )
    await expect(
      resolvePlatformLocale({ backendBaseUrl: "https://api.example.com" }),
    ).resolves.toBe("en")

    resetPlatformLocaleCache({ keepLastKnown: true })
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")))

    await expect(
      resolvePlatformLocale({ backendBaseUrl: "https://api.example.com" }),
    ).resolves.toBe("en")
  })

  it("cae a español si el locale no es soportado", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ locale: "pt", enabledLocales: ["es", "en", "de", "fr", "it"] }),
      }),
    )

    await expect(
      resolvePlatformLocale({ backendBaseUrl: "https://api.example.com" }),
    ).resolves.toBe("es")
  })

  it("acepta alemán cuando el backend lo habilita", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          locale: "de",
          enabledLocales: ["es", "en", "de", "fr", "it"],
          isConfigured: true,
        }),
      }),
    )

    await expect(
      resolvePlatformLocale({ backendBaseUrl: "https://api.example.com" }),
    ).resolves.toBe("de")
  })
})
