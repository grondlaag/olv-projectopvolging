import { useAppStore } from "../../app/state/app-store"

export function useLocalStatus() {
  const state = useAppStore((s) => s.localState)
  const time = useAppStore((s) => s.lastSavedAt)
  const count = useAppStore((s) => Object.keys(s.drafts).length)
  return {
    state,
    label: {
      idle: "Nog niet lokaal bewaard",
      pending: "Lokaal bewaren…",
      saved: "Lokaal bewaard",
      failed: "Niet lokaal bewaard",
    }[state],
    download: time
      ? "Laatste JSON-download · " + new Date(time).toLocaleString("nl-BE")
      : "Nog geen JSON-download",
    drafts:
      count === 0
        ? ""
        : count === 1
          ? "1 kladversie · buiten de JSON"
          : count + " kladversies · buiten de JSON",
  }
}
