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
import type { UUID } from "../../domain"
import {
  JournalEntryRow,
  topicDisplayId,
  TopicComposer,
  type JournalSelection,
} from "./project-journal"
import { AgendaSchedulePanel } from "../meetings/agenda-schedule-panel"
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
  onAction,
  query,
  mode,
  onStatus,
}: {
  w: ProjectJournalWorkspace
  selection: JournalSelection | undefined
  onSelect: (s: JournalSelection | undefined) => void
  onAction: (id: UUID) => void
  query: string
  mode: string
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
  const [schedule, setSchedule] = useState<{ source: UUID; reason: string }>()
  const [menu, setMenu] = useState<UUID>()
  const [undo, setUndo] = useState<{ before: State; after: State }>()
  const [drafts, setDrafts] = useState<UUID[]>([])
  const [dirty, setDirty] = useState(false)
  const { blocker } = useUnsavedFormGuard(dirty)
  const root = useRef<HTMLElement>(null)
  const focusContribution = useLocation().state?.focusContribution
  useEffect(() => {
    if (focusContribution)
      root.current
        ?.querySelector<HTMLTextAreaElement>(".journal-composer textarea")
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
  const active = order.map((id) =>
    w.activeTopics.find((t) => t.topic.id === id)!,
  )
  const all = [project, ...order]
  const q = query.toLocaleLowerCase("nl").trim()
  const docs = state.records.evidence.filter(
    (e) =>
      e.audit.active &&
      (e.type === "Document" || !!e.urlOrReference) &&
      ((e.objectType === "Topic" && e.objectId !== project) ||
        (e.objectType === "Project" && e.objectId === project)),
  )
  function collapse(next: Set<UUID>) {
    setFold(next)
    try {
      localStorage.setItem(storage, JSON.stringify([...next]))
    } catch {
      /* Session only */
    }
  }
  useEffect(() => {
    const node = root.current!
    // Keep controls in place through pointer-up when focus leaves a composer.
    function hold() {
      node
        .querySelector(".journal-composer:focus-within")
        ?.setAttribute("data-hold", "")
    }
    function release() {
      node
        .querySelectorAll("[data-hold]")
        .forEach((el) => el.removeAttribute("data-hold"))
    }
    document.addEventListener("pointerdown", hold, true)
    document.addEventListener("click", release, true)
    document.addEventListener("pointercancel", release, true)
    const check = () => {
      setDirty(!!node.querySelector(".new-topic-bar,.journal-entry textarea"))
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
        const input = node.querySelector<HTMLTextAreaElement>(
          ".journal-topic .journal-composer textarea",
        )
        if (input) {
          input.focus()
          if (e.key.toLowerCase() !== "u" && !input.value) {
            const shell = input.closest(".journal-composer")!
            shell
              .querySelector<HTMLButtonElement>('[aria-label="Soort bijdrage"]')
              ?.click()
            requestAnimationFrame(() =>
              Array.from(
                shell.querySelectorAll<HTMLButtonElement>("[role=menuitem]"),
              )
                .find(
                  (el) =>
                    el.textContent ===
                    (e.key.toLowerCase() === "a" ? "Actie" : "Beslissing"),
                )
                ?.click(),
            )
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
      document.removeEventListener("pointerdown", hold, true)
      document.removeEventListener("click", release, true)
      document.removeEventListener("pointercancel", release, true)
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
        onPointerCancel={() => {
          drag.current = null
          setOver(undefined)
        }}
        onPointerUp={(e) => {
          if (e.pointerType !== "mouse") {
            if (over) drop(over)
            else drag.current = null
          }
        }}
      >
        ⠿
      </button>
    )
  }
  function controls(item: Drag, source: UUID, reason = "") {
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
            setSchedule({ source, reason })
            setMenu(undefined)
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
                .querySelector<HTMLTextAreaElement>(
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
      closed = model?.topic.status === "Afgesloten"
    const selected = selection?.topicId === id
    const collapsed =
      fold.has(id) && !selected && source?.objectId !== id && !q && over !== id
    const code = model ? topicDisplayId(model.topic) : "T-000"
    const matches = (code + " " + t.title).toLocaleLowerCase("nl").includes(q)
    const entries = (model?.entries ?? w.projectEntries).filter(
      (e) =>
        (matches || e.content.toLocaleLowerCase("nl").includes(q)) &&
        (mode === "actions"
          ? e.type === "action" &&
            !["Afgerond", "Geannuleerd"].includes(e.status ?? "")
          : mode === "decisions"
            ? e.type === "decision" || e.type === "decision_request"
            : true),
    )
    const files = docs.filter(
      (f) =>
        f.objectId === id &&
        !mode &&
        (matches || f.title.toLocaleLowerCase("nl").includes(q)),
    )
    if (
      !entries.length &&
      !files.length &&
      (!matches || mode) &&
      !drafts.includes(id)
    )
      return null
    const count = entries.filter(
      (e) =>
        e.type === "action" &&
        !["Afgerond", "Geannuleerd"].includes(e.status ?? ""),
    ).length
    const topicItem: Drag = { id, kind: "topic" }
    function entryWrap(key: UUID, title: string, children: ReactNode) {
      const item: Drag = { id: key, kind: "entry" }
      return (
        <div
          key={key}
          className={key === sourceId ? "entry-wrap is-source" : "entry-wrap"}
        >
          {!closed && handle(item, title)}
          {children}
          {controls(item, id, title)}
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
            <button
              className="topic-fold"
              aria-expanded={!collapsed}
              aria-label={collapsed ? "Topic uitklappen" : "Topic inklappen"}
              onClick={() => {
                const next = new Set(fold)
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
            <button
              className="journal-topic__header"
              onClick={() =>
                system
                  ? root.current
                      ?.querySelector<HTMLTextAreaElement>(
                        ".journal-composer textarea",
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
            {!!count && <small>{count} open</small>}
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
                  onSelect={(s) =>
                    system
                      ? e.type === "action"
                        ? onAction(e.id)
                        : setMenu(e.id)
                      : onSelect(s)
                  }
                  onMutation={onStatus}
                />,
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
            {!closed && (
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
      {schedule && (
        <AgendaSchedulePanel
          objectType={schedule.source === project ? "Project" : "Topic"}
          objectId={schedule.source}
          initialReason={schedule.reason}
          sourceLabel={
            schedule.source === project
              ? w.project.title
              : state.indices.topicById.get(schedule.source)!.title
          }
          onClose={() => setSchedule(undefined)}
          onSaved={(msg) => {
            setSchedule(undefined)
            onStatus(msg)
          }}
        />
      )}
      {undo && undo.after === state && (
        <button
          className="board-undo"
          onClick={() => {
            replace(undo.before)
            setUndo(undefined)
          }}
        >
          Ongedaan maken
        </button>
      )}
      <button
        className="fold-all"
        onClick={() => collapse(fold.size ? new Set() : new Set(all))}
      >
        {fold.size ? "Alles uitklappen" : "Alles inklappen"}
      </button>
      {rows}
      {!rows.length && !closed.length && <p>Geen topics gevonden</p>}
      {gap("end")}
      {closed.length > 0 && (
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
