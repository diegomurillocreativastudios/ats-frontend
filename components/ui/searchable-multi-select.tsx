"use client"

import {
  type KeyboardEvent,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { createPortal } from "react-dom"
import { Check, ChevronDown, X } from "lucide-react"

export interface MultiSelectOption {
  value: string
  label: string
}

export interface SearchableMultiSelectLabels {
  /** Trigger text when nothing is selected. */
  placeholder: string
  /** Trigger text with a selection, e.g. "3 candidatos seleccionados". */
  selectedSummary: (count: number) => string
  searchPlaceholder: string
  searchAria: string
  listAria: string
  noResults: string
  loading: string
  /** "Select every visible option". */
  selectVisible: string
  clear: string
  /** Chip overflow, e.g. "+4 más". */
  moreSelected: (count: number) => string
  removeOption: (label: string) => string
}

export interface SearchableMultiSelectProps {
  options: readonly MultiSelectOption[]
  /** Chosen items, kept as objects so they survive the option list changing. */
  selected: readonly MultiSelectOption[]
  onChange: (next: MultiSelectOption[]) => void
  labels: SearchableMultiSelectLabels
  id?: string
  disabled?: boolean
  loading?: boolean
  /**
   * When false the list is not filtered here (the parent already filtered it,
   * e.g. via the backend); `onQueryChange` still reports what was typed.
   */
  filterLocally?: boolean
  onQueryChange?: (query: string) => void
  /** Chips shown under the trigger before collapsing into "+N más". */
  maxChips?: number
  className?: string
  testId?: string
}

const TRIGGER_CLASS =
  "flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-slate-300 bg-white px-3 text-left font-sans text-sm text-foreground shadow-sm transition-colors hover:border-vo-purple/60 focus:outline-none focus-visible:border-vo-purple focus-visible:ring-2 focus-visible:ring-vo-purple/30 disabled:cursor-not-allowed disabled:opacity-60"

const PANEL_MAX_HEIGHT = 340
const PANEL_GAP = 6
const VIEWPORT_MARGIN = 12

/** Lowercase and strip diacritics so "Álvaro" matches "alvaro". */
export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase()
    .trim()
}

export function filterMultiSelectOptions(
  options: readonly MultiSelectOption[],
  query: string,
): MultiSelectOption[] {
  const needle = normalizeSearchText(query)
  if (!needle) return [...options]
  return options.filter((option) =>
    normalizeSearchText(option.label).includes(needle),
  )
}

interface PanelRect {
  left: number
  width: number
  top?: number
  bottom?: number
  maxHeight: number
}

export function SearchableMultiSelect({
  options,
  selected,
  onChange,
  labels,
  id,
  disabled = false,
  loading = false,
  filterLocally = true,
  onQueryChange,
  maxChips = 3,
  className = "",
  testId,
}: SearchableMultiSelectProps) {
  const generatedId = useId()
  const baseId = id ?? generatedId
  const listboxId = `${baseId}-listbox`
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)

  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [activeIndex, setActiveIndex] = useState(-1)
  const [rect, setRect] = useState<PanelRect | null>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  const selectedValues = useMemo(
    () => new Set(selected.map((item) => item.value)),
    [selected],
  )

  const visible = useMemo(
    () => (filterLocally ? filterMultiSelectOptions(options, query) : [...options]),
    [options, query, filterLocally],
  )

  const updateRect = useCallback(() => {
    const node = triggerRef.current
    if (!node) return
    const box = node.getBoundingClientRect()
    const spaceBelow = window.innerHeight - box.bottom - VIEWPORT_MARGIN
    const spaceAbove = box.top - VIEWPORT_MARGIN
    // Flip above only when there is clearly more room there.
    const openAbove = spaceBelow < 240 && spaceAbove > spaceBelow
    const available = Math.max(160, openAbove ? spaceAbove : spaceBelow)
    const maxHeight = Math.min(PANEL_MAX_HEIGHT, available - PANEL_GAP)
    const left = Math.max(
      VIEWPORT_MARGIN / 2,
      Math.min(box.left, window.innerWidth - box.width - VIEWPORT_MARGIN / 2),
    )
    setRect(
      openAbove
        ? { left, width: box.width, bottom: window.innerHeight - box.top + PANEL_GAP, maxHeight }
        : { left, width: box.width, top: box.bottom + PANEL_GAP, maxHeight },
    )
  }, [])

  useLayoutEffect(() => {
    if (!open) {
      setRect(null)
      return
    }
    updateRect()
    window.addEventListener("resize", updateRect)
    window.addEventListener("scroll", updateRect, true)
    return () => {
      window.removeEventListener("resize", updateRect)
      window.removeEventListener("scroll", updateRect, true)
    }
  }, [open, updateRect])

  const panelReady = open && rect !== null
  useEffect(() => {
    if (panelReady) searchRef.current?.focus()
  }, [panelReady])

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (rootRef.current?.contains(target)) return
      if (panelRef.current?.contains(target)) return
      setOpen(false)
    }
    document.addEventListener("pointerdown", handlePointerDown)
    return () => document.removeEventListener("pointerdown", handlePointerDown)
  }, [open])

  // Keep the keyboard cursor inside the filtered list.
  useEffect(() => {
    setActiveIndex((current) =>
      visible.length === 0 ? -1 : Math.min(Math.max(current, 0), visible.length - 1),
    )
  }, [visible])

  useEffect(() => {
    if (!open || activeIndex < 0) return
    panelRef.current
      ?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView?.({ block: "nearest" })
  }, [activeIndex, open])

  const toggle = useCallback(
    (option: MultiSelectOption) => {
      if (selectedValues.has(option.value)) {
        onChange(selected.filter((item) => item.value !== option.value))
      } else {
        onChange([...selected, option])
      }
    },
    [onChange, selected, selectedValues],
  )

  function handleQuery(next: string) {
    setQuery(next)
    onQueryChange?.(next)
  }

  function closePanel(returnFocus: boolean) {
    setOpen(false)
    if (returnFocus) triggerRef.current?.focus()
  }

  function selectVisible() {
    const merged = [...selected]
    for (const option of visible) {
      if (!selectedValues.has(option.value)) merged.push(option)
    }
    onChange(merged)
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      closePanel(true)
    } else if (event.key === "ArrowDown") {
      event.preventDefault()
      setActiveIndex((current) => (visible.length === 0 ? -1 : (current + 1) % visible.length))
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setActiveIndex((current) =>
        visible.length === 0 ? -1 : (current - 1 + visible.length) % visible.length,
      )
    } else if (event.key === "Enter") {
      event.preventDefault()
      const option = visible[activeIndex]
      if (option) toggle(option)
    } else if (event.key === "Tab") {
      setOpen(false)
    }
  }

  const chips = selected.slice(0, maxChips)
  const extra = selected.length - chips.length

  const panel =
    mounted && open && rect
      ? createPortal(
          <div
            ref={panelRef}
            className="fixed z-[120] flex flex-col overflow-hidden rounded-lg border border-slate-300 bg-white shadow-lg"
            style={{
              left: rect.left,
              width: rect.width,
              top: rect.top,
              bottom: rect.bottom,
              maxHeight: rect.maxHeight,
            }}
            data-testid={testId ? `${testId}-panel` : undefined}
          >
            <div className="shrink-0 border-b border-slate-200 p-2">
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(event) => handleQuery(event.target.value)}
                onKeyDown={handleSearchKeyDown}
                placeholder={labels.searchPlaceholder}
                aria-label={labels.searchAria}
                aria-controls={listboxId}
                aria-activedescendant={
                  activeIndex >= 0 ? `${listboxId}-${activeIndex}` : undefined
                }
                autoComplete="off"
                data-testid={testId ? `${testId}-search` : undefined}
                className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 font-sans text-sm text-foreground focus:outline-none focus-visible:border-vo-purple focus-visible:ring-2 focus-visible:ring-vo-purple/30"
              />
              <div className="mt-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={selectVisible}
                  disabled={visible.length === 0}
                  className="min-h-9 rounded-md px-2 font-sans text-xs font-medium text-emerald-900 hover:bg-vo-purple/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple disabled:opacity-50"
                >
                  {labels.selectVisible}
                </button>
                <button
                  type="button"
                  onClick={() => onChange([])}
                  disabled={selected.length === 0}
                  className="min-h-9 rounded-md px-2 font-sans text-xs font-medium text-muted-foreground hover:bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple disabled:opacity-50"
                >
                  {labels.clear}
                </button>
              </div>
            </div>
            <ul
              id={listboxId}
              role="listbox"
              aria-multiselectable="true"
              aria-label={labels.listAria}
              aria-busy={loading}
              className="min-h-0 flex-1 overflow-y-auto py-1"
            >
              {loading && visible.length === 0 ? (
                <li className="px-3 py-3 font-sans text-sm text-muted-foreground">
                  {labels.loading}
                </li>
              ) : null}
              {!loading && visible.length === 0 ? (
                <li className="px-3 py-3 font-sans text-sm text-muted-foreground">
                  {labels.noResults}
                </li>
              ) : null}
              {visible.map((option, index) => {
                const checked = selectedValues.has(option.value)
                const active = index === activeIndex
                return (
                  <li
                    key={option.value}
                    id={`${listboxId}-${index}`}
                    role="option"
                    aria-selected={checked}
                    data-index={index}
                    data-testid={testId ? `${testId}-option` : undefined}
                    // Keep focus in the search box so typing continues after a pick.
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => toggle(option)}
                    onMouseEnter={() => setActiveIndex(index)}
                    className={`flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 font-sans text-sm text-foreground ${
                      active ? "bg-vo-purple/10" : "hover:bg-muted/60"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                        checked
                          ? "border-vo-purple bg-vo-purple text-white"
                          : "border-slate-400 bg-white"
                      }`}
                    >
                      {checked ? <Check className="h-3.5 w-3.5" /> : null}
                    </span>
                    <span className="min-w-0 break-words">{option.label}</span>
                  </li>
                )
              })}
            </ul>
          </div>,
          document.body,
        )
      : null

  return (
    <div
      ref={rootRef}
      className={`flex min-w-0 flex-col gap-2 ${className}`.trim()}
      data-testid={testId}
    >
      <button
        ref={triggerRef}
        id={baseId}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !open) {
            event.preventDefault()
            setOpen(true)
          }
        }}
        className={TRIGGER_CLASS}
        data-testid={testId ? `${testId}-trigger` : undefined}
      >
        <span
          className={`min-w-0 truncate ${selected.length === 0 ? "text-muted-foreground" : "font-medium"}`}
        >
          {selected.length === 0
            ? labels.placeholder
            : labels.selectedSummary(selected.length)}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>
      {selected.length > 0 ? (
        <ul
          className="flex flex-wrap gap-1.5"
          data-testid={testId ? `${testId}-chips` : undefined}
        >
          {chips.map((item) => (
            <li
              key={item.value}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-vo-purple/40 bg-vo-purple/10 py-0.5 pl-3 pr-1 font-sans text-xs text-emerald-900"
            >
              <span className="truncate">{item.label}</span>
              <button
                type="button"
                aria-label={labels.removeOption(item.label)}
                onClick={() => toggle(item)}
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full hover:bg-vo-purple/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </li>
          ))}
          {extra > 0 ? (
            <li className="inline-flex items-center px-1 font-sans text-xs text-muted-foreground">
              {labels.moreSelected(extra)}
            </li>
          ) : null}
        </ul>
      ) : null}
      {panel}
    </div>
  )
}
