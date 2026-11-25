"use client"

import { useEffect, useMemo, useState } from "react"
import { useTranslations } from "next-intl"

import {
  SearchableMultiSelect,
  type MultiSelectOption,
} from "@/components/ui/searchable-multi-select"
import {
  fetchResultsComparison,
  resolveResultsComparisonErrorMessage,
} from "@/lib/api/recruiter-assessments-results"

const SEARCH_DEBOUNCE_MS = 300

export interface PickedCandidate {
  id: string
  name: string
}

export interface PruebasResultsCandidatePickerProps {
  testId: string
  vacancyId: string
  testVersionId: string
  selected: readonly PickedCandidate[]
  onChange: (next: PickedCandidate[]) => void
}

/**
 * Manual candidate selector (multi-select with its own search box). Options
 * come from a `mode=all` comparison call, so only candidates who already
 * submitted this version appear. The backend caps that call; when it reports
 * `truncated`, typing asks the backend (which filters before capping) instead
 * of filtering locally.
 */
export function PruebasResultsCandidatePicker({
  testId,
  vacancyId,
  testVersionId,
  selected,
  onChange,
}: PruebasResultsCandidatePickerProps) {
  const t = useTranslations("PruebasPortal.resultsComparison.candidates")
  const tErrors = useTranslations("PruebasPortal.resultsComparison.errors")

  const [options, setOptions] = useState<MultiSelectOption[]>([])
  const [truncated, setTruncated] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState("")
  const [debouncedQuery, setDebouncedQuery] = useState("")
  // Once the unfiltered list proves complete, searching never needs the server.
  const [listIsComplete, setListIsComplete] = useState(false)

  useEffect(() => {
    setListIsComplete(false)
    setQuery("")
    setDebouncedQuery("")
  }, [testId, vacancyId, testVersionId])

  useEffect(() => {
    const handle = setTimeout(() => setDebouncedQuery(query), SEARCH_DEBOUNCE_MS)
    return () => clearTimeout(handle)
  }, [query])

  const serverSearch = listIsComplete ? "" : debouncedQuery.trim()

  useEffect(() => {
    let cancelled = false
    setIsLoading(true)
    setError(null)
    fetchResultsComparison({
      vacancyId,
      testId,
      testVersionId,
      mode: "all",
      orderBy: "name_asc",
      search: serverSearch || null,
    })
      .then((comparison) => {
        if (cancelled) return
        if (!serverSearch) setListIsComplete(!comparison.truncated)
        setTruncated(comparison.truncated)
        setOptions(
          comparison.items.map((item) => ({
            value: item.candidateProfileId,
            label: item.candidateName,
          })),
        )
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setError(resolveResultsComparisonErrorMessage(err, tErrors("generic")))
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [testId, vacancyId, testVersionId, serverSearch, tErrors])

  const selectedOptions = useMemo<MultiSelectOption[]>(
    () => selected.map((candidate) => ({ value: candidate.id, label: candidate.name })),
    [selected],
  )

  const labels = useMemo(
    () => ({
      placeholder: t("multi.placeholder"),
      selectedSummary: (count: number) => t("selectedCount", { count }),
      searchPlaceholder: t("multi.searchPlaceholder"),
      searchAria: t("search"),
      listAria: t("listLabel"),
      noResults: t("noOptions"),
      loading: t("loading"),
      selectVisible: t("multi.selectVisible"),
      clear: t("clearSelection"),
      moreSelected: (count: number) => t("multi.more", { count }),
      removeOption: (label: string) => t("multi.remove", { name: label }),
    }),
    [t],
  )

  return (
    <div className="flex flex-col gap-1.5" data-testid="results-candidate-picker">
      <label
        htmlFor="results-candidate-multiselect"
        className="font-sans text-sm font-medium text-foreground"
      >
        {t("multi.label")}
      </label>
      <SearchableMultiSelect
        id="results-candidate-multiselect"
        testId="results-candidate-multiselect"
        options={options}
        selected={selectedOptions}
        onChange={(next) =>
          onChange(next.map((option) => ({ id: option.value, name: option.label })))
        }
        labels={labels}
        loading={isLoading}
        filterLocally={listIsComplete}
        onQueryChange={setQuery}
      />
      {truncated && !listIsComplete ? (
        <p className="font-sans text-xs text-amber-800" role="status">
          {t("optionsTruncated")}
        </p>
      ) : null}
      {error ? (
        <p className="font-sans text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
