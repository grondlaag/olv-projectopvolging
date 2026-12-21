import { RichTextField, type TextHandle } from "./rich-text-field"
import {
  JournalKindMenu,
  KindIcon,
  useJournalLabels,
  useJournalVariants,
} from "./journal-kind"
import { isJournalClosed } from "../../application/queries/project-journal-query"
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
import {
  journalKinds,
  priorities,
  type LocalDate,
  type Priority,
} from "../../domain"
import type { UUID } from "../../domain"
import { todayAsLocalDate, formatLocalDate } from "../../utils"
import { MarkdownContent } from "./markdown-content"
import { Link } from "react-router-dom"
import { RecordInspectorTrigger } from "../record-inspector/record-inspector-controller"

export type JournalSelection =
  | { kind: "topic"; topicId: UUID }
  | { kind: "entry"; entryId: UUID; topicId: UUID }

const journalService = new ProjectJournalService()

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
  onSchedule,
  onDate,
  meetingId,
}: {
  entry: JournalEntryView
  topicId: UUID
  selected: boolean
  onSelect: (selection: JournalSelection) => void
  onMutation: (message: string, error?: boolean) => void
  onSchedule?: () => void
  onDate?: (date: LocalDate) => void
  meetingId?: UUID
}) {
  const [dateOpen, setDateOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const labels = useJournalLabels()
  const label =
    useJournalVariants().find((v) => v.id === entry.source.journalKindId)
      ?.label ?? labels[entry.type]
  const closed = isJournalClosed(entry)
  const statusText =
    entry.requestStatus === "decided"
      ? entry.resolutionLabel
      : entry.requestStatus === "cancelled"
        ? "Afgesloten zonder besluit"
        : entry.type === "action"
          ? entry.status
          : closed
            ? "Afgesloten"
            : "Openstaand"
  const toggleLabel = label + (closed ? " heropenen" : " afsluiten")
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
      return true
    }
    try {
      const previous = useAppStore.getState().session!.state
      const result = journalService.editEntry(previous, entry.id, {
        content,
        ...(entry.status ? { status: entry.status } : {}),
        ...(entry.owner ? { ownerActorId: entry.owner.id } : {}),
        ...(entry.dueDate ? { dueDate: entry.dueDate } : {}),
        ...(entry.priority ? { priority: entry.priority } : {}),
      })
      replaceDomainState(
        meetingId
          ? journalService.captureMeetingChanges(
              previous,
              result.state,
              meetingId,
            )
          : result.state,
      )
      onMutation("Opgeslagen")
      setEditing(false)
      return true
    } catch (error) {
      onMutation(
        error instanceof Error ? error.message : "Opslaan mislukt",
        true,
      )
      return false
    }
  }
  const changeType = (targetType: JournalEntryType, journalKindId?: UUID) => {
    if (editing && !save()) return
    try {
      const previous = useAppStore.getState().session!.state
      const result = journalService.convertEntry(
        previous,
        entry.id,
        targetType,
        { journalKindId },
      )
      replaceDomainState(
        meetingId
          ? journalService.captureMeetingChanges(
              previous,
              result.state,
              meetingId,
            )
          : result.state,
      )
      if (selected && result.record && result.record.id !== entry.id)
        onSelect({ kind: "entry", entryId: result.record.id, topicId })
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
  const toggleCompleted = () => {
    try {
      const current = useAppStore.getState().session!.state
      const result =
        entry.type === "decision_request"
          ? journalService.editEntry(current, entry.id, {
              content: entry.content,
              decisionRequestStatus: closed ? "pending" : "cancelled",
            })
          : journalService.setUpdateCompleted(current, entry.id, !closed)
      replaceDomainState(result.state)
      onMutation(
        entry.type === "decision_request"
          ? closed
            ? "Vraag heropend"
            : "Vraag afgesloten zonder besluit"
          : result.message,
      )
    } catch (error) {
      onMutation(
        error instanceof Error ? error.message : "Status wijzigen mislukt",
        true,
      )
    }
  }
  function editText() {
    setContent(entry.content)
    setEditing(true)
  }
  const day = (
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
      {meetingId || !onDate ? (
        <strong>{effective.day}</strong>
      ) : (
        <button
          type="button"
          className="journal-date-key"
          aria-label={"Journaaldatum wijzigen: " + formatLocalDate(entry.date)}
          aria-expanded={dateOpen}
          onClick={() => setDateOpen(!dateOpen)}
        >
          <strong>{effective.day}</strong>
        </button>
      )}
      {effective.day === date.day && <span>{date.time}</span>}
    </time>
  )
  const badge = (
    <>
      <span
        className={`journal-entry__label journal-entry__label--${entry.type}`}
      >
        {label}
      </span>
      {closed && <small className="journal-closed">{statusText}</small>}
    </>
  )
  const select = () => onSelect({ kind: "entry", entryId: entry.id, topicId })

  return (
    <article
      id={`journal-entry-${entry.id}`}
      role="button"
      aria-pressed={selected}
      aria-keyshortcuts={meetingId ? undefined : "F2"}
      onDoubleClick={(event) => {
        const target = event.target as HTMLElement
        if (
          !meetingId &&
          !editing &&
          target.closest(".markdown-content") &&
          !target.closest("a,button,input")
        ) {
          event.preventDefault()
          editText()
        }
      }}
      aria-label={entry.content}
      className={`journal-entry journal-entry--${entry.type}${selected ? " is-selected" : ""}${closed ? " is-completed" : ""}`}
      tabIndex={0}
      onClick={(event) => {
        if (
          (event.target as HTMLElement).closest(
            "button, a, input, select, textarea, [contenteditable]",
          )
        )
          return
        if (
          (event.target as Element).closest(".pj-detail") &&
          (event.target as Element).closest(".markdown-content") &&
          !editing
        ) {
          editText()
          return
        }
        select()
      }}
      onKeyDown={(event) => {
        if (
          event.key === "F2" &&
          !meetingId &&
          !editing &&
          event.target === event.currentTarget
        ) {
          event.preventDefault()
          editText()
          return
        }
        if (
          (event.key === "Enter" || event.key === " ") &&
          event.target === event.currentTarget
        ) {
          event.preventDefault()
          select()
        }
      }}
    >
      {meetingId ? (
        day
      ) : (
        <div className="journal-stamp">
          {day}
          {badge}
        </div>
      )}
      <span className="journal-entry__timeline" aria-hidden="true">
        <span />
      </span>
      <div className="journal-entry__content">
        {meetingId && badge}
        {dateOpen && (
          <form
            className="journal-date-form"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation()
                setDateOpen(false)
              }
            }}
            onSubmit={(event) => {
              event.preventDefault()
              const data = new FormData(event.currentTarget)
              try {
                onDate?.(data.get("date") as LocalDate)
                setDateOpen(false)
              } catch (error) {
                onMutation((error as Error).message, true)
              }
            }}
          >
            <input
              type="date"
              name="date"
              aria-label="Journaaldatum"
              defaultValue={entry.date}
              autoFocus
              required
            />
            <button type="submit">Datum opslaan</button>
            <button type="button" onClick={() => setDateOpen(false)}>
              Annuleren
            </button>
          </form>
        )}
        {editing ? (
          <RichTextField
            autoFocus
            label="Inhoud bewerken"
            rows={Math.max(3, content.split("\n").length)}
            value={content}
            onChange={setContent}
            onLeave={save}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault()
                event.stopPropagation()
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
        {onSchedule && (
          <button
            type="button"
            className="journal-calendar"
            aria-label={"Agenderen: " + entry.content}
            title="Bespreken op overleg"
            onClick={onSchedule}
          >
            <KindIcon kind="calendar" />
          </button>
        )}
        {entry.type === "action" && !closed ? (
          <button
            type="button"
            className="journal-status"
            onClick={complete}
            aria-label={`Actie ${entry.content} voltooien`}
            title="Actie voltooien"
          >
            {meetingId ? "✓" : <KindIcon kind="open" />}
          </button>
        ) : null}
        {entry.type !== "action" && entry.requestStatus !== "decided" && (
          <button
            type="button"
            className="journal-status"
            onClick={toggleCompleted}
            aria-label={toggleLabel + ": " + entry.content}
            title={
              entry.type === "decision_request" && !closed
                ? "Afsluiten zonder besluit"
                : toggleLabel
            }
          >
            {closed ? "↺" : <KindIcon kind="open" />}
          </button>
        )}
        <button
          type="button"
          aria-label={`Inhoud van ${entry.content} bewerken`}
          onClick={editText}
          className="journal-edit"
          title={
            meetingId ? "Tekst bewerken" : "Tekst bewerken (dubbelklik of F2)"
          }
        >
          ✎
        </button>
        <JournalKindMenu
          entry={entry.content}
          type={entry.type}
          variantId={entry.source.journalKindId}
          onChange={(kind, _, id) => changeType(kind, id)}
        />
      </div>
    </article>
  )
}

export function TopicComposer({
  phoneMeeting = false,
  phoneTopic = false,
  topic,
  onMutation,
  agendaItemId,
  project,
}: {
  phoneMeeting?: boolean
  phoneTopic?: boolean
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
  const labels = useJournalLabels()
  const extended = !!(project || agendaItemId)
  const key = draftKey(topic.topic.id, agendaItemId)
  const draft = useAppStore((s) => s.drafts[key] ?? emptyDraft)
  const { value, type, doc, reference, photo } = draft
  const editDraft = useAppStore((s) => s.editDraft)
  const patch = (data: Partial<JournalDraft>) => editDraft(key, data)
  const setValue = (value: string) => patch({ value })
  const chooseType = (
    type: JournalEntryType,
    doc = false,
    journalKindId?: UUID,
  ) => {
    if (type === draft.type && !doc && !draft.doc) {
      patch({ journalKindId })
      return
    }
    editDraft(key, {
      ...emptyDraft,
      type,
      journalKindId,
      doc,
      value,
      photo,
      reference,
      actor: type === "action" ? (preferredOwner ?? "") : "",
      deadline: "",
      priority: topic.topic.priority ?? "Normaal",
      current: false,
    })
  }
  const options = useRef<HTMLDivElement>(null)

  const [preview, setPreview] = useState(false)
  const [mentionMenuOpen, setMentionMenuOpen] = useState(false)
  const textareaRef = useRef<TextHandle>(null)
  const replaceDomainState = useAppStore((state) => state.replaceDomainState)
  const actorRecords = useAppStore(
    (state) => state.session?.state.records.actors,
  )
  const actors = [...(actorRecords ?? [])]
    .filter((actor) => actor.active && actor.audit.active)
    .sort((left, right) =>
      left.displayName.localeCompare(right.displayName, "nl"),
    )
  const preferredOwner = actors.find(
    (a) => a.id === topic.topic.ownerActorId,
  )?.id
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
            journalKindId: slash || doc ? undefined : draft.journalKindId,
            actor:
              (opt("actor") as UUID) ||
              (slash && shorthand[slash[1]!] === "action" && type !== "action"
                ? preferredOwner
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
      setMentionMenuOpen(false)
      setPreview(false)
      onMutation("Bijdrage toegevoegd")
      if (phoneMeeting) {
        textareaRef.current?.blur()
        requestAnimationFrame(() =>
          options.current
            ?.closest(".mc-focus")
            ?.querySelector(".mc-handling")
            ?.scrollIntoView({ block: "nearest" }),
        )
      } else if (phoneTopic) {
        textareaRef.current?.blur()
        requestAnimationFrame(() =>
          options.current
            ?.closest(".journal-topic")
            ?.querySelector(".entry-wrap")
            ?.scrollIntoView({ block: "center" }),
        )
      } else if (extended)
        requestAnimationFrame(() => textareaRef.current?.focus())
    } catch (error) {
      onMutation(
        error instanceof Error ? error.message : "Toevoegen mislukt",
        true,
      )
    }
  }
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (extended && event.key === "Escape") {
      if ((!value && !photo && !reference) || confirm("Concept verwijderen?")) {
        setPreview(false)
        editDraft(key, null)
        setMentionMenuOpen(false)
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
  const quick = phoneMeeting || (project && !agendaItemId)
  const kindMenu = (
    <JournalKindMenu
      extended={extended}
      type={doc ? "document" : type}
      variantId={draft.journalKindId}
      onChange={(kind, isDocument, id) => {
        chooseType(kind, isDocument, id)
        textareaRef.current?.focus()
      }}
    />
  )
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

      {quick && (
        <div
          className="journal-quick"
          role="group"
          aria-label="Snel soort kiezen"
        >
          {journalKinds.map((kind) => (
            <button
              type="button"
              key={kind}
              data-kind={kind}
              aria-label={labels[kind] + " kiezen"}
              title={labels[kind]}
              aria-pressed={!draft.journalKindId && !doc && type === kind}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                chooseType(kind)
                textareaRef.current?.focus()
              }}
            >
              <KindIcon kind={kind} />
              {(phoneMeeting || phoneTopic) && (
                <span>
                  {kind === "decision_request" ? "Vraag" : labels[kind]}
                </span>
              )}
            </button>
          ))}
          {kindMenu}
        </div>
      )}
      <RichTextField
        handle={textareaRef}
        rows={Math.min(
          14,
          value
            .split("\n")
            .reduce((n, s) => n + Math.max(1, Math.ceil(s.length / 72)), 0),
        )}
        value={value}
        label={`Nieuwe bijdrage aan ${topic.topic.title}`}
        placeholder={
          extended
            ? "＋ Schrijf een bijdrage…"
            : "Schrijf een update, actie of beslissing..."
        }
        onChange={(nextValue) => {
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
        }}
        onKeyDown={onKeyDown}
      >
        <button
          type="button"
          onClick={() => setPreview((shown) => !shown)}
          aria-pressed={preview}
          title="Markdownvoorbeeld tonen"
        >
          {preview ? "Schrijven" : "Voorbeeld"}
        </button>
        {(value || photo || reference) && <DraftStatus />}
      </RichTextField>
      <div className="journal-composer__controls">
        {!quick && kindMenu}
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
                      (type === "action" ? (preferredOwner ?? "") : "")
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
