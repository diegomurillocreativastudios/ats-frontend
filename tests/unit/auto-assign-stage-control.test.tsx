import { describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"

import { AutoAssignStageControl } from "@/components/rrhh/assessment-stage/auto-assign-stage-control"
import { autoAssignErrorKey, eligibleAutoAssignStages } from "@/lib/pruebas/auto-assign-stage"
import esMessages from "@/messages/es.json"

const STAGES = [
  { id: "s3", name: "Entrevista", order: 3, orderIndex: 3, final: false, isHiredStage: false },
  { id: "s1", name: "Filtro", order: 1, orderIndex: 1, final: false, isHiredStage: false },
  { id: "s9", name: "Contratado", order: 9, orderIndex: 9, final: true, isHiredStage: true },
  { id: "s8", name: "Rechazado", order: 8, orderIndex: 8, final: true, isHiredStage: false },
  { id: "s7", name: "Oferta", order: 7, orderIndex: 7, final: false, isHiredStage: true },
]

function renderControl(props: Partial<React.ComponentProps<typeof AutoAssignStageControl>> = {}) {
  const handlers = { onAutoAssignChange: vi.fn(), onStageChange: vi.fn() }
  render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <AutoAssignStageControl autoAssign stageId={null} stages={STAGES} {...handlers} {...props} />
    </NextIntlClientProvider>,
  )
  return handlers
}

describe("eligibleAutoAssignStages", () => {
  it("excluye finales y contratación, ordenadas por orderIndex", () => {
    expect(eligibleAutoAssignStages(STAGES).map((s) => s.id)).toEqual(["s1", "s3"])
  })
})

describe("autoAssignErrorKey", () => {
  it("mapea stage_invalid, link_missing y forbidden", () => {
    expect(autoAssignErrorKey({ body: { code: "stage_invalid" } })).toBe("stageInvalid")
    expect(autoAssignErrorKey({ body: { code: "link_missing" } })).toBe("linkMissing")
    expect(autoAssignErrorKey({ body: { code: "forbidden" } })).toBe("forbidden")
    expect(autoAssignErrorKey(new Error("x"))).toBe("failed")
  })
})

describe("AutoAssignStageControl", () => {
  it("ofrece default primero y solo etapas elegibles", () => {
    renderControl()
    const options = screen.getAllByRole("option").map((o) => o.textContent)
    expect(options).toEqual(["Por defecto (anterior a la entrevista)", "Filtro", "Entrevista"])
  })

  it("nombra el default con la etapa efectiva", () => {
    renderControl({ effectiveStage: { id: "s3", name: "Entrevista" } })
    expect(screen.getByRole("option", { name: "Por defecto (Entrevista)" })).toBeInTheDocument()
  })

  it("elegir etapa y volver al default emiten guid y null", () => {
    const { onStageChange } = renderControl()
    const select = screen.getByLabelText("Etapa de envío automático")
    fireEvent.change(select, { target: { value: "s3" } })
    expect(onStageChange).toHaveBeenLastCalledWith("s3")
    fireEvent.change(select, { target: { value: "" } })
    expect(onStageChange).toHaveBeenLastCalledWith(null)
  })

  it("el checkbox emite el nuevo valor y el select se deshabilita al apagarlo", () => {
    const { onAutoAssignChange } = renderControl({ autoAssign: false })
    expect(screen.getByLabelText("Etapa de envío automático")).toBeDisabled()
    fireEvent.click(screen.getByLabelText("Enviar automáticamente cuando el candidato entre a"))
    expect(onAutoAssignChange).toHaveBeenCalledWith(true)
  })

  it("muestra una etapa guardada que ya no es elegible", () => {
    renderControl({ stageId: "s9", effectiveStage: { id: "s9", name: "Contratado" } })
    expect(screen.getByRole("option", { name: "Contratado" })).toBeInTheDocument()
    expect((screen.getByLabelText("Etapa de envío automático") as HTMLSelectElement).value).toBe("s9")
  })

  it("avisa cuando el default no resuelve a una etapa, y no cuando es desconocida", () => {
    const { unmount } = render(
      <NextIntlClientProvider locale="es" messages={esMessages}>
        <AutoAssignStageControl autoAssign stageId={null} effectiveStage={null} stages={STAGES} onAutoAssignChange={vi.fn()} onStageChange={vi.fn()} />
      </NextIntlClientProvider>,
    )
    expect(screen.getByText(/no tiene etapa de entrevista/)).toBeInTheDocument()
    unmount()
    renderControl()
    expect(screen.queryByText(/no tiene etapa de entrevista/)).not.toBeInTheDocument()
  })

  it("muestra el error junto al control", () => {
    renderControl({ error: "Etapa inválida" })
    expect(screen.getByRole("alert")).toHaveTextContent("Etapa inválida")
  })
})
