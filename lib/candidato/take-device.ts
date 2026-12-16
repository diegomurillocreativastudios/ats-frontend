/** T2799: id de dispositivo de la toma, estable entre pestañas y visitas. */
export const TAKE_DEVICE_STORAGE_KEY = "take-device-id"
export const TAKE_DEVICE_HEADER = "X-Take-Device"

/**
 * Lee (o crea) el id de dispositivo. Devuelve `null` si el navegador no deja usar
 * el almacenamiento: en ese caso no se envía el header y el back compara por User-Agent.
 */
export function getTakeDeviceId(): string | null {
  if (typeof window === "undefined") return null
  try {
    const existing = window.localStorage.getItem(TAKE_DEVICE_STORAGE_KEY)
    if (existing) return existing
    const id = window.crypto.randomUUID()
    window.localStorage.setItem(TAKE_DEVICE_STORAGE_KEY, id)
    return id
  } catch {
    return null
  }
}

/** Headers de dispositivo para start y señales (vacío si no hay id). */
export function takeDeviceHeaders(): Record<string, string> {
  const id = getTakeDeviceId()
  return id ? { [TAKE_DEVICE_HEADER]: id } : {}
}
