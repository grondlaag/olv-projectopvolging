import { useLayoutEffect, useRef, type ReactNode } from "react"
import "./field-group.css"

// Keep the inputs mounted, including unsaved edits and form registrations.
export function FieldGroup({
  scope,
  headingId,
  title,
  count,
  children,
  initial = true,
  invalid = false,
}: {
  scope: string
  headingId?: string
  title: string
  count?: number
  children: ReactNode
  initial?: boolean
  invalid?: boolean
}) {
  const ref = useRef<HTMLDetailsElement>(null)
  const key = "olv.field-group." + scope + "." + title
  useLayoutEffect(() => {
    let open = initial
    try {
      const saved = sessionStorage.getItem(key)
      if (saved !== null) open = saved === "open"
    } catch {
      /* Browser storage is optional. */
    }
    ref.current!.open = open
  }, [key, initial])
  useLayoutEffect(() => {
    const el = ref.current!
    if (invalid || el.querySelector('[aria-invalid="true"],[role="alert"]'))
      el.open = true
  })
  return (
    <details
      ref={ref}
      aria-labelledby={headingId}
      className="field-group"
      onToggle={(e) => {
        if (e.target !== e.currentTarget) return
        try {
          sessionStorage.setItem(key, e.currentTarget.open ? "open" : "closed")
        } catch {
          /* Tab only. */
        }
      }}
    >
      <summary id={headingId}>
        {title}
        {count !== undefined && <span aria-hidden="true">{count}</span>}
      </summary>
      <div className="field-group-body">{children}</div>
    </details>
  )
}
