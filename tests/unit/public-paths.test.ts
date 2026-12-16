import { describe, expect, it } from "vitest"
import { isPublicPath } from "@/lib/auth/public-paths"

describe("isPublicPath", () => {
  it("does not treat the legacy chromium pack as a public path", () => {
    expect(isPublicPath("/chromium-pack.tar")).toBe(false)
  })

  it("allows API routes", () => {
    expect(isPublicPath("/api/health")).toBe(true)
  })

  it("allows the packaged location catalog without auth", () => {
    expect(isPublicPath("/location-catalog/states/AF.json")).toBe(true)
  })

  it("requires auth for recruiter portal routes", () => {
    expect(isPublicPath("/portal-rrhh")).toBe(false)
  })

  it("allows privacy policy without auth", () => {
    expect(isPublicPath("/privacy-policy")).toBe(true)
  })

  it("allows terms of service without auth", () => {
    expect(isPublicPath("/terms-of-service")).toBe(true)
  })

  it("allows the maintenance page without auth", () => {
    expect(isPublicPath("/mantenimiento")).toBe(true)
  })

  it("allows linkedin sso success without auth", () => {
    expect(isPublicPath("/auth/sso/success")).toBe(true)
    expect(isPublicPath("/auth/sso/success/")).toBe(true)
  })

  it("allows crawler files without auth", () => {
    expect(isPublicPath("/robots.txt")).toBe(true)
    expect(isPublicPath("/sitemap.xml")).toBe(true)
    expect(isPublicPath("/manifest.webmanifest")).toBe(true)
    expect(isPublicPath("/icon.svg")).toBe(true)
    expect(isPublicPath("/apple-icon.png")).toBe(true)
    expect(isPublicPath("/apple-touch-icon.png")).toBe(true)
  })
  it("allows the anonymous assessment take link without auth", () => {
    expect(isPublicPath("/assessments/take/abc123")).toBe(true)
  })

  it("keeps the authenticated candidate assessment routes protected", () => {
    expect(isPublicPath("/evaluacion/some-id")).toBe(false)
    expect(isPublicPath("/portal-candidato/evaluaciones/some-id")).toBe(false)
  })
})
