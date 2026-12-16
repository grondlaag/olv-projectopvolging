import { lazy, Suspense, useState } from "react"
import { createPortal } from "react-dom"
import { Icon } from "../../design-system/components"
import type { Action } from "../../domain"
import "./schedule-action.css"

const Panel = lazy(() =>
  import("../meetings/agenda-schedule-panel").then((m) => ({
    default: m.AgendaSchedulePanel,
  })),
)

export function ScheduleAction({
  action,
  onSaved,
}: {
  action: Action
  onSaved: (message: string) => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        className="schedule-action"
        title="Op agenda plaatsen"
        aria-label={"Agenderen · " + action.code}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Icon name="meetings" />
      </button>
      {open &&
        createPortal(
          <Suspense fallback={<p role="status">Overleg laden…</p>}>
            <Panel
              objectType="Action"
              objectId={action.id}
              sourceLabel={action.code + " · " + action.title}
              onClose={() => setOpen(false)}
              onSaved={(message) => {
                setOpen(false)
                onSaved(message)
              }}
            />
          </Suspense>,
          document.querySelector(".app-shell") ?? document.body,
        )}
    </>
  )
}
