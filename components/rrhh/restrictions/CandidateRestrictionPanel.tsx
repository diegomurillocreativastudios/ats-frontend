"use client"

import { useState } from "react"
import { useTranslations } from "next-intl"
import { ShieldAlert, UserX } from "lucide-react"

import type { CandidateRestrictionSummary } from "@/lib/api/candidate-restrictions"
import RestrictCandidateModal, {
  type RestrictCandidateResult,
} from "@/components/rrhh/restrictions/RestrictCandidateModal"
import RevokeRestrictionDialog from "@/components/rrhh/restrictions/RevokeRestrictionDialog"
import {
  formatRestrictionDate,
  formatRestrictionInstant,
} from "@/components/rrhh/restrictions/restriction-format"

export interface CandidateRestrictionPanelProps {
  candidateId: string
  candidateName: string
  restriction: CandidateRestrictionSummary | null | undefined
  createdByName?: string | null
  /** Se restringió o se quitó la restricción: el contenedor recarga la ficha. */
  onChanged: (change: { kind: "restricted"; result: RestrictCandidateResult } | { kind: "revoked" }) => void
}

const ACTION_CLASS =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-md px-4 font-sans text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"

/**
 * CA-43 / CA-38: en la ficha, aviso de candidato restringido con su acción para quitarla,
 * o la acción Restringir cuando no lo está.
 */
export function CandidateRestrictionPanel({
  candidateId,
  candidateName,
  restriction,
  createdByName,
  onChanged,
}: CandidateRestrictionPanelProps) {
  const t = useTranslations("CandidateRestrictions")
  const [restrictOpen, setRestrictOpen] = useState(false)
  const [revokeId, setRevokeId] = useState<string | null>(null)

  if (!restriction) {
    return (
      <>
        <button
          type="button"
          onClick={() => setRestrictOpen(true)}
          className={`${ACTION_CLASS} border border-border bg-card text-foreground hover:border-rose-300 hover:bg-rose-50 hover:text-rose-800`}
        >
          <UserX className="h-4 w-4" aria-hidden />
          {t("panel.restrict")}
        </button>
        <RestrictCandidateModal
          open={restrictOpen}
          candidates={[{ id: candidateId, name: candidateName }]}
          onClose={() => setRestrictOpen(false)}
          onRestricted={(result) => {
            setRestrictOpen(false)
            onChanged({ kind: "restricted", result })
          }}
        />
      </>
    )
  }

  const date = formatRestrictionInstant(restriction.createdAt)
  const byline = createdByName
    ? t("panel.byline", { reason: restriction.reasonName, author: createdByName, date })
    : t("panel.unregisteredByline", { reason: restriction.reasonName, date })
  const hides = restriction.effect === "Hide"

  return (
    <>
      <div
        role="alert"
        className={`flex flex-col gap-3 rounded-xl border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between ${
          hides ? "border-rose-200 bg-rose-50 text-rose-950" : "border-amber-200 bg-amber-50 text-amber-950"
        }`}
      >
        <div className="flex min-w-0 items-start gap-3">
          <ShieldAlert
            className={`mt-0.5 h-5 w-5 shrink-0 ${hides ? "text-rose-700" : "text-amber-700"}`}
            aria-hidden
          />
          <div className="min-w-0 space-y-0.5 font-sans">
            <p className="text-sm font-semibold">
              {hides
                ? t("panel.title")
                : restriction.endsOn
                  ? t("badges.unavailableUntil", { date: formatRestrictionDate(restriction.endsOn) })
                  : t("badges.unavailable")}
            </p>
            <p className="text-sm">{byline}</p>
            <p className={`text-xs ${hides ? "text-rose-900/80" : "text-amber-900/80"}`}>
              {hides ? t("panel.hiddenDetail") : t("panel.labelDetail")}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setRevokeId(restriction.restrictionId)}
          className={`${ACTION_CLASS} shrink-0 border ${
            hides
              ? "border-rose-300 bg-white text-rose-800 hover:bg-rose-100"
              : "border-amber-300 bg-white text-amber-900 hover:bg-amber-100"
          }`}
        >
          {t("revoke.action")}
        </button>
      </div>
      <RevokeRestrictionDialog
        restrictionId={revokeId}
        onClose={() => setRevokeId(null)}
        onRevoked={() => {
          setRevokeId(null)
          onChanged({ kind: "revoked" })
        }}
        onStale={() => onChanged({ kind: "revoked" })}
      />
    </>
  )
}
