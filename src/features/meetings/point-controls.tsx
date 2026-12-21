import { PhoneSheet } from "../../design-system/components/phone-sheet"
import { searchFor } from "../../utils"
import { useInspectorDraft } from "../../design-system/patterns/use-inspector-draft"
import { InspectorDismiss } from "../../design-system/components/inspector-dismiss"
import { useState, type FormEvent } from "react"
import { createPortal } from "react-dom"
import { useAppStore } from "../../app/state/app-store"
import { MeetingManagementService } from "../../application/services/meeting-management-service"
import {
  freePoint,
  connectPoint,
  inboxPoint,
  setPoint,
  removePoint,
} from "../../application/services/meeting-points"
import { insertSubject } from "../../application/services/meeting-workflow"
import type { AgendaItem, UUID } from "../../domain"
import { Button } from "../../design-system/components"
import "./overleg.css"

const goals: [string, string][] = [
  ["ⓘ", "Info"],
  ["◌", "Bespreking"],
  ["⇄", "Afstemming"],
  ["◆", "Beslissing"],
  ["↻", "Opvolging"],
]
const handling: [string, string][] = [
  ["◌", "Te bespreken"],
  ["✓", "Besproken"],
  ["↪", "Doorgeschoven"],
  ["ⓘ", "Ter info"],
  ["×", "Geannuleerd"],
]

export function ChoiceIcons({
  value,
  onChange,
  label,
  finish = false,
  automatic,
  names = false,
}: {
  names?: boolean
  value: string
  onChange: (value: string) => void
  label: string
  finish?: boolean
  automatic?: string
}) {
  return (
    <span className="point-choice" role="group" aria-label={label}>
      {(finish ? handling : goals).map(([symbol, text]) => (
        <button
          type="button"
          key={text}
          title={text}
          aria-label={text}
          aria-pressed={text === value}
          onClick={() => onChange(text === value && !finish ? "" : text)}
        >
          {symbol}
          {names ? " " + text : ""}
        </button>
      ))}
      <span aria-live="polite">
        {automatic ? automatic + " · auto" : value || "Kies doel"}
      </span>
    </span>
  )
}

export function PointControl({
  item,
  process = false,
  compact = false,
  onHandled,
  automatic,
}: {
  item: AgendaItem
  compact?: boolean
  onHandled?: (status: string) => void
  process?: boolean
  automatic?: string | undefined
}) {
  const [error, warn] = useState("")
  const [open, show] = useState(false)
  if (!item.objectId || item.objectType === "Cluster") return null
  const control = (
    <ChoiceIcons
      names={compact}
      label={(process ? "Afhandeling van " : "Doel van ") + item.title}
      finish={process}
      value={
        process ? automatic || item.discussionStatus : (item.purpose ?? "")
      }
      {...(automatic ? { automatic } : {})}
      onChange={(value) => {
        try {
          const store = useAppStore.getState()
          store.replaceDomainState(
            setPoint(
              store.session!.state,
              item.id,
              process
                ? {
                    discussionStatus: value as AgendaItem["discussionStatus"],
                  }
                : { purpose: value },
            ),
          )
          warn("")
          show(false)
          onHandled?.(value)
        } catch (e) {
          warn((e as Error).message)
        }
      }}
    />
  )
  if (!compact)
    return (
      <>
        {control}
        {error && <small role="alert">{error}</small>}
      </>
    )
  const value = process ? automatic || item.discussionStatus : item.purpose
  const choices = process ? handling : goals
  const label = process ? "Afhandeling" : "Doel"
  return (
    <>
      <button
        className="mc-choice"
        aria-label={
          label + " van " + item.title + " · " + (value || "Kies doel")
        }
        onClick={() => show(true)}
      >
        <span aria-hidden="true">
          {choices.find((c) => c[1] === value)?.[0] ?? "◇"}
        </span>{" "}
        {value || "Doel"}
        {automatic ? " · auto" : ""}
      </button>
      {open && (
        <PhoneSheet title={label} close={() => show(false)}>
          <strong>{item.title}</strong>
          {control}
          {error && <p role="alert">{error}</p>}
        </PhoneSheet>
      )}
    </>
  )
}
const service = new MeetingManagementService()
export function AddPoint({
  meetingId,
  after,
}: {
  meetingId: UUID
  after?: AgendaItem
}) {
  const [open, show] = useState(false)
  return (
    <>
      <button
        type="button"
        className={after ? "point-insert" : "point-free"}
        aria-label={after ? "Invoegen na " + after.title : "Vrij agendapunt"}
        title={after ? "Punt hieronder invoegen" : "Vrij agendapunt toevoegen"}
        onClick={() => show(true)}
      >
        {after ? "+" : "+ Vrij agendapunt"}
      </button>
      {open && (
        <PointEditor
          meetingId={meetingId}
          {...(after ? { after } : {})}
          close={() => show(false)}
        />
      )}
    </>
  )
}
export function ConnectPoint({ item }: { item: AgendaItem }) {
  const [open, show] = useState(false)
  const state = useAppStore((s) => s.session!.state)
  if (!inboxPoint(state, item)) return null
  return (
    <>
      <button type="button" className="point-link" onClick={() => show(true)}>
        P-000 · Koppelen
      </button>
      {open && (
        <PointEditor
          meetingId={item.meetingId}
          link={item}
          close={() => show(false)}
        />
      )}
    </>
  )
}

export function PointEditor({
  initialAction = false,
  meetingId,
  after,
  link,
  close,
}: {
  meetingId: UUID
  after?: AgendaItem
  initialAction?: boolean
  link?: AgendaItem
  close: () => void
}) {
  const draft = useInspectorDraft(close)
  const state = useAppStore((s) => s.session!.state)
  const [mode, setMode] = useState(initialAction ? "Actie" : "Topic")
  const [project, setProject] = useState("")
  const [search, find] = useState("")
  const [error, warn] = useState("")
  const matches = searchFor(search)
  const projects =
    link || mode === "Bestaand"
      ? state.records.projects.filter(
          (p) =>
            p.audit.active &&
            !p.systemInbox &&
            service.isAgendaObjectRelevant(state, meetingId, "Project", p.id),
        )
      : []
  const options = projects.filter((p) => matches(p.code, p.title))
  const topics = project
    ? state.records.topics.filter(
        (t) => t.audit.active && t.projectId === project,
      )
    : []
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const store = useAppStore.getState(),
      latest = store.session!.state
    const topicId = (form.get("topic") || undefined) as UUID | undefined
    const title = String(form.get("title") ?? "").trim()
    try {
      if (link)
        store.replaceDomainState(
          connectPoint(latest, link.id, project as UUID, topicId),
        )
      else if (mode === "Bestaand") {
        const target =
          topics.find((t) => t.id === topicId) ??
          options.find((p) => p.id === project)
        if (!target) throw Error("Kies een project.")
        store.replaceDomainState(
          insertSubject(
            latest,
            meetingId,
            title || target.title,
            (topicId ? "Topic:" : "Project:") + target.id,
            after?.id,
          ).state,
        )
      } else
        store.replaceDomainState(
          freePoint(
            latest,
            meetingId,
            title,
            mode === "Actie" ? (String(form.get("owner")) as UUID) : undefined,
            after?.id,
          ),
        )
      draft.saved()
      close()
    } catch (cause) {
      warn((cause as Error).message)
    }
  }
  return createPortal(
    <aside
      className="record-inspector meeting-panel point-panel"
      role="dialog"
      aria-label={link ? "Punt koppelen" : "Agendapunt invoegen"}
    >
      <header>
        <div>
          <h2>{link ? "Punt koppelen" : "Agendapunt invoegen"}</h2>
          <small>
            {link?.title ??
              (after ? "Na " + after.title : "Onderaan de agenda")}
          </small>
        </div>
        <InspectorDismiss onClick={draft.close} />
      </header>
      <form {...draft.form} onSubmit={save}>
        {!link && (
          <>
            <div className="point-tabs">
              {["Topic", "Actie", "Bestaand"].map((k) => (
                <button
                  type="button"
                  key={k}
                  aria-pressed={mode === k}
                  onClick={() => {
                    setMode(k)
                    warn("")
                  }}
                >
                  {k}
                </button>
              ))}
            </div>
            <label>
              Titel
              <input
                name="title"
                autoFocus
                required={mode !== "Bestaand"}
                placeholder={
                  mode === "Bestaand"
                    ? "Gebruik de bestaande titel"
                    : "Waarover gaat het?"
                }
              />
            </label>
          </>
        )}
        {mode === "Actie" && (
          <label>
            Verantwoordelijke
            <select
              required
              name="owner"
              defaultValue={state.records.config[0]?.currentActorId ?? ""}
            >
              <option value="">Kies verantwoordelijke</option>
              {state.records.actors
                .filter((a) => a.audit.active && a.active)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.displayName}
                  </option>
                ))}
            </select>
          </label>
        )}
        {link || mode === "Bestaand" ? (
          <>
            <label>
              Zoek project
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  find(e.target.value)
                  setProject("")
                }}
              />
            </label>
            <label>
              Project
              <select
                required
                size={Math.min(7, Math.max(3, options.length))}
                value={project}
                onChange={(e) => setProject(e.target.value)}
              >
                <option value="">Kies een project</option>
                {options.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.code} · {p.title}
                  </option>
                ))}
              </select>
            </label>
            {project && link?.objectType !== "Topic" && (
              <label>
                Topic (optioneel)
                <select key={project} name="topic">
                  <option value="">Op projectniveau</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code} · {t.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {link && (
              <p>
                Het{" "}
                {link.objectType === "Topic"
                  ? "topic met alle bijdragen"
                  : "actiepunt"}{" "}
                verhuist van P-000 naar deze bestemming. De historiek blijft
                gekoppeld.
              </p>
            )}
          </>
        ) : (
          <p>
            {mode === "Topic"
              ? "Je kunt dit topic later met alle bijdragen aan een project koppelen."
              : "De actie komt onderaan bij de verantwoordelijke."}{" "}
            Voorlopig bewaard onder P-000 · Algemeen.
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        <Button type="submit">
          {link
            ? "Koppelen"
            : mode === "Actie"
              ? "Actie toevoegen"
              : "Invoegen"}
        </Button>
      </form>
    </aside>,
    document.querySelector(".app-shell") ?? document.body,
  )
}
export function RemovePoint({
  item,
  close,
}: {
  item: AgendaItem
  close: () => void
}) {
  const [confirm, ask] = useState(false)
  return confirm ? (
    <div className="point-confirm">
      <p>
        Dit punt van de agenda halen? De bron en alle bijdragen blijven bewaard.
      </p>
      <Button
        type="button"
        onClick={() => {
          const store = useAppStore.getState()
          store.replaceDomainState(removePoint(store.session!.state, item.id))
          close()
        }}
      >
        Verwijderen bevestigen
      </Button>
      <Button type="button" variant="tertiary" onClick={() => ask(false)}>
        Behouden
      </Button>
    </div>
  ) : (
    <Button type="button" variant="tertiary" onClick={() => ask(true)}>
      Van agenda verwijderen
    </Button>
  )
}
