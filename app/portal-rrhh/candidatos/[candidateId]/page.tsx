"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useParams, useSearchParams } from "next/navigation"
import { useTranslations } from "next-intl"
import { ArrowLeft, CalendarDays, History, UserX } from "lucide-react"
import { RrhhPortalShell } from "@/components/rrhh/rrhh-portal-shell"
import { RecruiterCandidateProfileView } from "@/components/rrhh/recruiter-candidate-profile-view"
import Snackbar from "@/components/ui/Snackbar"
import { CandidateAssessmentsSection } from "@/components/rrhh/candidate-assessments/candidate-assessments-section"
import {
  mapRecruiterCandidateSaveError,
  useRecruiterCandidateProfile,
} from "@/hooks/use-recruiter-candidate-profile"
import type { CandidateProfileSaveBody } from "@/lib/candidate-profile"
import { formatCandidatoDetailDocumentTitle } from "@/lib/pageTitles"
import { CandidateRestrictionPanel } from "@/components/rrhh/restrictions/CandidateRestrictionPanel"
import { CandidateRestrictionBadges } from "@/components/rrhh/restrictions/CandidateRestrictionBadges"

export default function CandidatoDetallePage() {
  const t = useTranslations("RecruiterPortal.candidateDetail")
  const tCandidates = useTranslations("RecruiterPortal.candidates")
  const tRestrictions = useTranslations("CandidateRestrictions")
  const params = useParams()
  const candidateId = (params?.candidateId as string | undefined) ?? null
  const fromVacancyId = useSearchParams()?.get("vacancyId") || null

  const {
    profile,
    canonicalProfile,
    hired,
    restriction,
    possibleRestrictionMatch,
    loading,
    fetchError,
    refetch,
    reload,
    save,
    saving,
    saveError,
    clearSaveError,
  } = useRecruiterCandidateProfile(candidateId)

  const [snackbar, setSnackbar] = useState<{
    open: boolean
    variant: "success" | "error"
    message: string
  }>({ open: false, variant: "success", message: "" })

  const handleCloseSnackbar = useCallback(() => {
    setSnackbar((prev) => ({ ...prev, open: false }))
  }, [])

  const handleSaveProfile = useCallback(
    async (body: CandidateProfileSaveBody & { hired?: boolean }) => {
      try {
        await save(body)
        setSnackbar({
          open: true,
          variant: "success",
          message: t("toasts.saveSuccess"),
        })
      } catch (err: unknown) {
        setSnackbar({
          open: true,
          variant: "error",
          message:
            mapRecruiterCandidateSaveError(err, t) || t("toasts.saveError"),
        })
      }
    },
    [save, t]
  )

  const nd = (profile?.normalizedData ?? {}) as Record<string, unknown>
  const firstName = String(nd.FirstName ?? nd.firstName ?? "")
  const lastName = String(nd.LastName ?? nd.lastName ?? "")
  const fullName =
    [firstName, lastName].filter(Boolean).join(" ").trim() ||
    [canonicalProfile?.firstName, canonicalProfile?.lastName]
      .filter((x) => x != null && String(x).trim() !== "")
      .join(" ")
      .trim() ||
    t("fallbacks.candidate")

  const breadcrumbLabel = loading ? t("fallbacks.candidate") : fullName
  const breadcrumbTrail = useMemo(
    () => [
      { label: tCandidates("breadcrumb"), href: "/portal-rrhh/candidatos" },
      { label: breadcrumbLabel },
    ],
    [breadcrumbLabel, tCandidates]
  )

  useEffect(() => {
    if (!candidateId) return
    if (loading) return
    document.title = formatCandidatoDetailDocumentTitle(
      profile != null ? fullName : null
    )
  }, [candidateId, loading, profile, fullName])

  const mainInner = (
    <>
      {loading ? (
        <div
          className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card py-16 text-center"
          aria-live="polite"
        >
          <div
            className="h-8 w-8 animate-spin rounded-full border-2 border-vo-purple border-t-transparent"
            aria-hidden
          />
          <p className="font-sans text-sm text-muted-foreground">{t("page.loadingProfile")}</p>
        </div>
      ) : fetchError ? (
        <div
          className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 rounded-xl border border-border bg-card px-6 py-16 text-center"
          role="alert"
        >
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10">
            <UserX className="h-7 w-7 text-destructive" aria-hidden />
          </div>
          <div className="max-w-md space-y-2">
            <h1 className="font-sans text-lg font-semibold text-foreground">
              {fetchError.canRetry
                ? t("page.errorLoadTitle")
                : t("page.errorNotFoundTitle")}
            </h1>
            <p className="font-sans text-sm text-muted-foreground">
              {fetchError.message}
            </p>
          </div>
          <Link
            href="/portal-rrhh/candidatos"
            className="inline-flex items-center gap-2 rounded-md bg-vo-purple px-5 py-2.5 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden />
            {t("page.backToCandidates")}
          </Link>
          {fetchError.canRetry ? (
            <button
              type="button"
              onClick={() => void reload()}
              className="font-sans text-sm text-vo-purple hover:underline focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 rounded"
            >
              {t("actions.retry")}
            </button>
          ) : null}
        </div>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <Link
              href="/portal-rrhh/candidatos"
              className="inline-flex w-fit items-center gap-2 font-sans text-sm text-muted-foreground transition-colors hover:text-foreground focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 rounded"
              aria-label={t("page.backToCandidatesAria")}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
              {t("page.backToCandidates")}
            </Link>
            {candidateId ? (
              <Link
                href={`/portal-rrhh/candidatos/${encodeURIComponent(String(candidateId))}/interviews`}
                className="inline-flex min-h-10 w-fit items-center justify-center gap-2 rounded-md border-[1.5px] border-emerald-800 bg-card px-4 py-2.5 font-sans text-sm font-semibold text-emerald-800 shadow-sm transition-colors hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
                aria-label={t("page.interviewsAria")}
              >
                <CalendarDays className="h-4 w-4 shrink-0" aria-hidden />
                {t("page.interviews")}
              </Link>
            ) : null}
            {candidateId ? (
              <Link
                href={`/portal-rrhh/candidatos/${encodeURIComponent(String(candidateId))}/aplicaciones${
                  fromVacancyId
                    ? `?vacancyId=${encodeURIComponent(fromVacancyId)}`
                    : ""
                }`}
                className="inline-flex min-h-10 w-fit items-center justify-center gap-2 rounded-md border-[1.5px] border-emerald-800 bg-card px-4 py-2.5 font-sans text-sm font-semibold text-emerald-800 shadow-sm transition-colors hover:bg-emerald-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-vo-purple focus-visible:ring-offset-2"
                aria-label={t("page.historyAria")}
              >
                <History className="h-4 w-4 shrink-0" aria-hidden />
                {t("page.history")}
              </Link>
            ) : null}
          </div>

          {candidateId ? (
            <div className="mb-6 flex flex-col gap-3">
              {possibleRestrictionMatch && !restriction ? (
                <CandidateRestrictionBadges restriction={null} possibleRestrictionMatch />
              ) : null}
              <div className={restriction ? undefined : "flex justify-end"}>
                <CandidateRestrictionPanel
                  candidateId={String(candidateId)}
                  candidateName={fullName}
                  restriction={restriction}
                  onChanged={(change) => {
                    setSnackbar({
                      open: true,
                      variant: "success",
                      message:
                        change.kind === "revoked"
                          ? tRestrictions("revoke.success")
                          : tRestrictions("list.restrictedOne"),
                    })
                    void refetch()
                  }}
                />
              </div>
            </div>
          ) : null}

          <RecruiterCandidateProfileView
            candidateId={candidateId}
            profile={profile}
            canonicalProfile={canonicalProfile}
            hired={hired}
            onSaveProfile={handleSaveProfile}
            savingProfile={saving}
            saveProfileError={saveError}
            clearSaveProfileError={clearSaveError}
            onDisplayCopySaved={() => {
              void refetch()
            }}
          />
          {candidateId ? <CandidateAssessmentsSection candidateId={candidateId} /> : null}
        </>
      )}
    </>
  )

  return (
    <>
      <RrhhPortalShell
        breadcrumbLabel={breadcrumbLabel}
        breadcrumbTrail={breadcrumbTrail}
      >
        <div className="flex min-h-full min-w-0 shrink-0 flex-col p-4 pb-24 md:p-6 md:pb-28 lg:p-8 lg:pb-32">
          {mainInner}
        </div>
      </RrhhPortalShell>
      <Snackbar
        open={snackbar.open}
        onClose={handleCloseSnackbar}
        variant={snackbar.variant}
        message={snackbar.message}
      />
    </>
  )
}
