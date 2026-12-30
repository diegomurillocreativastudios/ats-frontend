"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { CandidatePortalShell } from "@/components/candidato/candidate-portal-shell";
import StatCard from "@/components/candidato/StatCard";
import NextActivitiesCard from "@/components/candidato/NextActivitiesCard";
import MyPostulationsCard from "@/components/candidato/MyPostulationsCard";
import ProcessTrackingCard from "@/components/candidato/ProcessTrackingCard";
import PortalPageHeader from "@/components/ui/PortalPageHeader";
import { useCandidateDashboard } from "@/hooks/useCandidateDashboard";
import { useCurrentUser } from "@/hooks/useCurrentUser";
import { getCandidateGreetingFirstName } from "@/lib/candidate-portal-greeting";
import type { CandidatePortalApplicationRow } from "@/lib/candidate-dashboard";

export default function CandidatePortalHome({
  initialApplicationId = null,
}: {
  /** Postulación pedida en la URL. Si no es de esta persona, se abre la más reciente. */
  initialApplicationId?: string | null;
} = {}) {
  const t = useTranslations("CandidatePortal.home");
  const { data, loading, error, refetch } = useCandidateDashboard();
  const { user, loading: userLoading } = useCurrentUser();

  const greetingName = getCandidateGreetingFirstName(
    data?.greetingName ?? null,
    user?.name ?? null,
    user?.email ?? null
  );

  const stats = data?.stats ?? null;
  const activities = data?.activities ?? [];
  const applications = data?.applications ?? [];

  // Se guarda el id (no la fila) para que un refetch muestre siempre la versión fresca.
  const [selectedId, setSelectedId] = useState<string | null>(initialApplicationId);
  const selectedApplication =
    applications.find((a) => a.id === selectedId) ?? applications[0] ?? null;

  const handleSelectApplication = (application: CandidatePortalApplicationRow) => {
    setSelectedId(application.id);
  };

  return (
    <CandidatePortalShell>
      <div className="min-w-0 flex flex-col gap-5 p-4 md:gap-6 md:p-6 lg:gap-8 lg:p-8">
        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 font-sans text-sm text-destructive md:px-4 md:py-3"
          >
            {error}
          </div>
        ) : null}
        <PortalPageHeader
          title={
            userLoading && !data && !error
              ? t("loading")
              : t("greeting", { name: greetingName })
          }
          description={t("description")}
          className="pb-0"
          descriptionClassName="text-sm leading-6 md:text-base"
        />
        <section aria-label={t("statsAria")}>
          <StatCard stats={stats} loading={loading && !data} />
        </section>

        <section aria-label={t("processAria")}>
          <ProcessTrackingCard application={selectedApplication} />
        </section>

        <section
          className="grid gap-6 lg:grid-cols-2"
          aria-label={t("activitiesApplicationsAria")}
        >
          <NextActivitiesCard
            activities={activities}
            loading={loading && !data}
          />
          <MyPostulationsCard
            applications={applications}
            loading={loading && !data}
            onSelectApplication={handleSelectApplication}
            onWithdrawn={refetch}
          />
        </section>
      </div>
    </CandidatePortalShell>
  );
}
