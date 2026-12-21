import { useSyncExternalStore } from "react"
import { useAppStore } from "../../app/state/app-store"
import { views, type ViewMode } from "./action-groups"

const memory = new Map<string, ViewMode>()
const listeners = new Set<() => void>()
function subscribe(callback: () => void) {
  listeners.add(callback)
  return () => {
    listeners.delete(callback)
  }
}

// Personal display preferences never change a shared dataset or the desktop default.
export function useActionGrouping(page: "work" | "register") {
  const config = useAppStore((s) => s.session?.state.records.config[0])
  const key = [
    "olv.mobile",
    page,
    config?.dataSetId,
    config?.currentActorId,
  ].join(":")
  function read(): ViewMode {
    const cached = memory.get(key)
    if (cached) return cached
    try {
      const mode = localStorage.getItem(key)
      if (
        mode === "project" ||
        mode === "deadline" ||
        mode === "priority" ||
        (page === "register" && mode && Object.hasOwn(views, mode))
      )
        return mode as ViewMode
    } catch {
      /* Local preferences are optional. */
    }
    return "project"
  }
  const value = useSyncExternalStore(subscribe, read, read)
  function remember(mode: ViewMode) {
    memory.set(key, mode)
    try {
      localStorage.setItem(key, mode)
    } catch {
      /* This tab only. */
    }
    listeners.forEach((fn) => fn())
  }
  return [value, remember] as const
}
