import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { AutosaveIndicator } from "@/components/candidato/assessments/take-shared"
import type { AutosaveStatus } from "@/components/candidato/assessments/use-autosave"
import esMessages from "@/messages/es.json"

// T2853 — docs/t2853-autosave.md (CA-6, CA-7, CA-12)

function ui(status: AutosaveStatus, pendingCount = 0, onRetry = vi.fn()) {
  return (
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <AutosaveIndicator status={status} pendingCount={pendingCount} onRetry={onRetry} />
    </NextIntlClientProvider>
  )
}

const live = () => document.querySelector('[data-testid="autosave-live"]')!

describe("T2853 AutosaveIndicator", () => {
  it("CA12_AnnouncesOnlyStateTransitions", () => {
    const { rerender } = render(ui("idle"))
    expect(live().textContent).toBe("")

    rerender(ui("saving", 1))
    rerender(ui("saved"))
    // Los guardados normales se ven pero no se anuncian.
    expect(screen.getByText(esMessages.AssessmentTake.autosave.saved)).toBeInTheDocument()
    expect(live().textContent).toBe("")

    rerender(ui("offline", 1))
    expect(live().textContent).toBe(esMessages.AssessmentTake.autosave.offlinePending)

    rerender(ui("saving", 1))
    rerender(ui("saved"))
    // De vuelta a "Guardado" tras un problema sí se anuncia.
    expect(live().textContent).toBe(esMessages.AssessmentTake.autosave.saved)

    rerender(ui("saving", 1))
    rerender(ui("saved"))
    expect(live().textContent).toBe(esMessages.AssessmentTake.autosave.saved)
  })

  it("CA6_ErrorShowsRetryButton", () => {
    const onRetry = vi.fn()
    render(ui("error", 2, onRetry))

    expect(live().textContent).toBe(esMessages.AssessmentTake.autosave.error)
    fireEvent.click(screen.getByRole("button", { name: esMessages.AssessmentTake.autosave.retry }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it("CA7_OfflineWithoutPendingShowsPlainOffline", () => {
    render(ui("offline", 0))
    const visible = screen
      .getAllByText(esMessages.AssessmentTake.autosave.offline)
      .filter((el) => el.getAttribute("data-testid") !== "autosave-live")
    expect(visible).toHaveLength(1)
  })
})
