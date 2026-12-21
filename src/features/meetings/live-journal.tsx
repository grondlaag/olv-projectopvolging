import { completeDuringMeeting } from "../../application/services/meeting-workflow"
import { lastDiscussion } from "../../application/queries/meeting-series"
import { Outcome, ReportToggle } from "./workflow"
import { useEffect, useRef, useState } from "react"
import { useAppStore } from "../../app/state/app-store"
import {
  compactMeetingEntries,
  isNewMeetingEntry,
} from "../../application/queries/meeting-journal-query"
import type { JournalEntryView } from "../../application/queries/project-journal-query"
import type { AgendaItem, Meeting, UUID, Evidence } from "../../domain"
import { formatLocalDate } from "../../utils"
import {
  JournalEntryRow,
  TopicComposer,
  type JournalSelection,
} from "../journal/project-journal"
import { Photos } from "../journal/photo"
import { MarkdownContent } from "../journal/markdown-content"
import { RecordInspectorTrigger } from "../record-inspector/record-inspector-controller"
import {
  UnsavedFormDialog,
  useUnsavedFormGuard,
} from "../../design-system/patterns/use-unsaved-form-guard"
import "../journal/board.css"

export function LiveEntries({
  phone = false,
  meeting,
  full,
  agendaId,
  project,
  topic,
  entries,
  files,
  selection,
  onSelect,
  onMessage,
}: {
  phone?: boolean
  meeting: Meeting
  full: boolean
  agendaId: UUID
  project: UUID | undefined
  topic: React.ComponentProps<typeof TopicComposer>["topic"]["topic"]
  entries: readonly JournalEntryView[]
  files: readonly Evidence[]
  selection: JournalSelection | undefined
  onSelect: (s: JournalSelection) => void
  onMessage: (message: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const previous = useAppStore((s) =>
    s.session
      ? lastDiscussion(s.session.state, meeting, topic.id, project)
      : undefined,
  )
  const compact = compactMeetingEntries(entries, meeting.id, previous)
  const hidden = entries.length - compact.length
  const frozen = meeting.status === "Definitief"
  const actions =
    phone && !frozen
      ? entries.filter(
          (e) =>
            e.type === "action" &&
            e.status !== "Afgerond" &&
            e.status !== "Geannuleerd",
        )
      : []
  const remaining = phone
    ? entries.filter(
        (e) =>
          e.type !== "action" ||
          frozen ||
          e.status === "Afgerond" ||
          e.status === "Geannuleerd",
      )
    : []
  const now = remaining.filter((e) => isNewMeetingEntry(e, meeting.id))
  const earlier = remaining.filter((e) => !isNewMeetingEntry(e, meeting.id))
  const pending = earlier.filter((e) => e.requestStatus === "pending")
  const past = earlier.filter((e) => e.requestStatus !== "pending")
  function renderEntry(entry: JournalEntryView) {
    const fresh = isNewMeetingEntry(entry, meeting.id)
    const resolution = meeting.outcomes?.find((x) => x.requestId === entry.id)
    return (
      <div key={entry.id} className={fresh ? "meeting-entry-new" : ""}>
        {!frozen && entry.type !== "action" && (
          <ReportToggle
            meeting={meeting}
            id={entry.id}
            fresh={fresh}
            label={entry.content}
          />
        )}
        {fresh && (
          <strong className="meeting-entry-new__label">
            Nieuw in dit overleg
          </strong>
        )}
        {frozen ? (
          <article className="meeting-readonly-entry">
            <small>{formatLocalDate(entry.date)}</small>
            <MarkdownContent>{entry.content}</MarkdownContent>
            <Photos id={entry.id} />
          </article>
        ) : (
          <JournalEntryRow
            entry={entry}
            meetingId={meeting.id}
            topicId={topic.id}
            selected={
              selection?.kind === "entry" && selection.entryId === entry.id
            }
            onSelect={onSelect}
            onMutation={onMessage}
          />
        )}
        {!frozen && entry.requestStatus === "pending" && (
          <Outcome agendaId={agendaId} requestId={entry.id} />
        )}
        {resolution && (
          <small>
            {resolution.kind === "answer" ? "Beantwoord" : "Beslist"}
            {resolution.actionId ? " · vervolgactie aangemaakt" : ""}
          </small>
        )}
      </div>
    )
  }
  return (
    <>
      {previous && (
        <small className="live-since">
          Laatst besproken · {formatLocalDate(previous.date)}
        </small>
      )}
      {!phone && !full && hidden > 0 && (
        <button
          type="button"
          className="past-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded
            ? "Historiek inklappen"
            : "Toon historiek (+" + hidden + ")"}
        </button>
      )}
      {phone ? (
        <>
          {!!actions.length && (
            <div className="mc-open">
              <h3>Open acties · {actions.length}</h3>
              {actions.map((entry) => (
                <PhoneMeetingAction
                  key={entry.id}
                  entry={entry}
                  meetingId={meeting.id}
                  select={() =>
                    onSelect({
                      kind: "entry",
                      entryId: entry.id,
                      topicId: topic.id,
                    })
                  }
                />
              ))}
            </div>
          )}
          {pending.map(renderEntry)}
          {!!past.length && (
            <details className="mc-history">
              <summary>Historiek · {past.length}</summary>
              {past.map(renderEntry)}
            </details>
          )}
          <h3>Dit overleg</h3>
          {now.length ? (
            now.map(renderEntry)
          ) : (
            <p className="mc-empty">Nog geen bijdragen.</p>
          )}
        </>
      ) : (
        (full || expanded ? entries : compact).map(renderEntry)
      )}
      {files.map((file) => (
        <div key={file.id} className="general-detail">
          <RecordInspectorTrigger type="evidence" id={file.id}>
            {file.title}
          </RecordInspectorTrigger>
          <Photos id={file.id} />
        </div>
      ))}
      {!frozen && (
        <TopicComposer
          phoneMeeting={phone}
          {...(project ? { project } : {})}
          topic={{ topic }}
          agendaItemId={agendaId}
          onMutation={onMessage}
        />
      )}
    </>
  )
}

export function MeetingNavigator({
  agenda,
  focus,
  setFocus,
}: {
  focus: boolean
  setFocus: (value: boolean) => void
  agenda: readonly AgendaItem[]
}) {
  const nav = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  useEffect(() => {
    const points = nav.current?.parentElement?.querySelectorAll<HTMLElement>(
      ".meeting-journal-point",
    )
    points?.forEach(
      (el, i) =>
        (el.hidden = focus && i !== Math.min(active, agenda.length - 1)),
    )
    return () => points?.forEach((el) => (el.hidden = false))
  }, [active, focus, agenda])
  const hasAgenda = agenda.length > 0
  const [dirty, setDirty] = useState<"draft" | "edit" | undefined>()
  const { blocker } = useUnsavedFormGuard(!!dirty, dirty === "draft")
  const jump = (index: number) => {
    const item = agenda[index]
    if (!item) return
    const node = document.getElementById("meeting-point-" + item.id)
    if (!node) return
    const menu = nav.current?.querySelector("details")
    if (menu) menu.open = false
    node.hidden = false
    setActive(index)
    node.focus({ preventScroll: true })
    node.scrollIntoView({ block: "start" })
  }
  useEffect(() => {
    const root = nav.current?.parentElement
    if (!root) return
    const track = () => {
      if (root.querySelector(".meeting-journal-point[hidden]")) return
      const points = Array.from(
        root.querySelectorAll<HTMLElement>(".meeting-journal-point"),
      )
      const edge = (nav.current?.getBoundingClientRect().bottom ?? 0) + 24
      let index = 0
      for (let i = 1; i < points.length; i++) {
        if (points[i]!.getBoundingClientRect().top > edge) break
        index = i
      }
      if (
        points.length &&
        points.at(-1)!.getBoundingClientRect().bottom < window.innerHeight &&
        points.at(-1)!.getBoundingClientRect().top < edge + 80
      )
        index = points.length - 1
      setActive(index)
    }
    const check = () =>
      setDirty(
        root.querySelector(".journal-entry .journal-input")
          ? "edit"
          : root.querySelector('[data-draft="true"]')
            ? "draft"
            : undefined,
      )
    check()
    const observer = new MutationObserver(check)
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-draft"],
    })
    window.addEventListener("scroll", track, true)
    return () => {
      observer.disconnect()
      window.removeEventListener("scroll", track, true)
    }
  }, [hasAgenda])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        !e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        !["ArrowDown", "ArrowUp"].includes(e.key) ||
        document.querySelector("dialog[open]") ||
        e.target instanceof HTMLSelectElement
      )
        return
      e.preventDefault()
      jump(active + (e.key === "ArrowDown" ? 1 : -1))
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  })
  if (!agenda.length) return null
  return (
    <>
      <UnsavedFormDialog blocker={blocker} />
      <div className="live-navigation" ref={nav}>
        <button
          type="button"
          aria-pressed={focus}
          onClick={() => setFocus(!focus)}
        >
          {focus ? "Alles" : "Focus"}
        </button>
        <details className="meeting-points-disclosure">
          <summary>
            <span>Te bespreken punten ({agenda.length})</span>
            <b>{agenda[active]?.title}</b>
          </summary>
          <nav
            className="meeting-journal-index"
            aria-label="Agenda tijdens overleg"
          >
            {agenda.map((item, index) => (
              <button
                key={item.id}
                aria-current={index === active ? "step" : undefined}
                onClick={() => jump(index)}
              >
                {item.order}. {item.title} · {item.discussionStatus}
              </button>
            ))}
          </nav>
        </details>
        <small>
          {active + 1} / {agenda.length}
        </small>
        <button
          aria-label="Vorig agendapunt"
          title="Alt + ↑"
          disabled={!active}
          onClick={() => jump(active - 1)}
        >
          ↑
        </button>
        <button
          aria-label="Volgend agendapunt"
          title="Alt + ↓"
          disabled={active >= agenda.length - 1}
          onClick={() => jump(active + 1)}
        >
          ↓
        </button>
      </div>
    </>
  )
}

function PhoneMeetingAction({
  entry,
  meetingId,
  select,
}: {
  entry: JournalEntryView
  meetingId: UUID
  select: () => void
}) {
  const [error, warn] = useState("")
  return (
    <div className="mc-action">
      <label>
        <input
          type="checkbox"
          checked={false}
          aria-label={"Afvinken · " + entry.content}
          onChange={() => {
            try {
              const store = useAppStore.getState()
              store.replaceDomainState(
                completeDuringMeeting(store.session!.state, meetingId, entry.id)
                  .state,
              )
            } catch (e) {
              warn((e as Error).message)
            }
          }}
        />
      </label>
      <button onClick={select}>
        {entry.content}
        <small>
          {[
            entry.owner?.displayName,
            entry.dueDate && formatLocalDate(entry.dueDate),
            entry.status !== "Open" && entry.status,
          ]
            .filter(Boolean)
            .join(" · ")}
        </small>
      </button>
      {error && <small role="alert">{error}</small>}
    </div>
  )
}
