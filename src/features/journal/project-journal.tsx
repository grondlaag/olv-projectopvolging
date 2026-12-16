import { OptionalField } from "../custom-fields/native-fields"
import { ActorSwitcher } from "../../design-system/components/actor-switcher"
import {
  draftKey,
  emptyDraft,
  type JournalDraft,
} from "../../application/services/journal-draft"
import { useRef, useState, type KeyboardEvent } from "react"
import type {
  JournalEntryType,
  JournalEntryView,
  ProjectJournalTopic,
} from "../../application/queries"
import {
  journalCommands,
  ProjectJournalService,
} from "../../application/services"
import { useAppStore } from "../../app/state/app-store"
import { Camera, Photos } from "./photo"
import { contribute } from "../../application/services/journal-board"
import { priorities, type LocalDate, type Priority } from "../../domain"
import type { UUID } from "../../domain"
import { todayAsLocalDate, formatLocalDate } from "../../utils"
import { MarkdownContent } from "./markdown-content"
import { Link } from "react-router-dom"
import { RecordInspectorTrigger } from "../record-inspector/record-inspector-controller"

export type JournalSelection =
  | { kind: "topic"; topicId: UUID }
  | { kind: "entry"; entryId: UUID; topicId: UUID }

const journalService = new ProjectJournalService()

export const journalTypeLabels: Record<JournalEntryType, string> = {
  update: "Update",
  action: "Actie",
  decision_request: "Beslissing nodig",
  decision: "Beslissing",
}

export function topicDisplayId(topic: ProjectJournalTopic["topic"]): string {
  const match = /(?:TOP|T)-(\d+)$/i.exec(topic.code)
  return match ? `T-${match[1]!.padStart(3, "0")}` : topic.code
}

function dateParts(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return { day: value.slice(0, 10), time: "" }
  return {
    day: new Intl.DateTimeFormat("nl-BE", {
      day: "2-digit",
      month: "short",
    })
      .format(date)
      .replace(".", ""),
    time: new Intl.DateTimeFormat("nl-BE", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date),
  }
}

export function JournalEntryRow({
  entry,
  topicId,
  selected,
  onSelect,
  onMutation,
  meetingId,
}: {
  entry: JournalEntryView
  topicId: UUID
  selected: boolean
  onSelect: (selection: JournalSelection) => void
  onMutation: (message: string, error?: boolean) => void
  meetingId?: UUID
}) {
  const [editing, setEditing] = useState(false)
  const [typeMenuOpen, setTypeMenuOpen] = useState(false)
  const [full, setFull] = useState(false)
  const long =
    entry.content.length > 520 || entry.content.split("\n").length > 9
  const notes = useAppStore((s) =>
    s.session?.state.indices.updatesByObject.get("Action:" + entry.id),
  )
  const [content, setContent] = useState(entry.content)
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const date = dateParts(entry.createdAt)
  const effective = dateParts(entry.date + "T12:00:00")
  const pending = entry.requestStatus === "pending"
  const late =
    entry.dueDate &&
    entry.dueDate < todayAsLocalDate() &&
    entry.status !== "Afgerond" &&
    entry.status !== "Geannuleerd" &&
    (entry.type === "action" || pending)
  const save = () => {
    if (content.trim() === entry.content.trim()) {
      setEditing(false)
      return
    }
    try {
      const result = journalService.editEntry(
        useAppStore.getState().session!.state,
        entry.id,
        {
          content,
          ...(entry.status ? { status: entry.status } : {}),
          ...(entry.owner ? { ownerActorId: entry.owner.id } : {}),
          ...(entry.dueDate ? { dueDate: entry.dueDate } : {}),
          ...(entry.priority ? { priority: entry.priority } : {}),
        },
      )
      replaceDomainState(result.state)
      onMutation("Opgeslagen")
      setEditing(false)
    } catch (error) {
      onMutation(
        error instanceof Error ? error.message : "Opslaan mislukt",
        true,
      )
    }
  }
  const changeType = (targetType: JournalEntryType) => {
    try {
      const previous = useAppStore.getState().session!.state
      const result = journalService.convertEntry(previous, entry.id, targetType)
      replaceDomainState(
        meetingId
          ? journalService.captureMeetingChanges(
              previous,
              result.state,
              meetingId,
            )
          : result.state,
      )
      onMutation(result.message)
    } catch (error) {
      onMutation(
        error instanceof Error ? error.message : "Type wijzigen mislukt",
        true,
      )
    }
  }
  const complete = () => {
    if (entry.type !== "action") return
    try {
      const result = journalService.completeAction(
        useAppStore.getState().session!.state,
        entry.id,
      )
      replaceDomainState(result.state)
      onMutation(result.message)
    } catch (error) {
      onMutation(
        error instanceof Error ? error.message : "Actie afronden mislukt",
        true,
      )
    }
  }
  const toggleUpdateCompleted = () => {
    if (entry.type !== "update") return
    try {
      const result = journalService.setUpdateCompleted(
        useAppStore.getState().session!.state,
        entry.id,
        !entry.completed,
      )
      replaceDomainState(result.state)
      onMutation(result.message)
    } catch (error) {
      onMutation(
        error instanceof Error ? error.message : "Update afsluiten mislukt",
        true,
      )
    }
  }
  const select = () => onSelect({ kind: "entry", entryId: entry.id, topicId })

  return (
    <article
      id={`journal-entry-${entry.id}`}
      role="button"
      aria-pressed={selected}
      aria-label={entry.content}
      className={`journal-entry journal-entry--${entry.type}${selected ? " is-selected" : ""}${entry.status === "Afgerond" || entry.completed ? " is-completed" : ""}`}
      tabIndex={0}
      onClick={(event) => {
        if (
          (event.target as HTMLElement).closest(
            "button, a, input, select, textarea",
          )
        )
          return
        select()
      }}
      onKeyDown={(event) => {
        if (
          (event.key === "Enter" || event.key === " ") &&
          event.target === event.currentTarget
        ) {
          event.preventDefault()
          select()
        }
      }}
    >
      <time
        dateTime={entry.date}
        title={
          "Ingevoerd op " +
          formatLocalDate(entry.createdAt.slice(0, 10)) +
          " · " +
          date.time
        }
        className="journal-entry__date"
      >
        <strong>{effective.day}</strong>
        {effective.day === date.day && <span>{date.time}</span>}
      </time>
      <span className="journal-entry__timeline" aria-hidden="true">
        <span />
      </span>
      <div className="journal-entry__content">
        {entry.type === "action" && !meetingId ? (
          <button
            type="button"
            className="journal-entry__label journal-entry__label--action"
            onClick={complete}
            disabled={
              entry.status === "Afgerond" || entry.status === "Geannuleerd"
            }
            aria-label={`Actie ${entry.content} voltooien`}
            title={entry.status}
          >
            Actie
          </button>
        ) : entry.type !== "update" ? (
          <span
            className={`journal-entry__label journal-entry__label--${entry.type}`}
          >
            {entry.type === "decision"
              ? "✓ "
              : entry.type === "action"
                ? "↗ "
                : "△ "}
            {entry.type === "decision_request" && !pending
              ? "Vraag afgehandeld"
              : journalTypeLabels[entry.type]}
          </span>
        ) : null}
        {editing ? (
          <textarea
            autoFocus
            aria-label="Inhoud bewerken"
            rows={Math.max(3, content.split("\n").length)}
            value={content}
            onClick={(event) => event.stopPropagation()}
            onChange={(event) => setContent(event.target.value)}
            onBlur={save}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault()
                setContent(entry.content)
                setEditing(false)
              }
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault()
                save()
              }
            }}
          />
        ) : (
          <>
            <MarkdownContent>
              {long && !full
                ? entry.content
                    .slice(0, 420)
                    .split("\n")
                    .slice(0, 7)
                    .join("\n") + "…"
                : entry.content}
            </MarkdownContent>
            {long && (
              <button type="button" onClick={() => setFull(!full)}>
                {full ? "Inklappen" : "Lees verder"}
              </button>
            )}
            {entry.type === "action" &&
              notes
                ?.filter((x) => x.audit.active)
                .map((x) => (
                  <p key={x.id}>
                    {x.date} · {x.text}
                  </p>
                ))}
          </>
        )}
        {entry.type === "action" || entry.type === "decision_request" ? (
          <p className="journal-entry__meta">
            <span aria-hidden="true">→</span>{" "}
            {entry.owner ? (
              <RecordInspectorTrigger type="actor" id={entry.owner.id}>
                {entry.owner.displayName}
              </RecordInspectorTrigger>
            ) : (
              "Nog niet toegewezen"
            )}
            {entry.dueDate ? (
              <span className={late ? "due-late" : ""}>
                {" "}
                · tegen {formatLocalDate(entry.dueDate)}
              </span>
            ) : (
              ""
            )}
          </p>
        ) : null}
        <Photos id={entry.id} />
        {entry.meetingLinks
          .filter((link) => link.meeting?.id !== meetingId)
          .map((link) =>
            link.meeting ? (
              <p className="journal-entry__meeting" key={link.meeting.id}>
                <span aria-hidden="true">▣</span>{" "}
                <Link to={`/meetings/${link.meeting.id}`}>
                  {link.meeting.title}
                </Link>{" "}
                · {formatLocalDate(link.meeting.date)}
              </p>
            ) : null,
          )}
      </div>
      <div
        className="journal-entry__actions"
        onClick={(event) => event.stopPropagation()}
      >
        {meetingId && entry.type === "action" && entry.status !== "Afgerond" ? (
          <button
            type="button"
            onClick={complete}
            aria-label={`Actie ${entry.content} voltooien`}
            title="Actie voltooien"
          >
            ✓
          </button>
        ) : null}
        {entry.type === "update" ? (
          <button
            type="button"
            onClick={toggleUpdateCompleted}
            aria-label={`${entry.completed ? "Update heropenen" : "Update afsluiten"}: ${entry.content}`}
            title={entry.completed ? "Update heropenen" : "Update afsluiten"}
          >
            {entry.completed ? "↺" : "✓"}
          </button>
        ) : null}
        <button
          type="button"
          aria-label={`Inhoud van ${entry.content} bewerken`}
          onClick={() => setEditing(true)}
          title="Markdown bewerken"
        >
          ✎
        </button>
        <div className="journal-type-menu">
          <button
            type="button"
            aria-label={`Type van ${entry.content} wijzigen`}
            aria-haspopup="menu"
            aria-expanded={typeMenuOpen}
            title="Type wijzigen"
            onClick={() => setTypeMenuOpen((open) => !open)}
          >
            ⋯
          </button>
          {typeMenuOpen ? (
            <div role="menu" className="journal-type-menu__items">
              {Object.entries(journalTypeLabels).map(([value, label]) => (
                <button
                  type="button"
                  role="menuitem"
                  key={value}
                  onClick={() => {
                    setTypeMenuOpen(false)
                    changeType(value as JournalEntryType)
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  )
}

export function TopicComposer({
  topic,
  onMutation,
  agendaItemId,
  project,
}: {
  project?: UUID
  topic: {
    topic: Pick<
      ProjectJournalTopic["topic"],
      "id" | "title" | "priority" | "ownerActorId"
    >
  }
  onMutation: (message: string, error?: boolean) => void
  agendaItemId?: UUID
}) {
  const extended = !!(project || agendaItemId)
  const key = draftKey(topic.topic.id, agendaItemId)
  const draft = useAppStore((s) => s.drafts[key] ?? emptyDraft)
  const { value, type, doc, reference, photo } = draft
  const editDraft = useAppStore((s) => s.editDraft)
  const patch = (data: Partial<JournalDraft>) => editDraft(key, data)
  const setValue = (value: string) => patch({ value })
  const chooseType = (type: JournalEntryType, doc = false) => {
    editDraft(key, {
      ...emptyDraft,
      type,
      doc,
      value,
      photo,
      reference,
      actor: type === "action" ? (topic.topic.ownerActorId ?? "") : "",
      deadline: "",
      priority: topic.topic.priority ?? "Normaal",
      current: false,
    })
  }
  const options = useRef<HTMLDivElement>(null)
  const [typeMenuOpen, setTypeMenuOpen] = useState(false)
  const [mentionMenuOpen, setMentionMenuOpen] = useState(false)
  const [preview, setPreview] = useState(false)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const actorRecords = useAppStore(
    (state) => state.session?.state.records.actors,
  )
  const actors = [...(actorRecords ?? [])]
    .filter((actor) => actor.active && actor.audit.active)
    .sort((left, right) =>
      left.displayName.localeCompare(right.displayName, "nl"),
    )
  const command = value.startsWith("/")
    ? value.split(/\s/)[0]!.toLocaleLowerCase("nl")
    : ""
  const suggestions = command
    ? journalCommands.filter((item) => item.command.startsWith(command))
    : []
  const mentionMatch = /(?:^|\s)@([^\s@]*)$/.exec(value)
  const mentionedActors = mentionMatch
    ? actors.filter((actor) =>
        actor.displayName
          .toLocaleLowerCase("nl")
          .includes(mentionMatch[1]!.toLocaleLowerCase("nl")),
      )
    : actors
  const [askAuthor, setAskAuthor] = useState(false)
  const submit = () => {
    if (!value.trim() && !photo) return
    try {
      const store = useAppStore.getState()
      if (!store.session || store.drafts[key] !== draft) return
      const state = store.session.state
      if (!state.records.config[0]?.currentActorId) {
        setAskAuthor(true)
        return
      }
      if (
        agendaItemId ||
        (project &&
          (!value.startsWith("/") ||
            photo ||
            doc ||
            project === topic.topic.id))
      ) {
        const opt = (key: string) =>
          options.current?.querySelector<HTMLInputElement | HTMLSelectElement>(
            '[name="' + key + '"]',
          )?.value
        const slash =
          /^\/(a|actie|b|besluit|beslissing|v|beslissing-nodig|d|document|update)\s+(.+)$/s.exec(
            value,
          )
        const shorthand: Record<string, JournalEntryType | "document"> = {
          a: "action",
          actie: "action",
          b: "decision",
          besluit: "decision",
          beslissing: "decision",
          v: "decision_request",
          "beslissing-nodig": "decision_request",
          d: "document",
          document: "document",
          update: "update",
        }
        if (agendaItemId && value.startsWith("/") && !slash)
          throw Error(
            "Gebruik /update, /actie, /besluit, /beslissing-nodig of /document met tekst.",
          )
        const next = contribute(
          state,
          project,
          topic.topic.id,
          doc ? "document" : slash ? shorthand[slash[1]!]! : type,
          slash?.[2] || value.trim() || "Foto",
          {
            agendaItemId,
            actor:
              (opt("actor") as UUID) ||
              (slash && shorthand[slash[1]!] === "action" && type !== "action"
                ? topic.topic.ownerActorId
                : undefined),
            deadline: (opt("deadline") as LocalDate) || undefined,
            priority: (opt("priority") ||
              topic.topic.priority ||
              "Normaal") as Priority,
            reference,
            photo,
            current: !!options.current?.querySelector("input:checked"),
          },
        )
        replaceDomainState(next, key)
      } else {
        const result = value.startsWith("/")
          ? journalService.executeComposer(state, topic.topic.id, value)
          : journalService.addEntry(state, topic.topic.id, type, value)
        replaceDomainState(result.state, key)
      }
      setPreview(false)
      setMentionMenuOpen(false)
      onMutation("Bijdrage toegevoegd")
      if (extended) textareaRef.current?.focus()
    } catch (error) {
      onMutation(
        error instanceof Error ? error.message : "Toevoegen mislukt",
        true,
      )
    }
  }
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (extended && event.key === "Escape") {
      if ((!value && !photo && !reference) || confirm("Concept verwijderen?")) {
        editDraft(key, null)
        setPreview(false)
        setMentionMenuOpen(false)
        setTypeMenuOpen(false)
        textareaRef.current?.blur()
      }
      return
    }
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault()
      submit()
    }
  }
  const insertToken = (token: string) => {
    const textarea = textareaRef.current
    const start = textarea?.selectionStart ?? value.length
    const end = textarea?.selectionEnd ?? value.length
    setValue(`${value.slice(0, start)}${token}${value.slice(end)}`)
    requestAnimationFrame(() => {
      textarea?.focus()
      textarea?.setSelectionRange(start + token.length, start + token.length)
    })
  }
  const wrapSelection = (before: string, after = before) => {
    const textarea = textareaRef.current
    if (!textarea) return
    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const selected = value.slice(start, end) || "tekst"
    setValue(
      `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`,
    )
    requestAnimationFrame(() => {
      textarea.focus()
      textarea.setSelectionRange(
        start + before.length,
        start + before.length + selected.length,
      )
    })
  }
  const appendToken = (token: string) => {
    const separator = value && !value.endsWith(" ") ? " " : ""
    const nextValue = `${value}${separator}${token}`
    setValue(nextValue)
    requestAnimationFrame(() => {
      textareaRef.current?.focus()
      textareaRef.current?.setSelectionRange(nextValue.length, nextValue.length)
    })
  }
  const openMentions = () => {
    appendToken("@")
    setMentionMenuOpen(true)
  }
  const insertMention = (displayName: string) => {
    const at = value.lastIndexOf("@")
    const nextValue =
      at >= 0
        ? `${value.slice(0, at)}@${displayName} `
        : `${value}${value && !value.endsWith(" ") ? " " : ""}@${displayName} `
    setValue(nextValue)
    const actor = actors.find((a) => a.displayName === displayName)
    const owner =
      options.current?.querySelector<HTMLSelectElement>("select[name=actor]")
    if (actor && owner) patch({ actor: actor.id })
    setMentionMenuOpen(false)
    requestAnimationFrame(() => {
      textareaRef.current?.focus()
      textareaRef.current?.setSelectionRange(nextValue.length, nextValue.length)
    })
  }
  return (
    <div className="journal-composer" data-draft={draft !== emptyDraft}>
      {askAuthor && (
        <ActorSwitcher
          contribution={{
            place: () => {
              setAskAuthor(false)
              submit()
            },
            cancel: () => {
              setAskAuthor(false)
              textareaRef.current?.focus()
            },
          }}
        />
      )}
      <textarea
        ref={textareaRef}
        rows={Math.min(
          14,
          value
            .split("\n")
            .reduce((n, s) => n + Math.max(1, Math.ceil(s.length / 72)), 0),
        )}
        value={value}
        aria-label={`Nieuwe bijdrage aan ${topic.topic.title}`}
        placeholder={
          extended
            ? "＋ Schrijf een bijdrage…"
            : "Schrijf een update, actie of beslissing..."
        }
        onChange={(event) => {
          const nextValue = event.target.value
          if (extended && /^\/[abvd] $/.test(nextValue)) {
            chooseType(
              nextValue === "/a "
                ? "action"
                : nextValue === "/b "
                  ? "decision"
                  : nextValue === "/v "
                    ? "decision_request"
                    : "update",
              nextValue === "/d ",
            )
            setValue("")
            return
          }
          setValue(nextValue)
          setMentionMenuOpen(/(?:^|\s)@[^\s@]*$/.test(nextValue))
          setPreview(false)
        }}
        onKeyDown={onKeyDown}
      />
      <div className="journal-composer__controls">
        <div className="journal-type-menu journal-type-menu--composer">
          <button
            type="button"
            aria-label="Soort bijdrage"
            aria-haspopup="menu"
            aria-expanded={typeMenuOpen}
            title="Soort bijdrage kiezen"
            onClick={() => setTypeMenuOpen((open) => !open)}
          >
            {doc ? "Document" : journalTypeLabels[type]}⌄
          </button>
          {typeMenuOpen ? (
            <div role="menu" className="journal-type-menu__items">
              {Object.entries(journalTypeLabels).map(([value, label]) => (
                <button
                  type="button"
                  role="menuitem"
                  key={value}
                  onClick={() => {
                    chooseType(value as JournalEntryType)
                    textareaRef.current?.focus()
                    setTypeMenuOpen(false)
                  }}
                >
                  {label}
                </button>
              ))}
              {extended && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    chooseType("update", true)
                    setTypeMenuOpen(false)
                    textareaRef.current?.focus()
                  }}
                >
                  Document
                </button>
              )}
            </div>
          ) : null}
        </div>
        {extended && <Camera photo={photo} set={(photo) => patch({ photo })} />}
        <button
          type="button"
          onClick={openMentions}
          aria-label="Persoon vermelden"
          title="Persoon vermelden"
        >
          @
        </button>
        <button
          type="button"
          onClick={() => appendToken("#")}
          aria-label="Tag toevoegen"
          title="Tag toevoegen"
        >
          #
        </button>
        <button
          type="button"
          onClick={() => appendToken("[bijlage](https://)")}
          aria-label="Bijlagelink toevoegen"
          title="Bijlagelink toevoegen"
        >
          ↗
        </button>
        <button
          type="button"
          onClick={submit}
          aria-label="Bijdrage toevoegen"
          title="Bijdrage toevoegen"
        >
          →
        </button>
      </div>
      {extended && (
        <div
          className="contribution-options"
          ref={options}
          key={type + (doc ? "doc" : "")}
        >
          {doc ? (
            <input
              aria-label="Bestandsverwijzing"
              placeholder="URL of bestandspad"
              value={reference}
              onChange={(e) => patch({ reference: e.target.value })}
            />
          ) : (
            <>
              {type !== "update" && (
                <label>
                  {type === "action"
                    ? "Eigenaar"
                    : type === "decision"
                      ? "Beslist door"
                      : "Gevraagd aan"}{" "}
                  <select
                    name="actor"
                    value={
                      draft.actor ??
                      (type === "action"
                        ? (topic.topic.ownerActorId ?? "")
                        : "")
                    }
                    onChange={(e) => patch({ actor: e.target.value })}
                  >
                    <option value="">
                      {type === "decision_request"
                        ? "Niet toegewezen"
                        : "Huidige gebruiker"}
                    </option>
                    {actors.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.displayName}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {(type === "action" || type === "decision_request") && (
                <OptionalField
                  entity={type === "action" ? "actions" : "other"}
                  name="deadline"
                >
                  <label>
                    Tegen{" "}
                    <input
                      type="date"
                      name="deadline"
                      value={draft.deadline ?? ""}
                      onChange={(e) => patch({ deadline: e.target.value })}
                    />
                  </label>
                </OptionalField>
              )}
              {type === "action" && (
                <OptionalField entity="actions" name="priority">
                  <label>
                    Prioriteit{" "}
                    <select
                      name="priority"
                      value={
                        draft.priority ?? topic.topic.priority ?? "Normaal"
                      }
                      onChange={(e) => patch({ priority: e.target.value })}
                    >
                      {priorities.map((p) => (
                        <option key={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                </OptionalField>
              )}
              {type === "update" && project === topic.topic.id && (
                <label>
                  <input
                    type="checkbox"
                    name="current"
                    checked={!!draft.current}
                    onChange={(e) => patch({ current: e.target.checked })}
                  />{" "}
                  Actuele stand bijwerken
                </label>
              )}
            </>
          )}
        </div>
      )}
      <div className="journal-markdown-toolbar" aria-label="Markdown opmaak">
        <button
          type="button"
          onClick={() => wrapSelection("**")}
          aria-label="Vet"
          title="Vet (**tekst**)"
        >
          <strong>B</strong>
        </button>
        <button
          type="button"
          onClick={() => wrapSelection("*")}
          aria-label="Cursief"
          title="Cursief (*tekst*)"
        >
          <em>I</em>
        </button>
        <button
          type="button"
          onClick={() => insertToken("\n- ")}
          aria-label="Opsomming"
          title="Opsomming"
        >
          •
        </button>
        <button
          type="button"
          onClick={() => insertToken("\n- [ ] ")}
          aria-label="Checklist"
          title="Checklist"
        >
          ☐
        </button>
        <button
          type="button"
          onClick={() => wrapSelection("`")}
          aria-label="Inline code"
          title="Inline code"
        >
          &lt;/&gt;
        </button>
        <button
          type="button"
          onClick={() => wrapSelection("[", "](https://)")}
          aria-label="Markdownlink"
          title="Link invoegen"
        >
          🔗
        </button>
        <button
          type="button"
          onClick={() => setPreview((shown) => !shown)}
          aria-pressed={preview}
          title="Markdownvoorbeeld tonen"
        >
          {preview ? "Schrijven" : "Voorbeeld"}
        </button>
        {(value || photo || reference) && <DraftStatus />}
      </div>
      {preview ? (
        <div
          className="journal-composer__preview"
          aria-label="Markdownvoorbeeld"
        >
          <MarkdownContent>{value || "Nog geen inhoud."}</MarkdownContent>
        </div>
      ) : null}
      {suggestions.length ? (
        <div
          className="journal-command-list"
          role="listbox"
          aria-label="Journaalcommando's"
        >
          {suggestions.map((item) => (
            <button
              key={item.command}
              type="button"
              onClick={() => setValue(`${item.command} `)}
            >
              <strong>{item.command}</strong>
              <span>{item.description}</span>
            </button>
          ))}
        </div>
      ) : null}
      {mentionMenuOpen && mentionedActors.length ? (
        <div
          className="journal-mention-list"
          role="listbox"
          aria-label="Actoren vermelden"
        >
          {mentionedActors.map((actor) => (
            <button
              type="button"
              key={actor.id}
              onClick={() => insertMention(actor.displayName)}
            >
              <strong>{actor.displayName}</strong>
              <span>{actor.role || actor.organization || "Actor"}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function DraftStatus() {
  const status = useAppStore((s) => s.localState)
  return (
    <small
      className="composer-draft"
      title="Kladversie in deze browser. Komt pas na verzending in je journaal en JSON."
    >
      {status === "failed"
        ? "Klad · niet bewaard"
        : status === "saved"
          ? "Klad · lokaal"
          : "Klad"}
    </small>
  )
}
