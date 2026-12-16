"use client"

import Link from "next/link"
import { useTranslations } from "next-intl"

export interface CandidatesTabsProps {
  active: "all" | "restricted"
  className?: string
}

const TABS = [
  { key: "all", href: "/portal-rrhh/candidatos", labelKey: "tabs.all" },
  { key: "restricted", href: "/portal-rrhh/candidatos/restringidos", labelKey: "tabs.restricted" },
] as const

/** CA-30: pestañas Todos / Restringidos arriba de Candidatos. Cada una es su propia ruta. */
export default function CandidatesTabs({ active, className = "" }: CandidatesTabsProps) {
  const t = useTranslations("CandidateRestrictions")
  return (
    <div role="tablist" className={`flex items-end gap-6 border-b border-border ${className}`}>
      {TABS.map((tab) => {
        const selected = tab.key === active
        return (
          <Link
            key={tab.key}
            href={tab.href}
            role="tab"
            aria-selected={selected}
            className={`-mb-px border-b-2 px-0.5 pb-2.5 font-sans text-sm transition-colors focus:outline-none focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2 ${
              selected
                ? "border-vo-purple font-semibold text-foreground"
                : "border-transparent font-medium text-muted-foreground hover:border-border hover:text-foreground"
            }`}
          >
            {t(tab.labelKey)}
          </Link>
        )
      })}
    </div>
  )
}
