import { describe, it, expect } from "vitest"
import { render, screen } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import esMessages from "@/messages/es.json"
import { VacancyPreliminaryMatchProgress } from "@/components/rrhh/vacancy-preliminary-match-progress"

describe("VacancyPreliminaryMatchProgress", () => {
  it("shows the current candidate, batch fraction, and stage label without dual progress", () => {
    render(
      <NextIntlClientProvider locale="es" messages={esMessages}>
        <VacancyPreliminaryMatchProgress
          cycleKey="cycle-1"
          batchIndex={1}
          batchTotal={2}
          currentName="Diego Murillo Correa"
          isCompleted={false}
        />
      </NextIntlClientProvider>
    )

    const status = screen.getByRole("status", {
      name: "Progreso del análisis preliminar con IA",
    })
    expect(status).toHaveAttribute("aria-busy", "true")
    expect(status).toHaveTextContent("Diego Murillo Correa")
    expect(status).toHaveTextContent("1 / 2")
    expect(status).toHaveTextContent("Potenciando tu búsqueda")
    expect(screen.queryByText(/Procesando candidato/)).not.toBeInTheDocument()
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument()
  })
})
