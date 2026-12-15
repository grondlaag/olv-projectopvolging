import { useEffect, type ReactNode, useRef } from "react"

export function SelectionPanel({
  label,
  count,
  clear,
  children,
}: {
  label: string
  count: number
  clear: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    function escape(e: KeyboardEvent) {
      if (
        e.key !== "Escape" ||
        e.defaultPrevented ||
        ref.current?.inert ||
        document.querySelector('[aria-modal="true"]')
      )
        return
      if (
        e.target instanceof HTMLElement &&
        e.target.matches("input:not([type=checkbox]),textarea,select")
      )
        return
      e.preventDefault()
      clear()
    }
    document.addEventListener("keydown", escape)
    return () => document.removeEventListener("keydown", escape)
  }, [clear])
  return (
    <section
      ref={ref}
      className="record-inspector selection-panel"
      aria-label={label}
    >
      <strong>{count} geselecteerd</strong>
      {children}
    </section>
  )
}
export function sharedValue(values: string[]) {
  return new Set(values).size > 1 ? "Meerdere waarden" : values[0] || "Leeg"
}
