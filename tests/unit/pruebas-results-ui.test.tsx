import type { ReactNode } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { render, screen, waitFor } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { PruebasResultsDetailScreen } from "@/components/pruebas/results/pruebas-results-detail-screen"
import { PruebasResultsListScreen } from "@/components/pruebas/results/pruebas-results-list-screen"
import esMessages from "@/messages/es.json"
import { MOCK_IDS } from "@/lib/pruebas/mock-fixtures"
import { resetMockStore, setMockScenario } from "@/lib/pruebas/mock-service"

const paramsState: { assignmentId: string } = {
  assignmentId: MOCK_IDS.assignmentSofiaPending,
}

vi.mock("next/navigation", () => ({
  useParams: () => ({ assignmentId: paramsState.assignmentId }),
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/portal-pruebas/resultados",
}))

function renderWithIntl(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      {ui}
    </NextIntlClientProvider>,
  )
}

beforeEach(() => {
  resetMockStore()
  setMockScenario("populated")
  paramsState.assignmentId = MOCK_IDS.assignmentSofiaPending
})

afterEach(() => {
  resetMockStore()
})

describe("PruebasResultsListScreen UI", () => {
  it("lists Diego and Lucía among completed technical results", async () => {
    renderWithIntl(<PruebasResultsListScreen />)

    await waitFor(() => {
      expect(
        screen.getByRole("heading", { name: "Resultados" }),
      ).toBeInTheDocument()
    })

    expect(
      screen.queryByTestId(`results-open-${MOCK_IDS.assignmentSofiaPending}`),
    ).not.toBeInTheDocument()
    expect(
      screen.getAllByTestId(
        `results-open-${MOCK_IDS.assignmentDiegoPendingReview}`,
      ).length,
    ).toBeGreaterThan(0)
    expect(
      screen.getAllByTestId(`results-open-${MOCK_IDS.assignmentLuciaSubmitted}`)
        .length,
    ).toBeGreaterThan(0)
    expect(screen.queryByLabelText("Tipo")).not.toBeInTheDocument()
  })

  it("shows error state when the mock scenario fails", async () => {
    setMockScenario("error")
    renderWithIntl(<PruebasResultsListScreen />)

    await waitFor(() => {
      expect(screen.getByText("No se pudieron cargar los resultados")).toBeInTheDocument()
    })
  })
})
