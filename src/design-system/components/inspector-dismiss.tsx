import type { ButtonHTMLAttributes } from "react"

// Closing a form clears the selection. The dock's fold control keeps the form alive.
export function InspectorDismiss(
  props: ButtonHTMLAttributes<HTMLButtonElement>,
) {
  return (
    <button
      type="button"
      className="inspector-dismiss"
      aria-label="Sluiten"
      title="Sluiten"
      {...props}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        width="16"
        height="16"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      >
        <path d="m4 4 8 8m0-8-8 8" />
      </svg>
    </button>
  )
}
