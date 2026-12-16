import { describe, expect, it } from "vitest"

import {
  currentRelativeUrl,
  resolveBackHref,
  withReturnTo,
} from "@/lib/navigation/return-to"
import { buildEvaluationOverviewPath } from "@/lib/rrhh/evaluation-overview"
import { buildApplicationSuitePath } from "@/lib/rrhh/application-suite-path"

const KANBAN = "/portal-rrhh/vacantes/v1?tab=kanban&stage=s2"

describe("withReturnTo", () => {
  it("adds the origin as returnTo and keeps the existing query", () => {
    const href = withReturnTo("/portal-rrhh/pruebas?vacancyId=v1", KANBAN)
    const url = new URL(href, "http://x")
    expect(url.pathname).toBe("/portal-rrhh/pruebas")
    expect(url.searchParams.get("vacancyId")).toBe("v1")
    expect(url.searchParams.get("returnTo")).toBe(KANBAN)
  })

  it("replaces a previous returnTo instead of stacking it", () => {
    const href = withReturnTo("/portal-rrhh/pruebas?returnTo=%2Fold", KANBAN)
    expect(new URL(href, "http://x").searchParams.getAll("returnTo")).toEqual([KANBAN])
  })

  it("leaves the href untouched when there is no origin", () => {
    expect(withReturnTo("/portal-rrhh/pruebas?a=1", null)).toBe("/portal-rrhh/pruebas?a=1")
  })
})

describe("currentRelativeUrl", () => {
  it("joins pathname and query", () => {
    expect(currentRelativeUrl("/portal-rrhh/vacantes/v1", new URLSearchParams("tab=kanban"))).toBe(
      "/portal-rrhh/vacantes/v1?tab=kanban",
    )
  })

  it("returns the pathname alone without query", () => {
    expect(currentRelativeUrl("/portal-rrhh/vacantes/v1", null)).toBe("/portal-rrhh/vacantes/v1")
  })
})

describe("resolveBackHref", () => {
  it("goes back to the origin when it is a safe RRHH path", () => {
    expect(resolveBackHref(KANBAN, "/portal-rrhh/vacantes")).toBe(KANBAN)
  })

  it("falls back when the origin is missing or external", () => {
    expect(resolveBackHref(null, "/portal-rrhh/vacantes")).toBe("/portal-rrhh/vacantes")
    expect(resolveBackHref("https://evil.example", "/portal-rrhh/vacantes")).toBe("/portal-rrhh/vacantes")
    expect(resolveBackHref("//evil.example", "/portal-rrhh/vacantes")).toBe("/portal-rrhh/vacantes")
  })
})

describe("path builders carry the origin", () => {
  it("evaluation overview path keeps returnTo", () => {
    const url = new URL(
      buildEvaluationOverviewPath({ vacancyId: "v1", applicationId: "a1", returnTo: KANBAN }),
      "http://x",
    )
    expect(url.searchParams.get("vacancyId")).toBe("v1")
    expect(url.searchParams.get("applicationId")).toBe("a1")
    expect(url.searchParams.get("returnTo")).toBe(KANBAN)
  })

  it("application suite path keeps returnTo", () => {
    const url = new URL(buildApplicationSuitePath("v1", "c1", "a1", null, KANBAN), "http://x")
    expect(url.pathname).toBe("/portal-rrhh/vacantes/v1/candidatos/c1/evaluaciones")
    expect(url.searchParams.get("returnTo")).toBe(KANBAN)
  })
})
