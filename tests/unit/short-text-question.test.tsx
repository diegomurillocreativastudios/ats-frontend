import { fireEvent, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { CandidateQuestionForm } from "@/components/pruebas/candidate/candidate-question-form"
import { QuestionFormFields } from "@/components/pruebas/questions/question-form-fields"
import { normalizeAssessmentQuestion, questionToApiBody } from "@/lib/api/recruiter-assessments-tests"
import { TECHNICAL_QUESTION_KINDS } from "@/lib/pruebas/evaluation-editor"
import { blankQuestion, validateQuestion } from "@/lib/pruebas/question-editor"
import type { MockQuestion } from "@/lib/pruebas/types"
import { renderWithIntl } from "../helpers/render-with-intl"

/** ATS-PR-003 FE · CA-F10: preguntas de respuesta corta (ShortText). */
describe("ShortText question (CA-F10)", () => {
  it("CAF10_NormalizesShortTextWithAcceptedAnswers", () => {
    const question = normalizeAssessmentQuestion({
      id: "q-1",
      type: "ShortText",
      prompt: "¿Qué JOIN conserva solo coincidencias?",
      points: 3,
      options: [
        { id: "o-1", label: "inner join", value: "inner join", isCorrect: true },
        { id: "o-2", label: "join", value: "join", isCorrect: true },
      ],
    })

    expect(question).toMatchObject({ kind: "short_text", acceptedAnswers: ["inner join", "join"], points: 3 })
    expect(normalizeAssessmentQuestion({ id: "q-2", type: 6, prompt: "x", options: [] })).toMatchObject({ kind: "short_text" })
  })

  it("CAF10_SerializesAcceptedAnswersAsCorrectOptions", () => {
    const body = questionToApiBody({
      id: "q-1",
      kind: "short_text",
      prompt: "¿JOIN?",
      acceptedAnswers: ["inner join", " join "],
      points: 2,
    } as MockQuestion)

    expect(body).toEqual({
      type: "ShortText",
      prompt: "¿JOIN?",
      points: 2,
      options: [
        { label: "inner join", value: "inner join", isCorrect: true, weight: 1 },
        { label: "join", value: "join", isCorrect: true, weight: 1 },
      ],
    })
  })

  it("CAF10_RequiresAtLeastOneAcceptedAnswer", () => {
    const empty = { ...blankQuestion("short_text"), prompt: "¿JOIN?" }
    expect(validateQuestion(empty).acceptedAnswersRequired).toBe(true)

    const ok = { ...empty, acceptedAnswers: ["inner join"] }
    expect(validateQuestion(ok)).toEqual({})
  })

  it("CAF10_TechnicalEvaluationsAcceptShortText", () => {
    expect(TECHNICAL_QUESTION_KINDS).toContain("short_text")
  })

  it("CAF10_RecruiterEditsAcceptedAnswers", () => {
    const onChange = vi.fn()
    renderWithIntl(
      <QuestionFormFields
        form={{ ...blankQuestion("short_text"), prompt: "¿JOIN?", acceptedAnswers: ["inner join"] }}
        fieldErrors={{}}
        kinds={TECHNICAL_QUESTION_KINDS}
        onChange={onChange}
      />,
    )

    expect(screen.getByRole("group", { name: /respuestas aceptadas/i })).toBeInTheDocument()
    expect(screen.getByDisplayValue("inner join")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: /agregar respuesta aceptada/i }))
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ acceptedAnswers: ["inner join", ""] }))
  })

  it("CAF10_CandidateAnswersInSingleLineWithCounterAndNeverSeesAnswers", () => {
    const onChange = vi.fn()
    renderWithIntl(
      <CandidateQuestionForm
        question={{ id: "q-1", kind: "short_text", prompt: "¿Qué JOIN conserva solo coincidencias?" }}
        value=""
        onChange={onChange}
      />,
    )

    const input = screen.getByRole("textbox", { name: /tu respuesta/i })
    expect(input.tagName).toBe("INPUT")
    expect(input).toHaveAttribute("maxLength", "200")
    expect(screen.getByText("0 / 200")).toBeInTheDocument()
    fireEvent.change(input, { target: { value: "inner join" } })
    expect(onChange).toHaveBeenCalledWith("inner join")
    expect(screen.queryByText(/inner join/i)).not.toBeInTheDocument()
  })
})
