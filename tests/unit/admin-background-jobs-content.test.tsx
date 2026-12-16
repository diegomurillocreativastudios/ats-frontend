import { beforeEach, describe, expect, it, vi } from "vitest"
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { NextIntlClientProvider } from "next-intl"
import { AdminBackgroundJobsContent } from "@/components/portal-admin/AdminBackgroundJobsContent"
import { locales, type Locale } from "@/i18n/routing"
import esMessages from "@/messages/es.json"
import enMessages from "@/messages/en.json"
import deMessages from "@/messages/de.json"
import frMessages from "@/messages/fr.json"
import itMessages from "@/messages/it.json"
import type {
  BackgroundJobRetryHistoryItem,
  FailedBackgroundJob,
} from "@/lib/api/admin-background-jobs"

const fetchFailedJobs = vi.fn()
const fetchHistoryJobs = vi.fn()
const retryJob = vi.fn()

vi.mock("@/lib/api/admin-background-jobs", async () => {
  const actual = await vi.importActual<
    typeof import("@/lib/api/admin-background-jobs")
  >("@/lib/api/admin-background-jobs")
  return {
    ...actual,
    fetchAdminFailedBackgroundJobs: (...args: unknown[]) =>
      fetchFailedJobs(...args),
    fetchAdminBackgroundJobsHistory: (...args: unknown[]) =>
      fetchHistoryJobs(...args),
    retryAdminBackgroundJob: (...args: unknown[]) => retryJob(...args),
  }
})

const JOB_101: FailedBackgroundJob = {
  jobId: "101",
  jobName: "AssessmentReminderJob.RunAsync",
  failedAtUtc: "2026-12-09T12:00:00Z",
  exceptionType: "System.TimeoutException",
  reason: "The operation has timed out.",
}

const JOB_102: FailedBackgroundJob = {
  jobId: "102",
  jobName: "ApplicationSyncJob.RunAsync",
  failedAtUtc: null,
  exceptionType: null,
  reason: null,
}

const HISTORY_SUCCEEDED: BackgroundJobRetryHistoryItem = {
  id: "hist-1",
  jobId: "b915c92a-5e66-4b90-b2c3-69d22e74adfa",
  jobName: "DevDemoBackgroundJob.RunAsync",
  originalFailedAtUtc: "2026-12-09T13:21:00Z",
  originalExceptionType: "System.InvalidOperationException",
  originalReason: "Error simulado para probar la vista de Jobs en segundo plano.",
  retriedByUserId: "admin-id",
  retriedByEmail: "admin@applicantree.com",
  retriedAtUtc: "2026-12-09T13:25:00Z",
  currentStatus: "Succeeded",
  resolvedAtUtc: "2026-12-09T13:25:02Z",
}

const HISTORY_IN_PROGRESS: BackgroundJobRetryHistoryItem = {
  id: "hist-2",
  jobId: "job-202",
  jobName: "EmailDispatchJob.RunAsync",
  originalFailedAtUtc: "2026-12-09T13:00:00Z",
  originalExceptionType: "System.TimeoutException",
  originalReason: "SMTP timeout.",
  retriedByUserId: "admin-user-42",
  retriedByEmail: null,
  retriedAtUtc: "2026-12-09T13:10:00Z",
  currentStatus: "Processing",
  resolvedAtUtc: null,
}

const HISTORY_FAILED: BackgroundJobRetryHistoryItem = {
  id: "hist-3",
  jobId: "job-303",
  jobName: "WebhookSyncJob.RunAsync",
  originalFailedAtUtc: null,
  originalExceptionType: "System.Net.Http.HttpRequestException",
  originalReason: "502 Bad Gateway",
  retriedByUserId: null,
  retriedByEmail: null,
  retriedAtUtc: "2026-12-09T13:15:00Z",
  currentStatus: "Failed",
  resolvedAtUtc: null,
}

const HISTORY_UNKNOWN: BackgroundJobRetryHistoryItem = {
  id: "hist-4",
  jobId: "job-404",
  jobName: "LegacyCleanupJob.RunAsync",
  originalFailedAtUtc: null,
  originalExceptionType: null,
  originalReason: null,
  retriedByUserId: null,
  retriedByEmail: "ops@applicantree.com",
  retriedAtUtc: "2026-12-09T12:00:00Z",
  currentStatus: "Unknown",
  resolvedAtUtc: null,
}

function pageOf(items: FailedBackgroundJob[], totalCount = items.length) {
  return { page: 1, pageSize: 20, totalCount, items }
}

function historyPageOf(
  items: BackgroundJobRetryHistoryItem[],
  totalCount = items.length,
) {
  return { page: 1, pageSize: 20, totalCount, items }
}

function apiError(status: number, message = `Solicitud fallida (${status})`) {
  return Object.assign(new Error(message), { status })
}

function renderScreen() {
  return render(
    <NextIntlClientProvider locale="es" messages={esMessages}>
      <AdminBackgroundJobsContent />
    </NextIntlClientProvider>,
  )
}

function expectPaginationAfterTable(table: HTMLElement, paginationNav: HTMLElement) {
  expect(
    table.compareDocumentPosition(paginationNav) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy()
  expect(within(paginationNav).getByText("Por página")).toBeInTheDocument()
  expect(within(paginationNav).getByRole("combobox")).toBeInTheDocument()
  expect(
    within(paginationNav).getByText(/Página \d+ de \d+/),
  ).toBeInTheDocument()
  expect(
    within(paginationNav).getByRole("button", { name: "Anterior" }),
  ).toBeInTheDocument()
  expect(
    within(paginationNav).getByRole("button", { name: "Siguiente" }),
  ).toBeInTheDocument()
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe("AdminBackgroundJobsContent", () => {
  it("lista las tareas fallidas con contador, acción de reintento y paginación al pie", async () => {
    fetchFailedJobs.mockResolvedValue(pageOf([JOB_101, JOB_102], 2))
    renderScreen()

    const table = await screen.findByRole("table", {
      name: "Tareas fallidas en segundo plano",
    })
    expect(fetchFailedJobs).toHaveBeenCalledWith({ page: 1, pageSize: 20 })
    expect(fetchHistoryJobs).not.toHaveBeenCalled()
    expect(screen.getByText("2 tareas fallidas")).toBeInTheDocument()
    expect(within(table).getByText("101")).toBeInTheDocument()
    expect(
      within(table).getByText("AssessmentReminderJob.RunAsync"),
    ).toBeInTheDocument()
    expect(within(table).getByText("System.TimeoutException")).toBeInTheDocument()
    expect(
      within(table).getByText("The operation has timed out."),
    ).toBeInTheDocument()
    expect(
      table.querySelector('time[datetime="2026-12-09T12:00:00Z"]'),
    ).toBeInTheDocument()
    expect(
      screen.getByRole("button", { name: "Reintentar tarea 101" }),
    ).toBeEnabled()
    expect(screen.getByRole("button", { name: "Actualizar" })).toBeEnabled()

    const paginationNav = screen.getByRole("navigation", {
      name: "Paginación de tareas fallidas",
    })
    expectPaginationAfterTable(table, paginationNav)
  })

  it("muestra el estado vacío cuando totalCount es 0", async () => {
    fetchFailedJobs.mockResolvedValue(pageOf([], 0))
    renderScreen()

    expect(
      await screen.findByText("No hay tareas fallidas en segundo plano"),
    ).toBeInTheDocument()
    expect(screen.queryByRole("table")).not.toBeInTheDocument()
  })

  it("muestra un aviso informativo (no de error) cuando el backend responde 503", async () => {
    fetchFailedJobs.mockRejectedValue(
      apiError(503, "Background jobs are currently disabled."),
    )
    renderScreen()

    expect(
      await screen.findByText(
        "Las tareas en segundo plano están deshabilitadas en este ambiente",
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
    expect(screen.queryByRole("table")).not.toBeInTheDocument()
  })

  it("muestra error genérico con botón para reintentar la carga", async () => {
    fetchFailedJobs
      .mockRejectedValueOnce(apiError(500))
      .mockResolvedValueOnce(pageOf([JOB_101], 1))
    renderScreen()

    expect(
      await screen.findByText("No se pudo cargar la lista de tareas fallidas."),
    ).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }))

    expect(
      await screen.findByRole("table", { name: "Tareas fallidas en segundo plano" }),
    ).toBeInTheDocument()
    expect(fetchFailedJobs).toHaveBeenCalledTimes(2)
  })

  it("reintenta una tarea con 202, notifica el éxito y recarga la lista", async () => {
    fetchFailedJobs
      .mockResolvedValueOnce(pageOf([JOB_101], 1))
      .mockResolvedValueOnce(pageOf([], 0))
    retryJob.mockResolvedValue({ jobId: "101", status: "Enqueued" })
    renderScreen()

    fireEvent.click(
      await screen.findByRole("button", { name: "Reintentar tarea 101" }),
    )

    expect(retryJob).toHaveBeenCalledWith("101")
    expect(
      await screen.findByText("Tarea 101 en cola para reintento."),
    ).toBeInTheDocument()
    expect(
      await screen.findByText("No hay tareas fallidas en segundo plano"),
    ).toBeInTheDocument()
    expect(fetchFailedJobs).toHaveBeenCalledTimes(2)
  })

  it("deshabilita solo el botón de la fila que se está reintentando", async () => {
    fetchFailedJobs.mockResolvedValue(pageOf([JOB_101, JOB_102], 2))
    let resolveRetry: (value: unknown) => void = () => {}
    retryJob.mockReturnValue(
      new Promise((resolve) => {
        resolveRetry = resolve
      }),
    )
    renderScreen()

    fireEvent.click(
      await screen.findByRole("button", { name: "Reintentar tarea 101" }),
    )

    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Reintentar tarea 101" }),
      ).toBeDisabled(),
    )
    expect(
      screen.getByRole("button", { name: "Reintentar tarea 102" }),
    ).toBeEnabled()

    resolveRetry({ jobId: "101", status: "Enqueued" })
    await screen.findByText("Tarea 101 en cola para reintento.")
  })

  it("informa el conflicto 409 y recarga la lista para sincronizar", async () => {
    fetchFailedJobs
      .mockResolvedValueOnce(pageOf([JOB_101], 1))
      .mockResolvedValueOnce(pageOf([], 0))
    retryJob.mockRejectedValue(apiError(409))
    renderScreen()

    fireEvent.click(
      await screen.findByRole("button", { name: "Reintentar tarea 101" }),
    )

    expect(
      await screen.findByText(
        "Esta tarea ya fue reintentada o ya no existe. La lista se actualizó.",
      ),
    ).toBeInTheDocument()
    expect(
      await screen.findByText("No hay tareas fallidas en segundo plano"),
    ).toBeInTheDocument()
    expect(fetchFailedJobs).toHaveBeenCalledTimes(2)
  })

  it("cambia a la pestaña de historial, muestra badges de estado, fallback de actor y paginación al pie", async () => {
    fetchFailedJobs.mockResolvedValue(pageOf([JOB_101], 1))
    fetchHistoryJobs.mockResolvedValue(
      historyPageOf(
        [HISTORY_SUCCEEDED, HISTORY_IN_PROGRESS, HISTORY_FAILED, HISTORY_UNKNOWN],
        4,
      ),
    )
    renderScreen()

    await screen.findByRole("table", { name: "Tareas fallidas en segundo plano" })

    const historyTab = screen.getByRole("tab", {
      name: "Historial de reintentos",
    })
    fireEvent.click(historyTab)

    const historyTable = await screen.findByRole("table", {
      name: "Historial de reintentos de tareas en segundo plano",
    })
    expect(fetchHistoryJobs).toHaveBeenCalledWith({ page: 1, pageSize: 20 })
    expect(historyTab).toHaveAttribute("aria-selected", "true")
    expect(screen.getByText("4 reintentos registrados")).toBeInTheDocument()

    expect(within(historyTable).getByText("Resuelto")).toBeInTheDocument()
    expect(within(historyTable).getByText("En proceso")).toBeInTheDocument()
    expect(within(historyTable).getByText("Falló de nuevo")).toBeInTheDocument()
    expect(
      within(historyTable).getByText("Sin estado en cola"),
    ).toBeInTheDocument()

    expect(
      within(historyTable).getByText("admin@applicantree.com"),
    ).toBeInTheDocument()
    expect(within(historyTable).getByText("admin-user-42")).toBeInTheDocument()
    expect(within(historyTable).getByText("Administrador")).toBeInTheDocument()

    expect(
      historyTable.querySelector('time[datetime="2026-12-09T13:25:02Z"]'),
    ).toBeInTheDocument()
    expect(
      within(historyTable).getByTitle(
        "Error simulado para probar la vista de Jobs en segundo plano.",
      ),
    ).toBeInTheDocument()

    const historyPagination = screen.getByRole("navigation", {
      name: "Paginación del historial de reintentos",
    })
    expectPaginationAfterTable(historyTable, historyPagination)
  })

  it("muestra el estado vacío del historial cuando no hay reintentos registrados", async () => {
    fetchFailedJobs.mockResolvedValue(pageOf([], 0))
    fetchHistoryJobs.mockResolvedValue(historyPageOf([], 0))
    renderScreen()

    await screen.findByText("No hay tareas fallidas en segundo plano")
    fireEvent.click(
      screen.getByRole("tab", { name: "Historial de reintentos" }),
    )

    expect(
      await screen.findByText("Aún no hay reintentos registrados"),
    ).toBeInTheDocument()
    expect(screen.queryByRole("table")).not.toBeInTheDocument()
  })

  it("recarga solo la pestaña activa con Actualizar y refresca historial tras reintentar si ya fue cargado", async () => {
    fetchFailedJobs
      .mockResolvedValueOnce(pageOf([JOB_101], 1))
      .mockResolvedValueOnce(pageOf([], 0))
    fetchHistoryJobs
      .mockResolvedValueOnce(historyPageOf([], 0))
      .mockResolvedValueOnce(historyPageOf([HISTORY_SUCCEEDED], 1))
      .mockResolvedValueOnce(historyPageOf([HISTORY_SUCCEEDED], 1))
    retryJob.mockResolvedValue({ jobId: "101", status: "Enqueued" })
    renderScreen()

    await screen.findByRole("table", { name: "Tareas fallidas en segundo plano" })

    // Abrir historial una vez para que quede cargado.
    fireEvent.click(
      screen.getByRole("tab", { name: "Historial de reintentos" }),
    )
    await screen.findByText("Aún no hay reintentos registrados")
    expect(fetchHistoryJobs).toHaveBeenCalledTimes(1)

    // Actualizar en Historial recarga solo historial.
    fireEvent.click(screen.getByRole("button", { name: "Actualizar" }))
    await screen.findByRole("table", {
      name: "Historial de reintentos de tareas en segundo plano",
    })
    expect(fetchHistoryJobs).toHaveBeenCalledTimes(2)
    expect(fetchFailedJobs).toHaveBeenCalledTimes(1)

    // Volver a Fallidas y reintentar: debe refrescar también el historial.
    fireEvent.click(screen.getByRole("tab", { name: "Fallidas" }))
    fireEvent.click(
      await screen.findByRole("button", { name: "Reintentar tarea 101" }),
    )

    await screen.findByText("Tarea 101 en cola para reintento.")
    await waitFor(() => expect(fetchHistoryJobs).toHaveBeenCalledTimes(3))
    expect(fetchFailedJobs).toHaveBeenCalledTimes(2)
  })
})

describe("AdminBackgroundJobs i18n", () => {
  const messagesByLocale: Record<Locale, Record<string, unknown>> = {
    es: esMessages,
    en: enMessages,
    de: deMessages,
    fr: frMessages,
    it: itMessages,
  }

  function flattenKeys(value: unknown, prefix = ""): string[] {
    if (value == null || typeof value !== "object") return [prefix]
    return Object.entries(value as Record<string, unknown>).flatMap(
      ([key, child]) =>
        flattenKeys(child, prefix ? `${prefix}.${key}` : key),
    )
  }

  it("mantiene las mismas claves de backgroundJobs en los 5 idiomas", () => {
    const expected = flattenKeys(
      (esMessages.AdminPortal as Record<string, unknown>).backgroundJobs,
    ).sort()

    for (const locale of locales) {
      const keys = flattenKeys(
        (messagesByLocale[locale].AdminPortal as Record<string, unknown>)
          .backgroundJobs,
      ).sort()
      expect(keys, `backgroundJobs en ${locale}.json`).toEqual(expected)
    }
  })
})
