"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import {
  AssessmentFollowUpResultsBody,
  type AssessmentFollowUpResultsLabels,
} from "@/components/pruebas/shared/assessment-follow-up-results"
import Modal from "@/components/ui/Modal"
import { Button } from "@/components/ui/Button"
import { fetchAssessmentFollowUp } from "@/lib/api/recruiter-assessment-follow-up"
import type {
  EvaluationFollowUpDetail,
  EvaluationFollowUpOutcome,
  EvaluationFollowUpVerdict,
} from "@/lib/recruiter/evaluation-follow-up"

export type EvaluationFollowUpLoader = (
  applicationId: string,
) => Promise<EvaluationFollowUpDetail>

export interface EvaluationFollowUpModalProps {
  isOpen: boolean
  onClose: () => void
  applicationId: string | null
  candidateLabel?: string | null
  loadDetail?: EvaluationFollowUpLoader
}

export function EvaluationFollowUpModal({
  isOpen,
  onClose,
  applicationId,
  candidateLabel,
  loadDetail = fetchAssessmentFollowUp,
}: EvaluationFollowUpModalProps) {
  const t = useTranslations(
    "RecruiterPortal.vacancies.matching.evaluationFollowUp",
  )
  const locale = useLocale()
  const [detail, setDetail] = useState<EvaluationFollowUpDetail | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    if (!applicationId) return
    setIsLoading(true)
    setError(null)
    try {
      const next = await loadDetail(applicationId)
      setDetail(next)
    } catch {
      setDetail(null)
      setError(t("errorGeneric"))
    } finally {
      setIsLoading(false)
    }
  }, [applicationId, loadDetail, t])

  useEffect(() => {
    if (!isOpen || !applicationId) return
    setDetail(null)
    setError(null)
    void load()
    // Reload when the modal opens for an application.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentional open/id gate
  }, [isOpen, applicationId])

  const handleClose = useCallback(() => {
    if (isLoading) return
    onClose()
  }, [isLoading, onClose])

  const labels = useMemo<AssessmentFollowUpResultsLabels>(
    () => ({
      loading: t("loading"),
      retry: t("retry"),
      noAssignmentTitle: t("noAssignmentTitle"),
      versionLabel: (version) => t("versionLabel", { version }),
      statusLabel: t("statusLabel"),
      outcomeLabel: (outcome: EvaluationFollowUpOutcome) =>
        t(`outcomes.${outcome}`),
      assignedAt: (date) => t("assignedAt", { date }),
      expiresAt: (date) => t("expiresAt", { date }),
      submittedAt: (date) => t("submittedAt", { date }),
      scoreLabel: (score, maxScore) => t("scoreLabel", { score, maxScore }),
      questionsAria: t("questionsAria"),
      selectedAnswer: t("selectedAnswer"),
      correctAnswer: t("correctAnswer"),
      emptyValue: t("emptyValue"),
      pendingHint: t("pendingHint"),
      verdictLabel: (verdict: EvaluationFollowUpVerdict) =>
        t(`verdicts.${verdict}`),
    }),
    [t],
  )

  if (!applicationId) return null

  const trimmedCandidate = candidateLabel?.trim() ?? ""

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={t("modalTitle")}
      description={
        trimmedCandidate
          ? t("modalDescription", { name: trimmedCandidate })
          : undefined
      }
      size="lg"
      closeOnOverlayClick={!isLoading}
      overlayZIndexClass="z-[100]"
      contentClassName="modal-surface-solid"
      footer={
        <div className="flex w-full justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={isLoading}
            className="min-h-11"
          >
            {t("close")}
          </Button>
        </div>
      }
    >
      <AssessmentFollowUpResultsBody
        isLoading={isLoading}
        error={error}
        detail={detail}
        locale={locale}
        labels={labels}
        onRetry={() => void load()}
      />
    </Modal>
  )
}
