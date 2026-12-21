import { useState, useRef, useEffect } from "react"
import type { MeetingDetailModel } from "../../application/queries"
import { useAppStore } from "../../app/state/app-store"
import { PhoneSheet } from "../../design-system/components/phone-sheet"
import { setPoint } from "../../application/services/meeting-points"
import type { AgendaItem, UUID } from "../../domain"
import { PointControl, RemovePoint, ConnectPoint } from "./point-controls"

export function PhoneAgenda({
  model,
  frozen,
  move,
  edit,
  reorder,
  sort,
}: {
  model: MeetingDetailModel
  frozen: boolean
  move: (item: AgendaItem, direction: "up" | "down") => void
  edit: (item: AgendaItem) => void
  reorder: (from: UUID, to: UUID) => void
  sort: React.ReactNode
}) {
  const [ordering, order] = useState(false)
  const [selected, select] = useState<UUID>()
  const [error, warn] = useState("")
  const [target, mark] = useState<string>()
  const state = useAppStore((s) => s.session!.state)
  const rows = model.agendaGroups.flatMap((g) => g.items)
  const chosen = rows.find((i) => i.id === selected)
  const index = new Map(rows.map((item, i) => [item.id, i]))
  const start = useRef<{ x: number; y: number; timer: number } | undefined>(
    undefined,
  )
  const ignoreClick = useRef(false)
  function cancel() {
    clearTimeout(start.current?.timer)
    start.current = undefined
  }
  useEffect(() => cancel, [])
  function close() {
    select(undefined)
    warn("")
  }
  return (
    <section className="meeting-agenda mc-agenda" aria-label="Agenda">
      {!frozen && rows.length > 1 && (
        <div className="mc-order">
          {ordering && sort}
          <button aria-pressed={ordering} onClick={() => order(!ordering)}>
            {ordering ? "Klaar" : "⇅ Ordenen"}
          </button>
        </div>
      )}
      {!rows.length && <p>Nog geen agendapunten.</p>}
      <div className="meeting-agenda-groups">
        {model.agendaGroups.map((g) => (
          <details open key={g.id}>
            <summary>
              {g.project?.code && !g.label.includes(g.project.code)
                ? g.project.code + " · "
                : ""}
              {g.label}
              <b>{g.items.length}</b>
            </summary>
            <ol>
              {g.items.map((item) => {
                const code =
                  item.objectType === "Topic" && item.objectId
                    ? state.indices.topicById.get(item.objectId)?.code
                    : ""
                const movable = !frozen && ordering && rows.length > 1
                return (
                  <li
                    key={item.id}
                    data-agenda-id={item.id}
                    data-target={target === item.id}
                  >
                    <span>{item.order}</span>
                    <button
                      className="mc-point"
                      disabled={frozen}
                      aria-label={"Bewerk " + item.title}
                      onPointerDown={(e) => {
                        if (!e.isPrimary || e.button !== 0) return
                        cancel()
                        ignoreClick.current = false
                        e.currentTarget.setPointerCapture(e.pointerId)
                        start.current = {
                          x: e.clientX,
                          y: e.clientY,
                          timer: window.setTimeout(() => {
                            ignoreClick.current = true
                            if (rows.length > 1) order(true)
                          }, 500),
                        }
                      }}
                      onContextMenu={(e) => e.preventDefault()}
                      onPointerMove={(e) => {
                        const p = start.current
                        if (
                          p &&
                          Math.hypot(p.x - e.clientX, p.y - e.clientY) > 10
                        )
                          clearTimeout(p.timer)
                      }}
                      onPointerCancel={cancel}
                      onPointerUp={(e) => {
                        const p = start.current
                        cancel()
                        if (
                          p &&
                          p.x - e.clientX > 50 &&
                          Math.abs(p.y - e.clientY) < 35
                        ) {
                          ignoreClick.current = true
                          select(item.id)
                        }
                      }}
                      onClick={(e) => {
                        if (!ignoreClick.current || !e.detail) edit(item)
                        ignoreClick.current = false
                      }}
                    >
                      <strong>{item.title}</strong>
                      <small>
                        {[
                          code && !item.title.startsWith(code) && code,
                          item.section,
                          item.minutes && item.minutes + " min",
                          item.recurring && "Vast",
                          item.discussionStatus !== "Te bespreken" &&
                            item.discussionStatus,
                          frozen && item.purpose,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </button>
                    {movable ? (
                      <div className="mc-move">
                        <button
                          aria-label={item.title + " omhoog"}
                          disabled={!index.get(item.id)}
                          onClick={() => move(item, "up")}
                        >
                          ↑
                        </button>
                        <button
                          aria-label={item.title + " omlaag"}
                          disabled={index.get(item.id) === rows.length - 1}
                          onClick={() => move(item, "down")}
                        >
                          ↓
                        </button>
                        <button
                          aria-label={item.title + " verslepen"}
                          className="mc-grip"
                          onPointerDown={(e) => {
                            e.currentTarget.setPointerCapture(e.pointerId)
                            mark(item.id)
                          }}
                          onPointerMove={(e) => {
                            if (!e.currentTarget.hasPointerCapture(e.pointerId))
                              return
                            mark(
                              document
                                .elementFromPoint(e.clientX, e.clientY)
                                ?.closest<HTMLElement>("[data-agenda-id]")
                                ?.dataset.agendaId,
                            )
                          }}
                          onPointerCancel={() => mark(undefined)}
                          onPointerUp={(e) => {
                            const to = document
                              .elementFromPoint(e.clientX, e.clientY)
                              ?.closest<HTMLElement>("[data-agenda-id]")
                              ?.dataset.agendaId
                            if (to && to !== item.id)
                              reorder(item.id, to as UUID)
                            mark(undefined)
                          }}
                        >
                          ⠿
                        </button>
                      </div>
                    ) : (
                      !frozen && (
                        <>
                          <PointControl item={item} compact />
                          <button
                            aria-label={"Opties voor " + item.title}
                            onClick={() => select(item.id)}
                          >
                            ⋯
                          </button>
                        </>
                      )
                    )}
                    {!frozen && <ConnectPoint item={item} />}
                  </li>
                )
              })}
            </ol>
          </details>
        ))}
      </div>
      {chosen && !frozen && (
        <PhoneSheet title="Agendapunt" close={close}>
          <strong>{chosen.title}</strong>
          <button
            className="phone-option"
            onClick={() => {
              close()
              edit(chosen)
            }}
          >
            Bewerken
          </button>
          {rows.length > 1 && (
            <button
              className="phone-option"
              onClick={() => {
                close()
                order(true)
              }}
            >
              Verplaatsen
            </button>
          )}
          <button
            className="phone-option"
            onClick={() => {
              try {
                const store = useAppStore.getState()
                store.replaceDomainState(
                  setPoint(store.session!.state, chosen.id, {
                    discussionStatus: "Doorgeschoven",
                  }),
                )
                close()
              } catch (e) {
                warn((e as Error).message)
              }
            }}
          >
            Doorschuiven
          </button>
          <RemovePoint item={chosen} close={close} />
          {error && <p role="alert">{error}</p>}
        </PhoneSheet>
      )}
    </section>
  )
}
