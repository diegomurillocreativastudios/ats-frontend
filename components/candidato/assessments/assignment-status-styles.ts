import type { LucideIcon } from "lucide-react"
import {
  Ban,
  CalendarX2,
  Circle,
  CircleCheck,
  Clock,
} from "lucide-react"
import type { CandidateAssignmentStatus } from "@/lib/candidato/candidate-assessments"

export const ASSIGNMENT_STATUS_STYLES: Record<
  CandidateAssignmentStatus,
  string
> = {
  pending: "border border-border bg-muted/40 text-foreground",
  in_progress: "border border-vo-purple/40 bg-vo-purple/10 text-vo-purple",
  completed: "border border-emerald-800/30 bg-emerald-50 text-emerald-800",
  expired: "border border-destructive/40 bg-destructive/10 text-destructive",
  cancelled: "border border-destructive/40 bg-destructive/10 text-destructive",
}

export const ASSIGNMENT_STATUS_ICONS: Record<
  CandidateAssignmentStatus,
  LucideIcon
> = {
  pending: Circle,
  in_progress: Clock,
  completed: CircleCheck,
  expired: CalendarX2,
  cancelled: Ban,
}

export const ASSIGNMENT_GATE_STYLES: Record<
  CandidateAssignmentStatus,
  string
> = {
  pending: "border border-border bg-muted/40 text-foreground",
  in_progress: "border border-border bg-muted/40 text-foreground",
  completed: "border border-emerald-800/30 bg-emerald-50 text-emerald-800",
  expired: "border border-destructive/40 bg-destructive/10 text-destructive",
  cancelled: "border border-destructive/40 bg-destructive/10 text-destructive",
}
