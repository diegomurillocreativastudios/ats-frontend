import { apiClient } from "@/lib/api"

export interface PlatformLocaleResponse {
  locale: string
  enabledLocales: string[]
  isConfigured: boolean
}

export interface PlatformCatalogUntranslatedText {
  catalog: string
  key: string
  currentText: string
}

export interface UpdatePlatformLocaleRequest {
  locale: string
}

export interface UpdatePlatformLocaleResponse {
  locale: string
  enabledLocales: string[]
  untranslatedTexts: PlatformCatalogUntranslatedText[]
}

export async function getPlatformLocale(): Promise<PlatformLocaleResponse> {
  return apiClient.get("/api/platform/locale") as Promise<PlatformLocaleResponse>
}

export async function updatePlatformLocale(
  body: UpdatePlatformLocaleRequest,
): Promise<UpdatePlatformLocaleResponse> {
  return apiClient.put(
    "/api/admin/platform/locale",
    body,
  ) as Promise<UpdatePlatformLocaleResponse>
}
