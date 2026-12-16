"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import {
  acceptPsychometricTests,
  confirmPsychometricDraft,
  deactivateVacancyAssessmentLink,
  discardPsychometricDraft,
  getVacancyPsychometricProfile,
  parsePsychometricProfileError,
  removePsychometricProfileTest,
  requestPsychometricAiDraft,
  requestPsychometricTestRecommendation,
  saveManualPsychometricDraft,
  type AcceptTestItemInput,
  type ManualDraftInput,
  type PsychometricProfileError,
  type VacancyPsychometricProfile,
} from "@/lib/api/recruiter-vacancy-psychometric-profile"
import type { AutoAssignInput } from "@/lib/api/recruiter-assessment-stage-send"
import { setVacancyAssessmentAutoAssign } from "@/lib/api/recruiter-assessment-stage-send"
import { profileErrorNeedsReload } from "@/lib/pruebas/psychometric-profile"

export type PsychometricProfileLoadState = "loading" | "ready" | "error"

export type PsychometricProfileBusyAction =
  | "suggest"
  | "regenerate"
  | "requestChanges"
  | "saveManual"
  | "discard"
  | "confirm"
  | "recommend"
  | "accept"
  | "removeTest"
  | "stopSending"
  | "autoAssign"

export interface UseVacancyPsychometricProfile {
  profile: VacancyPsychometricProfile | null
  loadState: PsychometricProfileLoadState
  /** Acción en curso (deshabilita el resto de botones). */
  busy: PsychometricProfileBusyAction | null
  /** Último error de una acción; se limpia al iniciar la siguiente. */
  error: PsychometricProfileError | null
  reload: () => Promise<void>
  clearError: () => void
  suggest: (requestText: string) => Promise<boolean>
  regenerate: () => Promise<boolean>
  requestChanges: (feedback: string) => Promise<boolean>
  saveManual: (input: Omit<ManualDraftInput, "concurrencyStamp">) => Promise<boolean>
  discardDraft: () => Promise<boolean>
  confirmDraft: () => Promise<boolean>
  recommendTests: () => Promise<boolean>
  acceptTests: (items: readonly AcceptTestItemInput[]) => Promise<boolean>
  removeTest: (linkId: string) => Promise<boolean>
  stopSending: (linkId: string) => Promise<boolean>
  setAutoAssign: (linkId: string, input: AutoAssignInput) => Promise<boolean>
}

export function useVacancyPsychometricProfile(vacancyId: string): UseVacancyPsychometricProfile {
  const [profile, setProfile] = useState<VacancyPsychometricProfile | null>(null)
  const [loadState, setLoadState] = useState<PsychometricProfileLoadState>("loading")
  const [busy, setBusy] = useState<PsychometricProfileBusyAction | null>(null)
  const [error, setError] = useState<PsychometricProfileError | null>(null)

  // El estado vigente para leer el `concurrencyStamp` sin recrear callbacks.
  const profileRef = useRef<VacancyPsychometricProfile | null>(null)
  profileRef.current = profile
  const busyRef = useRef<PsychometricProfileBusyAction | null>(null)
  const requestId = useRef(0)

  const reload = useCallback(async () => {
    const id = ++requestId.current
    try {
      const next = await getVacancyPsychometricProfile(vacancyId)
      if (id !== requestId.current) return
      setProfile(next)
      setLoadState("ready")
    } catch {
      if (id !== requestId.current) return
      // Si ya había datos, se conservan; solo la carga inicial queda en error.
      setLoadState((previous) => (profileRef.current ? previous : "error"))
    }
  }, [vacancyId])

  useEffect(() => {
    setProfile(null)
    setLoadState("loading")
    setError(null)
    void reload()
    return () => {
      requestId.current += 1
    }
  }, [reload])

  const run = useCallback(
    async (
      action: PsychometricProfileBusyAction,
      task: () => Promise<VacancyPsychometricProfile | null>,
    ): Promise<boolean> => {
      if (busyRef.current) return false
      busyRef.current = action
      setBusy(action)
      setError(null)
      try {
        const next = await task()
        if (next) {
          // Una respuesta nueva invalida cualquier GET en vuelo.
          requestId.current += 1
          setProfile(next)
        } else {
          await reload()
        }
        return true
      } catch (caught) {
        const parsed = parsePsychometricProfileError(caught)
        setError(parsed)
        if (profileErrorNeedsReload(parsed)) await reload()
        return false
      } finally {
        busyRef.current = null
        setBusy(null)
      }
    },
    [reload],
  )

  const draftStamp = () => profileRef.current?.draft?.concurrencyStamp || null

  const suggest = useCallback(
    (requestText: string) =>
      run("suggest", () =>
        requestPsychometricAiDraft(vacancyId, {
          requestText,
          concurrencyStamp: draftStamp(),
        }),
      ),
    [run, vacancyId],
  )

  const regenerate = useCallback(
    () =>
      run("regenerate", () =>
        requestPsychometricAiDraft(vacancyId, {
          requestText: profileRef.current?.draft?.requestText ?? null,
          concurrencyStamp: draftStamp(),
        }),
      ),
    [run, vacancyId],
  )

  const requestChanges = useCallback(
    (feedback: string) =>
      run("requestChanges", () =>
        requestPsychometricAiDraft(vacancyId, {
          feedback,
          concurrencyStamp: draftStamp(),
        }),
      ),
    [run, vacancyId],
  )

  const saveManual = useCallback(
    (input: Omit<ManualDraftInput, "concurrencyStamp">) =>
      run("saveManual", () =>
        saveManualPsychometricDraft(vacancyId, { ...input, concurrencyStamp: draftStamp() }),
      ),
    [run, vacancyId],
  )

  const discardDraft = useCallback(
    () => run("discard", () => discardPsychometricDraft(vacancyId)),
    [run, vacancyId],
  )

  const confirmDraft = useCallback(
    () =>
      run("confirm", () => {
        const stamp = draftStamp()
        if (!stamp) throw Object.assign(new Error("no_draft"), { status: 409, body: { code: "no_draft" } })
        return confirmPsychometricDraft(vacancyId, stamp)
      }),
    [run, vacancyId],
  )

  const recommendTests = useCallback(
    () => run("recommend", () => requestPsychometricTestRecommendation(vacancyId)),
    [run, vacancyId],
  )

  const acceptTests = useCallback(
    (items: readonly AcceptTestItemInput[]) =>
      run("accept", () => acceptPsychometricTests(vacancyId, items)),
    [run, vacancyId],
  )

  const removeTest = useCallback(
    (linkId: string) => run("removeTest", () => removePsychometricProfileTest(vacancyId, linkId)),
    [run, vacancyId],
  )

  // 3.9 y 3.10 no devuelven el DTO del perfil: se vuelve a pedir el GET.
  const stopSending = useCallback(
    (linkId: string) =>
      run("stopSending", async () => {
        await deactivateVacancyAssessmentLink(vacancyId, linkId)
        return null
      }),
    [run, vacancyId],
  )

  const setAutoAssign = useCallback(
    (linkId: string, input: AutoAssignInput) =>
      run("autoAssign", async () => {
        await setVacancyAssessmentAutoAssign(vacancyId, linkId, input)
        return null
      }),
    [run, vacancyId],
  )

  const clearError = useCallback(() => setError(null), [])

  return {
    profile,
    loadState,
    busy,
    error,
    reload,
    clearError,
    suggest,
    regenerate,
    requestChanges,
    saveManual,
    discardDraft,
    confirmDraft,
    recommendTests,
    acceptTests,
    removeTest,
    stopSending,
    setAutoAssign,
  }
}
