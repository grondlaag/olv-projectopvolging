import { useComposerLayout } from "./use-composer-layout"
import { useLocation, useSearchParams } from "react-router-dom"
import { useEffect, useRef, useState, type ReactNode } from "react"
import { useAppStore } from "../../app/state/app-store"
import {
  layout,
  organize,
  relocate,
} from "../../application/services/journal-board"
import { ProjectJournalService } from "../../application/services/project-journal-service"
import type { NormalizedDomainState as State } from "../../application/services/domain-state"
import type {
  ProjectJournalWorkspace,
  ProjectJournalTopic,
} from "../../application/queries/project-journal-query"
import { formatLocalDate } from "../../utils"
import type { UUID } from "../../domain"
import {
  JournalEntryRow,
  topicDisplayId,
  TopicComposer,
  type JournalSelection,
} from "./project-journal"
import { KindIcon, useJournalLabels, useJournalVariants } from "./journal-kind"
import { journalKinds } from "../../domain"
import {
  isJournalClosed,
  type JournalEntryView,
} from "../../application/queries/project-journal-query"
import type { ScheduleTarget } from "../meetings/agenda-schedule-panel"
import { Photos } from "./photo"
import { RecordInspectorTrigger } from "../record-inspector/record-inspector-controller"
import { Collapsible } from "../../design-system/components"
import {
  useUnsavedFormGuard,
  UnsavedFormDialog,
} from "../../design-system/patterns/use-unsaved-form-guard"
import "./board.css"

type Drag = { kind: "topic" | "entry"; id: UUID }
const service = new ProjectJournalService()
export function JournalBoard({
  w,
  selection,
  onSelect,
  query,
  onSchedule,
  clearSearch,
  onStatus,
}: {
  w: ProjectJournalWorkspace
  selection: JournalSelection | undefined
  onSelect: (s: JournalSelection | undefined) => void
  query: string
  onSchedule: (target: ScheduleTarget) => void
  clearSearch: () => void
  onStatus: (msg: string, error?: boolean) => void
}) {
  const state = useAppStore((s) => s.session!.state)
  const replace = useAppStore((s) => s.replaceDomainState)
  const project = w.project.id
  const storage =
    "olv.fold." + state.records.config[0]?.dataSetId + "." + project
  const [fold, setFold] = useState<Set<UUID>>(() => {
    try {
      return new Set(JSON.parse(localStorage.getItem(storage) ?? "[]"))
    } catch {
      return new Set()
    }
  })
  const [inserting, insert] = useState<UUID | "end" | null>(null)
  const [mode, setMode] = useState("")
  const [status, setStatus] = useState("")
  const labels = useJournalLabels()
  const variants = useJournalVariants()
  const [filteredFold, setFilteredFold] = useState<{
    key: string
    ids: Set<UUID>
  }>()
  const [menu, setMenu] = useState<UUID>()
  const [undo, setUndo] = useState<{
    before: State
    after: State
    dated?: UUID
    message?: string
  }>()
  const [drafts, setDrafts] = useState<UUID[]>([])
  const [dirty, setDirty] = useState(false)
  const { blocker } = useUnsavedFormGuard(dirty)
  const root = useRef<HTMLElement>(null)
  useComposerLayout(root)
  const focusContribution = useLocation().state?.focusContribution
  useEffect(() => {
    if (focusContribution)
      root.current
        ?.querySelector<HTMLElement>(
          ".journal-composer .journal-input :is(textarea,[contenteditable])",
        )
        ?.focus()
  }, [focusContribution, project])
  const [params] = useSearchParams()
  const sourceId = params.get("bron")
  const source = sourceId
    ? state.indices.actionById.get(sourceId as UUID)
    : undefined
  useEffect(() => {
    if (!sourceId) return
    const row = root.current?.querySelector<HTMLElement>(
      ".entry-wrap.is-source",
    )
    row?.scrollIntoView?.({ block: "center" })
  }, [sourceId])
  const drag = useRef<Drag | null>(null)
  const [over, setOver] = useState<UUID>()
  const ids = w.activeTopics.map((t) => t.topic.id)
  const { pins, order } = layout(state, project, ids)
  const topicIndex = new Map(w.activeTopics.map((t) => [t.topic.id, t]))
  const active = order.map((id) => topicIndex.get(id)!)
  const all = [project, ...order]
  const q = query.toLocaleLowerCase("nl").trim()
  const filtered = !!(q || mode || status)
  const filterKey = JSON.stringify([q, mode, status])
  const visibleFold = filtered
    ? filteredFold?.key === filterKey
      ? filteredFold.ids
      : new Set<UUID>()
    : fold
  const byStatus = (closed: boolean) =>
    !status || (status === "closed") === closed
  const docs = state.records.evidence.filter(
    (e) =>
      e.audit.active &&
      (e.type === "Document" || !!e.urlOrReference) &&
      ((e.objectType === "Topic" && e.objectId !== project) ||
        (e.objectType === "Project" && e.objectId === project)),
  )
  function collapse(next: Set<UUID>) {
    if (filtered) {
      setFilteredFold({ key: filterKey, ids: next })
      return
    }
    setFold(next)
    try {
      localStorage.setItem(storage, JSON.stringify([...next]))
    } catch {
      /* Session only */
    }
  }
  useEffect(() => {
    const node = root.current!
    const check = () => {
      setDirty(
        !!node.querySelector(".new-topic-bar,.journal-entry .journal-input"),
      )
      setDrafts((prev) => {
        const next = Array.from(
          node.querySelectorAll('[data-draft="true"],.new-topic-bar'),
          (el) =>
            (el.closest<HTMLElement>("[data-target]")?.dataset
              .target as UUID) ?? project,
        )
        return prev.join() === next.join() ? prev : next
      })
    }
    check()
    const observer = new MutationObserver(check)
    observer.observe(node, {
      subtree: true,
      attributes: true,
      attributeFilter: ["data-draft"],
      childList: true,
    })
    function key(e: KeyboardEvent) {
      if (
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        document.querySelector("[role=dialog],dialog[open]") ||
        (e.target instanceof Element &&
          e.target.closest("input,textarea,select,[contenteditable]"))
      )
        return
      if (["u", "a", "b"].includes(e.key.toLowerCase())) {
        e.preventDefault()
        const input = node.querySelector<HTMLElement>(
          ".journal-topic .journal-composer .journal-input :is(textarea,[contenteditable])",
        )
        if (input) {
          input.focus()
          if (
            e.key.toLowerCase() !== "u" &&
            input instanceof HTMLTextAreaElement &&
            !input.value
          ) {
            const shell = input.closest(".journal-composer")!
            const kind = e.key.toLowerCase() === "a" ? "action" : "decision"
            shell
              .querySelector<HTMLButtonElement>('[data-kind="' + kind + '"]')
              ?.click()
          }
        }
        return
      }
      if (e.key.toLowerCase() === "t") {
        e.preventDefault()
        insert("end")
      }
      if (e.key === "Escape") setMenu(undefined)
    }
    window.addEventListener("keydown", key)
    return () => {
      observer.disconnect()
      window.removeEventListener("keydown", key)
    }
  }, [project])
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(undefined), 10000)
    return () => clearTimeout(t)
  }, [undo])
  useEffect(() => {
    if (inserting)
      root.current
        ?.querySelector(".new-topic-bar input")
        ?.scrollIntoView?.({ block: "nearest" })
  }, [inserting])
  function revealDate(id: UUID) {
    requestAnimationFrame(() => {
      const key = document
        .getElementById("journal-entry-" + id)
        ?.querySelector<HTMLButtonElement>(".journal-date-key")
      key?.focus({ preventScroll: true })
      key?.scrollIntoView?.({ block: "nearest" })
    })
  }
  function apply(change: () => State) {
    try {
      const after = change()
      if (after !== state) {
        replace(after)
        setUndo({ before: state, after })
        onStatus("")
      }
    } catch (e) {
      onStatus((e as Error).message, true)
    }
    setMenu(undefined)
  }
  function drop(target: UUID) {
    const item = drag.current
    drag.current = null
    setOver(undefined)
    if (!item || item.id === target) return
    if (item.kind === "topic")
      apply(() =>
        organize(
          state,
          project,
          ids,
          item.id,
          target === project
            ? order[0]
            : order.indexOf(item.id) < order.indexOf(target)
              ? order[order.indexOf(target) + 1]
              : target,
        ),
      )
    else apply(() => relocate(state, project, item.id, target))
  }
  function dropBefore(before: UUID | "end") {
    const item = drag.current
    drag.current = null
    setOver(undefined)
    if (item?.kind !== "topic" || item.id === before) return
    const next = before === "end" ? undefined : before
    if (order[order.indexOf(item.id) + 1] === next) return
    apply(() => organize(state, project, ids, item.id, next))
  }
  function handle(item: Drag, title: string) {
    return (
      <button
        type="button"
        className="drag-key"
        draggable
        aria-label={title + " verplaatsen"}
        title="Verplaatsen"
        onClick={() => setMenu(menu === item.id ? undefined : item.id)}
        onDragStart={(e) => {
          drag.current = item
          e.dataTransfer.setData("application/x-olv-id", item.id)
          e.dataTransfer.effectAllowed = "move"
        }}
        onDragEnd={() => {
          drag.current = null
          setOver(undefined)
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== "mouse") {
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = item
          }
        }}
        onPointerMove={(e) => {
          if (e.pointerType !== "mouse" && drag.current) {
            const el = document
              .elementFromPoint(e.clientX, e.clientY)
              ?.closest<HTMLElement>("[data-target]")
            setOver(el?.dataset.target as UUID | undefined)
            if (e.clientY < 90 || e.clientY > innerHeight - 90)
              window.scrollBy(0, e.clientY < 90 ? -24 : 24)
          }
        }}
        onPointerCancel={(e) => {
          // Native mouse dragging cancels the pointer stream after dragstart.
          if (e.pointerType === "mouse") return
          drag.current = null
          setOver(undefined)
        }}
        onPointerUp={(e) => {
          if (e.pointerType !== "mouse") {
            const el = document.elementFromPoint(e.clientX, e.clientY)
            const gap = el?.closest<HTMLElement>("[data-before]")
            const to = el?.closest<HTMLElement>("[data-target]")?.dataset.target
            if (drag.current?.kind === "topic" && gap?.dataset.before)
              dropBefore(gap.dataset.before as UUID | "end")
            else if (to && (to === project || order.includes(to as UUID)))
              drop(to as UUID)
            else {
              drag.current = null
              setOver(undefined)
            }
          }
        }}
      >
        ⠿
      </button>
    )
  }
  function schedule(source: UUID, entry?: JournalEntryView, reason = "") {
    if (entry?.type === "action") {
      if (isJournalClosed(entry)) {
        onStatus("Alleen open acties kunnen op de agenda.", true)
        return
      }
      onSchedule({
        objectType: "Action",
        objectId: entry.id,
        sourceLabel: entry.content,
      })
    } else {
      const topic = state.indices.topicById.get(source)
      onSchedule({
        objectType: source === project ? "Project" : "Topic",
        objectId: source,
        sourceLabel: topic
          ? topic.code + " " + topic.title
          : w.project.code + " · " + w.project.title,
        initialReason: entry?.content ?? reason,
        ...(entry ? { contributionId: entry.id } : {}),
      })
    }
    setMenu(undefined)
  }
  function controls(
    item: Drag,
    source: UUID,
    reason = "",
    entry?: JournalEntryView,
  ) {
    if (menu !== item.id) return null
    const index = order.indexOf(source)
    return (
      <div className="move-box">
        {item.kind === "topic" ? (
          <>
            <button
              disabled={index <= 0}
              onClick={() =>
                apply(() =>
                  organize(state, project, ids, item.id, order[index - 1]),
                )
              }
            >
              Omhoog
            </button>
            <button
              disabled={index === order.length - 1}
              onClick={() =>
                apply(() =>
                  organize(state, project, ids, item.id, order[index + 2]),
                )
              }
            >
              Omlaag
            </button>
          </>
        ) : (
          <select
            aria-label="Verplaatsen naar"
            value=""
            onChange={(e) => {
              drag.current = item
              drop(e.target.value as UUID)
            }}
          >
            <option value="" disabled>
              Verplaatsen naar…
            </option>
            {all
              .filter((x) => x !== source)
              .map((x) => (
                <option key={x} value={x}>
                  {x === project
                    ? "T-000 · Algemeen"
                    : state.indices.topicById.get(x)?.title}
                </option>
              ))}
          </select>
        )}
        <button
          onClick={() => {
            schedule(source, entry, reason)
          }}
        >
          Agenderen
        </button>
        <button
          onClick={async () => {
            try {
              const url = new URL(location.href)
              url.hash =
                "/projects/" +
                project +
                "/journal?" +
                (source === project ? "" : "topicId=" + source) +
                (item.kind === "entry" ? "&entryId=" + item.id : "")
              await navigator.clipboard.writeText(url.href)
              onStatus("Link gekopieerd")
            } catch {
              onStatus("Kopiëren mislukt", true)
            }
            setMenu(undefined)
          }}
        >
          Kopieer link
        </button>
        <button onClick={() => setMenu(undefined)}>Sluiten</button>
      </div>
    )
  }
  function gap(before: UUID | "end") {
    if (filtered && inserting !== before) return null
    return inserting === before ? (
      <form
        className="new-topic-bar"
        onSubmit={(e) => {
          e.preventDefault()
          try {
            const title = String(new FormData(e.currentTarget).get("title"))
            const result = service.createTopic(state, project, title)
            const id = result.record!.id
            replace(
              organize(
                result.state,
                project,
                [...ids, id],
                id,
                before === "end" ? undefined : before,
              ),
            )
            insert(null)
            onStatus("Topic toegevoegd")
            requestAnimationFrame(() =>
              document
                .querySelector<HTMLElement>(
                  '[data-target="' + id + '"] textarea',
                )
                ?.focus(),
            )
          } catch (e) {
            onStatus((e as Error).message, true)
          }
        }}
      >
        <input
          name="title"
          autoFocus
          aria-label="Titel nieuw topic"
          placeholder="Titel nieuw topic"
          required
          onKeyDown={(e) => {
            if (e.key === "Escape") insert(null)
          }}
        />
        <button>Topic toevoegen</button>
        <button type="button" onClick={() => insert(null)}>
          Annuleren
        </button>
      </form>
    ) : (
      <button
        className="add-gap"
        data-before={before}
        onDragOver={(e) => {
          if (drag.current?.kind === "topic") {
            e.preventDefault()
            setOver(undefined)
          }
        }}
        onDrop={(e) => {
          if (drag.current?.kind === "topic") {
            e.preventDefault()
            dropBefore(before)
          }
        }}
        type="button"
        aria-label={
          before === "end"
            ? "+ Nieuw topic"
            : "Nieuw topic vóór " + state.indices.topicById.get(before)?.title
        }
        title="Nieuw topic"
        onClick={() => insert(before)}
      >
        <span>＋</span>
      </button>
    )
  }
  function block(model?: ProjectJournalTopic) {
    const t = model?.topic ?? {
      id: project,
      title: "Algemene projectopvolging",
      priority: "Normaal" as const,
    }
    const id = t.id,
      system = id === project,
      closed = !!model && model.topic.status !== "Open"
    const selected = selection?.topicId === id
    const collapsed =
      visibleFold.has(id) && !selected && source?.objectId !== id && over !== id
    const code = model ? topicDisplayId(model.topic) : "T-000"
    const matches = (code + " " + t.title).toLocaleLowerCase("nl").includes(q)
    const topicMatch =
      matches &&
      (!mode || mode === "topics") &&
      byStatus(closed) &&
      (!system || !filtered || (!status && !mode))
    const entries = (model?.entries ?? w.projectEntries).filter(
      (e) =>
        (matches || e.content.toLocaleLowerCase("nl").includes(q)) &&
        (!mode || e.type === mode || e.source.journalKindId === mode) &&
        byStatus(isJournalClosed(e)),
    )
    entries.sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt),
    )
    const files = docs.filter(
      (f) =>
        f.objectId === id &&
        !mode &&
        !status &&
        (matches || f.title.toLocaleLowerCase("nl").includes(q)),
    )
    if (
      !entries.length &&
      !files.length &&
      !topicMatch &&
      !drafts.includes(id) &&
      inserting !== id
    )
      return null
    const count = entries.filter(
      (e) => e.type === "action" && !isJournalClosed(e),
    ).length
    const topicItem: Drag = { id, kind: "topic" }
    function entryWrap(
      key: UUID,
      title: string,
      children: ReactNode,
      entry?: JournalEntryView,
    ) {
      const item: Drag = { id: key, kind: "entry" }
      return (
        <div
          key={key}
          className={
            "entry-wrap" +
            (key === sourceId ? " is-source" : "") +
            (undo?.after === state && undo?.dated === key
              ? " date-updated"
              : "")
          }
        >
          {!closed && handle(item, title)}
          {children}
          {controls(item, id, title, entry)}
        </div>
      )
    }
    return (
      <div key={id} className="topic-block">
        {!closed && !system && gap(id)}
        <section
          data-target={id}
          className={
            "journal-topic" +
            (over === id ? " is-over" : "") +
            (selected ? " has-selection" : "")
          }
          aria-label={t.title}
          onDragOver={(e) => {
            if (!closed && drag.current) {
              e.preventDefault()
              if (over !== id) setOver(id)
            }
          }}
          onDrop={(e) => {
            if (!closed && drag.current) {
              e.preventDefault()
              drop(id)
            }
          }}
        >
          <header className="topic-line-head">
            {filtered &&
            !entries.length &&
            !files.length &&
            !drafts.includes(id) &&
            !selected ? (
              <span className="topic-fold" aria-hidden="true" />
            ) : (
              <button
                className="topic-fold"
                aria-expanded={!collapsed}
                aria-label={collapsed ? "Topic uitklappen" : "Topic inklappen"}
                onClick={() => {
                  const next = new Set(visibleFold)
                  if (collapsed) next.delete(id)
                  else {
                    next.add(id)
                    if (selected) onSelect(undefined)
                  }
                  collapse(next)
                }}
              >
                {collapsed ? "›" : "⌄"}
              </button>
            )}
            <button
              className="journal-topic__header"
              onClick={(event) =>
                system
                  ? event.currentTarget
                      .closest("section")
                      ?.querySelector<HTMLElement>(
                        ".journal-composer .journal-input :is(textarea,[contenteditable])",
                      )
                      ?.focus()
                  : onSelect({ kind: "topic", topicId: id })
              }
            >
              <span className="journal-topic__identity">
                <strong>{code}</strong>
                <b>{t.title}</b>
              </span>
            </button>
            {closed && <small>{model?.topic.status}</small>}
            {!!count && <small>{count} open</small>}
            {model && (
              <button
                className="topic-status"
                disabled={drafts.includes(id)}
                title={closed ? "Topic heropenen" : "Topic afsluiten"}
                aria-label={
                  (closed ? "Topic heropenen: " : "Topic afsluiten: ") + t.title
                }
                onClick={() =>
                  apply(
                    () =>
                      service.editTopic(state, id, {
                        ...model.topic,
                        status: closed ? "Open" : "Afgesloten",
                      }).state,
                  )
                }
              >
                {closed ? "↺" : <KindIcon kind="open" />}
              </button>
            )}
            {!closed && (
              <button
                className="journal-calendar"
                title="Bespreken op overleg"
                aria-label={"Agenderen: " + t.title}
                onClick={() => schedule(id)}
              >
                <KindIcon kind="calendar" />
              </button>
            )}
            {!system && !closed && (
              <>
                <button
                  className="pin-key"
                  aria-label={
                    (pins.has(id) ? "Losmaken " : "Vastzetten ") + t.title
                  }
                  aria-pressed={pins.has(id)}
                  onClick={() =>
                    apply(() =>
                      organize(
                        state,
                        project,
                        ids,
                        id,
                        undefined,
                        !pins.has(id),
                      ),
                    )
                  }
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="16"
                    height="16"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    fill={pins.has(id) ? "currentColor" : "none"}
                  >
                    <path d="M7 3h10l-2 2v6l4 4H5l4-4V5ZM12 15v7" />
                  </svg>
                </button>
                {handle(topicItem, t.title)}
              </>
            )}
          </header>
          {controls(topicItem, id)}
          <div hidden={collapsed}>
            {entries.map((e) =>
              entryWrap(
                e.id,
                e.content,
                <JournalEntryRow
                  entry={e}
                  topicId={id}
                  selected={
                    selection?.kind === "entry" && selection.entryId === e.id
                  }
                  onDate={(date) => {
                    const before = useAppStore.getState().session!.state
                    const after = service.setJournalDate(
                      before,
                      e.id,
                      date,
                    ).state
                    if (after !== before) {
                      replace(after)
                      onStatus("")
                      setUndo({
                        before,
                        after,
                        dated: e.id,
                        message:
                          "Journaaldatum gewijzigd naar " +
                          formatLocalDate(date),
                      })
                    }
                    revealDate(e.id)
                  }}
                  onSelect={onSelect}
                  onMutation={onStatus}
                  {...(!(e.type === "action" && isJournalClosed(e))
                    ? { onSchedule: () => schedule(id, e) }
                    : {})}
                />,
                e,
              ),
            )}
            {files.map((f) =>
              entryWrap(
                f.id,
                f.title,
                <div className="doc-row" id={"journal-entry-" + f.id}>
                  <RecordInspectorTrigger type="evidence" id={f.id}>
                    {f.title}
                  </RecordInspectorTrigger>
                  <Photos id={f.id} />
                </div>,
              ),
            )}
            {!closed &&
              (system || !filtered || selected || drafts.includes(id)) && (
                <TopicComposer
                  project={project}
                  topic={{ topic: t }}
                  onMutation={onStatus}
                />
              )}
          </div>
        </section>
      </div>
    )
  }
  const rows = [block(), ...active.map(block)].filter(Boolean)
  const closed = w.closedTopics.map(block).filter(Boolean)
  return (
    <main
      className="project-journal journal-board"
      ref={root}
      aria-label="Projectjournaal"
    >
      <UnsavedFormDialog blocker={blocker} />
      {undo && undo.after === state && (
        <div className="board-undo">
          {undo.message && <span role="status">{undo.message}</span>}
          <button
            type="button"
            onClick={() => {
              replace(undo.before)
              if (undo.dated) revealDate(undo.dated)
              setUndo(undefined)
            }}
          >
            Ongedaan maken
          </button>
        </div>
      )}
      <div className="board-search journal-filters">
        <div role="group" aria-label="Status filteren">
          {(
            [
              ["", "Alles"],
              ["open", "Openstaand"],
              ["closed", "Afgesloten"],
            ] as const
          ).map(([key, title]) => (
            <button
              key={key}
              aria-pressed={status === key}
              onClick={() => setStatus(key)}
            >
              {title}
            </button>
          ))}
        </div>
        <select
          aria-label="Bijdragen filteren"
          value={mode}
          onChange={(e) => setMode(e.target.value)}
        >
          <option value="">Alle soorten</option>
          <option value="topics">Topics</option>
          {journalKinds.map((k) => (
            <option key={k} value={k}>
              {labels[k]}
            </option>
          ))}
          {variants.map((v) => (
            <option key={v.id} value={v.id}>
              {v.label}
              {v.archived ? " (archief)" : ""}
            </option>
          ))}
        </select>
        {filtered && (
          <button
            className="reset-journal"
            onClick={() => {
              setStatus("")
              setMode("")
              clearSearch()
              setFilteredFold(undefined)
            }}
          >
            Wis filters
          </button>
        )}
        <button
          className="fold-all"
          onClick={() =>
            collapse(
              visibleFold.size
                ? new Set()
                : new Set([...all, ...w.closedTopics.map((m) => m.topic.id)]),
            )
          }
        >
          {visibleFold.size ? "Alles uitklappen" : "Alles inklappen"}
        </button>
      </div>
      {rows}
      {!rows.length && !closed.length && (
        <p role="status">
          {mode || status
            ? "Geen resultaten voor deze filters."
            : "Geen topics gevonden"}
        </p>
      )}
      {gap("end")}
      {filtered
        ? closed
        : closed.length > 0 && (
            <Collapsible
              className="closed-topics"
              open={
                w.closedTopics.some(
                  (m) =>
                    m.topic.id === selection?.topicId ||
                    m.topic.id === source?.objectId,
                )
                  ? true
                  : undefined
              }
              summary="Historiek"
              title={closed.length + " gesloten topics"}
            >
              {closed}
            </Collapsible>
          )}
    </main>
  )
}
