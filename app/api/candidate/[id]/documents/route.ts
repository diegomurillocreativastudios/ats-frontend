import { cookies } from "next/headers"
import { AUTH_COOKIES } from "@/lib/auth"
import { bffRouteMessage, resolveBffLocale } from "@/lib/bff-route-messages"
import {
  normalizeCandidateDocuments,
  toPublicCandidateDocument,
  type CandidateDocument,
} from "@/lib/candidate-documents"
import {
  jsonWithPrivateNoStore,
} from "@/lib/security/cache-headers"
import { publicApiErrorBody } from "@/lib/security/public-api-error"
import { logServerError } from "@/lib/security/safe-server-log"
import { getServerBackendBaseUrl } from "@/lib/server-backend-url"
import {
  getUploadMaxBytesForBackendPath,
  isBoundedBodyTooLarge,
  readRequestBodyWithinLimit,
} from "@/lib/upload-body-limit"

const sortByCreatedAtDesc = (items: CandidateDocument[]) =>
  [...items].sort((a, b) => {
    const aTime = a.createdAt ? Date.parse(a.createdAt) : Number.NEGATIVE_INFINITY
    const bTime = b.createdAt ? Date.parse(b.createdAt) : Number.NEGATIVE_INFINITY
    return bTime - aTime
  })

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const locale = await resolveBffLocale()
  try {
    const { id } = await context.params
    const candidateId = String(id ?? "").trim()
    if (!candidateId) {
      return jsonWithPrivateNoStore(
        { message: bffRouteMessage("invalidCandidateId", locale) },
        { status: 400 }
      )
    }

    const cookieStore = await cookies()
    const accessToken = cookieStore.get(AUTH_COOKIES.access)?.value
    if (!accessToken) {
      return jsonWithPrivateNoStore(
        { message: bffRouteMessage("unauthorized", locale) },
        { status: 401 }
      )
    }

    const baseUrl = getServerBackendBaseUrl()
    if (!baseUrl) {
      return jsonWithPrivateNoStore(
        { message: bffRouteMessage("serviceNotConfigured", locale) },
        { status: 500 }
      )
    }

    const backendResponse = await fetch(
      `${baseUrl}/api/candidate/${encodeURIComponent(candidateId)}/documents`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        cache: "no-store",
      }
    )

    const payload = await backendResponse.json().catch(() => null)

    if (!backendResponse.ok) {
      return jsonWithPrivateNoStore(
        publicApiErrorBody(
          backendResponse.status,
          payload,
          bffRouteMessage("documentsGetFailed", locale)
        ),
        { status: backendResponse.status }
      )
    }

    const documents = sortByCreatedAtDesc(normalizeCandidateDocuments(payload))
    return jsonWithPrivateNoStore(documents)
  } catch (err: unknown) {
    logServerError("candidate-documents-get", err)
    return jsonWithPrivateNoStore(
      { message: bffRouteMessage("documentsGetFailed", locale) },
      { status: 500 }
    )
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const locale = await resolveBffLocale()
  try {
    const { id } = await context.params
    const candidateId = String(id ?? "").trim()
    if (!candidateId) {
      return jsonWithPrivateNoStore(
        { message: bffRouteMessage("invalidCandidateId", locale) },
        { status: 400 }
      )
    }

    const cookieStore = await cookies()
    const accessToken = cookieStore.get(AUTH_COOKIES.access)?.value
    if (!accessToken) {
      return jsonWithPrivateNoStore(
        { message: bffRouteMessage("unauthorized", locale) },
        { status: 401 }
      )
    }

    const baseUrl = getServerBackendBaseUrl()
    if (!baseUrl) {
      return jsonWithPrivateNoStore(
        { message: bffRouteMessage("serviceNotConfigured", locale) },
        { status: 500 }
      )
    }

    const backendPath = `/api/candidate/${encodeURIComponent(candidateId)}/documents`
    const maxBytes = getUploadMaxBytesForBackendPath(backendPath)
    const bounded = await readRequestBodyWithinLimit(request, maxBytes, locale)
    if (isBoundedBodyTooLarge(bounded)) {
      return jsonWithPrivateNoStore(
        { message: bounded.message },
        { status: bounded.status }
      )
    }
    if (bounded.body.byteLength === 0) {
      return jsonWithPrivateNoStore(
        { message: bffRouteMessage("noFileUploaded", locale) },
        { status: 400 }
      )
    }

    const forwardHeaders = new Headers()
    forwardHeaders.set("Authorization", `Bearer ${accessToken}`)
    const contentType = request.headers.get("content-type")
    if (contentType) {
      forwardHeaders.set("Content-Type", contentType)
    }

    const backendResponse = await fetch(`${baseUrl}${backendPath}`, {
      method: "POST",
      headers: forwardHeaders,
      body: bounded.body,
      cache: "no-store",
    })

    const payload = await backendResponse.json().catch(() => null)
    if (!backendResponse.ok) {
      return jsonWithPrivateNoStore(
        publicApiErrorBody(
          backendResponse.status,
          payload,
          bffRouteMessage("documentsPostFailed", locale)
        ),
        { status: backendResponse.status }
      )
    }

    const document = toPublicCandidateDocument(payload)
    if (!document) {
      return jsonWithPrivateNoStore(
        { message: bffRouteMessage("documentsUploadInvalidResponse", locale) },
        { status: 502 }
      )
    }

    return jsonWithPrivateNoStore(document)
  } catch (err: unknown) {
    logServerError("candidate-documents-post", err)
    return jsonWithPrivateNoStore(
      { message: bffRouteMessage("documentsPostFailed", locale) },
      { status: 500 }
    )
  }
}
