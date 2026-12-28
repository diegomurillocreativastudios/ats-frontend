"use client";

import { Suspense, useState, useEffect, useCallback, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Plus, Briefcase } from "lucide-react";
import { RrhhPortalShell } from "@/components/rrhh/rrhh-portal-shell";
import NuevaVacanteModal from "@/components/rrhh/NuevaVacanteModal";
import { VacancyListCard } from "@/components/rrhh/VacancyListCard";
import { VacancyListFilters } from "@/components/rrhh/VacancyListFilters";
import {
  VacancyViewBanner,
  VacancyViewEmpty,
  VacancyViewList,
} from "@/components/rrhh/vacancy-view-results";
import PortalPageHeader from "@/components/ui/PortalPageHeader";
import Snackbar from "@/components/ui/Snackbar";
import { ListPaginationBar } from "@/components/ui/list-pagination-bar";
import { QUERY_PAGE_SIZE_DEFAULT } from "@/lib/api/query-paging";
import { getApiErrorMessage } from "@/lib/api-error";
import { listRecruiterVacanciesPage } from "@/lib/api/recruiter-vacancies";
import {
  loadPresentationOverdueVacancies,
  loadVacancyListSources,
} from "@/lib/rrhh/load-vacancy-list-views";
import {
  isProgressVacancyListView,
  parseVacancyListView,
  selectActiveVacancies,
  selectUnpublishedVacancies,
  selectWithoutCandidateRows,
  toProgressViewRows,
  type VacancyProgressViewRow,
} from "@/lib/rrhh/vacancy-list-views";
import {
  EMPTY_VACANCY_LIST_FILTERS,
  hasActiveVacancyListFilters,
  type VacancyListFilters as VacancyFiltersState,
} from "@/lib/vacancies/filter-vacancy-list";
import {
  mapVacancyFromApi,
  type VacancyListItem,
} from "@/lib/vacancies/map-vacancy-list-item";

const SEARCH_DEBOUNCE_MS = 300;

/** Whether the create response (Vacancy entity at the JSON root) was stored as a pending draft. */
function isCreatedVacancyDraft(data: unknown): boolean {
  if (data == null || typeof data !== "object") return false;
  return (data as Record<string, unknown>).isPendingActivation === true;
}

function VacancyListSection({
  loading,
  fetchError,
  filteredVacancies,
  filters,
  onRetry,
  onCreate,
  onRefresh,
  onSnackbar,
}: {
  loading: boolean;
  fetchError: string | null;
  filteredVacancies: VacancyListItem[];
  filters: VacancyFiltersState;
  onRetry: () => void;
  onCreate: () => void;
  onRefresh: () => void;
  onSnackbar: (message: string, variant?: "success" | "error") => void;
}) {
  const t = useTranslations("RecruiterPortal.vacancies");

  if (loading) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card py-16 text-center">
        <div
          className="h-8 w-8 animate-spin rounded-full border-2 border-vo-purple border-t-transparent"
          aria-hidden
        />
        <p className="font-sans text-sm text-muted-foreground">{t("loadingStates.loading")}</p>
      </div>
    );
  }

  if (fetchError) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card py-16 text-center">
        <p className="font-sans text-sm text-destructive" role="alert">
          {fetchError}
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 rounded-md bg-vo-purple px-5 py-2.5 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover"
        >
          {t("actions.retry")}
        </button>
      </div>
    );
  }

  if (filteredVacancies.length === 0) {
    const hasActiveFilters = hasActiveVacancyListFilters(filters);
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card py-16 text-center">
        <Briefcase className="h-12 w-12 text-muted-foreground" aria-hidden />
        <p className="font-sans text-sm text-muted-foreground">
          {hasActiveFilters
            ? t("emptyStates.noVacanciesFiltered")
            : t("emptyStates.noVacancies")}
        </p>
        <button
          type="button"
          onClick={onCreate}
          className="inline-flex items-center gap-2 rounded-md bg-vo-purple px-5 py-2.5 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover"
        >
          <Plus className="h-4 w-4" aria-hidden />
          {t("actions.createVacancy")}
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
      <ul className="flex flex-col gap-3" role="list">
        {filteredVacancies.map((vacancy) => (
          <li key={vacancy.id}>
            <VacancyListCard
              vacancy={vacancy}
              onRefresh={onRefresh}
              onSnackbar={onSnackbar}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function ViewLoading() {
  const t = useTranslations("RecruiterPortal.vacancies");
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card py-16 text-center">
      <div
        className="h-8 w-8 animate-spin rounded-full border-2 border-vo-purple border-t-transparent"
        aria-hidden
      />
      <p className="font-sans text-sm text-muted-foreground">{t("loadingStates.loading")}</p>
    </div>
  );
}

function ViewError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const t = useTranslations("RecruiterPortal.vacancies");
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 rounded-xl border border-border bg-card py-16 text-center">
      <p className="font-sans text-sm text-destructive" role="alert">
        {message}
      </p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex min-h-11 items-center gap-2 rounded-md bg-vo-purple px-5 py-2.5 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover"
      >
        {t("actions.retry")}
      </button>
    </div>
  );
}

export default function VacantesPage() {
  return (
    <Suspense fallback={<VacantesPageFallback />}>
      <VacantesPageContent />
    </Suspense>
  );
}

function VacantesPageFallback() {
  const t = useTranslations("RecruiterPortal.vacancies");
  return (
    <RrhhPortalShell breadcrumbLabel={t("breadcrumb")}>
      <p className="px-4 py-6 font-sans text-sm text-muted-foreground">
        {t("loadingStates.loading")}
      </p>
    </RrhhPortalShell>
  );
}

function VacantesPageContent() {
  const t = useTranslations("RecruiterPortal.vacancies");
  const locale = useLocale();
  const searchParams = useSearchParams();
  const view = parseVacancyListView(searchParams.get("vista"));
  const [vacancies, setVacancies] = useState<VacancyListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(QUERY_PAGE_SIZE_DEFAULT);
  const [totalCount, setTotalCount] = useState(0);
  const [filters, setFilters] = useState<VacancyFiltersState>(EMPTY_VACANCY_LIST_FILTERS);
  const [debouncedTitle, setDebouncedTitle] = useState("");
  const [viewListItems, setViewListItems] = useState<VacancyListItem[]>([]);
  const [viewProgressRows, setViewProgressRows] = useState<VacancyProgressViewRow[]>([]);
  const [viewPartial, setViewPartial] = useState<{ analyzed: number; total: number } | null>(
    null
  );
  const [isNuevaVacanteOpen, setIsNuevaVacanteOpen] = useState(false);
  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    variant: "success" | "error";
    message: string;
  }>({
    open: false,
    variant: "success",
    message: "",
  });
  const listRequestId = useRef(0);

  const handleCloseSnackbar = () => {
    setSnackbar((prev) => ({ ...prev, open: false }));
  };

  useEffect(() => {
    const trimmed = filters.titleQuery.trim();
    const timer = window.setTimeout(() => {
      setDebouncedTitle((prev) => {
        if (prev === trimmed) return prev;
        setPage(1);
        return trimmed;
      });
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [filters.titleQuery]);

  const handleFiltersChange = (next: VacancyFiltersState) => {
    const catalogChanged =
      next.companyId !== filters.companyId ||
      next.modalityId !== filters.modalityId ||
      next.countryCode !== filters.countryCode ||
      next.departmentId !== filters.departmentId ||
      next.vacancyTypeId !== filters.vacancyTypeId;
    setFilters(next);
    if (catalogChanged) setPage(1);
  };

  const fetchVacancies = useCallback(async () => {
    const requestId = ++listRequestId.current;
    setLoading(true);
    setFetchError(null);
    try {
      const result = await listRecruiterVacanciesPage({
        page,
        pageSize,
        search: debouncedTitle || undefined,
        companyId: filters.companyId || undefined,
        vacancyTypeId: filters.vacancyTypeId || undefined,
        vacancyModalityId: filters.modalityId || undefined,
        countryCode: filters.countryCode || undefined,
        vacancyDepartmentId: filters.departmentId || undefined,
      });
      if (requestId !== listRequestId.current) return;
      setVacancies(
        result.items.map((item, i) =>
          mapVacancyFromApi(item as Record<string, unknown>, i, locale)
        )
      );
      setTotalCount(result.totalCount);
    } catch (err: unknown) {
      if (requestId !== listRequestId.current) return;
      const message =
        (err as { message?: string })?.message ||
        (err as { detail?: string })?.detail ||
        t("errors.loadFailed");
      setFetchError(message);
      setVacancies([]);
      setTotalCount(0);
    } finally {
      if (requestId === listRequestId.current) {
        setLoading(false);
      }
    }
  }, [
    t,
    page,
    pageSize,
    debouncedTitle,
    filters.companyId,
    filters.vacancyTypeId,
    filters.modalityId,
    filters.countryCode,
    filters.departmentId,
    locale,
  ]);

  useEffect(() => {
    if (view) return;
    void fetchVacancies();
  }, [fetchVacancies, view]);

  const viewRequest = useRef(0);

  const loadView = useCallback(async () => {
    if (!view) return;
    const requestId = ++viewRequest.current;
    setLoading(true);
    setFetchError(null);
    try {
      if (view === "fuera-de-plazo") {
        const overdue = await loadPresentationOverdueVacancies(locale);
        if (viewRequest.current !== requestId) return;
        setViewListItems(overdue.items);
        setViewProgressRows([]);
        setViewPartial(
          overdue.truncated
            ? { analyzed: overdue.items.length, total: overdue.totalCount }
            : null
        );
        return;
      }

      const loaded = await loadVacancyListSources(locale);
      if (viewRequest.current !== requestId) return;
      if (isProgressVacancyListView(view)) {
        const rows = selectWithoutCandidateRows(loaded.progressRows);
        setViewProgressRows(toProgressViewRows(rows, loaded.listItems));
        setViewListItems([]);
        setViewPartial(
          loaded.progressTruncated
            ? { analyzed: loaded.progressRows.length, total: loaded.progressTotal }
            : null
        );
      } else {
        const items =
          view === "activas"
            ? selectActiveVacancies(loaded.listItems)
            : selectUnpublishedVacancies(loaded.listItems);
        setViewListItems(items);
        setViewProgressRows([]);
        setViewPartial(
          loaded.listTruncated
            ? { analyzed: loaded.listItems.length, total: loaded.listTotal }
            : null
        );
      }
    } catch (err: unknown) {
      if (viewRequest.current !== requestId) return;
      setFetchError(getApiErrorMessage(err) || t("errors.loadFailed"));
      setViewListItems([]);
      setViewProgressRows([]);
      setViewPartial(null);
    } finally {
      if (viewRequest.current === requestId) setLoading(false);
    }
  }, [t, view, locale]);

  useEffect(() => {
    if (!view) return;
    setPage(1);
    void loadView();
  }, [loadView, view]);

  const handleNuevaVacanteSubmit = (created?: unknown) => {
    if (view) {
      void loadView();
    } else if (page !== 1) {
      setPage(1);
    } else {
      fetchVacancies();
    }
    setSnackbar({
      open: true,
      variant: "success",
      message: isCreatedVacancyDraft(created)
        ? t("toasts.createdAsDraft")
        : t("toasts.created"),
    });
  };

  const handlePageChange = (nextPage: number) => setPage(nextPage);

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    setPage(1);
  };

  const viewItemCount = view
    ? isProgressVacancyListView(view)
      ? viewProgressRows.length
      : viewListItems.length
    : totalCount;
  const listTotalCount = view ? viewItemCount : totalCount;
  const totalPages = Math.max(1, Math.ceil(listTotalCount / pageSize) || 1);
  const paginationLabels = {
    perPage: t("pagination.perPage"),
    pageSizeAria: t("pagination.pageSizeAria"),
    regionAria: t("pagination.regionAria"),
    summary: t("pagination.summary", { page, total: totalPages }),
    prev: t("pagination.prev"),
    next: t("pagination.next"),
    count: t("pagination.count", { count: listTotalCount }),
  };
  const pageStart = (page - 1) * pageSize;
  const pagedViewList = viewListItems.slice(pageStart, pageStart + pageSize);
  const pagedViewProgress = viewProgressRows.slice(pageStart, pageStart + pageSize);

  const filteredVacancies = vacancies;

  const handleSnackbar = (message: string, variant: "success" | "error" = "success") => {
    setSnackbar({ open: true, message, variant });
  };

  const renderPageHeader = () => (
    <PortalPageHeader
      className="shrink-0 gap-3 pb-2 sm:flex-row sm:items-center sm:justify-between"
      title={t("page.title")}
      description={t("page.description")}
      actions={
        <button
          type="button"
          onClick={() => setIsNuevaVacanteOpen(true)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-vo-purple px-5 py-2.5 font-sans text-sm font-medium text-white transition-colors hover:bg-vo-purple-hover focus:outline-none focus:ring-2 focus:ring-vo-purple focus:ring-offset-2 sm:w-auto"
          aria-label={t("actions.createAria")}
        >
          <Plus className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">{t("actions.create")}</span>
          <span className="sm:hidden">{t("actions.createShort")}</span>
        </button>
      }
    />
  );

  const renderMainContent = () => (
    <section
      className="flex min-h-0 flex-1 flex-col gap-3"
      aria-label={t("page.listRegionLabel")}
    >
      <div className="shrink-0">
        {view ? (
          <VacancyViewBanner view={view} partial={viewPartial} />
        ) : (
          <VacancyListFilters
            value={filters}
            onChange={handleFiltersChange}
            disabled={loading}
          />
        )}
      </div>
      {view ? (
        loading ? (
          <ViewLoading />
        ) : fetchError ? (
          <ViewError message={fetchError} onRetry={() => void loadView()} />
        ) : viewItemCount === 0 ? (
          <VacancyViewEmpty />
        ) : (
          <div className="min-h-0 flex-1 overflow-auto overscroll-contain">
            <VacancyViewList
              view={view}
              listItems={pagedViewList}
              progressRows={pagedViewProgress}
              onRefresh={() => void loadView()}
              onSnackbar={handleSnackbar}
            />
          </div>
        )
      ) : (
        <VacancyListSection
          loading={loading}
          fetchError={fetchError}
          filteredVacancies={filteredVacancies}
          filters={filters}
          onRetry={fetchVacancies}
          onCreate={() => setIsNuevaVacanteOpen(true)}
          onRefresh={fetchVacancies}
          onSnackbar={handleSnackbar}
        />
      )}
      {!loading && !fetchError && (!view || viewItemCount > 0) ? (
        <div className="shrink-0">
          <ListPaginationBar
            page={page}
            pageSize={pageSize}
            totalCount={listTotalCount}
            loading={loading}
            onPageChange={handlePageChange}
            onPageSizeChange={handlePageSizeChange}
            labels={paginationLabels}
          />
        </div>
      ) : null}
    </section>
  );

  return (
    <RrhhPortalShell breadcrumbLabel={t("breadcrumb")} lockMainScroll>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <section
          className="shrink-0 px-4 pt-4 md:px-6 md:pt-6 lg:px-8"
          aria-label={t("page.headerRegionLabel")}
        >
          {renderPageHeader()}
        </section>
        <section
          className="flex min-h-0 flex-1 flex-col px-4 pb-4 pt-2 md:px-6 lg:px-8"
          aria-label={t("page.filtersAndListRegionLabel")}
        >
          {renderMainContent()}
        </section>
      </div>

      <NuevaVacanteModal
        isOpen={isNuevaVacanteOpen}
        onClose={() => setIsNuevaVacanteOpen(false)}
        onSubmit={handleNuevaVacanteSubmit}
        onSnackbar={handleSnackbar}
      />

      <Snackbar
        open={snackbar.open}
        onClose={handleCloseSnackbar}
        variant={snackbar.variant}
        message={snackbar.message}
      />
    </RrhhPortalShell>
  );
}
