import { parseSafeRrhhReturnTo } from "@/lib/pruebas/reports"

/** Query param that carries the screen the user came from. */
export const RETURN_TO_PARAM = "returnTo"

/** Current URL relative to the origin (`/path?query`), used as the place to come back to. */
export function currentRelativeUrl(
  pathname: string,
  searchParams: URLSearchParams | { toString(): string } | null | undefined,
): string {
  const query = searchParams?.toString() ?? ""
  return query ? `${pathname}?${query}` : pathname
}

/** Adds (or replaces) `returnTo` on an internal href. Keeps its query and hash. */
export function withReturnTo(href: string, returnTo: string | null | undefined): string {
  if (!returnTo) return href
  const hashIndex = href.indexOf("#")
  const hash = hashIndex >= 0 ? href.slice(hashIndex) : ""
  const base = hashIndex >= 0 ? href.slice(0, hashIndex) : href
  const queryIndex = base.indexOf("?")
  const path = queryIndex >= 0 ? base.slice(0, queryIndex) : base
  const params = new URLSearchParams(queryIndex >= 0 ? base.slice(queryIndex + 1) : "")
  params.set(RETURN_TO_PARAM, returnTo)
  return `${path}?${params.toString()}${hash}`
}

/** The safe origin from `returnTo`, or the fallback when it is missing or not an RRHH path. */
export function resolveBackHref(rawReturnTo: string | null | undefined, fallback: string): string {
  return parseSafeRrhhReturnTo(rawReturnTo ?? null) ?? fallback
}
