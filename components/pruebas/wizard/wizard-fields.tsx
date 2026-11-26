"use client"

import type { ReactNode } from "react"

/** Campos del wizard sobre los tokens del portal (mismos estilos que `components/ui/Input`). */

const controlBase =
  "glass-input w-full rounded-md border px-3 py-2 font-sans text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-1 disabled:opacity-60"

function borderFor(error?: string) {
  return error ? "border-destructive" : "border-border"
}

interface FieldShellProps {
  id: string
  label: string
  hint?: string
  error?: string
  children: ReactNode
  className?: string
}

export function FieldShell({ id, label, hint, error, children, className = "" }: FieldShellProps) {
  return (
    <div className={`flex min-w-0 flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="font-sans text-sm font-medium text-foreground">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="font-sans text-xs text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="font-sans text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

function describedBy(id: string, error?: string, hint?: string) {
  if (error) return `${id}-error`
  return hint ? `${id}-hint` : undefined
}

interface TextFieldProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  hint?: string
  error?: string
  maxLength?: number
  className?: string
}

export function TextField({ id, label, value, onChange, hint, error, maxLength, className }: TextFieldProps) {
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} className={className}>
      <input
        id={id}
        type="text"
        value={value}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? "true" : "false"}
        aria-describedby={describedBy(id, error, hint)}
        className={`${controlBase} h-10 ${borderFor(error)}`}
      />
    </FieldShell>
  )
}

interface TextAreaFieldProps extends Omit<TextFieldProps, "maxLength"> {
  rows?: number
  maxLength?: number
}

export function TextAreaField({ id, label, value, onChange, hint, error, rows = 3, maxLength, className }: TextAreaFieldProps) {
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} className={className}>
      <textarea
        id={id}
        rows={rows}
        value={value}
        maxLength={maxLength}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? "true" : "false"}
        aria-describedby={describedBy(id, error, hint)}
        className={`${controlBase} resize-y leading-6 ${borderFor(error)}`}
      />
    </FieldShell>
  )
}

interface NumberFieldProps {
  id: string
  label: string
  value: number | null
  onChange: (value: number | null) => void
  min: number
  max: number
  step?: number
  hint?: string
  error?: string
  className?: string
}

export function NumberField({ id, label, value, onChange, min, max, step = 1, hint, error, className }: NumberFieldProps) {
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} className={className}>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={step}
        value={value ?? ""}
        onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}
        aria-invalid={error ? "true" : "false"}
        aria-describedby={describedBy(id, error, hint)}
        className={`${controlBase} h-10 tabular-nums ${borderFor(error)}`}
      />
    </FieldShell>
  )
}

interface SelectFieldProps {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  options: readonly { value: string; label: string }[]
  placeholder?: string
  hint?: string
  error?: string
  className?: string
}

export function SelectField({ id, label, value, onChange, options, placeholder, hint, error, className }: SelectFieldProps) {
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} className={className}>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? "true" : "false"}
        aria-describedby={describedBy(id, error, hint)}
        className={`${controlBase} h-10 ${borderFor(error)}`}
      >
        {placeholder ? (
          <option value="" disabled>
            {placeholder}
          </option>
        ) : null}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </FieldShell>
  )
}
