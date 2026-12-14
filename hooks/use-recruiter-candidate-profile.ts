"use client"

import { useCallback, useEffect, useState } from "react"
import { useTranslations } from "next-intl"
import { apiClient } from "@/lib/api"
import { getApiErrorMessage } from "@/lib/api-error"
import {
  normalizeCandidateProfileFromApi,
  type CandidateProfile,
  type CandidateProfileSaveBody,
} from "@/lib/candidate-profile"
import {
  buildRecruiterCandidateProfilePutPayload,
  extractRecruiterCandidateDetail,
  type RecruiterCandidateDetailState,
} from "@/lib/recruiter-candidate-profile-api"
import { readCandidateHired } from "@/lib/rrhh/candidate-hired"
import {
  readCandidateRestrictionSummary,
  type CandidateRestrictionSummary,
} from "@/lib/api/candidate-restrictions"
import {
  mergeRecruiterNormalizedWithCanonicalProfile,
  pickEmbeddedCanonicalProfile,
} from "@/lib/recruiter-canonical-profile-merge"

const getErrorStatus = (err: unknown): number => {
  if (typeof err === "object" && err !== null && "status" in err) {
    return Number((err as { status: number }).status)
  }
  return 0
}

export interface RecruiterCandidateLoadError {
  message: string
  canRetry: boolean
}

/**
 * Traduce un error de carga del detalle de candidato a copy de producto.
 * Un 400 (GUID inválido) no se reintenta: el enlace no va a volverse válido.
 */
export function mapRecruiterCandidateLoadError(
  err: unknown,
  t: (key: string) => string,
): RecruiterCandidateLoadError {
  const status = getErrorStatus(err)
  if (status === 400) {
    return { message: t("errors.invalidCandidateId"), canRetry: false }
  }
  if (status === 401 || status === 403 || status === 404) {
    return { message: t("errors.candidateUnavailable"), canRetry: false }
  }
  return {
    message: getApiErrorMessage(err) || t("errors.loadProfileFailed"),
    canRetry: true,
  }
}

/**
 * Mensaje de error de PUT de perfil (banner y snackbar de RRHH).
 * Puede ser vacío si el API no trae body; el caller usa toast genérico.
 */
export function mapRecruiterCandidateSaveError(
  err: unknown,
  t: (key: string) => string,
): string {
  const status = getErrorStatus(err)
  let message = getApiErrorMessage(err)
  if (status === 400) {
    message = message || t("errors.saveInvalidFields")
  } else if (status === 403 || status === 404) {
    message = message || t("errors.saveForbidden")
  } else if (status === 409) {
    message = message || t("errors.saveDuplicateNationalId")
  }
  return message
}

export function useRecruiterCandidateProfile(candidateId: string | null) {
  const t = useTranslations("RecruiterPortal.candidateDetail")
  const [profile, setProfile] = useState<RecruiterCandidateDetailState | null>(null)
  const [canonicalProfile, setCanonicalProfile] = useState<CandidateProfile | null>(null)
  const [hired, setHired] = useState(false)
  const [restriction, setRestriction] = useState<CandidateRestrictionSummary | null>(null)
  const [possibleRestrictionMatch, setPossibleRestrictionMatch] = useState(false)
  const [loading, setLoading] = useState(true)
  const [fetchError, setFetchError] = useState<RecruiterCandidateLoadError | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const load = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = options?.silent === true
      if (!candidateId) {
        if (!silent) {
          setLoading(false)
          setFetchError({ message: t("errors.missingCandidateId"), canRetry: false })
          setProfile(null)
          setCanonicalProfile(null)
          setHired(false)
        }
        return
      }
      if (!silent) {
        setLoading(true)
        setFetchError(null)
      }
      try {
        const data = await apiClient.get(`/api/recruiter/candidates/${candidateId}`)
        const base = extractRecruiterCandidateDetail(data)
        const root = (data as Record<string, unknown> | null | undefined)?.data ?? data
        let canonicalRaw: unknown = null
        if (root && typeof root === "object" && !Array.isArray(root)) {
          canonicalRaw = pickEmbeddedCanonicalProfile(root as Record<string, unknown>)
        }
        if (!canonicalRaw) {
          try {
            canonicalRaw = await apiClient.get(
              `/api/recruiter/candidates/${encodeURIComponent(String(candidateId))}/profile`
            )
          } catch {
            canonicalRaw = null
          }
        }
        const normalized = mergeRecruiterNormalizedWithCanonicalProfile(
          base.normalizedData,
          canonicalRaw
        )
        setProfile({ ...base, normalizedData: normalized })
        setHired(readCandidateHired(canonicalRaw) || readCandidateHired(root))
        const rootRecord = (root ?? {}) as Record<string, unknown>
        setRestriction(readCandidateRestrictionSummary(rootRecord.restriction))
        setPossibleRestrictionMatch(rootRecord.possibleRestrictionMatch === true)
        setCanonicalProfile(
          canonicalRaw != null ? normalizeCandidateProfileFromApi(canonicalRaw) : null
        )
        if (silent) setFetchError(null)
      } catch (err: unknown) {
        if (silent) {
          // Keep current profile mounted (e.g. technical sheet modal open).
          return
        }
        setFetchError(mapRecruiterCandidateLoadError(err, t))
        setProfile(null)
        setCanonicalProfile(null)
        setHired(false)
      } finally {
        if (!silent) setLoading(false)
      }
    },
    [candidateId, t]
  )

  const clearSaveError = useCallback(() => setSaveError(null), [])

  const refetch = useCallback(() => load({ silent: true }), [load])
  const reload = useCallback(() => load(), [load])

  const save = useCallback(
    async (body: CandidateProfileSaveBody & { hired?: boolean }) => {
      if (!candidateId) {
        throw new Error(t("errors.missingCandidateId"))
      }
      setSaving(true)
      setSaveError(null)
      try {
        const existingNd = profile?.normalizedData ?? {}
        const { hired: nextHired, ...profileBody } = body
        const payload = buildRecruiterCandidateProfilePutPayload(profileBody, existingNd)
        if (typeof nextHired === "boolean") {
          payload.candidateProfile = { ...payload.candidateProfile, hired: nextHired }
        }
        await apiClient.put(
          `/api/recruiter/candidates/${encodeURIComponent(String(candidateId))}/profile`,
          payload
        )
        await load()
      } catch (err: unknown) {
        const msg = mapRecruiterCandidateSaveError(err, t)
        setSaveError(msg)
        throw err
      } finally {
        setSaving(false)
      }
    },
    [candidateId, profile?.normalizedData, load, t]
  )

  useEffect(() => {
    void load()
  }, [load])

  return {
    profile,
    canonicalProfile,
    /** Informational "Contratado" flag from the API. */
    hired,
    /** CA-43: restricción activa del candidato (o `null`). */
    restriction,
    /** CA-41: posible coincidencia con un restringido, pendiente de revisión. */
    possibleRestrictionMatch,
    loading,
    fetchError,
    /** Background refresh: does not flip full-page loading or clear profile on error. */
    refetch,
    /** Full reload with loading UI (initial mount / error retry). */
    reload,
    save,
    saving,
    saveError,
    clearSaveError,
  }
}
