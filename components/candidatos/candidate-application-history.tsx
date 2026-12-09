"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useTranslations } from "next-intl"
import { EmptyState } from "@/components/pruebas/shared/empty-state"
import { ErrorState } from "@/components/pruebas/shared/error-state"
import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import { Button } from "@/components/ui/Button"
import {
  CandidateNotFoundError,
  getCandidateApplicationHistory,
  type CandidateApplicationHistoryItem,
} from "@/lib/api/candidate-application-history"
import { formatInterviewLocalDateTime } from "@/lib/interview-datetime"

export interface CandidateApplicationHistoryProps {
  candidateId: string
  /** Vacante desde la que se abrió el candidato; su fila se marca como "Vacante actual". */
  currentVacancyId?: string | null
}

type LoadState =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "not-found" }
  | { kind: "ready"; items: CandidateApplicationHistoryItem[] }

type StatusKind = "hired" | "withdrawn" | "discarded" | "normal"

const BADGE_STYLES: Record<StatusKind, string> = {
  hired: "border-emerald-700/40 bg-emerald-600/10 text-emerald-900",
  withdrawn: "border-border bg-muted text-muted-foreground",
  discarded: "border-destructive/40 bg-destructive/10 text-destructive",
  normal: "border-border bg-background text-foreground",
}

const SOURCE_KEYS: Record<string, string> = {
  Recruiter: "sourceRecruiter",
  Personal: "sourcePersonal",
  PersonalAppliance: "sourcePersonal",
  LinkedIn: "sourceLinkedIn",
  Referral: "sourceReferral",
  JobBoard: "sourceJobBoard",
  Other: "sourceOther",
}

export function CandidateApplicationHistory({
  candidateId,
  currentVacancyId = null,
}: CandidateApplicationHistoryProps) {
  const t = useTranslations("RecruiterPortal.candidateApplicationHistory")
  const [state, setState] = useState<LoadState>({ kind: "loading" })

  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    getCandidateApplicationHistory(candidateId)
      .then((items) => {
        if (!cancelled) setState({ kind: "ready", items })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setState(
          err instanceof CandidateNotFoundError
            ? { kind: "not-found" }
            : { kind: "error" }
        )
      })
    return () => {
      cancelled = true
    }
  }, [candidateId, attempt])

  const handleRetry = () => {
    setState({ kind: "loading" })
    setAttempt((n) => n + 1)
  }

  if (state.kind === "loading") {
    return <LoadingSkeleton variant="list" rows={4} />
  }

  if (state.kind === "not-found") {
    return <ErrorState title={t("notFound")} />
  }

  if (state.kind === "error") {
    return (
      <ErrorState
        title={t("error")}
        action={
          <Button variant="outline" onClick={handleRetry}>
            {t("retry")}
          </Button>
        }
      />
    )
  }

  if (state.items.length === 0) {
    return <EmptyState title={t("empty")} />
  }

  return (
    <section aria-label={t("title")} className="flex flex-col gap-3">
      <p className="font-sans text-sm font-medium text-foreground">
        {t("count", { count: state.items.length })}
      </p>

      <div
        className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1.6fr)_5rem_minmax(0,1.2fr)_minmax(0,1.2fr)] gap-4 px-4 font-sans text-xs font-semibold uppercase tracking-wide text-muted-foreground md:grid"
        aria-hidden
      >
        <span>{t("vacancy")}</span>
        <span>{t("company")}</span>
        <span>{t("status")}</span>
        <span>{t("match")}</span>
        <span>{t("source")}</span>
        <span>{t("appliedAt")}</span>
      </div>

      <ul className="flex flex-col gap-3">
        {state.items.map((item) => (
          <ApplicationRow
            key={item.applicationId}
            item={item}
            isCurrent={
              currentVacancyId != null && item.vacancyId === currentVacancyId
            }
          />
        ))}
      </ul>
    </section>
  )
}

function ApplicationRow({
  item,
  isCurrent,
}: {
  item: CandidateApplicationHistoryItem
  isCurrent: boolean
}) {
  const t = useTranslations("RecruiterPortal.candidateApplicationHistory")
  const kind = resolveStatusKind(item)
  const badgeLabel = kind === "normal" ? item.statusName : t(`badge.${kind}`)
  const sourceKey = SOURCE_KEYS[item.source]
  const sourceLabel = sourceKey ? t(sourceKey) : item.source
  const matchLabel =
    item.matchScore > 0 ? t("matchValue", { value: Math.round(item.matchScore) }) : "—"

  return (
    <li
      data-testid="application-history-row"
      className="glass-card grid gap-3 rounded-2xl p-4 font-sans text-sm md:grid-cols-[minmax(0,2fr)_minmax(0,1.2fr)_minmax(0,1.6fr)_5rem_minmax(0,1.2fr)_minmax(0,1.2fr)] md:items-center md:gap-4"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <Link
          href={`/portal-rrhh/vacantes/${encodeURIComponent(item.vacancyId)}`}
          className="truncate font-semibold text-vo-purple hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
        >
          {item.vacancyTitle}
        </Link>
        {isCurrent ? (
          <span className="w-fit rounded-full border border-vo-purple/40 bg-vo-purple/10 px-2 py-0.5 text-xs font-medium text-vo-purple">
            {t("badge.currentVacancy")}
          </span>
        ) : null}
      </div>

      <Cell label={t("company")}>{item.companyName}</Cell>

      <Cell label={t("status")}>
        <div className="flex flex-col items-start gap-1">
          <span
            data-testid="application-status-badge"
            data-kind={kind}
            className={`inline-flex max-w-full items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${BADGE_STYLES[kind]}`}
          >
            {badgeLabel}
          </span>
          <span className="text-xs text-muted-foreground">{item.stageName}</span>
          {item.hiredAtUtc ? (
            <span className="text-xs text-muted-foreground">
              {t(item.isHired ? "hiredOn" : "wasHiredOn", {
                date: formatInterviewLocalDateTime(item.hiredAtUtc),
              })}
            </span>
          ) : null}
        </div>
      </Cell>

      <Cell label={t("match")}>
        <span data-testid="application-match" className="tabular-nums">
          {matchLabel}
        </span>
      </Cell>

      <Cell label={t("source")}>
        <span data-testid="application-source">{sourceLabel}</span>
      </Cell>

      <Cell label={t("appliedAt")}>
        <div className="flex flex-col">
          <span className="tabular-nums">
            {formatInterviewLocalDateTime(item.appliedAt)}
          </span>
          <span className="text-xs text-muted-foreground">
            {t("updatedAt", {
              date: formatInterviewLocalDateTime(item.updatedAt),
            })}
          </span>
        </div>
      </Cell>
    </li>
  )
}

function Cell({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="text-xs text-muted-foreground md:hidden">{label}</span>
      <div className="min-w-0 text-foreground">{children}</div>
    </div>
  )
}

/** El estado refleja la última decisión: Retirado > Descartado > Contratado. */
function resolveStatusKind(item: CandidateApplicationHistoryItem): StatusKind {
  if (item.isWithdrawn) return "withdrawn"
  if (item.isDiscarded) return "discarded"
  if (item.isHired) return "hired"
  return "normal"
}
