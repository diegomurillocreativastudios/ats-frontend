import { describe, expect, it } from "vitest"

import { getPageTitle } from "@/lib/pageTitles"

describe("getPageTitle — Portal Pruebas", () => {
  it("titula el dashboard del portal", () => {
    expect(getPageTitle("/portal-pruebas")).toBe(
      "ApplicanTree | Portal Pruebas | Inicio",
    )
  })

  it("titula secciones conocidas", () => {
    expect(getPageTitle("/portal-pruebas/evaluaciones")).toBe(
      "ApplicanTree | Portal Pruebas | Evaluaciones",
    )
    expect(getPageTitle("/portal-pruebas/preguntas")).toBe(
      "ApplicanTree | Portal Pruebas | Banco de preguntas",
    )
    expect(getPageTitle("/portal-pruebas/catalogo-ipip")).toBe(
      "ApplicanTree | Portal Pruebas | Catálogo IPIP",
    )
  })

  it("omite UUID de instrumento y versión en el catálogo IPIP", () => {
    expect(
      getPageTitle(
        "/portal-pruebas/catalogo-ipip/11111111-1111-4111-8111-111111111111",
      ),
    ).toBe("ApplicanTree | Portal Pruebas | Catálogo IPIP")
    expect(
      getPageTitle(
        "/portal-pruebas/catalogo-ipip/11111111-1111-4111-8111-111111111111/versiones/22222222-2222-4222-8222-222222222222",
      ),
    ).toBe("ApplicanTree | Portal Pruebas | Catálogo IPIP | Versiones")
  })

  it("omite ids opacos de demostración en el título", () => {
    expect(getPageTitle("/portal-pruebas/evaluaciones/test-razonamiento")).toBe(
      "ApplicanTree | Portal Pruebas | Evaluaciones",
    )
    expect(
      getPageTitle(
        "/portal-pruebas/evaluaciones/test-razonamiento/vista-previa",
      ),
    ).toBe("ApplicanTree | Portal Pruebas | Evaluaciones | Vista previa")
    expect(
      getPageTitle("/portal-pruebas/revision/asg-diego-pending-review"),
    ).toBe("ApplicanTree | Portal Pruebas | Revisión")
  })
})
