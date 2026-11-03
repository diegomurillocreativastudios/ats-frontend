import { redirect } from "next/navigation"

import { PRUEBAS_HOME_HREF } from "@/lib/pruebas/portal-nav"

export default function PortalPruebasEvaluationNewPage() {
  redirect(`${PRUEBAS_HOME_HREF}/evaluaciones?crear=1`)
}
