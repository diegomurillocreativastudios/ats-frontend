import type { IpipVersionStatus } from "@/lib/api/admin-ipip-instruments"

export interface IpipVersionStatusBadgeProps {
  status: IpipVersionStatus
  label: string
}

const STATUS_STYLES: Record<IpipVersionStatus, string> = {
  Draft: "border-border bg-muted text-foreground",
  Published: "border-vo-purple/40 bg-vo-purple/10 text-emerald-900",
  Retired: "border-amber-300 bg-amber-50 text-amber-800",
}

/**
 * Lifecycle badge for IPIP instrument versions (Draft / Published / Retired).
 * Distinct from AssessmentStatusBadge (draft / published / archived).
 */
export function IpipVersionStatusBadge({
  status,
  label,
}: IpipVersionStatusBadgeProps) {
  return (
    <span
      data-status={status}
      data-testid="ipip-version-status-badge"
      className={`inline-flex w-fit shrink-0 items-center rounded-full border px-2.5 py-1 font-sans text-xs font-medium ${STATUS_STYLES[status]}`}
    >
      {label}
    </span>
  )
}
