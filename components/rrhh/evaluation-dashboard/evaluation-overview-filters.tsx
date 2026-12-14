"use client"

import { useMemo } from "react"
import { useTranslations } from "next-intl"

import { ResponsiveFilters } from "@/components/ui/responsive-filters"
import {
  SearchableMultiSelect,
  type MultiSelectOption,
} from "@/components/ui/searchable-multi-select"
import type {
  EvaluationAxisKey,
  EvaluationDashboardVacancyOptionDto,
} from "@/lib/api/recruiter-evaluation-dashboard"
import { EVALUATION_AXIS_ORDER } from "@/lib/rrhh/evaluation-dashboard"
import {
  hasActiveEvaluationOverviewFilters,
  type EvaluationOverviewFilters,
  type EvaluationRankChangeFilter,
  type EvaluationTestStatusFilter,
} from "@/lib/rrhh/evaluation-overview"

export interface EvaluationOverviewFiltersBarProps {
  filters: EvaluationOverviewFilters
  vacancies: readonly EvaluationDashboardVacancyOptionDto[]
  matchCount: number
  vacanciesLoading?: boolean
  onChange: (next: EvaluationOverviewFilters) => void
  onClear: () => void
}

const CHIP =
  "inline-flex h-9 items-center rounded-full border px-3 font-sans text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
const CHIP_ON = "border-vo-purple bg-ats-arena text-foreground"
const CHIP_OFF = "border-border bg-background text-muted-foreground hover:bg-muted"

function toggleInList<T extends string>(list: readonly T[], value: T): T[] {
  return list.includes(value)
    ? list.filter((item) => item !== value)
    : [...list, value]
}

export function EvaluationOverviewFiltersBar({
  filters,
  vacancies,
  matchCount,
  vacanciesLoading = false,
  onChange,
  onClear,
}: EvaluationOverviewFiltersBarProps) {
  const t = useTranslations("PruebasPortal.evaluationOverview.filters")
  const tOverview = useTranslations("PruebasPortal.evaluationOverview")
  const tAxes = useTranslations("PruebasPortal.evaluationDashboard.axes.labels")

  const vacancyOptions = useMemo<MultiSelectOption[]>(
    () =>
      vacancies.map((vacancy) => ({
        value: vacancy.vacancyId,
        label: t("vacancyOption", {
          title: vacancy.title,
          count: vacancy.candidateCount,
        }),
      })),
    [vacancies, t],
  )

  const selectedVacancies = useMemo(
    () =>
      vacancyOptions.filter((option) =>
        filters.vacancyIds.includes(option.value),
      ),
    [vacancyOptions, filters.vacancyIds],
  )

  // Any filter change restarts paging at page 1 so results are not stranded on a stale page.
  const patch = (partial: Partial<EvaluationOverviewFilters>) => {
    onChange({ ...filters, ...partial, page: 1 })
  }

  const missingAxesOn = filters.axesMissing.length > 0

  const fields = (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        <div className="min-w-[220px] flex-1">
          <p className="mb-1.5 font-sans text-xs font-medium text-muted-foreground">
            {t("vacancies")}
          </p>
          <SearchableMultiSelect
            options={vacancyOptions}
            selected={selectedVacancies}
            loading={vacanciesLoading}
            onChange={(next) =>
              patch({ vacancyIds: next.map((item) => item.value) })
            }
            labels={{
              placeholder: t("vacanciesPlaceholder"),
              selectedSummary: (count) => t("vacanciesSelected", { count }),
              searchPlaceholder: t("vacanciesSearch"),
              searchAria: t("vacanciesSearchAria"),
              listAria: t("vacanciesListAria"),
              noResults: t("vacanciesNoResults"),
              loading: t("vacanciesLoading"),
              selectVisible: t("vacanciesSelectVisible"),
              clear: t("vacanciesClear"),
              moreSelected: (count) => t("vacanciesMore", { count }),
              removeOption: (label) => t("vacanciesRemove", { label }),
            }}
          />
        </div>

        <div className="min-w-[180px] flex-1">
          <label
            htmlFor="eval-overview-q"
            className="mb-1.5 block font-sans text-xs font-medium text-muted-foreground"
          >
            {t("searchLabel")}
          </label>
          <input
            id="eval-overview-q"
            type="search"
            value={filters.search}
            onChange={(event) => patch({ search: event.target.value })}
            placeholder={t("searchPlaceholder")}
            className="h-9 w-full rounded-md border border-border bg-background px-3 font-sans text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
          />
        </div>

        <div className="min-w-[220px] flex-1">
          <div className="mb-1.5 flex items-center justify-between gap-3">
            <p className="font-sans text-xs font-medium text-muted-foreground">
              {t("score")}
            </p>
            <p className="font-sans text-xs tabular-nums text-foreground">
              {t("scoreRange", {
                min: filters.minScore,
                max: filters.maxScore,
              })}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label className="sr-only" htmlFor="eval-overview-min-score">
              {t("minScore")}
            </label>
            <input
              id="eval-overview-min-score"
              type="range"
              min={0}
              max={100}
              step={1}
              value={filters.minScore}
              onChange={(event) => {
                const next = Number(event.target.value)
                patch({
                  minScore: next,
                  maxScore: Math.max(next, filters.maxScore),
                })
              }}
              className="w-full accent-vo-purple"
            />
            <label className="sr-only" htmlFor="eval-overview-max-score">
              {t("maxScore")}
            </label>
            <input
              id="eval-overview-max-score"
              type="range"
              min={0}
              max={100}
              step={1}
              value={filters.maxScore}
              onChange={(event) => {
                const next = Number(event.target.value)
                patch({
                  maxScore: next,
                  minScore: Math.min(next, filters.minScore),
                })
              }}
              className="w-full accent-vo-purple"
            />
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-x-7 gap-y-3">
        <SingleChipGroup
          label={t("testStatus")}
          options={[
            { value: "pending", label: t("testStatusPending") },
            { value: "passed", label: t("testStatusPassed") },
            { value: "failed", label: t("testStatusFailed") },
            { value: "none", label: t("testStatusNone") },
          ]}
          selected={filters.testStatus}
          onSelect={(value) =>
            patch({ testStatus: value as EvaluationTestStatusFilter | null })
          }
        />
        <ChipGroup
          label={t("axes")}
          options={EVALUATION_AXIS_ORDER.map((axis) => ({
            value: axis,
            label: tAxes(axis),
          }))}
          selected={filters.axesWithData}
          onToggle={(value) =>
            patch({
              axesWithData: toggleInList(
                filters.axesWithData,
                value as EvaluationAxisKey,
              ),
            })
          }
          extra={{
            label: tOverview("noData"),
            pressed: missingAxesOn,
            onToggle: () =>
              patch({
                axesMissing: missingAxesOn ? [] : [...EVALUATION_AXIS_ORDER],
              }),
          }}
        />
        <SingleChipGroup
          label={t("rankChange")}
          options={[
            { value: "improved", label: t("rankUp") },
            { value: "declined", label: t("rankDown") },
            { value: "unchanged", label: t("rankSame") },
          ]}
          selected={filters.rankingChange}
          onSelect={(value) =>
            patch({
              rankingChange: value as EvaluationRankChangeFilter | null,
            })
          }
        />
        <fieldset className="m-0 min-w-0 self-end border-0 p-0">
          <legend className="sr-only">{t("provisionalOnly")}</legend>
          <button
            type="button"
            className={`${CHIP} ${filters.provisionalOnly ? CHIP_ON : CHIP_OFF}`}
            aria-pressed={filters.provisionalOnly}
            onClick={() =>
              patch({ provisionalOnly: !filters.provisionalOnly })
            }
          >
            {t("provisionalOnly")}
          </button>
        </fieldset>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
        <p className="font-sans text-sm text-muted-foreground">
          {t("matchCount", { count: matchCount })}
        </p>
        <button
          type="button"
          onClick={onClear}
          className="min-h-11 rounded-md px-3 font-sans text-sm font-medium text-vo-purple hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
        >
          {t("clear")}
        </button>
      </div>
    </div>
  )

  return (
    <section className="rounded-xl border border-border bg-card p-4 shadow-xs md:p-5">
      <ResponsiveFilters
        toggleLabel={t("toggle")}
        title={t("region")}
        regionLabel={t("region")}
        hasActiveFilters={hasActiveEvaluationOverviewFilters(filters)}
      >
        {fields}
      </ResponsiveFilters>
    </section>
  )
}

function ChipGroup({
  label,
  options,
  selected,
  onToggle,
  extra,
}: {
  label: string
  options: { value: string; label: string }[]
  selected: readonly string[]
  onToggle: (value: string) => void
  extra?: { label: string; pressed: boolean; onToggle: () => void }
}) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-1.5 font-sans text-xs font-medium text-muted-foreground">
        {label}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const isOn = selected.includes(option.value)
          return (
            <button
              key={option.value}
              type="button"
              className={`${CHIP} ${isOn ? CHIP_ON : CHIP_OFF}`}
              aria-pressed={isOn}
              onClick={() => onToggle(option.value)}
            >
              {option.label}
            </button>
          )
        })}
        {extra ? (
          <button
            type="button"
            className={`${CHIP} ${extra.pressed ? CHIP_ON : CHIP_OFF}`}
            aria-pressed={extra.pressed}
            onClick={extra.onToggle}
          >
            {extra.label}
          </button>
        ) : null}
      </div>
    </fieldset>
  )
}

function SingleChipGroup({
  label,
  options,
  selected,
  onSelect,
}: {
  label: string
  options: { value: string; label: string }[]
  selected: string | null
  onSelect: (value: string | null) => void
}) {
  return (
    <fieldset className="m-0 min-w-0 border-0 p-0">
      <legend className="mb-1.5 font-sans text-xs font-medium text-muted-foreground">
        {label}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const isOn = selected === option.value
          return (
            <button
              key={option.value}
              type="button"
              className={`${CHIP} ${isOn ? CHIP_ON : CHIP_OFF}`}
              aria-pressed={isOn}
              onClick={() => onSelect(isOn ? null : option.value)}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}
