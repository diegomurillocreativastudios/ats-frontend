"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"

import { ConfirmDialog } from "@/components/pruebas/shared/confirm-dialog"
import { Button } from "@/components/ui/Button"
import type { ProfileAcceptedTest, ProfileUncoveredTrait } from "@/lib/api/recruiter-vacancy-psychometric-profile"
import type { PsychometricProfileBusyAction } from "@/hooks/use-vacancy-psychometric-profile"
import {
  acceptedTestStatus,
  canChangeAutoAssign,
  canRemoveAcceptedTest,
  canStopSendingAcceptedTest,
} from "@/lib/pruebas/psychometric-profile"
import { AutoAssignStageControl } from "@/components/rrhh/assessment-stage/auto-assign-stage-control"
import type { AutoAssignInput } from "@/lib/api/recruiter-assessment-stage-send"
import type { RecruiterStageOption } from "@/lib/api/recruiter-companies"
import { useLevelsLabel } from "./use-levels-label"

export interface PsychometricAcceptedTestsProps {
  tests: readonly ProfileAcceptedTest[]
  uncoveredTraits: readonly ProfileUncoveredTrait[]
  busy: PsychometricProfileBusyAction | null
  readOnly: boolean
  onRemove: (linkId: string) => Promise<boolean>
  onStopSending: (linkId: string) => Promise<boolean>
  stages: readonly RecruiterStageOption[]
  onAutoAssignChange: (linkId: string, input: AutoAssignInput) => Promise<boolean>
}

type PendingAction = { kind: "remove" | "stop"; test: ProfileAcceptedTest }

/** Pruebas aceptadas para el perfil vigente: quitar, dejar de enviar o cambiar el envío automático. */
export function PsychometricAcceptedTests({
  tests,
  uncoveredTraits,
  busy,
  readOnly,
  onRemove,
  onStopSending,
  stages,
  onAutoAssignChange,
}: PsychometricAcceptedTestsProps) {
  const t = useTranslations("PsychometricProfile.accepted")
  const levelsLabel = useLevelsLabel()
  const [pending, setPending] = useState<PendingAction | null>(null)
  const isBusy = busy !== null

  const confirmPending = async () => {
    if (!pending) return
    const { kind, test } = pending
    const ok = kind === "remove" ? await onRemove(test.linkId) : await onStopSending(test.linkId)
    if (ok) setPending(null)
  }

  if (tests.length === 0) return null

  return (
    <section aria-labelledby="psychometric-accepted-heading" className="flex flex-col gap-3" data-testid="psychometric-accepted-tests">
      <h3 id="psychometric-accepted-heading" className="font-sans text-sm font-semibold text-foreground">
        {t("heading")}
      </h3>

      {uncoveredTraits.length > 0 ? (
        <p role="status" className="rounded-lg border border-border bg-muted px-3 py-2 font-sans text-xs text-foreground">
          {t("uncoveredWarning", { traits: uncoveredTraits.map((trait) => trait.traitName).join(", ") })}
        </p>
      ) : null}

      <ul className="divide-y divide-border rounded-xl border border-border bg-white">
        {tests.map((test) => {
          const status = acceptedTestStatus(test)
          return (
            <li key={test.linkId} className="flex flex-col gap-2 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words font-sans text-sm font-medium text-foreground">{test.title}</p>
                  <p className="font-sans text-xs text-muted-foreground">
                    {t("meta", { items: test.itemCount, minutes: test.durationMinutes ?? 0, attempts: test.maxAttempts ?? 1 })}
                  </p>
                </div>
                <span className="rounded-full border border-border bg-muted px-2.5 py-0.5 font-sans text-xs font-medium text-foreground">
                  {t(`status.${status}`)}
                </span>
              </div>

              {test.mappings.length > 0 ? (
                <ul className="space-y-0.5 font-sans text-xs text-muted-foreground">
                  {test.mappings.map((mapping) => (
                    <li key={`${mapping.traitKey}-${mapping.scaleKey}`}>
                      <span className="text-foreground">
                        {mapping.traitName}: {levelsLabel(mapping.traitExpectedLevels).toLowerCase()}
                      </span>
                      {" · "}
                      {t("measuredAs", {
                        scale: mapping.scaleName,
                        level: levelsLabel(mapping.expectedLevels).toLowerCase(),
                      })}
                    </li>
                  ))}
                </ul>
              ) : null}

              {!readOnly ? (
                <div className="flex flex-wrap items-center gap-3">
                  {canChangeAutoAssign(test) ? (
                    <AutoAssignStageControl
                      autoAssign={test.autoAssign}
                      stageId={test.autoAssignStageId}
                      effectiveStage={test.effectiveAutoAssignStage}
                      stages={stages}
                      disabled={isBusy}
                      onAutoAssignChange={(autoAssign) => void onAutoAssignChange(test.linkId, { autoAssign })}
                      onStageChange={(stageId) =>
                        void onAutoAssignChange(test.linkId, { autoAssign: true, stageId })
                      }
                    />
                  ) : null}
                  {canRemoveAcceptedTest(test) ? (
                    <Button
                      variant="ghost"
                      className="px-3 py-2"
                      disabled={isBusy}
                      onClick={() => setPending({ kind: "remove", test })}
                    >
                      {t("remove")}
                    </Button>
                  ) : null}
                  {canStopSendingAcceptedTest(test) ? (
                    <Button
                      variant="ghost"
                      className="px-3 py-2"
                      disabled={isBusy}
                      onClick={() => setPending({ kind: "stop", test })}
                    >
                      {t("stopSending")}
                    </Button>
                  ) : null}
                </div>
              ) : null}
              {test.sent && test.isActive ? (
                <p className="font-sans text-xs text-muted-foreground">{t("sentHint")}</p>
              ) : null}
            </li>
          )
        })}
      </ul>

      <ConfirmDialog
        isOpen={pending !== null}
        title={pending?.kind === "stop" ? t("stopTitle") : t("removeTitle")}
        description={pending?.kind === "stop" ? t("stopDescription") : t("removeDescription")}
        confirmLabel={pending?.kind === "stop" ? t("stopConfirm") : t("removeConfirm")}
        cancelLabel={t("cancel")}
        isConfirmLoading={busy === "removeTest" || busy === "stopSending"}
        onConfirm={() => void confirmPending()}
        onClose={() => setPending(null)}
      />
    </section>
  )
}
