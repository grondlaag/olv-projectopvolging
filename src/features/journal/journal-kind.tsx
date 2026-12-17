import { useLayoutEffect, useRef, useState } from "react"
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
export function JournalKindMenu({
  type,
  entry,
  extended,
  variantId,
  onChange,
}: {
  type: JournalEntryType | "document"
  entry?: string
  extended?: boolean
  variantId?: UUID | undefined
  onChange: (kind: JournalEntryType, doc?: boolean, id?: UUID) => void
}) {
  const labels = useJournalLabels()
  const variants = useJournalVariants()
  const selected = variants.find((v) => v.id === variantId)
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const label = (kind: typeof type) =>
    kind === "document" ? "Document" : labels[kind]
  const name = selected?.label ?? label(type)
  useLayoutEffect(() => {
    if (!open) return
    const picker = menu.current!,
      anchor = trigger.current!
    const position = () => {
      const r = anchor.getBoundingClientRect()
      const h = picker.offsetHeight
      picker.style.left =
        Math.max(
          6,
          Math.min(r.left, window.innerWidth - picker.offsetWidth - 6),
        ) + "px"
      picker.style.top =
        Math.max(
          6,
          r.bottom + h + 10 > window.innerHeight ? r.top - h - 4 : r.bottom + 4,
        ) + "px"
    }
    const outside = (e: PointerEvent) => {
      if (
        e.target instanceof Node &&
        !picker.contains(e.target) &&
        !anchor.contains(e.target)
      )
        setOpen(false)
    }
    if (typeof picker.showPopover === "function") picker.showPopover()
    else {
      picker.removeAttribute("popover")
      document.addEventListener("pointerdown", outside, true)
    }
    position()
    picker
      .querySelector<HTMLButtonElement>("[aria-current=true]")
      ?.focus({ preventScroll: true })
    window.addEventListener("resize", position)
    window.addEventListener("scroll", position, true)
    return () => {
      document.removeEventListener("pointerdown", outside, true)
      window.removeEventListener("resize", position)
      window.removeEventListener("scroll", position, true)
    }
  }, [open])
  const kinds: (typeof type)[] = [...journalKinds]
  if (extended) kinds.push("document")
  return (
    <div
      className={
        "journal-type-menu" +
        (entry === undefined ? " journal-type-menu--composer" : "")
      }
    >
      <button
        ref={trigger}
        type="button"
        aria-label={
          entry === undefined
            ? "Soort bijdrage"
            : "Type van " + entry + " wijzigen"
        }
        aria-haspopup="menu"
        aria-expanded={open}
        title={name + " · Soort wijzigen"}
        // Keep the collapsed composer stable until the click opens the menu.
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => setOpen(!open)}
      >
        <KindIcon kind={type} />
        {entry === undefined && <span>{name} ⌄</span>}
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Kies soort"
          ref={menu}
          className="kind-picker"
          popover="auto"
          onToggle={(e) => {
            if (e.newState === "closed") setOpen(false)
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault()
              e.stopPropagation()
              setOpen(false)
              trigger.current?.focus()
              return
            }
            if (e.key === "Tab") {
              setOpen(false)
              trigger.current?.focus()
              return
            }
            const items = Array.from(e.currentTarget.querySelectorAll("button"))
            const i = items.indexOf(e.target as HTMLButtonElement)
            const next = (
              {
                ArrowDown: (i + 1) % items.length,
                ArrowUp: (i + items.length - 1) % items.length,
                Home: 0,
                End: items.length - 1,
              } as Record<string, number>
            )[e.key]
            if (next !== undefined) {
              e.preventDefault()
              e.stopPropagation()
              items[next]?.focus()
            }
          }}
        >
          {kinds.map((k) => (
            <button
              type="button"
              role="menuitem"
              data-kind={k}
              key={k}
              aria-current={k === type && !variantId}
              onClick={() => {
                setOpen(false)
                trigger.current?.focus({ preventScroll: true })
                if (k === "document") onChange("update", true)
                else onChange(k)
              }}
            >
              <KindIcon kind={k} />
              {label(k)}
              {k === type && !variantId && <span aria-hidden="true">✓</span>}
            </button>
          ))}
          {variants
            .filter((v) => !v.archived)
            .map((v) => (
              <button
                type="button"
                role="menuitem"
                data-kind={v.base}
                key={v.id}
                aria-current={v.id === variantId}
                onClick={() => {
                  setOpen(false)
                  trigger.current?.focus({ preventScroll: true })
                  onChange(v.base, false, v.id)
                }}
              >
                <KindIcon kind={v.base} />
                {v.label}
                {v.id === variantId && <span aria-hidden="true">✓</span>}
              </button>
            ))}
        </div>
      )}
    </div>
  )
}
