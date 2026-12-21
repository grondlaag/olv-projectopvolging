import { useEffect, useRef, useState, type ReactNode } from "react"
import { usePhonePress } from "../../design-system/components/use-phone-press"
import { PhoneSheet } from "../../design-system/components/phone-sheet"
import { Icon } from "../../design-system/components/icon"
import { useAppStore } from "../../app/state/app-store"
import {
  type JournalEntryView as Entry,
  isJournalClosed,
  type ProjectJournalTopic,
} from "../../application/queries/project-journal-query"
import { type UUID } from "../../domain"
import { formatLocalDate, todayAsLocalDate } from "../../utils"
import { Photos } from "./photo"
import { useJournalLabels } from "./journal-kind"
import "./phone-journal.css"

export interface PhoneSubject {
  id: UUID
  code: string
  t: { title: string }
  entries: Entry[]
  system: boolean
  closed: boolean
  model: ProjectJournalTopic | undefined
}
type Open = (id: UUID, entry?: UUID) => void
const filters = [
  ["", "Alles"],
  ["action", "Acties"],
  ["decision", "Beslissingen"],
  ["decision_request", "Vragen"],
  ["photo", "Foto’s"],
  ["meeting", "Via overleg"],
  ["update", "Updates"],
] as const
const summary = (s: PhoneSubject) => s.code + " · " + s.t.title
function Pin({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden="true"
      fill={active ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
    >
      <path d="M7 3h10l-2 2v6l4 4H5l4-4V5ZM12 15v7" />
    </svg>
  )
}
function SubjectRow({
  s,
  pin,
  pinned,
  open,
  arrange,
  preview,
  controls,
  draft,
}: {
  s: PhoneSubject
  pin: () => void
  pinned: boolean
  open: Open
  arrange: () => void
  preview: boolean
  controls: ReactNode
  draft: boolean
}) {
  const press = usePhonePress(
    () => open(s.id),
    () => {
      if (!s.system && !s.closed) arrange()
    },
  )
  const latest = s.entries.at(-1)
  const actions = s.entries.filter(
    (e) => e.type === "action" && !isJournalClosed(e),
  )
  const requests = s.entries.filter((e) => e.requestStatus === "pending").length
  const late = actions.filter(
    (e) => e.dueDate && e.dueDate < todayAsLocalDate(),
  ).length
  return (
    <div className="pj-row" data-subject={s.id}>
      <button
        className="pj-open"
        {...press}
        aria-label={summary(s) + " openen"}
      >
        <strong>
          <span>{s.code}</span> {s.t.title}
        </strong>
        <small>
          {[
            draft && "Klad",
            s.closed && s.model?.topic.status,
            actions.length
              ? actions.length + (actions.length === 1 ? " actie" : " acties")
              : null,
            requests
              ? requests + (requests === 1 ? " open vraag" : " open vragen")
              : null,
            latest && formatLocalDate(latest.date),
          ]
            .filter(Boolean)
            .join(" · ")}
          {late > 0 && <b> · {late} te laat</b>}
        </small>
        {preview && latest && (
          <span className="pj-preview">{latest.content}</span>
        )}
      </button>
      {controls ||
        (!s.system && !s.closed && (
          <button
            className="pj-pin"
            aria-label={(pinned ? "Losmaken " : "Vastzetten ") + s.t.title}
            aria-pressed={pinned}
            onClick={pin}
          >
            <Pin active={pinned} />
          </button>
        ))}
    </div>
  )
}
function Timeline({
  items,
  open,
  kind,
  pick,
}: {
  items: PhoneSubject[]
  open: Open
  kind: string
  pick: (k: string) => void
}) {
  const labels = useJournalLabels()
  const index = useAppStore((s) => s.session!.state.indices.evidenceByObjectId)
  const all = items
    .flatMap((s) => s.entries.map((e) => ({ e, s })))
    .filter(({ e }) => {
      if (kind === "photo")
        return index
          .get(e.id)
          ?.some((f) => f.audit.active && f.type === "JournalPhoto")
      if (kind === "meeting")
        return (
          e.meetingLinks.some((link) => link.meeting) ||
          ("meetingId" in e.source && !!e.source.meetingId) ||
          ("sourceMeetingId" in e.source && !!e.source.sourceMeetingId)
        )
      return !kind || kind === e.type
    })
    .sort(
      (a, b) =>
        b.e.date.localeCompare(a.e.date) ||
        b.e.createdAt.localeCompare(a.e.createdAt),
    )
  return (
    <>
      <div className="pj-toolbar">
        <span>
          {all.length} {all.length === 1 ? "bijdrage" : "bijdragen"}
        </span>
        <select
          aria-label="Tijdlijn filteren"
          value={kind}
          onChange={(e) => pick(e.target.value)}
        >
          {filters.map(([id, label]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </div>
      {!all.length && <p>Geen bijdragen in deze selectie.</p>}
      {all.map(({ s, e }, i) => (
        <div key={e.id} className="pj-event" data-kind={e.type}>
          {all[i - 1]?.e.date !== e.date && (
            <h3>
              {e.date === todayAsLocalDate()
                ? "Vandaag"
                : formatLocalDate(e.date)}
            </h3>
          )}
          <button onClick={() => open(s.id, e.id)}>
            <small>
              <b>{labels[e.type]}</b> · {summary(s)}
            </small>
            <span>{e.content}</span>
            {e.owner && <small>→ {e.owner.displayName}</small>}
          </button>
          <Photos id={e.id} />
        </div>
      ))}
    </>
  )
}
export function PhoneIndex({
  items,
  closed,
  pins,
  open,
  saveOrder,
  pin,
  add,
  insert,
  filtered,
  reset,
  timeline,
  setTimeline,
  preview,
  show,
  expanded,
  expand,
  kind,
  pick,
}: {
  kind: string
  pick: (k: string) => void
  items: PhoneSubject[]
  closed: PhoneSubject[]
  pins: Set<UUID>
  open: Open
  saveOrder: (id: UUID, before: UUID | undefined) => void
  pin: (id: UUID) => void
  add: ReactNode
  insert: (id: UUID) => void
  filtered: boolean
  reset: () => void
  timeline: boolean
  preview: boolean
  show: (value: boolean) => void
  expanded: boolean
  expand: (value: boolean) => void
  setTimeline: (value: boolean) => void
}) {
  const [ordering, order] = useState(false)
  const [target, mark] = useState<UUID>()
  const drafts = useAppStore((s) => s.drafts)
  const group = (s: PhoneSubject) =>
    items.filter((a) => !a.system && pins.has(a.id) === pins.has(s.id))
  function row(s: PhoneSubject) {
    const set = ordering ? group(s) : []
    const pos = set.indexOf(s)
    const controls = ordering && !s.system && !s.closed && (
      <div className="pj-reorder">
        <button
          aria-label={"Nieuw topic vóór " + s.t.title}
          onClick={() => insert(s.id)}
        >
          ＋
        </button>
        <button
          aria-label={s.t.title + " omhoog"}
          disabled={pos <= 0}
          onClick={() => saveOrder(s.id, set[pos - 1]?.id)}
        >
          ↑
        </button>
        <button
          aria-label={s.t.title + " omlaag"}
          disabled={pos >= set.length - 1}
          onClick={() => saveOrder(s.id, set[pos + 2]?.id)}
        >
          ↓
        </button>
        <button
          className="pj-grip"
          aria-label={s.t.title + " verslepen"}
          onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
          onPointerMove={(e) => {
            if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
            const id = document
              .elementFromPoint(e.clientX, e.clientY)
              ?.closest<HTMLElement>("[data-subject]")?.dataset.subject as UUID
            mark(set.find((a) => a.id === id)?.id)
          }}
          onPointerCancel={() => mark(undefined)}
          onPointerUp={(e) => {
            const id = document
              .elementFromPoint(e.clientX, e.clientY)
              ?.closest<HTMLElement>("[data-subject]")?.dataset.subject
            const to = set.findIndex((a) => a.id === id)
            if (to >= 0 && to !== pos)
              saveOrder(s.id, set[to > pos ? to + 1 : to]?.id)
            mark(undefined)
          }}
        >
          ⠿
        </button>
      </div>
    )
    return (
      <div key={s.id} data-targeted={target === s.id}>
        <SubjectRow
          s={s}
          open={open}
          preview={preview}
          controls={controls}
          arrange={() => order(true)}
          pinned={pins.has(s.id)}
          pin={() => pin(s.id)}
          draft={!!drafts["journal:" + s.id]}
        />
      </div>
    )
  }
  return (
    <div className="pj-index">
      <div className="pj-tabs">
        {["Topics", "Tijdlijn"].map((name, i) => (
          <button
            key={name}
            aria-pressed={timeline === !!i}
            onClick={() => setTimeline(!!i)}
          >
            {name}
          </button>
        ))}
      </div>
      {filtered && (
        <button className="pj-reset" onClick={reset}>
          Zoekopdracht wissen ×
        </button>
      )}
      {timeline ? (
        <Timeline
          kind={kind}
          pick={pick}
          items={[...items, ...closed]}
          open={open}
        />
      ) : (
        <>
          <div className="pj-toolbar">
            <button aria-pressed={preview} onClick={() => show(!preview)}>
              {preview ? "Voorbeeld verbergen" : "Laatste bijdrage tonen"}
            </button>
            {items.some((s) => !s.system) && (
              <button aria-pressed={ordering} onClick={() => order(!ordering)}>
                {ordering ? "Klaar" : "⇅ Ordenen"}
              </button>
            )}
          </div>
          {!items.length && !closed.length && <p>Geen topics gevonden.</p>}
          {items.map(row)}
          {!!closed.length && (
            <details
              className="pj-closed"
              open={filtered || expanded}
              onToggle={(e) => {
                if (!filtered) expand(e.currentTarget.open)
              }}
            >
              <summary>Afgesloten topics · {closed.length}</summary>
              {closed.map(row)}
            </details>
          )}
          {add}
        </>
      )}
    </div>
  )
}

export function PhoneTopicHeader({
  item,
  previous,
  next,
  back,
  open,
  edit,
  toggle,
  canClose,
  pin,
  pinned,
  schedule,
  reorder,
}: {
  item: PhoneSubject
  previous: UUID | undefined
  next: UUID | undefined
  back: () => void
  open: Open
  edit: () => void
  toggle: () => void
  canClose: boolean
  pin: () => void
  pinned: boolean
  schedule: () => void
  reorder: () => void
}) {
  const [menu, show] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const root = ref.current?.closest<HTMLElement>(".journal-topic")
    if (!root) return
    let start: Touch | undefined
    const begin = (e: TouchEvent) => {
      const t = e.touches[0]
      start =
        e.touches.length === 1 &&
        t &&
        t.clientX > 25 &&
        t.clientX < innerWidth - 25 &&
        !(e.target as Element).closest(
          "button,a,dialog,input,select,textarea,[contenteditable],.journal-composer",
        )
          ? t
          : undefined
    }
    const end = (e: TouchEvent) => {
      const t = e.changedTouches[0],
        p = start
      start = undefined
      if (
        !p ||
        !t ||
        Math.abs(p.clientX - t.clientX) < 65 ||
        Math.abs(p.clientY - t.clientY) > 36
      )
        return
      const id = p.clientX > t.clientX ? next : previous
      if (id) open(id)
    }
    const vp = window.visualViewport
    function resize() {
      if (!vp) return
      const bottom = Math.max(0, innerHeight - vp.height - vp.offsetTop)
      root?.style.setProperty("--pj-keyboard", bottom + "px")
      root?.toggleAttribute("data-keyboard", bottom > 110)
    }
    resize()
    vp?.addEventListener("resize", resize)
    vp?.addEventListener("scroll", resize)
    root.addEventListener("touchstart", begin)
    root.addEventListener("touchend", end)
    return () => {
      root.removeEventListener("touchstart", begin)
      root.removeEventListener("touchend", end)
      vp?.removeEventListener("resize", resize)
      vp?.removeEventListener("scroll", resize)
    }
  }, [open, next, previous])
  const close = () => show(false)
  const { t, closed, system, model } = item
  return (
    <div ref={ref} className="pj-heading">
      <div className="pj-toolbar">
        <button onClick={back} aria-label="Terug naar projectjournaal">
          ← Journaal
        </button>
        <div>
          <button
            disabled={!previous}
            aria-label="Vorig topic"
            onClick={() => previous && open(previous)}
          >
            ‹
          </button>
          <button
            disabled={!next}
            aria-label="Volgend topic"
            onClick={() => next && open(next)}
          >
            ›
          </button>
        </div>
        {!closed && (
          <button onClick={schedule} aria-label={"Agenderen: " + t.title}>
            <Icon name="meetings" />
          </button>
        )}
        {!system && (
          <button onClick={() => show(true)} aria-label="Topicopties">
            •••
          </button>
        )}
      </div>
      <h2>{t.title}</h2>
      <small>
        {[
          item.code,
          model?.topic.status,
          model?.owner?.displayName,
          pinned && "Vastgezet",
        ]
          .filter(Boolean)
          .join(" · ")}
      </small>
      {menu && (
        <PhoneSheet title="Topicopties" close={close}>
          <button
            className="phone-option"
            onClick={() => {
              close()
              edit()
            }}
          >
            Eigenschappen bewerken
          </button>
          {!closed && (
            <>
              <button
                className="phone-option"
                onClick={() => {
                  close()
                  pin()
                }}
              >
                {pinned ? "Losmaken" : "Vastzetten"}
              </button>
              <button
                className="phone-option"
                onClick={() => {
                  close()
                  reorder()
                }}
              >
                Verplaatsen
              </button>
            </>
          )}
          <button
            className="phone-option"
            disabled={!canClose}
            onClick={() => {
              close()
              toggle()
            }}
          >
            {closed ? "Topic heropenen" : "Topic afsluiten"}
          </button>
        </PhoneSheet>
      )}
    </div>
  )
}
