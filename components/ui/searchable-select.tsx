"use client"

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import { createPortal } from "react-dom"
import { ChevronDown } from "lucide-react"

export interface SearchableSelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface SearchableSelectProps {
  options: readonly SearchableSelectOption[]
  value: string
  onChange: (value: string) => void
  placeholder: string
  emptyFilterLabel: string
  openOptionsLabel: string
  id?: string
  disabled?: boolean
  testId?: string
  className?: string
}

const INPUT_CLASS =
  "glass-input h-11 w-full rounded-md px-3 pr-10 font-sans text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-60"

function selectedLabel(
  options: readonly SearchableSelectOption[],
  value: string,
): string {
  return options.find((option) => option.value === value)?.label ?? ""
}

export function SearchableSelect({
  options,
  value,
  onChange,
  placeholder,
  emptyFilterLabel,
  openOptionsLabel,
  id,
  disabled = false,
  testId,
  className = "",
}: SearchableSelectProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const listboxId = `${inputId}-listbox`
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listboxRef = useRef<HTMLUListElement>(null)

  const [open, setOpen] = useState(false)
  const [focused, setFocused] = useState(false)
  const [query, setQuery] = useState("")
  const [activeIndex, setActiveIndex] = useState(-1)
  const [menuRect, setMenuRect] = useState<{
    top: number
    left: number
    width: number
  } | null>(null)
  const [mounted, setMounted] = useState(false)

  const currentLabel = selectedLabel(options, value)

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase()
    if (!needle) return [...options]
    // Al abrir, el input muestra la etiqueta elegida: eso no es una búsqueda,
    // así que se listan todas las opciones hasta que la persona escriba.
    if (needle === currentLabel.trim().toLocaleLowerCase()) return [...options]
    return options.filter((option) =>
      option.label.toLocaleLowerCase().includes(needle),
    )
  }, [options, query, currentLabel])

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!focused) {
      setQuery(currentLabel)
    }
  }, [currentLabel, focused])

  const updateMenuRect = useCallback(() => {
    const node = rootRef.current
    if (!node) return
    const rect = node.getBoundingClientRect()
    setMenuRect({
      top: rect.bottom + 6,
      left: rect.left,
      width: rect.width,
    })
  }, [])

  useLayoutEffect(() => {
    if (!open) {
      setMenuRect(null)
      return
    }
    updateMenuRect()
    const handleReposition = () => updateMenuRect()
    window.addEventListener("resize", handleReposition)
    window.addEventListener("scroll", handleReposition, true)
    return () => {
      window.removeEventListener("resize", handleReposition)
      window.removeEventListener("scroll", handleReposition, true)
    }
  }, [open, updateMenuRect])

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (rootRef.current?.contains(target)) return
      if (listboxRef.current?.contains(target)) return
      setOpen(false)
      setFocused(false)
      setQuery(currentLabel)
      inputRef.current?.blur()
    }
    document.addEventListener("pointerdown", handlePointerDown)
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown)
    }
  }, [open, currentLabel])

  const firstEnabledIndex = useCallback(
    (list: readonly SearchableSelectOption[]) =>
      list.findIndex((option) => !option.disabled),
    [],
  )

  const nextEnabledIndex = useCallback(
    (
      list: readonly SearchableSelectOption[],
      from: number,
      direction: 1 | -1,
    ) => {
      if (list.length === 0) return -1
      let index = from
      for (let step = 0; step < list.length; step += 1) {
        index += direction
        if (index < 0) index = list.length - 1
        if (index >= list.length) index = 0
        if (!list[index]?.disabled) return index
      }
      return -1
    },
    [],
  )

  useEffect(() => {
    if (!open) {
      setActiveIndex(-1)
      return
    }
    const selectedIdx = filtered.findIndex(
      (option) => option.value === value && !option.disabled,
    )
    if (selectedIdx >= 0) {
      setActiveIndex(selectedIdx)
      return
    }
    setActiveIndex(firstEnabledIndex(filtered))
  }, [open, filtered, value, firstEnabledIndex])

  const closeList = useCallback(() => {
    setOpen(false)
    setFocused(false)
    setQuery(currentLabel)
  }, [currentLabel])

  const selectOption = useCallback(
    (nextValue: string) => {
      const option = options.find((item) => item.value === nextValue)
      if (!option || option.disabled) return
      onChange(nextValue)
      setQuery(option.label)
      setOpen(false)
      setFocused(false)
      inputRef.current?.blur()
    },
    [onChange, options],
  )

  const handleChevronClick = () => {
    if (disabled) return
    const input = inputRef.current
    if (!input) return
    input.focus()
    setOpen(true)
  }

  const displayValue = focused ? query : currentLabel

  const listbox =
    mounted && open && menuRect
      ? createPortal(
          <div
            className="fixed z-[60] overflow-hidden rounded-md border border-border bg-background shadow-lg"
            style={{
              top: menuRect.top,
              left: menuRect.left,
              width: menuRect.width,
            }}
          >
            <ul
              ref={listboxRef}
              id={listboxId}
              role="listbox"
              aria-label={openOptionsLabel}
              className="max-h-56 overflow-y-auto py-1"
            >
              {filtered.length === 0 ? (
                <li
                  className="px-3 py-2 font-sans text-sm text-muted-foreground"
                  aria-disabled="true"
                >
                  {emptyFilterLabel}
                </li>
              ) : (
                filtered.map((option, index) => {
                  const selected = option.value === value
                  const active = index === activeIndex
                  const isDisabled = Boolean(option.disabled)
                  return (
                    <li key={option.value}>
                      <button
                        type="button"
                        id={`${listboxId}-${option.value}`}
                        role="option"
                        aria-selected={selected}
                        aria-disabled={isDisabled}
                        disabled={isDisabled}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => selectOption(option.value)}
                        onMouseEnter={() => {
                          if (!isDisabled) setActiveIndex(index)
                        }}
                        className={`w-full px-3 py-2 text-left font-sans text-sm transition-colors ${
                          isDisabled
                            ? "cursor-not-allowed text-muted-foreground/60"
                            : selected || active
                              ? "bg-vo-purple/10 font-medium text-foreground"
                              : "text-foreground hover:bg-muted/70"
                        }`}
                      >
                        {option.label}
                      </button>
                    </li>
                  )
                })
              )}
            </ul>
          </div>,
          document.body,
        )
      : null

  return (
    <div
      ref={rootRef}
      className={`relative min-w-0 ${className}`.trim()}
      data-testid={testId}
      data-value={value}
    >
      <input
        ref={inputRef}
        id={inputId}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={
          open && activeIndex >= 0 && filtered[activeIndex]
            ? `${listboxId}-${filtered[activeIndex].value}`
            : undefined
        }
        disabled={disabled}
        placeholder={placeholder}
        value={displayValue}
        autoComplete="off"
        className={INPUT_CLASS}
        onFocus={() => {
          setFocused(true)
          setQuery(currentLabel)
          setOpen(true)
        }}
        onChange={(event) => {
          setQuery(event.target.value)
          setOpen(true)
        }}
        onBlur={() => {
          // Selection uses mousedown preventDefault; restore label on true blur.
          window.setTimeout(() => {
            const active = document.activeElement
            if (rootRef.current?.contains(active)) return
            if (listboxRef.current?.contains(active)) return
            setOpen(false)
            setFocused(false)
            setQuery(selectedLabel(options, value))
          }, 0)
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault()
            event.stopPropagation()
            closeList()
            inputRef.current?.blur()
            return
          }
          if (event.key === "ArrowDown") {
            event.preventDefault()
            setOpen(true)
            setActiveIndex((current) => {
              if (filtered.length === 0) return -1
              if (current < 0) return firstEnabledIndex(filtered)
              return nextEnabledIndex(filtered, current, 1)
            })
            return
          }
          if (event.key === "ArrowUp") {
            event.preventDefault()
            setOpen(true)
            setActiveIndex((current) => {
              if (filtered.length === 0) return -1
              if (current < 0) return firstEnabledIndex(filtered)
              return nextEnabledIndex(filtered, current, -1)
            })
            return
          }
          if (event.key === "Enter") {
            event.preventDefault()
            if (open && activeIndex >= 0 && filtered[activeIndex]) {
              selectOption(filtered[activeIndex].value)
            }
          }
        }}
      />
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        aria-label={openOptionsLabel}
        onMouseDown={(event) => event.preventDefault()}
        onClick={handleChevronClick}
        className="absolute right-1 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple disabled:cursor-not-allowed disabled:opacity-60"
      >
        <ChevronDown className="h-4 w-4" aria-hidden />
      </button>
      {listbox}
    </div>
  )
}
