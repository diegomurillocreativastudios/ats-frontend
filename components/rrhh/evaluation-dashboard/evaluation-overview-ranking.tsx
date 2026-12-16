"use client"

import { useMemo } from "react"
import { useTranslations } from "next-intl"

import { LoadingSkeleton } from "@/components/pruebas/shared/loading-skeleton"
import {
  evaluationHeadingStyle,
  evaluationPercentStyle,
  evaluationPrintColorStyle,
  formatEvaluationPercent,
  renderEvaluationPercent,
} from "@/lib/rrhh/evaluation-dashboard"
import {
  CANDIDATE_EVALUATION_AXES,
  candidateVisibleName,
  formatRankDeltaText,
  rankDeltaDirection,
  sortCandidateRankingRows,
  vacancyHeadingText,
  type CandidateEvaluationAxes,
  type CandidateEvaluationAxisKey,
  type CandidateEvaluationEmptyVacancy,
  type CandidateEvaluationRankingRow,
  type CandidateEvaluationScoreStatus,
  type CandidateEvaluationUnrankedRow,
  type CandidateEvaluationVacancy,
} from "@/lib/rrhh/candidate-evaluation-report"
import type {
  EvaluationOverviewSortDir,
  EvaluationOverviewSortKey,
} from "@/lib/rrhh/evaluation-overview"

export interface EvaluationOverviewRankingProps {
  vacancies: readonly CandidateEvaluationVacancy[]
  emptyVacancies?: readonly CandidateEvaluationEmptyVacancy[]
  selectedKey: string | null
  hoveredKey: string | null
  sortBy: EvaluationOverviewSortKey
  sortDir: EvaluationOverviewSortDir
  isLoading: boolean
  onSelect: (vacancyId: string, candidateId: string) => void
  onHover: (key: string | null) => void
  onSortChange: (sort: EvaluationOverviewSortKey) => void
  className?: string
  forPdf?: boolean
}

/** One green for every axis. Width, not hue, carries the value. */
const AXIS_BAR_COLOR = "#256D35"
const AXIS_TRACK_PX = 28
const AXIS_TRACK_HEIGHT = 4
const AXIS_TRACK_COLOR = "#E6EBE4"

const RANK_NUMERIC_STYLE = {
  whiteSpace: "nowrap",
  fontVariantNumeric: "tabular-nums",
  letterSpacing: "0px",
} as const

export function evaluationAxisBarWidth(value: number | null): number {
  if (value === null || !Number.isFinite(value) || value <= 0) return 0
  const ratio = Math.min(100, value) / 100
  return Math.max(2, Math.round(ratio * AXIS_TRACK_PX))
}

const LEGACY_AXIS_LABEL: Record<CandidateEvaluationAxisKey, string> = {
  cv: "cv",
  tecnica: "technical",
  psicometrica: "psychometric",
  entrevista: "interview",
}

const TABLE_CLASS = "w-full table-fixed border-collapse text-left"
const TABLE_STYLE = {
  width: "100%",
  tableLayout: "fixed" as const,
  borderCollapse: "collapse" as const,
}

function selectionKey(vacancyId: string, candidateId: string): string {
  return `${vacancyId}:${candidateId}`
}

function ColumnGroup() {
  return (
    <colgroup>
      <col style={{ width: "14%" }} />
      <col style={{ width: "32%" }} />
      <col style={{ width: "14%" }} />
      <col style={{ width: "22%" }} />
      <col style={{ width: "18%" }} />
    </colgroup>
  )
}

export function EvaluationAxisMiniBars({
  scores,
}: {
  scores: CandidateEvaluationAxes
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.ranking")
  const tAxes = useTranslations("PruebasPortal.evaluationDashboard.axes.labels")

  return (
    <table
      style={{ borderCollapse: "separate", borderSpacing: "4px 0", width: "auto" }}
      aria-hidden={false}
    >
      <tbody>
        <tr>
          {CANDIDATE_EVALUATION_AXES.map((key) => {
            const value = scores[key]
            const axisLabel = tAxes(LEGACY_AXIS_LABEL[key])
            const shortLabel = t(`axisShort.${key}`)
            const empty = value === null || !Number.isFinite(value)
            const precise = empty ? t("axisEmpty") : formatEvaluationPercent(value)
            const shown = empty ? "—" : String(Math.round(value))
            return (
              <td
                key={key}
                style={{
                  width: 36,
                  padding: 0,
                  textAlign: "center",
                  verticalAlign: "middle",
                  boxSizing: "border-box",
                  lineHeight: "12px",
                }}
                title={`${axisLabel}: ${precise}`}
                aria-label={`${axisLabel}: ${precise}`}
              >
                {empty ? null : (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width={AXIS_TRACK_PX}
                    height={AXIS_TRACK_HEIGHT}
                    viewBox={`0 0 ${AXIS_TRACK_PX} ${AXIS_TRACK_HEIGHT}`}
                    data-axis-track="true"
                    aria-hidden
                    focusable="false"
                    shapeRendering="crispEdges"
                    style={{
                      display: "block",
                      width: AXIS_TRACK_PX,
                      height: AXIS_TRACK_HEIGHT,
                      margin: "0 auto 2px",
                    }}
                  >
                    <rect
                      x="0"
                      y="0"
                      width={AXIS_TRACK_PX}
                      height={AXIS_TRACK_HEIGHT}
                      fill={AXIS_TRACK_COLOR}
                    />
                    {evaluationAxisBarWidth(value) > 0 ? (
                      <rect
                        data-axis-bar="true"
                        x="0"
                        y="0"
                        width={evaluationAxisBarWidth(value)}
                        height={AXIS_TRACK_HEIGHT}
                        fill={AXIS_BAR_COLOR}
                      />
                    ) : null}
                  </svg>
                )}
                <span
                  data-axis-value={empty ? "empty" : shown}
                  style={{
                    display: "block",
                    fontSize: 10,
                    lineHeight: "12px",
                    fontWeight: 600,
                    fontVariantNumeric: "tabular-nums",
                    whiteSpace: "nowrap",
                    color: empty ? "#75767A" : "#1F2933",
                  }}
                >
                  {shown}
                </span>
                <span
                  style={{
                    display: "block",
                    marginTop: 1,
                    fontSize: 9,
                    lineHeight: "11px",
                    whiteSpace: "nowrap",
                    color: empty ? "#75767A" : "#57585B",
                  }}
                >
                  {shortLabel}
                </span>
              </td>
            )
          })}
        </tr>
      </tbody>
    </table>
  )
}

const STATUS_KEY: Record<CandidateEvaluationScoreStatus, string> = {
  cv_only: "statusCvOnly",
  partial: "statusPartial",
  complete: "statusComplete",
  no_score: "statusNoScore",
}

export function EvaluationScoreStatusBadge({
  status,
  isPartial,
  axesUsed,
  axesExpected,
}: {
  status: CandidateEvaluationScoreStatus | string
  isPartial: boolean
  axesUsed: number
  axesExpected: number
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.ranking")
  const normalized = status === "none" ? "no_score" : status
  const known = STATUS_KEY[normalized as CandidateEvaluationScoreStatus]
  const label = known ? t(known) : String(normalized).replaceAll("_", " ")
  const tooltip = isPartial
    ? t("partialTooltip", {
        used: axesUsed,
        total: Math.max(axesExpected, 1),
      })
    : undefined

  return (
    <span
      data-score-status={normalized}
      className="evaluation-score-badge"
      style={{
        boxSizing: "border-box",
        display: "inline-block",
        height: 20,
        margin: 0,
        padding: "0 8px",
        borderRadius: 999,
        border: "1px solid #A8D98A",
        backgroundColor: "#E7F5DE",
        color: "#14532d",
        fontSize: 10,
        lineHeight: "18px",
        fontWeight: 600,
        whiteSpace: "nowrap",
        verticalAlign: "middle",
        fontKerning: "none",
        textRendering: "geometricPrecision",
        ...evaluationPrintColorStyle,
      }}
      aria-label={t("statusAria", { status: label })}
      title={tooltip}
    >
      {label}
    </span>
  )
}

function RankDelta({ delta }: { delta: number | null }) {
  const t = useTranslations("PruebasPortal.evaluationOverview.ranking")
  const text = formatRankDeltaText(delta)
  if (!text || delta === null) return null
  const direction = rankDeltaDirection(delta)
  const label =
    direction === "up"
      ? t("deltaUpAria", { count: delta })
      : direction === "down"
        ? t("deltaDownAria", { count: Math.abs(delta) })
        : t("deltaSameAria")
  return (
    <span className="text-foreground" aria-label={label}>
      {` ${text}`}
    </span>
  )
}

const REASON_KEY: Record<string, string> = {
  no_cv: "reasons.no_cv",
  cv_unprocessed: "reasons.cv_unprocessed",
  no_data: "reasons.no_data",
  sin_cv: "reasons.no_cv",
  sin_datos: "reasons.no_data",
  cv_sin_procesar: "reasons.cv_unprocessed",
  sin_puntaje: "reasons.sin_puntaje",
}

function reasonLabel(
  reason: string,
  t: (key: string) => string,
): string {
  const key = REASON_KEY[reason]
  if (key) return t(key)
  const words = reason.replaceAll("_", " ").trim()
  if (!words) return words
  return words.charAt(0).toLocaleUpperCase("es") + words.slice(1)
}

function duplicateCandidateIds(
  rows: readonly Pick<CandidateEvaluationRankingRow, "candidateId" | "possibleDuplicateOf">[],
): Set<string> {
  const ids = new Set<string>()
  for (const row of rows) {
    if (!row.possibleDuplicateOf) continue
    ids.add(row.candidateId)
    ids.add(row.possibleDuplicateOf)
  }
  return ids
}

function HeaderRow({
  forPdf,
  sortBy,
  sortDir,
  onSortChange,
}: {
  forPdf: boolean
  sortBy: EvaluationOverviewSortKey
  sortDir: EvaluationOverviewSortDir
  onSortChange: (sort: EvaluationOverviewSortKey) => void
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.ranking")
  const columns: { key: EvaluationOverviewSortKey | null; label: string }[] = [
    { key: "finalPosition", label: t("position") },
    { key: "name", label: t("name") },
    { key: "overall", label: t("overall") },
    { key: null, label: t("axes") },
    { key: null, label: t("status") },
  ]
  return (
    <tr className="border-b border-border text-xs font-medium text-muted-foreground">
      {columns.map((column) => {
        const active = column.key !== null && sortBy === column.key
        const text = `${column.label}${active ? (sortDir === "asc" ? " ↑" : " ↓") : ""}`
        return (
          <th
            key={column.label}
            scope="col"
            className="px-2 py-2 text-left font-medium"
            aria-sort={
              column.key
                ? active
                  ? sortDir === "asc"
                    ? "ascending"
                    : "descending"
                  : "none"
                : undefined
            }
          >
            {column.key && !forPdf ? (
              <button
                type="button"
                className="whitespace-nowrap hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
                onClick={() => onSortChange(column.key as EvaluationOverviewSortKey)}
              >
                {text}
              </button>
            ) : (
              <span className="whitespace-nowrap">{text}</span>
            )}
          </th>
        )
      })}
    </tr>
  )
}

function RankingRows({
  vacancy,
  rows,
  forPdf,
  selectedKey,
  hoveredKey,
  onSelect,
  onHover,
}: {
  vacancy: CandidateEvaluationVacancy
  rows: readonly CandidateEvaluationRankingRow[]
  forPdf: boolean
  selectedKey: string | null
  hoveredKey: string | null
  onSelect: (vacancyId: string, candidateId: string) => void
  onHover: (key: string | null) => void
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.ranking")
  const tOverview = useTranslations("PruebasPortal.evaluationOverview")
  const expectedCount = vacancy.axesExpected.length || CANDIDATE_EVALUATION_AXES.length
  const duplicates = duplicateCandidateIds(vacancy.ranking)

  return (
    <>
      {rows.map((row) => {
        const key = selectionKey(vacancy.vacancyId, row.candidateId)
        const isActive = !forPdf && (key === selectedKey || key === hoveredKey)
        const delta = formatRankDeltaText(row.rankDelta)
        const personName = candidateVisibleName(row)
        const fromEmail = row.displayNameSource === "email"
        const showDuplicate = duplicates.has(row.candidateId)
        return (
          <tr
            key={key}
            data-rank-row="true"
            aria-label={t("rowAria", { name: personName, rank: row.rank })}
            aria-selected={isActive || undefined}
            tabIndex={forPdf ? undefined : 0}
            className={`break-inside-avoid border-b border-border/70 text-sm motion-safe:transition-colors ${
              forPdf
                ? ""
                : `cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple ${
                    isActive ? "bg-ats-arena" : "hover:bg-muted/60"
                  }`
            }`}
            style={{
              breakInside: "avoid",
              pageBreakInside: "avoid",
              boxSizing: "border-box",
            }}
            onClick={forPdf ? undefined : () => onSelect(vacancy.vacancyId, row.candidateId)}
            onKeyDown={
              forPdf
                ? undefined
                : (event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault()
                      onSelect(vacancy.vacancyId, row.candidateId)
                    }
                  }
            }
            onMouseEnter={forPdf ? undefined : () => onHover(key)}
            onMouseLeave={forPdf ? undefined : () => onHover(null)}
          >
            <td
              className="px-2 py-1 align-middle whitespace-nowrap text-xs text-foreground"
              data-pdf-clip="true"
              style={{ ...RANK_NUMERIC_STYLE, boxSizing: "border-box", overflow: "hidden" }}
            >
              <span>{`#${row.rank}`}</span>
              {delta ? <RankDelta delta={row.rankDelta} /> : null}
            </td>
            <td
              className="px-2 py-1 align-middle"
              data-pdf-clip="true"
              style={{ boxSizing: "border-box", overflow: "hidden", lineHeight: "18px" }}
            >
              <p
                className={`font-medium ${
                  fromEmail ? "text-muted-foreground" : "text-foreground"
                } ${forPdf ? "whitespace-normal break-words" : "truncate"}`}
                style={
                  forPdf
                    ? { whiteSpace: "normal", overflowWrap: "anywhere", margin: 0 }
                    : { margin: 0 }
                }
              >
                {personName}
              </p>
              {showDuplicate ? (
                <p
                  className="text-xs text-foreground"
                  title={
                    row.possibleDuplicateOf
                      ? t("duplicateOf", { id: row.possibleDuplicateOf })
                      : t("duplicate")
                  }
                >
                  {t("duplicate")}
                </p>
              ) : null}
            </td>
            <td
              className="px-2 py-1 align-middle font-medium text-foreground"
              data-pdf-clip="true"
              style={{ ...evaluationPercentStyle, boxSizing: "border-box", overflow: "hidden" }}
            >
              {row.combined !== null && Number.isFinite(row.combined)
                ? renderEvaluationPercent(row.combined)
                : tOverview("emDash")}
            </td>
            <td className="px-2 py-1 align-middle" style={{ boxSizing: "border-box" }}>
              <EvaluationAxisMiniBars scores={row.scores} />
            </td>
            <td
              className="px-2 py-1 align-middle"
              style={{ boxSizing: "border-box", whiteSpace: "nowrap" }}
            >
              <EvaluationScoreStatusBadge
                status={row.scoreStatus}
                isPartial={row.isPartial}
                axesUsed={row.axesUsed.length}
                axesExpected={expectedCount}
              />
            </td>
          </tr>
        )
      })}
    </>
  )
}

function UnrankedList({
  rows,
  forPdf,
}: {
  rows: readonly CandidateEvaluationUnrankedRow[]
  forPdf: boolean
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.ranking")
  if (rows.length === 0) return null
  return (
    <div className="mt-3">
      <h4 className="font-sans text-xs font-semibold text-foreground">
        {t("unrankedHeading")}
      </h4>
      <table className={TABLE_CLASS} style={{ ...TABLE_STYLE, marginTop: 4 }}>
        <tbody>
          {rows.map((row) => (
            <tr key={row.candidateId} className="border-b border-border/70">
              <td
                className={`py-1.5 pr-3 font-sans text-sm text-foreground ${
                  forPdf ? "whitespace-normal break-words" : "truncate"
                }`}
                style={{ width: "70%" }}
              >
                {candidateVisibleName(row)}
              </td>
              <td
                className="py-1.5 text-right font-sans text-xs text-foreground"
                style={{ width: "30%" }}
              >
                {reasonLabel(row.unrankedReason, t)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function EvaluationOverviewRanking({
  vacancies,
  emptyVacancies = [],
  selectedKey,
  hoveredKey,
  sortBy,
  sortDir,
  isLoading,
  onSelect,
  onHover,
  onSortChange,
  className = "",
  forPdf = false,
}: EvaluationOverviewRankingProps) {
  const t = useTranslations("PruebasPortal.evaluationOverview.ranking")
  const tOverview = useTranslations("PruebasPortal.evaluationOverview")
  const sortedVacancies = useMemo(
    () =>
      vacancies.map((vacancy) => ({
        ...vacancy,
        ranking: sortCandidateRankingRows(vacancy.ranking, sortBy, sortDir),
      })),
    [vacancies, sortBy, sortDir],
  )
  const rankedVacancies = sortedVacancies.filter((vacancy) => vacancy.ranking.length > 0)
  const unnamedLabel = tOverview("unnamedVacancy")
  const emptyLabels = [
    ...sortedVacancies
      .filter((vacancy) => vacancy.ranking.length === 0)
      .map((vacancy) => vacancyHeadingText(vacancy, sortedVacancies, unnamedLabel).text),
    ...emptyVacancies.map((vacancy) => vacancy.vacancyLabel.trim() || unnamedLabel),
  ]
  const hasRows = rankedVacancies.length > 0 || emptyLabels.length > 0

  return (
    <section
      className={`flex min-w-0 flex-col rounded-xl border border-border bg-card p-4 shadow-xs md:p-5 ${className}`}
    >
      {!forPdf ? (
        <h2 className="font-display text-base font-semibold text-foreground">
          {t("heading")}
        </h2>
      ) : null}

      {isLoading ? (
        <LoadingSkeleton variant="list" rows={6} className="mt-4" />
      ) : !hasRows ? (
        <p className="mt-6 text-center font-sans text-sm text-muted-foreground">
          {tOverview("noData")}
        </p>
      ) : forPdf ? (
        <PdfRanking
          vacancies={rankedVacancies}
          emptyLabels={emptyLabels}
          sortBy={sortBy}
          sortDir={sortDir}
          onSortChange={onSortChange}
        />
      ) : (
        <div className="mt-3 flex flex-col gap-6">
          {rankedVacancies.map((vacancy) => (
            <VacancyRanking
              key={vacancy.vacancyId}
              vacancy={vacancy}
              vacancies={rankedVacancies}
              forPdf={false}
              selectedKey={selectedKey}
              hoveredKey={hoveredKey}
              sortBy={sortBy}
              sortDir={sortDir}
              onSelect={onSelect}
              onHover={onHover}
              onSortChange={onSortChange}
            />
          ))}
          <EmptyRankedVacancies labels={emptyLabels} />
        </div>
      )}
    </section>
  )
}

function VacancyHeading({
  vacancy,
  vacancies,
  forPdf = false,
}: {
  vacancy: CandidateEvaluationVacancy
  vacancies: readonly CandidateEvaluationVacancy[]
  forPdf?: boolean
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.ranking")
  const tOverview = useTranslations("PruebasPortal.evaluationOverview")
  const heading = vacancyHeadingText(vacancy, vacancies, tOverview("unnamedVacancy"))
  return (
    <div className="mb-2">
      <h3
        className={`font-sans text-sm whitespace-normal break-words ${
          heading.muted
            ? "font-medium text-muted-foreground"
            : "font-semibold text-foreground"
        }`}
      >
        {heading.text}
        {forPdf ? (
          <span data-pdf-continuation="true" style={{ display: "none" }}>
            {` ${t("continued")}`}
          </span>
        ) : null}
      </h3>
      <p className="font-sans text-xs text-muted-foreground">
        {t("vacancyRankCount", { count: vacancy.ranking[0]?.rankTotal ?? vacancy.ranking.length })}
        {vacancy.isTest ? ` · ${t("testVacancy")}` : ""}
      </p>
    </div>
  )
}

function VacancyRanking({
  vacancy,
  vacancies,
  forPdf,
  selectedKey,
  hoveredKey,
  sortBy,
  sortDir,
  onSelect,
  onHover,
  onSortChange,
}: {
  vacancy: CandidateEvaluationVacancy
  vacancies: readonly CandidateEvaluationVacancy[]
  forPdf: boolean
  selectedKey: string | null
  hoveredKey: string | null
  sortBy: EvaluationOverviewSortKey
  sortDir: EvaluationOverviewSortDir
  onSelect: (vacancyId: string, candidateId: string) => void
  onHover: (key: string | null) => void
  onSortChange: (sort: EvaluationOverviewSortKey) => void
}) {
  return (
    <div>
      <VacancyHeading vacancy={vacancy} vacancies={vacancies} forPdf={forPdf} />
      {vacancy.ranking.length > 0 ? (
        <div className="overflow-x-auto">
          <table className={`${TABLE_CLASS} min-w-[640px]`} style={TABLE_STYLE}>
            <ColumnGroup />
            <thead className="[display:table-header-group] bg-card">
              <HeaderRow
                forPdf={forPdf}
                sortBy={sortBy}
                sortDir={sortDir}
                onSortChange={onSortChange}
              />
            </thead>
            <tbody>
              <RankingRows
                vacancy={vacancy}
                rows={vacancy.ranking}
                forPdf={forPdf}
                selectedKey={selectedKey}
                hoveredKey={hoveredKey}
                onSelect={onSelect}
                onHover={onHover}
              />
            </tbody>
          </table>
        </div>
      ) : null}
      <UnrankedList rows={vacancy.unranked} forPdf={forPdf} />
    </div>
  )
}

function EmptyRankedVacancies({ labels }: { labels: readonly string[] }) {
  const t = useTranslations("PruebasPortal.evaluationOverview.ranking")
  if (labels.length === 0) return null
  const unique = [...new Set(labels)]
  return (
    <p data-pdf-block="true" className="font-sans text-sm text-muted-foreground">
      {t("emptyRankedVacancies", { count: unique.length, names: unique.join(", ") })}
    </p>
  )
}

function PdfRanking({
  vacancies,
  emptyLabels,
  sortBy,
  sortDir,
  onSortChange,
}: {
  vacancies: readonly CandidateEvaluationVacancy[]
  emptyLabels: readonly string[]
  sortBy: EvaluationOverviewSortKey
  sortDir: EvaluationOverviewSortDir
  onSortChange: (sort: EvaluationOverviewSortKey) => void
}) {
  const t = useTranslations("PruebasPortal.evaluationOverview.ranking")
  return (
    <div>
      <h2
        data-pdf-block="true"
        data-pdf-keep-with-next="3"
        className="font-display text-base font-semibold text-foreground"
        style={{ breakAfter: "avoid", pageBreakAfter: "avoid", ...evaluationHeadingStyle }}
      >
        {t("heading")}
      </h2>
      {vacancies.map((vacancy) => {
        const group = `ranking:${vacancy.vacancyId}`
        return (
          <div key={vacancy.vacancyId}>
            <div
              data-pdf-block="true"
              data-pdf-group={group}
              data-pdf-repeat="true"
              data-pdf-keep-with-next="2"
              style={{ breakAfter: "avoid", pageBreakAfter: "avoid" }}
            >
              <VacancyHeading vacancy={vacancy} vacancies={vacancies} forPdf />
              {vacancy.ranking.length > 0 ? (
                <table className={TABLE_CLASS} style={TABLE_STYLE}>
                  <ColumnGroup />
                  <thead>
                    <HeaderRow
                      forPdf
                      sortBy={sortBy}
                      sortDir={sortDir}
                      onSortChange={onSortChange}
                    />
                  </thead>
                </table>
              ) : null}
            </div>
            {vacancy.ranking.map((row) => (
              <div
                key={`${vacancy.vacancyId}-${row.candidateId}`}
                data-pdf-block="true"
                data-pdf-group={group}
              >
                <table className={TABLE_CLASS} style={TABLE_STYLE}>
                  <ColumnGroup />
                  <tbody>
                    <RankingRows
                      vacancy={vacancy}
                      rows={[row]}
                      forPdf
                      selectedKey={null}
                      hoveredKey={null}
                      onSelect={() => {}}
                      onHover={() => {}}
                    />
                  </tbody>
                </table>
              </div>
            ))}
            {vacancy.unranked.length > 0 ? (
              <div data-pdf-block="true" data-pdf-group={group}>
                <UnrankedList rows={vacancy.unranked} forPdf />
              </div>
            ) : null}
          </div>
        )
      })}
      <EmptyRankedVacancies labels={emptyLabels} />
    </div>
  )
}
