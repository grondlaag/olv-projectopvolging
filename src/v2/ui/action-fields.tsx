import { useId, useEffect, useRef, useState, type ReactNode } from "react"
import {
  priorities,
  statuses,
  changeStatus,
  type Action,
} from "../application/topics"
import type { Workspace } from "../domain/journal"

export function Picker({
  name,
  face,
  children,
  styleName = "",
}: {
  name: string
  face: ReactNode
  children: (close: () => void) => ReactNode
  styleName?: string
}) {
  const triggerId = useId()
  const ref = useRef<HTMLSpanElement>(null)
  const [open, set] = useState(false)
  function close() {
    set(false)
    document.getElementById(triggerId)?.focus()
  }
  useEffect(() => {
    if (!open) return
    ref.current
      ?.querySelector(".pick-list")
      ?.scrollIntoView({ block: "nearest" })
    function outside(e: Event) {
      if (!ref.current?.contains(e.target as Node)) set(false)
    }
    document.addEventListener("pointerdown", outside)
    document.addEventListener("focusin", outside)
    return () => {
      document.removeEventListener("pointerdown", outside)
      document.removeEventListener("focusin", outside)
    }
  }, [open])
  return (
    <span
      className={"picker " + styleName}
      ref={ref}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation()
          close()
        }
      }}
    >
      <button
        type="button"
        className="trigger"
        id={triggerId}
        title={name}
        aria-label={name}
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        {face}
      </button>
      {open && (
        <span className="pick-list" role="group" aria-label={name}>
          {children(close)}
        </span>
      )}
    </span>
  )
}
function Choice<K extends string>({
  name,
  items,
  value,
  choose,
}: {
  name: string
  items: Record<K, string[]>
  value: K
  choose: (key: K) => void
}) {
  const [icon, label] = items[value]
  return (
    <Picker
      name={name + " · " + label}
      styleName={"symbol " + value}
      face={
        <>
          {icon}
          <span className="key-label">{label}</span>
        </>
      }
    >
      {(close) =>
        (Object.keys(items) as K[]).map((k) => (
          <button
            type="button"
            key={k}
            aria-pressed={k === value}
            onClick={() => {
              close()
              if (k !== value) choose(k)
            }}
          >
            {items[k][0]} {items[k][1]}
          </button>
        ))
      }
    </Picker>
  )
}

function OwnerList({
  w,
  id,
  onPick,
  onNew,
}: {
  w: Workspace
  id: string
  onPick: (id: string) => void
  onNew: (name: string) => void
}) {
  const [filter, set] = useState("")
  const query = filter.trim().toLocaleLowerCase("nl")
  const list = Array.from(w.people.values())
    .filter((p) => p.active && p.name.toLocaleLowerCase("nl").includes(query))
    .sort((a, b) => a.name.localeCompare(b.name, "nl"))
  const canAdd =
    query && !list.some((p) => p.name.toLocaleLowerCase("nl") === query)
  return (
    <>
      <input
        type="search"
        autoFocus
        aria-label="Zoek eigenaar"
        placeholder="Zoek of voeg toe…"
        value={filter}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault()
            if (list[0]) onPick(list[0].id)
            else if (canAdd) onNew(filter.trim())
          }
          if (e.key === "ArrowDown") {
            e.preventDefault()
            e.currentTarget.parentElement?.querySelector("button")?.focus()
          }
        }}
      />
      <span
        className="people"
        onKeyDown={(e) => {
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return
          e.preventDefault()
          const node = e.target as HTMLElement
          const next =
            e.key === "ArrowDown"
              ? node.nextElementSibling
              : (node.previousElementSibling ??
                node.parentElement?.previousElementSibling)
          ;(next as HTMLElement | null)?.focus()
        }}
      >
        {list.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={id === p.id}
            onClick={() => onPick(p.id)}
          >
            {p.name}
          </button>
        ))}
        {canAdd && (
          <button type="button" onClick={() => onNew(filter.trim())}>
            ＋ {filter.trim()} toevoegen
          </button>
        )}
      </span>
    </>
  )
}

export function ActionFields({
  w,
  action,
  change,
  create,
}: {
  w: Workspace
  action: Action
  change: (a: Action) => void
  create: (name: string) => void
}) {
  const owner = w.people.get(action.ownerId)?.name ?? "Eigenaar"
  return (
    <div className="action-fields">
      <Picker
        name={"Eigenaar · " + owner}
        styleName="owner"
        face={<>{owner} ⌄</>}
      >
        {(close) => (
          <OwnerList
            w={w}
            id={action.ownerId}
            onPick={(ownerId) => {
              close()
              if (ownerId !== action.ownerId) change({ ...action, ownerId })
            }}
            onNew={(name) => {
              close()
              create(name)
            }}
          />
        )}
      </Picker>
      <Choice
        name="Status"
        items={statuses}
        value={action.completedAt ? "done" : (action.status ?? "open")}
        choose={(key) =>
          change(changeStatus(action, key, new Date().toISOString()))
        }
      />
      <Choice
        name="Prioriteit"
        items={priorities}
        value={action.priority ?? "normal"}
        choose={(priority) => change({ ...action, priority })}
      />
      <Picker
        name={"Deadline" + (action.deadline ? " · " + action.deadline : "")}
        styleName="due"
        face={
          action.deadline
            ? action.deadline.split("-").reverse().join("/")
            : "+ Datum"
        }
      >
        {(close) => (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const deadline = String(new FormData(e.currentTarget).get("date"))
              const next = { ...action }
              if (deadline) next.deadline = deadline
              else delete next.deadline
              close()
              change(next)
            }}
          >
            <input
              name="date"
              type="date"
              aria-label="Deadline kiezen"
              defaultValue={action.deadline}
            />
            <button>Toepassen</button>
          </form>
        )}
      </Picker>
    </div>
  )
}
