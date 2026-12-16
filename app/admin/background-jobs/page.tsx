import { redirect } from "next/navigation"

/** Enlace corto de compatibilidad: la vista real vive en el portal de Administración. */
export default function AdminBackgroundJobsRedirectPage() {
  redirect("/portal-admin/administracion/jobs-segundo-plano")
}
