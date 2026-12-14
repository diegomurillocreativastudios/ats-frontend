"use client"

import Link from "next/link"
import { useCallback, useEffect, useId, useState } from "react"
import { useTranslations } from "next-intl"
import { History, ShieldOff, UserPlus, UserSearch } from "lucide-react"

import Modal from "@/components/ui/Modal"
import Snackbar from "@/components/ui/Snackbar"
import {
  confirmRestrictionMatch,
  dismissRestrictionMatch,
  getCandidateRestrictionHistory,
  listActiveRestrictionReasons,
  listCandidateRestrictions,
  listRestrictionMatches,
  readRestrictionErrorCode,
  type CandidateRestriction,
  type RestrictionEvent,
  type RestrictionMatch,
  type RestrictionReason,
  type RestrictionStatusFilter,
} from "@/lib/api/candidate-restrictions"
import RestrictCandidateModal from "@/components/rrhh/restrictions/RestrictCandidateModal"
import RevokeRestrictionDialog from "@/components/rrhh/restrictions/RevokeRestrictionDialog"
import {
  RESTRICTION_PILL_HIDE,
  RESTRICTION_PILL_LABEL,
  RESTRICTION_PILL_NEUTRAL,
  formatRestrictionDate,
  formatRestrictionInstant,
  formatRestrictionInstantWithTime,
} from "@/components/rrhh/restrictions/restriction-format"

export type RestrictedView = "restrictions" | "matches"

export interface RestrictedCandidatesViewProps {
  initialView?: RestrictedView
}

const STATUSES: RestrictionStatusFilter[] = ["Active", "Expired", "Revoked"]
const STATUS_LABEL_KEY: Record<RestrictionStatusFilter, string> = {
  Active: "view.statusActive",
  Expired: "view.statusExpired",
  Revoked: "view.statusRevoked",
}

const TH = "sticky top-0 z-10 border-b border-border bg-muted px-4 py-3 text-left font-sans text-[13px] font-semibold text-foreground"
const TD = "border-b border-border px-4 py-3 align-middle font-sans text-[13px] text-foreground"
const ICON_BUTTON =
  "inline-flex h-9 w-9 items-center justify-center rounded-md font-sans text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-1"

type Snack = { open: boolean; variant: "success" | "error" | "warning"; message: string }

/**
 * Vista Restringidos (CA-31 a CA-33, CA-42): lista con filtros, historial, quitar restricción
 * y revisión de posibles coincidencias.
 */
export default function RestrictedCandidatesView({ initialView = "restrictions" }: RestrictedCandidatesViewProps) {
  const t = useTranslations("CandidateRestrictions")
  const baseId = useId()
  const [view, setView] = useState<RestrictedView>(initialView)

  const [status, setStatus] = useState<RestrictionStatusFilter>("Active")
  const [reasonId, setReasonId] = useState("")
  const [reasons, setReasons] = useState<RestrictionReason[]>([])
  const [rows, setRows] = useState<CandidateRestriction[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)

  const [matches, setMatches] = useState<RestrictionMatch[]>([])
  const [matchesError, setMatchesError] = useState(false)
  const [busyMatchId, setBusyMatchId] = useState<string | null>(null)

  const [historyFor, setHistoryFor] = useState<CandidateRestriction | null>(null)
  const [history, setHistory] = useState<RestrictionEvent[] | null>(null)
  const [historyError, setHistoryError] = useState(false)
  const [revokeId, setRevokeId] = useState<string | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const [snack, setSnack] = useState<Snack>({ open: false, variant: "success", message: "" })

  const notify = useCallback((message: string, variant: Snack["variant"] = "success") => {
    setSnack({ open: true, variant, message })
  }, [])

  const loadRows = useCallback(async () => {
    setLoading(true)
    setLoadError(false)
    try {
      setRows(await listCandidateRestrictions(reasonId ? { status, reasonId } : { status }))
    } catch {
      setRows([])
      setLoadError(true)
    } finally {
      setLoading(false)
    }
  }, [status, reasonId])

  const loadMatches = useCallback(async () => {
    setMatchesError(false)
    try {
      setMatches(await listRestrictionMatches("Pending"))
    } catch {
      setMatches([])
      setMatchesError(true)
    }
  }, [])

  useEffect(() => {
    void loadRows()
  }, [loadRows])

  useEffect(() => {
    void loadMatches()
    listActiveRestrictionReasons()
      .then(setReasons)
      .catch(() => setReasons([]))
  }, [loadMatches])

  useEffect(() => {
    if (!historyFor) return
    let cancelled = false
    setHistory(null)
    setHistoryError(false)
    getCandidateRestrictionHistory(historyFor.id)
      .then((events) => !cancelled && setHistory(events))
      .catch(() => !cancelled && setHistoryError(true))
    return () => {
      cancelled = true
    }
  }, [historyFor])

  const resolveMatch = async (match: RestrictionMatch, action: "confirm" | "dismiss") => {
    setBusyMatchId(match.id)
    try {
      if (action === "confirm") await confirmRestrictionMatch(match.id)
      else await dismissRestrictionMatch(match.id)
      setMatches((cur) => cur.filter((m) => m.id !== match.id))
      notify(action === "confirm" ? t("matches.confirmed") : t("matches.dismissed"))
      if (action === "confirm") void loadRows()
    } catch (err) {
      const code = readRestrictionErrorCode(err)
      if (code === "restriction_match_not_pending" || code === "restriction_match_not_found") {
        notify(t(`errors.${code}`), "warning")
        void loadMatches()
      } else {
        notify(t("errors.generic"), "error")
      }
    } finally {
      setBusyMatchId(null)
    }
  }

  const tabId = (v: RestrictedView) => `${baseId}-tab-${v}`
  const panelId = (v: RestrictedView) => `${baseId}-panel-${v}`

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label={t("view.title")} className="inline-flex rounded-lg bg-muted p-1">
          {(["restrictions", "matches"] as const).map((v) => {
            const selected = view === v
            return (
              <button
                key={v}
                id={tabId(v)}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={panelId(v)}
                onClick={() => setView(v)}
                className={`inline-flex min-h-9 items-center gap-2 rounded-md px-3.5 font-sans text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple ${
                  selected ? "bg-card font-semibold text-foreground shadow-sm" : "font-medium text-muted-foreground hover:text-foreground"
                }`}
              >
                {v === "restrictions" ? t("view.restrictionsTab") : t("tabs.matches")}
                {v === "matches" && matches.length > 0 ? (
                  <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-rose-600 px-1.5 font-sans text-[11px] font-semibold leading-5 text-white tabular-nums">
                    {matches.length}
                  </span>
                ) : null}
              </button>
            )
          })}
        </div>
        <button
          type="button"
          onClick={() => setAddOpen(true)}
          className="inline-flex min-h-10 items-center gap-2 rounded-md bg-vo-purple px-4 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
        >
          <UserPlus className="h-4 w-4" aria-hidden />
          {t("view.addUnregistered")}
        </button>
      </div>

      {view === "restrictions" ? (
        <section id={panelId("restrictions")} role="tabpanel" aria-labelledby={tabId("restrictions")} className="flex min-h-0 flex-1 flex-col gap-3">
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <fieldset className="flex flex-wrap items-center gap-1">
              <legend className="sr-only">{t("view.statusLabel")}</legend>
              {STATUSES.map((s) => (
                <label
                  key={s}
                  className={`inline-flex min-h-9 cursor-pointer items-center rounded-full border px-3.5 font-sans text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-vo-purple ${
                    status === s
                      ? "border-vo-purple bg-vo-purple/10 font-semibold text-foreground"
                      : "border-border bg-card font-medium text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <input
                    type="radio"
                    name={`${baseId}-status`}
                    value={s}
                    checked={status === s}
                    onChange={() => setStatus(s)}
                    className="sr-only"
                  />
                  {t(STATUS_LABEL_KEY[s])}
                </label>
              ))}
            </fieldset>
            <div className="flex items-center gap-2">
              <label htmlFor={`${baseId}-reason`} className="font-sans text-sm text-muted-foreground">
                {t("view.reasonFilter")}
              </label>
              <select
                id={`${baseId}-reason`}
                value={reasonId}
                onChange={(e) => setReasonId(e.target.value)}
                className="h-9 rounded-md border border-input bg-card px-2.5 font-sans text-sm text-foreground focus:border-vo-purple focus:outline-none focus:ring-2 focus:ring-vo-purple/30"
              >
                <option value="">{t("view.allReasons")}</option>
                {reasons.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card">
            {loading && rows.length === 0 ? (
              <div className="flex flex-1 items-center justify-center py-16">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-vo-purple border-t-transparent" aria-hidden />
              </div>
            ) : loadError ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-center">
                <p className="font-sans text-sm text-destructive" role="alert">
                  {t("view.loadError")}
                </p>
                <button
                  type="button"
                  onClick={() => void loadRows()}
                  className="rounded-md bg-vo-purple px-4 py-2 font-sans text-sm font-medium text-white hover:bg-vo-purple-hover"
                >
                  {t("view.retry")}
                </button>
              </div>
            ) : rows.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-16 text-center">
                <ShieldOff className="h-10 w-10 text-muted-foreground" aria-hidden />
                <p className="font-sans text-sm font-medium text-foreground">{t("view.empty")}</p>
                <p className="max-w-md font-sans text-sm text-muted-foreground">{t("view.emptyHint")}</p>
              </div>
            ) : (
              <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
                <table className="w-full min-w-[760px] border-separate border-spacing-0">
                  <thead>
                    <tr>
                      <th className={TH} scope="col">{t("columns.candidate")}</th>
                      <th className={TH} scope="col">{t("columns.reason")}</th>
                      <th className={TH} scope="col">{t("columns.effect")}</th>
                      <th className={TH} scope="col">{t("columns.until")}</th>
                      <th className={TH} scope="col">{t("columns.createdBy")}</th>
                      <th className={`${TH} text-right`} scope="col">{t("columns.actions")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <RestrictionRow
                        key={row.id}
                        row={row}
                        onHistory={() => setHistoryFor(row)}
                        onRevoke={row.isActive && !row.revokedAt ? () => setRevokeId(row.id) : undefined}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      ) : (
        <section id={panelId("matches")} role="tabpanel" aria-labelledby={tabId("matches")} className="flex min-h-0 flex-1 flex-col">
          {matchesError ? (
            <p className="font-sans text-sm text-destructive" role="alert">
              {t("matches.loadError")}
            </p>
          ) : matches.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card px-6 py-16 text-center">
              <UserSearch className="h-10 w-10 text-muted-foreground" aria-hidden />
              <p className="font-sans text-sm text-muted-foreground">{t("matches.empty")}</p>
            </div>
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
              {matches.map((match) => (
                <li key={match.id} className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <Link
                      href={`/portal-rrhh/candidatos/${match.candidateProfileId}`}
                      className="font-sans text-sm font-semibold text-foreground underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                    >
                      {match.candidateName ?? match.candidateProfileId}
                    </Link>
                    {match.restrictionReasonName ? (
                      <p className="font-sans text-xs text-muted-foreground">
                        {t("matches.matchesWith", { reason: match.restrictionReasonName })}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {match.matchedFields.map((field) => (
                        <span key={field} className={RESTRICTION_PILL_NEUTRAL}>
                          {t(`fields.${field}`)}
                        </span>
                      ))}
                      <span className={match.strength === "Strong" ? RESTRICTION_PILL_HIDE : RESTRICTION_PILL_LABEL}>
                        {t(`strength.${match.strength}`)}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      disabled={busyMatchId === match.id}
                      onClick={() => void resolveMatch(match, "dismiss")}
                      className="inline-flex min-h-9 items-center rounded-md border border-border bg-card px-3.5 font-sans text-sm font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                    >
                      {t("matches.dismiss")}
                    </button>
                    <button
                      type="button"
                      disabled={busyMatchId === match.id}
                      onClick={() => void resolveMatch(match, "confirm")}
                      className="inline-flex min-h-9 items-center rounded-md bg-rose-700 px-3.5 font-sans text-sm font-medium text-white transition-colors hover:bg-rose-800 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-700 focus-visible:ring-offset-2"
                    >
                      {t("matches.confirm")}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <Modal
        isOpen={historyFor != null}
        onClose={() => setHistoryFor(null)}
        title={t("history.title")}
        description={historyFor ? (historyFor.candidateName ?? historyFor.email ?? historyFor.nationalId ?? historyFor.phone ?? undefined) : undefined}
        size="md"
        overlayZIndexClass="z-[100]"
      >
        {historyError ? (
          <p className="font-sans text-sm text-destructive" role="alert">
            {t("history.error")}
          </p>
        ) : history == null ? (
          <p className="font-sans text-sm text-muted-foreground">{t("history.loading")}</p>
        ) : history.length === 0 ? (
          <p className="font-sans text-sm text-muted-foreground">{t("history.empty")}</p>
        ) : (
          <ol className="relative space-y-4 border-l border-border pl-5">
            {history.map((event, i) => (
              <li key={`${event.type}-${event.at}-${i}`} className="relative">
                <span className="absolute -left-[1.6rem] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-card bg-vo-purple" aria-hidden />
                <p className="font-sans text-sm font-semibold text-foreground">{t(`events.${event.type}`)}</p>
                <p className="font-sans text-xs text-muted-foreground">
                  <span>{event.actorUserId ? (event.actorName ?? event.actorUserId) : t("history.system")}</span>
                  <span aria-hidden> · </span>
                  <time dateTime={event.at} className="tabular-nums">
                    {formatRestrictionInstantWithTime(event.at)}
                  </time>
                </p>
              </li>
            ))}
          </ol>
        )}
      </Modal>

      <RevokeRestrictionDialog
        restrictionId={revokeId}
        onClose={() => setRevokeId(null)}
        onRevoked={() => {
          setRevokeId(null)
          notify(t("revoke.success"))
          void loadRows()
        }}
        onStale={() => void loadRows()}
      />

      <RestrictCandidateModal
        open={addOpen}
        candidates={[]}
        allowUnregistered
        onClose={() => setAddOpen(false)}
        onRestricted={() => {
          setAddOpen(false)
          notify(t("list.restrictedOne"))
          void loadRows()
        }}
      />

      <Snackbar
        open={snack.open}
        onClose={() => setSnack((cur) => ({ ...cur, open: false }))}
        variant={snack.variant}
        message={snack.message}
      />
    </div>
  )
}

function RestrictionRow({
  row,
  onHistory,
  onRevoke,
}: {
  row: CandidateRestriction
  onHistory: () => void
  onRevoke?: () => void
}) {
  const t = useTranslations("CandidateRestrictions")
  const identifier = row.email ?? row.nationalId ?? row.phone
  const primary = row.candidateName ?? identifier ?? "—"

  return (
    <tr>
      <td className={TD}>
        <div className="flex min-w-0 flex-col gap-0.5">
          {row.candidateProfileId ? (
            <Link
              href={`/portal-rrhh/candidatos/${row.candidateProfileId}`}
              className="font-semibold underline-offset-4 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
            >
              {primary}
            </Link>
          ) : (
            <span className="font-semibold">{primary}</span>
          )}
          {row.candidateName && identifier ? (
            <span className="max-w-[200px] truncate text-xs text-muted-foreground" title={identifier.toLowerCase()}>{identifier.toLowerCase()}</span>
          ) : !row.candidateProfileId ? (
            <span className="text-xs text-muted-foreground">{t("view.unregistered")}</span>
          ) : null}
        </div>
      </td>
      <td className={TD}>
        <span>{row.reasonName}</span>
        {row.note ? <p className="mt-0.5 max-w-[260px] truncate text-xs text-muted-foreground" title={row.note}>{row.note}</p> : null}
      </td>
      <td className={TD}>
        <span className={row.effect === "Hide" ? RESTRICTION_PILL_HIDE : RESTRICTION_PILL_LABEL}>{t(`effect.${row.effect}`)}</span>
      </td>
      <td className={`${TD} tabular-nums`}>
        {row.endsOn ? <span>{formatRestrictionDate(row.endsOn)}</span> : <span className="text-muted-foreground">{t("view.noEndDate")}</span>}
      </td>
      <td className={TD}>
        <div className="flex flex-col gap-0.5">
          <span className="block max-w-[180px] truncate" title={row.createdByName ?? undefined}>{row.createdByName ?? "—"}</span>
          <span className="text-xs tabular-nums text-muted-foreground">{formatRestrictionInstant(row.createdAt)}</span>
        </div>
      </td>
      <td className={`${TD} text-right`}>
        <div className="flex items-center justify-end gap-1">
          <button type="button" onClick={onHistory} className={ICON_BUTTON} title={t("history.open")}>
            <History className="h-4 w-4" aria-hidden />
            <span className="sr-only">{t("history.open")}</span>
          </button>
          {onRevoke ? (
            <button
              type="button"
              onClick={onRevoke}
              title={t("revoke.action")}
              className={`${ICON_BUTTON} hover:bg-rose-50 hover:text-rose-800`}
            >
              <ShieldOff className="h-4 w-4" aria-hidden />
              <span className="sr-only">{t("revoke.action")}</span>
            </button>
          ) : null}
        </div>
      </td>
    </tr>
  )
}
