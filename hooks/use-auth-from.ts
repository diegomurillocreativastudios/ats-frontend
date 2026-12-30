"use client"

import { useSyncExternalStore } from "react"

const subscribe = () => () => {}
const getFrom = () => new URLSearchParams(window.location.search).get("from")
const getServerFrom = () => null

/** Destino `from` de la URL actual; `null` en el servidor y durante la hidratación. */
export function useAuthFrom(): string | null {
  return useSyncExternalStore(subscribe, getFrom, getServerFrom)
}
