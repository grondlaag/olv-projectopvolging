import { createContext, useLayoutEffect, useState } from "react"
import type { Content } from "../domain/journal"

export type Note = {
  text: string
  kind: Content["kind"]
  topicId: string
  cursor?: number
  version?: number
}
type Notes = Record<string, Note>
export const NotesContext = createContext<{
  notes: Notes
  update: (key: string, n?: Note) => void
}>({ notes: {}, update: () => {} })

// Keep unfinished text in this tab, separate from committed journal revisions.
export function useTabData<T>(key: string, initial: T) {
  const [value, set] = useState<T>(() => {
    try {
      const raw = sessionStorage.getItem(key)
      return raw ? (JSON.parse(raw) as T) : initial
    } catch {
      return initial
    }
  })
  const [failed, fail] = useState(false)
  useLayoutEffect(() => {
    try {
      sessionStorage.setItem(key, JSON.stringify(value))
      if (failed) queueMicrotask(() => fail(false))
    } catch {
      if (!failed) queueMicrotask(() => fail(true))
    }
  }, [key, value, failed])
  return [value, set, failed] as const
}
export function useNotes(scope: string) {
  const [notes, set, failed] = useTabData<Notes>(scope + ":notes", {})
  function update(key: string, n?: Note) {
    set((old) => {
      const next = { ...old }
      if (n) next[key] = n
      else delete next[key]
      return next
    })
  }
  return { notes, update, failed }
}
