import type { JournalVariant, UUID } from "../../domain"
import { useAppStore } from "../../app/state/app-store"
import { journalKinds, defaultJournalLabels } from "../../domain"
import type { JournalEntryType } from "../../application/queries"
import "./journal-kind.css"

export function useJournalLabels() {
  return useAppStore(
    (s) =>
      s.session?.state.records.config[0]?.customization?.journalLabels ??
      defaultJournalLabels,
  )
}

const paths = {
  update: "M4 5h16M4 12h16M4 19h10",
  action: "M5 19 19 5 M6 5h13v13",
  open: "M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
  decision_request:
    "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M9 9a3 3 0 1 1 5 2l-2 2v1M12 17h.1",
  decision: "M12 2 22 12 12 22 2 12Z M8 12l3 3 5-6",
  document: "M5 2h9l5 5v15H5Z M14 2v6h5 M9 12h6M9 16h6",
  calendar: "M3 5h18v16H3ZM7 3v4M17 3v4M3 10h18M12 13v5M9.5 15.5h5",
}
export function KindIcon({ kind }: { kind: keyof typeof paths }) {
  return (
    <svg
      className={"journal-symbol symbol-" + kind}
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[kind]} />
    </svg>
  )
}

const emptyVariants: JournalVariant[] = []
export function useJournalVariants() {
  return useAppStore(
    (s) =>
      s.session?.state.records.config[0]?.customization?.journalVariants ??
      emptyVariants,
  )
}
export function JournalKinds({
  type,
  entry,
  variantId,
  onChange,
}: {
  type: JournalEntryType | "document"
  entry?: string
  variantId?: UUID | undefined
  onChange: (kind: JournalEntryType, id?: UUID) => void
}) {
  const labels = useJournalLabels()
  const variants = useJournalVariants()
  const selected = variants.find((v) => v.id === variantId)
  const label =
    selected?.label ?? (type === "document" ? "Document" : labels[type])
  return (
    <div
      className="journal-kinds"
      role="group"
      aria-label={
        entry === undefined
          ? "Soort bijdrage"
          : "Type van " + entry + " wijzigen"
      }
    >
      {journalKinds.map((k) => (
        <button
          type="button"
          key={k}
          data-kind={k}
          title={labels[k]}
          aria-label={labels[k]}
          aria-pressed={type === k && !variantId}
          data-base={(type === k && !!variantId) || undefined}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => {
            if (entry === undefined || k !== type || variantId) onChange(k)
          }}
        >
          <KindIcon kind={k} />
        </button>
      ))}
      <span
        className={"kind-label journal-entry__label--" + type}
        title={label}
      >
        {label}
      </span>
      {(selected || variants.some((v) => !v.archived)) && (
        <select
          className="kind-custom"
          title="Eigen soort kiezen"
          aria-label="Eigen soort"
          value={variantId ?? ""}
          onChange={(e) => {
            const v = variants.find((item) => item.id === e.target.value)
            if (v) onChange(v.base, v.id)
          }}
        >
          <option disabled value="">
            Eigen soort
          </option>
          {variants
            .filter((v) => !v.archived || v === selected)
            .map((v) => (
              <option key={v.id} disabled={v.archived} value={v.id}>
                {v.label} · {labels[v.base]}
              </option>
            ))}
        </select>
      )}
    </div>
  )
}
