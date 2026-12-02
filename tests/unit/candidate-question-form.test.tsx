import { describe, it, expect, vi } from "vitest"
import { render, screen, fireEvent, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import { CandidateQuestionForm } from "@/components/pruebas/candidate/candidate-question-form"
import type { CandidateSafeQuestion } from "@/lib/candidato/candidate-assessments"
import esMessages from "@/messages/es.json"

// T2851 — docs/t2851-take-ui.md (CA-1, CA-3, CA-9)

const likert7: CandidateSafeQuestion = {
  id: "q1",
  kind: "likert",
  prompt: "Me gusta trabajar en equipo",
  scaleMin: 0,
  scaleMax: 6,
  options: [
    "Totalmente en desacuerdo",
    "En desacuerdo",
    "Algo en desacuerdo",
    "Neutral",
    "Algo de acuerdo",
    "De acuerdo",
    "Totalmente de acuerdo",
  ].map((label, i) => ({ id: `o${i}`, label, value: i })),
}

function renderForm(
  question: CandidateSafeQuestion,
  value: unknown,
  onChange = vi.fn(),
  describedBy?: string,
) {
  render(
    <NextIntlClientProvider locale="es" messages={esMessages} timeZone="UTC">
      <CandidateQuestionForm question={question} value={value} onChange={onChange} describedBy={describedBy} />
    </NextIntlClientProvider>,
  )
  return onChange
}

describe("CandidateQuestionForm · T2851", () => {
  it("T2851_CA1_Likert_RendersOnePointPerOption_InSortOrder_WithLabelsAsNames", () => {
    renderForm(likert7, undefined)
    const radios = screen.getAllByRole("radio")
    expect(radios).toHaveLength(7)
    expect(radios.map((r) => r.getAttribute("aria-label"))).toEqual(
      likert7.kind === "likert" ? likert7.options!.map((o) => o.label) : [],
    )
    // Both ends are visible as text.
    expect(screen.getByText("Totalmente en desacuerdo", { selector: "[data-likert-end]" })).toBeTruthy()
    expect(screen.getByText("Totalmente de acuerdo", { selector: "[data-likert-end]" })).toBeTruthy()
  })

  it("T2851_CA1_Likert_WritesOptionValue_AndShowsChosenLabel", () => {
    const onChange = renderForm(likert7, 4)
    expect(screen.getByText("Algo de acuerdo", { selector: "[data-likert-selected]" })).toBeTruthy()
    fireEvent.click(screen.getByRole("radio", { name: "De acuerdo" }))
    expect(onChange).toHaveBeenCalledWith(5)
  })

  it("T2851_CA1_Likert_ArrowKeysChangeSelection", () => {
    const onChange = renderForm(likert7, 3)
    const group = screen.getByRole("radiogroup")
    fireEvent.keyDown(group, { key: "ArrowRight" })
    expect(onChange).toHaveBeenLastCalledWith(4)
    fireEvent.keyDown(group, { key: "ArrowLeft" })
    expect(onChange).toHaveBeenLastCalledWith(2)
  })

  it("T2851_CA1_Likert_UsesPayloadScale_NotFrontendConstants", () => {
    const three: CandidateSafeQuestion = {
      id: "q3",
      kind: "likert",
      prompt: "Escala corta",
      scaleMin: 10,
      scaleMax: 30,
      options: [
        { id: "a", label: "Bajo", value: 10 },
        { id: "b", label: "Medio", value: 20 },
        { id: "c", label: "Alto", value: 30 },
      ],
    }
    const onChange = renderForm(three, undefined)
    expect(screen.getAllByRole("radio")).toHaveLength(3)
    fireEvent.click(screen.getByRole("radio", { name: "Alto" }))
    expect(onChange).toHaveBeenCalledWith(30)
  })

  it("T2851_CA3_PortalTrueFalse_ShowsStoredLabels_WritesWireValue", () => {
    const tf: CandidateSafeQuestion = {
      id: "q2",
      kind: "true_false",
      prompt: "La Tierra es redonda",
      options: [
        { id: "t", label: "Cierto", value: true },
        { id: "f", label: "Falso", value: false },
      ],
    }
    const onChange = renderForm(tf, undefined)
    expect(screen.getByRole("radio", { name: "Cierto" })).toBeTruthy()
    fireEvent.click(screen.getByRole("radio", { name: "Falso" }))
    expect(onChange).toHaveBeenCalledWith(false)
  })

  it("T2851_CA9_Error_LinkedByAriaDescribedBy", () => {
    renderForm(
      { id: "q4", kind: "single_choice", prompt: "¿Uno?", options: [{ id: "a", label: "Uno" }] },
      undefined,
      vi.fn(),
      "err-1",
    )
    const group = screen.getByRole("radiogroup")
    expect(group.getAttribute("aria-describedby")).toBe("err-1")
    expect(within(group).getAllByRole("radio")).toHaveLength(1)
  })
})
