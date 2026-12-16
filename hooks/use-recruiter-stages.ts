"use client"

import { useEffect, useState } from "react"
import { listRecruiterStages, type RecruiterStageOption } from "@/lib/api/recruiter-companies"

export interface RecruiterStagesState {
  stages: RecruiterStageOption[]
  isLoading: boolean
  hasError: boolean
}

/**
 * Carga el catálogo de etapas una sola vez por montaje. El GET tiene efecto
 * secundario en BD: úsalo en el componente padre y pasa la lista hacia abajo.
 */
export function useRecruiterStages(enabled = true): RecruiterStagesState {
  const [state, setState] = useState<RecruiterStagesState>({
    stages: [],
    isLoading: enabled,
    hasError: false,
  })

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    listRecruiterStages()
      .then((stages) => {
        if (!cancelled) setState({ stages, isLoading: false, hasError: false })
      })
      .catch(() => {
        if (!cancelled) setState({ stages: [], isLoading: false, hasError: true })
      })
    return () => {
      cancelled = true
    }
  }, [enabled])

  return state
}
