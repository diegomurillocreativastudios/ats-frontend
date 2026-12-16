"use client";

import { useState } from "react";
import { Briefcase, ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import type { CandidatePortalApplicationRow } from "@/lib/candidate-dashboard";
import { getApplicationStatusDisplay } from "@/lib/candidate-portal-translations";
import { withdrawCandidateApplication } from "@/lib/candidate-application-withdraw";
import Modal from "@/components/ui/Modal";
import Snackbar from "@/components/ui/Snackbar";
import { Button } from "@/components/ui/Button";

type SnackbarState = { message: string; variant: "success" | "error" } | null;

/** Lee `message` tal cual lo envía el backend (sin concatenar `detail`). */
function readBackendMessage(err: unknown): string {
  const body = (err as { body?: unknown } | null)?.body;
  if (body && typeof body === "object" && !Array.isArray(body)) {
    const message = (body as Record<string, unknown>).message;
    if (typeof message === "string" && message.trim()) return message.trim();
  }
  return "";
}

function readStatus(err: unknown): number | undefined {
  const status = (err as { status?: unknown } | null)?.status;
  return typeof status === "number" ? status : undefined;
}

export default function MyPostulationsCard({
  applications = [],
  loading = false,
  onSelectApplication,
  onWithdrawn,
}: {
  applications: CandidatePortalApplicationRow[];
  loading?: boolean;
  onSelectApplication?: (application: CandidatePortalApplicationRow) => void;
  /** Se llama tras un retiro exitoso o un 409, para refrescar el dashboard. */
  onWithdrawn?: () => void | Promise<void>;
}) {
  const t = useTranslations("CandidatePortal.applications");
  const tw = useTranslations("CandidatePortal.applications.withdraw");
  const [pending, setPending] = useState<CandidatePortalApplicationRow | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [snackbar, setSnackbar] = useState<SnackbarState>(null);
  // Se conserva durante la animación de cierre del modal.
  const [dialogJobTitle, setDialogJobTitle] = useState("");

  const openDialog = (application: CandidatePortalApplicationRow) => {
    setDialogError(null);
    setDialogJobTitle(application.jobTitle);
    setPending(application);
  };

  const closeDialog = () => {
    if (submitting) return;
    setPending(null);
    setDialogError(null);
  };

  const confirmWithdraw = async () => {
    if (!pending || submitting) return;
    setSubmitting(true);
    setDialogError(null);
    try {
      await withdrawCandidateApplication(pending.id);
      setPending(null);
      setSnackbar({ message: tw("success"), variant: "success" });
      void onWithdrawn?.();
    } catch (err: unknown) {
      if (readStatus(err) === 409) {
        setPending(null);
        setSnackbar({
          message: readBackendMessage(err) || tw("genericError"),
          variant: "error",
        });
        void onWithdrawn?.();
      } else {
        setDialogError(tw("genericError"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-lg border border-border bg-card p-6">
      <div className="mb-6 flex items-center justify-between">
        <h2 className="font-sans text-lg font-semibold text-foreground">
          {t("title")}
        </h2>
      </div>
      {loading ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="flex animate-pulse flex-col gap-3 rounded-lg border border-border bg-muted p-4"
            >
              <div className="flex justify-between gap-2">
                <div className="h-4 w-2/3 rounded bg-border" />
                <div className="h-6 w-20 rounded-full bg-border" />
              </div>
              <div className="h-3 w-1/2 rounded bg-border" />
              <div className="flex gap-1">
                {[0, 1, 2, 3, 4].map((j) => (
                  <div key={j} className="h-2 flex-1 rounded-full bg-border" />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : applications.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted">
            <Briefcase className="h-8 w-8 text-muted-foreground" aria-hidden />
          </div>
          <div className="space-y-1">
            <p className="font-sans text-base font-semibold text-foreground">
              {t("emptyTitle")}
            </p>
            <p className="font-sans text-sm text-muted-foreground">
              {t("emptyDescription")}
            </p>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {applications.map((post) => {
            const companyDisplay = post.companyLine?.trim() ?? "";
            const showCompanyLine = companyDisplay !== "";
            const status = getApplicationStatusDisplay(post);
            const progressPercentage = post.totalStages > 0
              ? Math.round((post.progressCurrent / post.totalStages) * 100)
              : 0;

            return (
              <div
                key={post.id}
                className="flex flex-col gap-3 rounded-lg border border-border bg-background p-4 transition-all hover:border-ats-cobre-light hover:shadow-sm"
              >
                <button
                  type="button"
                  onClick={() => onSelectApplication?.(post)}
                  className="flex flex-col gap-3 rounded-md text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-ats-cobre focus-visible:ring-offset-2"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1">
                      <p className="font-sans text-sm font-semibold text-foreground">
                        {post.jobTitle}
                      </p>
                      {showCompanyLine && (
                        <p className="mt-1 font-sans text-xs text-muted-foreground">
                          {companyDisplay}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded-full px-3 py-1 font-sans text-xs font-medium ${status.className}`}
                      >
                        {status.label}
                      </span>
                      <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
                    </div>
                  </div>

                  <div className="flex w-full flex-col gap-2">
                    <div className="flex items-center justify-between">
                      <span className="font-sans text-xs text-muted-foreground">
                        {t("stageProgress", {
                          current: post.progressCurrent,
                          total: post.totalStages,
                        })}
                      </span>
                      <span className="font-sans text-xs font-semibold text-foreground">
                        {progressPercentage}%
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-gray-200">
                      <div
                        className="h-full rounded-full bg-ats-terracotta transition-all"
                        style={{ width: `${progressPercentage}%` }}
                        role="progressbar"
                        aria-valuenow={progressPercentage}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={t("progressAria", { percentage: progressPercentage })}
                      />
                    </div>
                  </div>
                </button>

                {post.canWithdraw ? (
                  <div className="flex justify-end border-t border-border pt-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openDialog(post);
                      }}
                      className="rounded-md px-2 py-1 font-sans text-xs font-medium text-red-700 transition-colors hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
                    >
                      {tw("button")}
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={pending !== null}
        onClose={closeDialog}
        title={tw("dialogTitle")}
        size="sm"
        closeOnOverlayClick={!submitting}
        closeOnEscape={!submitting}
        footer={
          <>
            <Button variant="ghost" onClick={closeDialog} disabled={submitting}>
              {tw("cancel")}
            </Button>
            <Button
              variant="strong"
              onClick={() => void confirmWithdraw()}
              loading={submitting}
              className="bg-red-700 hover:bg-red-800 focus-visible:ring-red-700"
            >
              {submitting ? tw("confirming") : tw("confirm")}
            </Button>
          </>
        }
      >
        <p className="font-sans text-sm leading-6 text-muted-foreground">
          {tw("dialogBody", { jobTitle: dialogJobTitle })}
        </p>
        {dialogError ? (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 font-sans text-sm text-destructive"
          >
            {dialogError}
          </p>
        ) : null}
      </Modal>

      <Snackbar
        open={snackbar !== null}
        message={snackbar?.message ?? ""}
        variant={snackbar?.variant ?? "info"}
        onClose={() => setSnackbar(null)}
      />
    </div>
  );
}
