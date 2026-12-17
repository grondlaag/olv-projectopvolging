import { revealInspector } from "../../design-system/components/reveal-inspector"
import type { ReactNode } from "react"
import { useSearchParams, useLocation } from "react-router-dom"
import { useAppStore } from "../../app/state/app-store"
import type { UUID } from "../../domain"
import { ActionPanel } from "../actions/action-panel"
import { ProjectInspector } from "../projects/project-inspector"
import { ActorInspector } from "./actor-inspector"
import { EvidenceInspector } from "./evidence-inspector"

type InspectableRecordType =
  "project" | "action" | "actor" | "evidence" | "file"

function parseRecord(value: string | null) {
  const [type, id] = value?.split(":", 2) ?? []
  if (
    (type !== "project" &&
      type !== "action" &&
      type !== "actor" &&
      type !== "file" &&
      type !== "evidence") ||
    !id
  )
    return undefined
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
  const location = useLocation()
  const [parameters, setParameters] = useSearchParams()
  return (
    <button
      type="button"
      className={`record-inspector-trigger ${className ?? ""}`.trim()}
      aria-label={ariaLabel}
      aria-pressed={parameters.get("record") === `${type}:${id}`}
      onClick={() => {
        if (parameters.get("record") === `${type}:${id}`) {
          revealInspector(
            document.querySelector(".app-shell > .record-inspector"),
          )
          return
        }
        const next = new URLSearchParams(parameters)
        next.set("record", `${type}:${id}`)
        setParameters(next, { state: location.state })
      }}
    >
      {children}
    </button>
  )
}

export function RecordInspectorController() {
  const location = useLocation()
  const [parameters, setParameters] = useSearchParams()
  const session = useAppStore((state) => state.session)
  const selected = parseRecord(parameters.get("record"))

  function close() {
    const next = new URLSearchParams(parameters)
    next.delete("record")
    setParameters(next, { replace: true, state: location.state })
  }

  if (!session || !selected) return null
  if (
    selected.type === "file" &&
    session.state.indices.projectById.has(selected.id)
  )
    return (
      <EvidenceInspector
        key={`file:${selected.id}`}
        projectId={selected.id}
        onClose={close}
      />
    )
  if (selected.type === "evidence")
    return (
      <EvidenceInspector
        key={selected.id}
        evidenceId={selected.id}
        onClose={close}
      />
    )
  if (selected.type === "actor")
    return (
      <ActorInspector key={selected.id} actorId={selected.id} onClose={close} />
    )
  if (
    selected.type === "project" &&
    session.state.indices.projectById.has(selected.id)
  )
    return (
      <ProjectInspector
        followCell={
          location.pathname === "/portfolio" &&
          location.state?.followCell === true
        }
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
