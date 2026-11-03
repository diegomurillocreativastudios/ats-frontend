import { beforeEach, describe, it, expect, vi } from "vitest"
import { fireEvent, screen } from "@testing-library/react"
import { useState } from "react"
import { InterviewScheduleRow } from "@/components/rrhh/interviews/interview-schedule-controls"
import { getTodayDateInputValue } from "@/lib/interview-datetime"
import { renderWithIntl } from "@/tests/helpers/render-with-intl"

function shiftYmd(ymd: string, dayDelta: number): string {
  const [y, m, d] = ymd.split("-").map((x) => Number.parseInt(x, 10))
  const date = new Date(y, m - 1, d + dayDelta)
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

function ScheduleRowHarness({
  initialScheduledLocal = "",
  onScheduledLocalChange,
}: {
  initialScheduledLocal?: string
  onScheduledLocalChange?: (value: string) => void
}) {
  const [scheduledLocal, setScheduledLocal] = useState(initialScheduledLocal)
  const [durationMinutes, setDurationMinutes] = useState("60")
  return (
    <InterviewScheduleRow
      scheduledLocal={scheduledLocal}
      onScheduledLocalChange={(value) => {
        setScheduledLocal(value)
        onScheduledLocalChange?.(value)
      }}
      durationMinutes={durationMinutes}
      onDurationMinutesChange={setDurationMinutes}
      dateAriaLabel="Fecha de la entrevista"
      startAriaLabel="Hora de inicio"
      endAriaLabel="Hora de fin"
    />
  )
}

describe("InterviewScheduleRow past schedule", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn()
  })

  it("accepts yesterday and defaults start to 09:00", () => {
    const onChange = vi.fn()
    const today = getTodayDateInputValue()
    const yesterday = shiftYmd(today, -1)
    const yesterdayDay = Number.parseInt(yesterday.slice(8, 10), 10)

    renderWithIntl(<ScheduleRowHarness onScheduledLocalChange={onChange} />)

    fireEvent.click(screen.getByRole("button", { name: "Fecha de la entrevista" }))

    if (today.slice(0, 7) !== yesterday.slice(0, 7)) {
      fireEvent.click(screen.getByRole("button", { name: "Mes anterior" }))
    }

    fireEvent.click(
      screen.getByRole("button", { name: `Día ${yesterdayDay}` })
    )

    expect(onChange).toHaveBeenCalledWith(`${yesterday}T09:00`)
  })

  it("allows selecting a past start time such as 00:00", () => {
    const onChange = vi.fn()
    const today = getTodayDateInputValue()

    renderWithIntl(
      <ScheduleRowHarness
        initialScheduledLocal={`${today}T09:00`}
        onScheduledLocalChange={onChange}
      />
    )

    fireEvent.focus(screen.getByRole("textbox", { name: "Hora de inicio" }))

    const midnightOption = screen.getByRole("option", { name: "12:00 a. m." })
    expect(midnightOption).not.toBeDisabled()
    fireEvent.click(midnightOption)

    expect(onChange).toHaveBeenCalledWith(`${today}T00:00`)
  })
})
