import { useEffect, useRef, useState, type ComponentProps } from "react"
import { Link } from "react-router-dom"
import { useAppStore } from "../../app/state/app-store"
import { PhoneSheet } from "../../design-system/components/phone-sheet"
import { Icon } from "../../design-system/components/icon"
import {
  useUnsavedFormGuard,
  UnsavedFormDialog,
} from "../../design-system/patterns/use-unsaved-form-guard"
import type { MeetingDetailModel } from "../../application/queries"
import type { buildMeetingJournal } from "../../application/queries/meeting-journal-query"
import { setPoint } from "../../application/services/meeting-points"
import type { UUID, AgendaItem, Evidence } from "../../domain"
import { MarkdownContent } from "../journal/markdown-content"
import { LiveEntries } from "./live-journal"
import { PointControl, ConnectPoint } from "./point-controls"
import { QuickSubject } from "./workflow"
import { topicDisplayId } from "../journal/project-journal"

type Entries = ComponentProps<typeof LiveEntries>
type Journal = ReturnType<typeof buildMeetingJournal>

export function PhoneFocus({
  journal,
  model,
  files,
  selection,
  onSelect,
  onMessage,
  edit,
  report,
  newTopic,
}: {
  journal: Journal
  model: MeetingDetailModel
  files: Map<UUID, readonly Evidence[]>
  selection: Entries["selection"]
  onSelect: Entries["onSelect"]
  onMessage: Entries["onMessage"]
  edit: (item: AgendaItem) => void
  report: () => void
  newTopic: (type: "Cluster" | "Project", id: UUID) => void
}) {
  const { blocks } = journal
  const [point, go] = useState<UUID>()
  const [topicId, choose] = useState<UUID>()
  const [sheet, show] = useState<"index" | "more">()
  const [error, warn] = useState("")
  const [dirty, setDirty] = useState<"draft" | "edit">()
  const { blocker } = useUnsavedFormGuard(!!dirty, dirty === "draft")
  const ref = useRef<HTMLDivElement>(null)
  const touch = useRef<{ x: number; y: number } | undefined>(undefined)
  const index = Math.max(
    0,
    blocks.findIndex((b) => b.item.id === point),
  )
  const block = blocks[index]
  const item = block?.item
  const frozen = model.meeting.status === "Definitief"
  const close = () => show(undefined)
  useEffect(() => {
    const root = ref.current!
    function check() {
      setDirty(
        root.querySelector(".journal-entry .journal-input")
          ? "edit"
          : root.querySelector('[data-draft="true"]')
            ? "draft"
            : undefined,
      )
    }
    const observer = new MutationObserver(check)
    observer.observe(root, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["data-draft"],
    })
    check()
    const viewport = window.visualViewport
    function resize() {
      if (!viewport) return
      const inset = Math.max(
        0,
        window.innerHeight - viewport.height - viewport.offsetTop,
      )
      root.style.setProperty("--mc-keyboard", inset + "px")
      root.toggleAttribute("data-keyboard", inset > 110)
    }
    resize()
    viewport?.addEventListener("resize", resize)
    viewport?.addEventListener("scroll", resize)
    return () => {
      observer.disconnect()
      viewport?.removeEventListener("resize", resize)
      viewport?.removeEventListener("scroll", resize)
    }
  }, [])
  function ready() {
    if (
      ref.current?.querySelector(".journal-entry .journal-input") ||
      document.querySelector('.record-inspector [data-dirty="true"]')
    ) {
      warn("Bewaar of annuleer eerst de bewerking.")
      return false
    }
    return true
  }
  function jump(id?: UUID) {
    if (!id || !ready()) return
    close()
    go(id)
    choose(undefined)
    warn("")
    requestAnimationFrame(() => {
      ref.current
        ?.querySelector<HTMLElement>(".meeting-journal-point")
        ?.focus({ preventScroll: true })
      window.scrollTo(0, 0)
    })
  }
  function step(delta: number) {
    jump(blocks[index + delta]?.item.id)
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        !e.altKey ||
        !["ArrowDown", "ArrowUp"].includes(e.key) ||
        document.querySelector("dialog[open]") ||
        e.target instanceof HTMLSelectElement
      )
        return
      e.preventDefault()
      step(e.key === "ArrowDown" ? 1 : -1)
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  })
  function handle(status: AgendaItem["discussionStatus"]) {
    if (!item || !ready() || frozen) return
    try {
      const store = useAppStore.getState()
      store.replaceDomainState(
        setPoint(store.session!.state, item.id, { discussionStatus: status }),
      )
      warn("")
      step(1)
    } catch (e) {
      warn((e as Error).message)
    }
  }
  const project = block?.context.project
  const cluster = block?.context.cluster
  const general = item?.objectType === "Project" && project
  const topic =
    block?.topics.find((t) => t.topic.id === topicId) ??
    (!general ? block?.topics[0] : undefined)
  const source =
    topic?.topic ??
    (general
      ? {
          id: general.id,
          title: "Algemeen · " + general.title,
          priority: "Normaal" as const,
        }
      : undefined)
  const editable = !frozen && item?.objectId && item.objectType !== "Cluster"
  const title = block?.context.topic
  return (
    <div ref={ref} className="mc-focus">
      <UnsavedFormDialog blocker={blocker} />
      {block && item && (
        <>
          <div className="mc-position">
            <button
              onClick={() => show("index")}
              aria-label="Agenda tijdens overleg"
            >
              {index + 1} / {blocks.length} ⌄
            </button>
            <div>
              {project ? (
                <Link
                  to={
                    "/projects/" +
                    project.id +
                    "/journal" +
                    (topic ? "?topicId=" + topic.topic.id : "")
                  }
                >
                  {project.code} · {project.title}
                </Link>
              ) : (
                (block.context.cluster?.title ?? "Algemeen")
              )}
            </div>
          </div>
          <section
            className="meeting-continuous-journal project-journal"
            aria-label="Overlegjournaal"
          >
            <section
              key={item.id}
              tabIndex={-1}
              className="meeting-journal-point"
              id={"meeting-point-" + item.id}
              aria-label={item.title}
              onTouchStart={(e) => {
                const t = e.touches[0]
                touch.current =
                  t &&
                  e.touches.length === 1 &&
                  t.clientX > 24 &&
                  t.clientX < window.innerWidth - 24 &&
                  !(e.target as HTMLElement).closest(
                    "button,a,input,select,textarea,dialog,.journal-composer,[contenteditable]",
                  )
                    ? { x: t.clientX, y: t.clientY }
                    : undefined
              }}
              onTouchCancel={() => {
                touch.current = undefined
              }}
              onTouchEnd={(e) => {
                const t = e.changedTouches[0],
                  p = touch.current
                touch.current = undefined
                if (
                  p &&
                  t &&
                  Math.abs(t.clientX - p.x) > 65 &&
                  Math.abs(t.clientY - p.y) < 35
                )
                  step(t.clientX < p.x ? 1 : -1)
              }}
            >
              <h2>{item.title}</h2>
              <div className="mc-status">
                <span>
                  {[
                    title && topicDisplayId(title),
                    topic?.owner?.displayName,
                    item.purpose,
                    item.minutes && item.minutes + " min",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {editable ? (
                  <PointControl
                    compact
                    process
                    item={item}
                    automatic={block.automatic}
                    onHandled={(v) => {
                      if (v !== "Te bespreken") step(1)
                    }}
                  />
                ) : (
                  <span>{item.discussionStatus}</span>
                )}
              </div>
              {!frozen && <ConnectPoint item={item} />}
              {item.reason && <p>{item.reason}</p>}
              {item.notes && <MarkdownContent>{item.notes}</MarkdownContent>}
              {general && !!block.topics.length && (
                <label className="mc-topic">
                  Bijdragen aan
                  <select
                    value={source?.id}
                    onChange={(e) => {
                      if (ready()) choose(e.target.value as UUID)
                    }}
                  >
                    <option value={general.id}>T-000 · Algemeen</option>
                    {block.topics.map((t) => (
                      <option key={t.topic.id} value={t.topic.id}>
                        {topicDisplayId(t.topic)} · {t.topic.title}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {topic?.topic.context && (
                <MarkdownContent>{topic.topic.context}</MarkdownContent>
              )}
              {source && (
                <section
                  key={source.id}
                  className={"journal-topic" + (!topic ? " general-live" : "")}
                >
                  {journal.newTopicIds.has(source.id) && (
                    <strong className="meeting-entry-new__label">
                      Nieuw topic in dit overleg
                    </strong>
                  )}
                  <LiveEntries
                    phone
                    full={false}
                    meeting={model.meeting}
                    agendaId={item.id}
                    project={topic?.topic.projectId ?? project?.id}
                    topic={source}
                    entries={topic?.entries ?? block.projectEntries}
                    files={files.get(source.id) ?? []}
                    selection={selection}
                    onSelect={onSelect}
                    onMessage={onMessage}
                  />
                </section>
              )}
              {!source && (
                <p>
                  Raadpleeg de bron via de eigenschappen van dit agendapunt.
                </p>
              )}
              {editable && (
                <div className="mc-handling">
                  <button
                    aria-pressed={item.discussionStatus === "Besproken"}
                    onClick={() => handle("Besproken")}
                  >
                    ✓ Besproken
                  </button>
                  <button
                    aria-pressed={item.discussionStatus === "Doorgeschoven"}
                    onClick={() => handle("Doorgeschoven")}
                  >
                    ↪ Doorschuiven
                  </button>
                </div>
              )}
            </section>
          </section>
        </>
      )}
      {!block && (
        <p>
          Geen agendapunten. Raadpleeg de acties hieronder of voeg een punt toe.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <nav aria-label="Overlegbediening" className="mc-nav">
        <button onClick={() => show("index")}>
          <Icon name="meetings" />
          Agenda
        </button>
        <button
          aria-label="Vorig agendapunt"
          disabled={!index}
          onClick={() => step(-1)}
        >
          <Icon name="back" />
          Vorige
        </button>
        <button
          aria-label="Bijdrage schrijven"
          disabled={frozen || !source}
          onClick={() =>
            ref.current
              ?.querySelector<HTMLElement>(
                ".journal-composer .journal-input :is(textarea,[contenteditable])",
              )
              ?.focus()
          }
        >
          <Icon name="plus" />
        </button>
        <button
          aria-label="Volgend agendapunt"
          disabled={index >= blocks.length - 1}
          onClick={() => step(1)}
        >
          <Icon name="back" />
          Volgende
        </button>
        <button onClick={() => show("more")}>
          <span>•••</span>Meer
        </button>
      </nav>
      {sheet === "index" && (
        <PhoneSheet title="Agenda" close={close}>
          {blocks.map(({ item: i, automatic }, n) => (
            <button
              className="phone-option"
              key={i.id}
              aria-pressed={index === n}
              onClick={() => jump(i.id)}
            >
              {i.order}. {i.title} · {automatic || i.discussionStatus}
            </button>
          ))}
          {!blocks.length && <p>Geen agendapunten</p>}
        </PhoneSheet>
      )}
      {sheet === "more" && (
        <PhoneSheet title="Overleg" close={close}>
          {!frozen && (
            <>
              <QuickSubject model={model} onInserted={jump} />
              {(project || cluster) && (
                <button
                  className="phone-option"
                  onClick={() => {
                    close()
                    if (project) newTopic("Project", project.id)
                    else if (cluster) newTopic("Cluster", cluster.id)
                  }}
                >
                  Nieuw topic in {project?.title ?? cluster?.title}
                </button>
              )}
              {item && (
                <button
                  className="phone-option"
                  onClick={() => {
                    close()
                    edit(item)
                  }}
                >
                  Agendapunt bewerken
                </button>
              )}
              {topic && (
                <button
                  className="phone-option"
                  onClick={() => {
                    close()
                    onSelect({ kind: "topic", topicId: topic.topic.id })
                  }}
                >
                  Topiceigenschappen
                </button>
              )}
            </>
          )}
          <button
            className="phone-option"
            onClick={() => {
              close()
              requestAnimationFrame(() => {
                const actions = document.querySelector<HTMLElement>(
                  ".meeting-open-actions",
                )
                const group =
                  actions?.querySelector<HTMLDetailsElement>(".mc-owners")
                if (group) group.open = true
                actions?.scrollIntoView({ block: "start" })
              })
            }}
          >
            Acties per eigenaar
          </button>
          {!frozen && !!model.agenda.length && (
            <button
              className="phone-option"
              onClick={() => {
                close()
                if (!dirty) report()
                else warn("Bewaar of annuleer eerst de bijdrage.")
              }}
            >
              Conceptverslag opbouwen
            </button>
          )}
        </PhoneSheet>
      )}
    </div>
  )
}
