"use client"

import type { ReactNode } from "react"
import { useTranslations } from "next-intl"
import { VacancyLocationLabel } from "@/components/shared/VacancyLocationLabel"
import type { VacancyDataProtectionLaw } from "@/lib/vacancies/vacancy-data-protection-laws"

interface VacancyReadOnlyIdentityProps {
  title: string
  companyName: string
  department: string
  modality: string
  vacancyType?: string
  presentationDueAtLabel?: string | null
  isPresentationOverdue?: boolean
  countryCode?: string | null
  stateCode?: string | null
  laws?: VacancyDataProtectionLaw[]
  createdAtLabel: string
  statusLabel: string
  statusClassName: string
  titleClassName: string
  /** Rendered in the title row after the status (e.g. the publication switch). */
  titleAccessory?: ReactNode
}

function IdentityFact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="font-sans text-xs font-medium wrap-break-word text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-sans text-sm wrap-break-word text-foreground">{children}</dd>
    </div>
  )
}

/**
 * Read-only vacancy heading: title, status, company, and labeled facts.
 */
export function VacancyReadOnlyIdentity({
  title,
  companyName,
  department,
  modality,
  vacancyType = "",
  presentationDueAtLabel = null,
  isPresentationOverdue = false,
  countryCode,
  stateCode,
  laws = [],
  createdAtLabel,
  statusLabel,
  statusClassName,
  titleClassName,
  titleAccessory,
}: VacancyReadOnlyIdentityProps) {
  const t = useTranslations("RecruiterPortal.vacancies.detail.headerMeta")
  const tDetail = useTranslations("RecruiterPortal.vacancies.detail")
  const tLaws = useTranslations("RecruiterPortal.vacancies.detail.laws")
  const unspecified = tDetail("fallbacks.unspecified")
  const departmentLabel = department.trim() || unspecified
  const modalityLabel = modality.trim() || unspecified
  const typeLabel = vacancyType.trim() === "" ? "—" : vacancyType
  const dueLabel =
    presentationDueAtLabel == null || presentationDueAtLabel.trim() === ""
      ? "—"
      : isPresentationOverdue
        ? t("presentationDueOverdue", { date: presentationDueAtLabel })
        : presentationDueAtLabel

  return (
    <div className="@container/identity flex min-w-0 flex-col gap-4">
      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h1 className={`min-w-0 wrap-break-word font-sans font-bold text-foreground ${titleClassName}`}>
            {title}
          </h1>
          <span
            className={`inline-flex w-fit shrink-0 rounded-xl px-2.5 py-1 font-sans text-xs font-medium ${statusClassName}`}
          >
            {statusLabel}
          </span>
          {titleAccessory}
        </div>
        <p className="min-w-0 wrap-break-word font-sans text-sm font-medium text-foreground">{companyName}</p>
      </div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 @min-[22rem]/identity:grid-cols-2 @min-[40rem]/identity:grid-cols-3">
        <IdentityFact label={t("vacancyType")}>{typeLabel}</IdentityFact>
        <IdentityFact label={t("presentationDueAt")}>
          <span className={isPresentationOverdue ? "text-destructive" : undefined}>
            {dueLabel}
          </span>
        </IdentityFact>
        <IdentityFact label={t("department")}>{departmentLabel}</IdentityFact>
        <IdentityFact label={t("modality")}>{modalityLabel}</IdentityFact>
        <IdentityFact label={t("location")}>
          <VacancyLocationLabel countryCode={countryCode} stateCode={stateCode} />
        </IdentityFact>
        <IdentityFact label={t("laws")}>
          {laws.length === 0 ? (
            tLaws("none")
          ) : (
            <ul className="flex flex-col gap-1">
              {laws.map((law) => (
                <li key={law.id}>
                  {law.displayName || law.code}
                  {law.jurisdictionCode ? ` · ${law.jurisdictionCode}` : ""}
                  {` · ${law.isActive ? tLaws("active") : tLaws("inactive")}`}
                </li>
              ))}
            </ul>
          )}
        </IdentityFact>
      </dl>
      <p className="min-w-0 wrap-break-word font-sans text-xs text-muted-foreground">{createdAtLabel}</p>
    </div>
  )
}
