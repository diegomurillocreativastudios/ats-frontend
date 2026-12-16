"use client"

import { useCallback, useEffect, useState } from "react"
import { apiClient } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/api-error"
import { normalizeApplicationSource } from "@/lib/application-source"
import {
  normalizeApplicationStatusKey,
  type CandidatePortalApplicationRow,
  type CandidatePortalDashboard,
} from "@/lib/candidate-dashboard"

export function useCandidateDashboard() {
  const [data, setData] = useState<CandidatePortalDashboard | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const raw = (await apiClient.get(
        "/api/candidate/dashboard"
      )) as CandidatePortalDashboard
      const apps = raw.applications ?? []
      setData({
        ...raw,
        applications: apps.map((row) => {
          const ext = row as CandidatePortalApplicationRow & {
            application_source?: unknown
            vacancy_id?: unknown
            CanWithdraw?: unknown
            can_withdraw?: unknown
            StatusKey?: unknown
            status_key?: unknown
          }
          const vacancyRaw = row.vacancyId ?? ext.vacancy_id
          const vacancyId =
            typeof vacancyRaw === "string" && vacancyRaw.trim() !== ""
              ? vacancyRaw.trim()
              : undefined
          return {
            ...row,
            vacancyId,
            companyLine: (row.companyLine ?? "").trim(),
            applicationSource: normalizeApplicationSource(
              row.applicationSource ?? ext.application_source
            ),
            statusKey: normalizeApplicationStatusKey(
              row.statusKey ?? ext.StatusKey ?? ext.status_key
            ),
            canWithdraw:
              (row.canWithdraw ?? ext.CanWithdraw ?? ext.can_withdraw) === true,
          }
        }),
      })
    } catch (err: unknown) {
      setData(null)
      setError(getApiErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return { data, loading, error, refetch: load }
}
