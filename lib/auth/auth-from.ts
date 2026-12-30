import { normalizeInternalPath } from "@/lib/auth/internal-path"

/** Agrega `?from=` a una ruta de auth solo si el destino es interno y seguro. */
export function withAuthFrom(
  path: string,
  from: string | null | undefined
): string {
  const destination = normalizeInternalPath(from)
  if (!destination) return path
  return `${path}?from=${encodeURIComponent(destination)}`
}
