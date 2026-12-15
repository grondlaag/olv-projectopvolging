import { createPortal } from "react-dom"
import { useLayoutEffect, useRef, useState } from "react"
import { useAppStore } from "../../app/state/app-store"
import { SettingsManagementService } from "../../application/services"
import type { UUID } from "../../domain"
import "./actor-switcher.css"

type Contribution = { place: () => void; cancel: () => void }

export function ActorSwitcher({
  contribution,
}: {
  contribution?: Contribution
}) {
  const session = useAppStore((s) => s.session)
  const localOnly = useAppStore((s) => s.actorLocalOnly)
  const menu = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, filter] = useState("")
  const [error, setError] = useState("")
  const composing = !!contribution
  useLayoutEffect(() => {
    if (composing) menu.current?.showPopover?.()
  }, [composing])
  if (!session) return null
  const config = session.state.records.config[0]
  const current = config?.currentActorId
    ? session.state.indices.actorById.get(config.currentActorId)
    : undefined
  const name = current?.displayName
  const words = name?.trim().split(/\s+/) ?? []
  const initials =
    (words[0]?.[0] ?? "") + (words.length > 1 ? (words.at(-1)?.[0] ?? "") : "")
  const search = query.trim().toLocaleLowerCase()
  const actors = open
    ? session.state.records.actors.filter((a) => a.active && a.audit.active)
    : []
  const results = actors
    .filter((a) =>
      [a.displayName, a.email, a.organization, a.role]
        .join(" ")
        .toLocaleLowerCase()
        .includes(search),
    )
    .sort((a, b) => a.displayName.localeCompare(b.displayName, "nl"))
  function choose(id?: UUID) {
    if (!menu.current?.matches(":popover-open")) return
    const store = useAppStore.getState()
    store.chooseActor(id)
    if (
      contribution &&
      id &&
      useAppStore.getState().session?.state.records.config[0]
        ?.currentActorId === id
    )
      contribution.place()
    else menu.current.hidePopover()
  }
  function add() {
    const store = useAppStore.getState()
    if (!store.session || !query.trim()) return
    try {
      const result = new SettingsManagementService().createActor(
        store.session.state,
        { displayName: query.trim(), active: true, type: "Intern" },
      )
      store.replaceDomainState(result.state)
      choose(result.record.id)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Naam toevoegen mislukt.")
    }
  }
  const label = name ? "Werken als " + name + " · wisselen" : "Mijn naam kiezen"
  const picker = (
    <div
      popover="auto"
      ref={menu}
      className="identity-switcher"
      id={composing ? "contribution-author" : "actor-switcher"}
      role={open ? "dialog" : undefined}
      aria-label={composing ? "Bijdrage plaatsen als" : "Werken als"}
      onBeforeToggle={(e) => {
        // Close the contribution prompt before an immediate second Enter.
        if (e.newState === "closed") contribution?.cancel()
      }}
      onToggle={(e) => {
        const visible = e.currentTarget.matches(":popover-open")
        setOpen(visible)
        if (visible) {
          filter("")
          setError("")
          input.current?.focus()
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.preventDefault()
          e.stopPropagation()
          menu.current?.hidePopover()
        }
      }}
    >
      <div>
        <strong>{composing ? "Bijdrage plaatsen als" : "Werken als"}</strong>
        <small>
          {composing
            ? "Kies je naam om deze bijdrage meteen te plaatsen."
            : config?.workspace?.name || session.fileName}
        </small>
      </div>
      <input
        type="search"
        autoComplete="off"
        ref={input}
        aria-label="Persoon zoeken"
        placeholder="Zoek naam of organisatie…"
        maxLength={100}
        value={query}
        onChange={(e) => {
          filter(e.target.value)
          setError("")
        }}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            composing &&
            search &&
            !results.length &&
            !e.nativeEvent.isComposing
          ) {
            e.preventDefault()
            add()
            return
          }
          if (
            e.key === "Enter" &&
            results.length === 1 &&
            !e.nativeEvent.isComposing
          ) {
            e.preventDefault()
            choose(results[0]!.id)
          }
          if (e.key === "ArrowDown") {
            e.preventDefault()
            menu.current
              ?.querySelector<HTMLButtonElement>(".identity-list button")
              ?.focus()
          }
        }}
      />
      <div
        className="identity-list"
        onKeyDown={(e) => {
          const target = e.target as HTMLElement
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault()
            const next =
              e.key === "ArrowDown"
                ? target.nextElementSibling
                : (target.previousElementSibling ?? input.current)
            if (next instanceof HTMLElement) next.focus()
          }
        }}
      >
        {results.map((a) => (
          <button
            type="button"
            key={a.id}
            onClick={() => choose(a.id)}
            aria-pressed={a.id === current?.id}
          >
            <span>{a.displayName}</span>
            {(a.organization || a.email) && (
              <small>
                {[a.organization, a.email].filter(Boolean).join(" · ")}
              </small>
            )}
          </button>
        ))}
        {!results.length && (
          <small>
            {actors.length
              ? "Geen overeenkomst."
              : "Typ je naam om jezelf toe te voegen."}
          </small>
        )}
      </div>
      {search &&
        !actors.some((a) => a.displayName.toLocaleLowerCase() === search) && (
          <button type="button" onClick={add}>
            ＋ ‘{query.trim()}’{" "}
            {composing
              ? "toevoegen en plaatsen"
              : "toevoegen aan Actoren en kiezen"}
          </button>
        )}
      {error && <span role="alert">{error}</span>}
      {composing && (
        <button type="button" onClick={() => menu.current?.hidePopover()}>
          Annuleren
        </button>
      )}
      {current && !composing && (
        <button type="button" onClick={() => choose()}>
          Zonder naam verdergaan
        </button>
      )}
      <small>
        {localOnly
          ? "Lokale opslag is geblokkeerd. Deze keuze geldt voor deze sessie."
          : "Je keuze blijft in deze browser bij deze gegevensset."}
      </small>
    </div>
  )
  if (composing) return createPortal(picker, document.body)
  return (
    <>
      <button
        className="identity-button"
        type="button"
        aria-label={label}
        title={label}
        popoverTarget="actor-switcher"
        aria-haspopup="dialog"
      >
        {initials ? (
          initials.toLocaleUpperCase()
        ) : (
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            aria-hidden="true"
          >
            <circle cx="12" cy="8" r="3.5" />
            <path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
          </svg>
        )}
      </button>
      {picker}
    </>
  )
}
