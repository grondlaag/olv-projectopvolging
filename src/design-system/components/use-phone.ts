import { useSyncExternalStore } from "react"

function subscribe(change: () => void) {
  const media = window.matchMedia?.("(max-width: 600px)")
  media?.addEventListener?.("change", change)
  return () => media?.removeEventListener?.("change", change)
}
export function usePhone() {
  return useSyncExternalStore(
    subscribe,
    () => window.innerWidth <= 600,
    () => false,
  )
}
