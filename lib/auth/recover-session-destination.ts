import {
  DEFAULT_AUTH_REDIRECT,
  normalizeInternalPath,
} from "@/lib/auth/internal-path"

/**
 * Safe post-recover destination. Rejects /api and /auth paths to avoid loops.
 */
export function resolveRecoverSessionNext(
  value: string | null | undefined
): string {
  const normalized = normalizeInternalPath(value)
  if (!normalized) return DEFAULT_AUTH_REDIRECT

  const pathname = normalized.split("?")[0] ?? normalized
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return DEFAULT_AUTH_REDIRECT
  }
  if (pathname === "/auth" || pathname.startsWith("/auth/")) {
    return DEFAULT_AUTH_REDIRECT
  }

  return normalized
}
