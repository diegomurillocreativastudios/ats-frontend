import { redirect } from "next/navigation"

export default async function PortalCandidatoEvaluacionRealizarPage({
  params,
}: {
  params: Promise<{ assignmentId: string }>
}) {
  const { assignmentId } = await params
  redirect(`/evaluacion/${assignmentId}`)
}
