/**
 * Server-only feature gate for Portal Pruebas.
 * Import only from server modules (proxy, layouts, Server Components).
 * Client components must not read PORTAL_PRUEBAS (no NEXT_PUBLIC_ prefix).
 */
export function isPortalPruebasEnabled(): boolean {
  return process.env.PORTAL_PRUEBAS?.trim().toLowerCase() === "true"
}

/** Exact path match for /portal-pruebas (avoids prefix collisions with other routes). */
export function isPortalPruebasPath(pathname: string): boolean {
  return (
    pathname === "/portal-pruebas" || pathname.startsWith("/portal-pruebas/")
  )
}
