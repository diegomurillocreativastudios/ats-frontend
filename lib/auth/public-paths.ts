export const authPublicPaths = [
  "/auth/iniciar-sesion",
  "/auth/iniciar-sesion-neo",
  "/auth/sso/success",
  "/auth/registrarse",
  "/auth/olvidaste-tu-contrasena",
  "/auth/forgot-password",
  "/auth/restablecer-contrasena",
  "/recuperar-contrasena",
  "/portal-oportunidades",
  /** Enlace anónimo por token del correo de la prueba (T2785). */
  "/assessments/take",
  "/privacy-policy",
  "/terms-of-service",
  "/mantenimiento",
] as const

export function isPublicPath(pathname: string): boolean {
  if (pathname.startsWith("/api/")) return true
  if (pathname.startsWith("/_next") || pathname.startsWith("/favicon")) return true
  if (
    pathname === "/robots.txt" ||
    pathname === "/sitemap.xml" ||
    pathname === "/manifest.webmanifest"
  ) {
    return true
  }
  if (
    pathname === "/icon.svg" ||
    pathname === "/apple-icon" ||
    pathname === "/apple-icon.png" ||
    pathname === "/apple-touch-icon.png"
  ) {
    return true
  }
  if (
    pathname === "/location-catalog" ||
    pathname.startsWith("/location-catalog/")
  ) {
    return true
  }
  return authPublicPaths.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}
