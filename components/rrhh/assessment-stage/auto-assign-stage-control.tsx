"use client"

import { useId } from "react"
import { useTranslations } from "next-intl"
import type { AutoAssignStageRef } from "@/lib/api/recruiter-assessment-stage-send"
import type { RecruiterStageOption } from "@/lib/api/recruiter-companies"
import { eligibleAutoAssignStages } from "@/lib/pruebas/auto-assign-stage"

export interface AutoAssignStageControlProps {
  autoAssign: boolean
  /** Etapa elegida; `null` = default (anterior a la entrevista). */
  stageId: string | null
  /** Etapa efectiva resuelta por el backend (para nombrar el default y valores huérfanos). */
  /** `undefined` = desconocida (p. ej. wizard): no se muestra el aviso de "sin etapa". */
  effectiveStage?: AutoAssignStageRef | null
  /** Catálogo completo de etapas; el control filtra las no elegibles. */
  stages: readonly RecruiterStageOption[]
  /** Guardando: bloquea checkbox y select. */
  disabled?: boolean
  /** Error ya localizado, mostrado junto al control. */
  error?: string | null
  onAutoAssignChange: (autoAssign: boolean) => void
  onStageChange: (stageId: string | null) => void
}

const DEFAULT_VALUE = ""

/** Checkbox + select inline: "Enviar automáticamente cuando el candidato entre a [etapa]". */
export function AutoAssignStageControl({
  autoAssign,
  stageId,
  effectiveStage,
  stages,
  disabled = false,
  error = null,
  onAutoAssignChange,
  onStageChange,
}: AutoAssignStageControlProps) {
  const t = useTranslations("RecruiterPortal.autoAssignStage")
  const baseId = useId()
  const checkboxId = `${baseId}-check`
  const selectId = `${baseId}-stage`
  const hintId = `${baseId}-hint`
  const errorId = `${baseId}-error`

  const eligible = eligibleAutoAssignStages(stages)
  const orphan =
    stageId !== null && !eligible.some((stage) => stage.id === stageId)
      ? { id: stageId, name: effectiveStage?.id === stageId ? effectiveStage.name : "" }
      : null

  const defaultLabel = effectiveStage && stageId === null
    ? t("defaultOptionNamed", { stage: effectiveStage.name })
    : t("defaultOption")
  const showNoStageHint = autoAssign && stageId === null && effectiveStage === null

  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-sans text-xs text-foreground">
        <input
          id={checkboxId}
          type="checkbox"
          checked={autoAssign}
          disabled={disabled}
          onChange={(event) => onAutoAssignChange(event.target.checked)}
          className="size-4 accent-vo-purple"
        />
        <label htmlFor={checkboxId} className="cursor-pointer">
          {t("label")}
        </label>
        <select
          id={selectId}
          aria-label={t("stageLabel")}
          aria-describedby={showNoStageHint ? hintId : undefined}
          aria-invalid={error ? true : undefined}
          value={stageId ?? DEFAULT_VALUE}
          disabled={disabled || !autoAssign}
          onChange={(event) => onStageChange(event.target.value === DEFAULT_VALUE ? null : event.target.value)}
          className="max-w-full rounded-md border border-border bg-white px-2 py-1 font-sans text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple disabled:cursor-not-allowed disabled:opacity-60"
        >
          <option value={DEFAULT_VALUE}>{defaultLabel}</option>
          {orphan ? (
            <option value={orphan.id}>{orphan.name || t("unknownStage")}</option>
          ) : null}
          {eligible.map((stage) => (
            <option key={stage.id} value={stage.id}>
              {stage.name}
            </option>
          ))}
        </select>
      </div>
      {showNoStageHint ? (
        <p id={hintId} className="font-sans text-xs text-muted-foreground">
          {t("noInterviewStageHint")}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} role="alert" className="font-sans text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}
