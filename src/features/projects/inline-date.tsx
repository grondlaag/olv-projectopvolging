import "./inline-date.css"
import type { LocalDate } from "../../domain"

// Keep the browser date picker, with a consistent Belgian display outside editing.
export function InlineDate({
  value,
  label,
  commit,
}: {
  value: string
  label: string
  commit: (date: LocalDate | "") => void
}) {
  return (
    <span className="daily-date" data-empty={!value}>
      <span aria-hidden="true">
        {value ? value.split("-").reverse().join("/") : "Geen datum"}
      </span>
      <input
        key={value}
        type="date"
        aria-label={label}
        defaultValue={value}
        onBlur={(e) => {
          const field = e.currentTarget
          if (field.validity.valid && field.value !== value)
            commit(field.value as LocalDate | "")
          field.value = value
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") e.currentTarget.value = value
          if (["Enter", "Escape"].includes(e.key)) e.currentTarget.blur()
        }}
      />
    </span>
  )
}
