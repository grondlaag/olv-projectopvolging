import type { ReactNode } from "react"
import { useSearchParams } from "react-router-dom"
import { useAppStore } from "../../app/state/app-store"
import type { UUID } from "../../domain"
import { ActionPanel } from "../actions/action-panel"
import { ProjectInspector } from "../projects/project-inspector"

type InspectableRecordType = "project" | "action"

function parseRecord(value: string | null) {
  const [type, id] = value?.split(":", 2) ?? []
  if ((type !== "project" && type !== "action") || !id) return undefined
  return { type, id: id as UUID }
}

export function RecordInspectorTrigger({
  type,
  id,
  className,
  ariaLabel,
  children,
}: {
  type: InspectableRecordType
  id: UUID
  className?: string
  ariaLabel?: string
  children: ReactNode
}) {
  const [parameters, setParameters] = useSearchParams()
  return (
    <button
      type="button"
      className={`record-inspector-trigger ${className ?? ""}`.trim()}
      aria-label={ariaLabel}
      onClick={() => {
        const next = new URLSearchParams(parameters)
        next.set("record", `${type}:${id}`)
        setParameters(next)
      }}
    >
      {children}
    </button>
  )
}

export function RecordInspectorController() {
  const [parameters, setParameters] = useSearchParams()
  const session = useAppStore((state) => state.session)
  const selected = parseRecord(parameters.get("record"))

  function close() {
    const next = new URLSearchParams(parameters)
    next.delete("record")
    setParameters(next, { replace: true })
  }

  if (!session || !selected) return null
  if (
    selected.type === "project" &&
    session.state.indices.projectById.has(selected.id)
  )
    return (
      <ProjectInspector
        key={selected.id}
        projectId={selected.id}
        onClose={close}
      />
    )
  if (selected.type === "action") {
    const action = session.state.indices.actionById.get(selected.id)
    if (!action) return null
    return (
      <ActionPanel
        key={selected.id}
        actionId={selected.id}
        contextLabel={`${action.objectType} · eigenschappen`}
        onClose={close}
      />
    )
  }
  return null
}
