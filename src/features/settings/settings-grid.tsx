import { removeActor } from "../../application/services/actor-removal"
import { useState, type KeyboardEvent } from "react"
import { useAppStore } from "../../app/state/app-store"
import { SettingsManagementService } from "../../application/services"
import {
  actorTypes,
  type Actor,
  type UUID,
  type ChoiceList,
} from "../../domain"
import { actorSettingsSchema } from "./settings-form-schema"
const service = new SettingsManagementService()
const fields = ["displayName", "organization", "role", "email"] as const
const labels = ["Naam", "Organisatie", "Rol", "E-mail"]
function latest() {
  return useAppStore.getState().session!.state
}
function commit(state: ReturnType<typeof latest>) {
  useAppStore.getState().replaceDomainState(state)
}
function message(e: unknown) {
  return e instanceof Error ? e.message : "Opslaan mislukt."
}
function keys(e: KeyboardEvent<HTMLInputElement>) {
  if (e.key === "Escape") e.currentTarget.value = e.currentTarget.defaultValue
  if (e.key === "Enter" || e.key === "Escape") {
    e.preventDefault()
    e.currentTarget.blur()
  }
}
export function ActorGrid({
  actors,
  open,
}: {
  actors: Actor[]
  open: (id: UUID) => void
}) {
  const [error, setError] = useState("")
  const [removing, setRemoving] = useState<UUID>()
  const [to, setTo] = useState("")
  const all = useAppStore((s) => s.session!.state.records.actors)
  const source = all.find((a) => a.id === removing)
  const current = useAppStore(
    (s) => s.session!.state.records.config[0]?.currentActorId,
  )
  function update(id: UUID | undefined, patch: Partial<Actor>) {
    try {
      const state = latest()
      const a = id ? state.indices.actorById.get(id) : undefined
      if (id && !a) throw Error("Actor ontbreekt.")
      const parsed = actorSettingsSchema.safeParse({
        displayName: a?.displayName ?? "",
        organization: a?.organization ?? "",
        role: a?.role ?? "",
        email: a?.email ?? "",
        type: a?.type ?? "Intern",
        active: a?.active ?? true,
        ...patch,
      })
      if (!parsed.success) throw Error(parsed.error.issues[0]?.message)
      commit(
        (id
          ? service.updateActor(state, id, parsed.data)
          : service.createActor(state, parsed.data)
        ).state,
      )
      setError("")
      return true
    } catch (e) {
      setError(message(e))
      return false
    }
  }
  return (
    <div className="settings-grid">
      {error && <p role="alert">{error}</p>}
      {source && (
        <div className="actor-removal">
          <strong>{source.displayName} verwijderen</strong>
          <select
            aria-label="Opvolger"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          >
            <option value="">Geen opvolger</option>
            {all
              .filter((a) => a.active && a.id !== source.id)
              .map((a) => (
                <option key={a.id} value={a.id}>
                  {a.displayName} · {a.organization || a.email || a.type}
                </option>
              ))}
          </select>
          <button
            onClick={() => {
              try {
                const result = removeActor(
                  latest(),
                  source.id,
                  (to || undefined) as UUID | undefined,
                )
                if (
                  !window.confirm(
                    source.displayName +
                      (result.archive
                        ? " archiveren om historische verwijzingen te bewaren"
                        : " definitief verwijderen") +
                      "? " +
                      result.count +
                      " koppelingen overdragen" +
                      (to
                        ? " aan " + all.find((a) => a.id === to)?.displayName
                        : "") +
                      ". " +
                      (source.id === current
                        ? "Huidige actor wordt gewist."
                        : ""),
                  )
                )
                  return
                commit(result.state)
                setRemoving(undefined)
                setError("")
              } catch (e) {
                setError(message(e))
              }
            }}
          >
            Controleren en verwijderen
          </button>
          <button
            onClick={() => {
              setRemoving(undefined)
              setError("")
            }}
          >
            Annuleren
          </button>
        </div>
      )}
      <table>
        <thead>
          <tr>
            {[...labels, "Type", "Actief", "Ik", ""].map((v) => (
              <th key={v}>{v}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {actors.map((a) => (
            <tr key={a.id}>
              {fields.map((f, i) => (
                <td key={f}>
                  <input
                    key={a[f] ?? ""}
                    autoComplete="off"
                    aria-label={labels[i] + " · " + a.displayName}
                    defaultValue={a[f] ?? ""}
                    onKeyDown={keys}
                    onBlur={(e) => {
                      const el = e.currentTarget
                      if (
                        el.value !== el.defaultValue &&
                        !update(a.id, { [f]: el.value.trim() })
                      )
                        el.value = el.defaultValue
                    }}
                  />
                </td>
              ))}
              <td>
                <select
                  aria-label={"Type · " + a.displayName}
                  value={a.type}
                  onChange={(e) =>
                    update(a.id, { type: e.target.value as Actor["type"] })
                  }
                >
                  {actorTypes.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </td>
              <td>
                <input
                  type="checkbox"
                  aria-label={"Actief · " + a.displayName}
                  checked={a.active}
                  onChange={() => update(a.id, { active: !a.active })}
                />
              </td>
              <td>
                <input
                  type="radio"
                  name="current"
                  aria-label={"Werken als " + a.displayName}
                  checked={current === a.id}
                  disabled={!a.active}
                  onChange={() => {
                    const s = latest()
                    commit(
                      service.updateGeneral(s, {
                        defaultCurrency: s.records.config[0]!.defaultCurrency,
                        currentActorId: a.id,
                      }).state,
                    )
                    setError("")
                  }}
                />
              </td>
              <td>
                <button
                  aria-label={"Details van " + a.displayName}
                  onClick={() => open(a.id)}
                >
                  •••
                </button>
                <button
                  title="Verwijderen of overdragen"
                  aria-label={"Verwijder " + a.displayName}
                  onClick={(e) => {
                    setRemoving(a.id)
                    setTo("")
                    setError("")
                    e.currentTarget.closest(".settings-grid")?.scrollTo(0, 0)
                  }}
                >
                  ×
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <input
        className="quick-entry"
        autoComplete="off"
        aria-label="Nieuwe actornaam"
        placeholder="＋ Naam en Enter of plak rijen uit Excel"
        title="Naam, organisatie, rol, e-mail en type, zonder kolomkoppen"
        onPaste={(e) => {
          const raw = e.clipboardData.getData("text/plain")
          if (!/[\t\n]/.test(raw)) return
          e.preventDefault()
          let state = latest()
          let line = 0
          try {
            for (const row of raw.split(/\r?\n/)) {
              line++
              if (!row.trim()) continue
              const [
                displayName,
                organization = "",
                role = "",
                email = "",
                type = "Intern",
                ...extra
              ] = row.split("\t").map((x) => x.trim())
              if (extra.length) throw Error("Maximaal vijf kolommen per rij.")
              const parsed = actorSettingsSchema.safeParse({
                displayName,
                organization,
                role,
                email,
                type: type || "Intern",
                active: true,
              })
              if (!parsed.success) throw Error(parsed.error.issues[0]?.message)
              state = service.createActor(state, parsed.data).state
            }
            commit(state)
            setError("")
            e.currentTarget.value = ""
          } catch (err) {
            setError(
              "Rij " + line + " · " + message(err) + " Geen rijen toegevoegd.",
            )
          }
        }}
        onKeyDown={(e) => {
          if (
            e.key === "Enter" &&
            update(undefined, { displayName: e.currentTarget.value })
          )
            e.currentTarget.value = ""
          if (e.key === "Escape") e.currentTarget.value = ""
        }}
      />
    </div>
  )
}
export function ChoiceGrid({
  values,
  listKey,
  title,
  open,
}: {
  values: ChoiceList[]
  listKey: string
  title: string
  open: (id: UUID) => void
}) {
  const [error, setError] = useState("")
  const [all, setAll] = useState(false)
  function save(label: string, v?: ChoiceList, active = true) {
    try {
      const state = latest()
      const base =
        label
          .trim()
          .toLowerCase()
          .normalize("NFD")
          .replace(/\p{M}/gu, "")
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "waarde"
      let valueKey = v?.valueKey ?? base
      if (!v)
        for (let i = 2; values.some((x) => x.valueKey === valueKey); i++)
          valueKey = base + "-" + i
      if (
        values.some(
          (x) =>
            x.id !== v?.id &&
            x.label.toLowerCase() === label.trim().toLowerCase(),
        )
      )
        throw Error("Deze waarde bestaat al. Controleer ook het archief.")
      const input = { listKey, label, valueKey, active }
      commit(
        (v
          ? service.updateChoice(state, v.id, input)
          : service.createChoice(state, input)
        ).state,
      )
      setError("")
      return true
    } catch (e) {
      setError(message(e))
      return false
    }
  }
  return (
    <div className="choice-grid">
      {values
        .filter((v) => all || v.active)
        .map((v) => (
          <div key={v.id}>
            <input
              disabled={v.system}
              autoComplete="off"
              aria-label={title + " · " + v.label}
              defaultValue={v.label}
              onKeyDown={keys}
              onBlur={(e) => {
                const el = e.currentTarget
                if (el.value !== v.label && !save(el.value, v, v.active))
                  el.value = v.label
              }}
            />
            {!v.system && (
              <>
                <button
                  aria-label={"Details van " + v.label}
                  onClick={() => open(v.id)}
                >
                  •••
                </button>
                <button onClick={() => save(v.label, v, !v.active)}>
                  {v.active ? "Archiveren" : "Herstellen"}
                </button>
              </>
            )}
          </div>
        ))}
      <input
        autoComplete="off"
        aria-label={"Toevoegen aan " + title}
        placeholder="＋ Waarde invoeren en Enter"
        onKeyDown={(e) => {
          if (e.key === "Enter" && save(e.currentTarget.value))
            e.currentTarget.value = ""
          if (e.key === "Escape") e.currentTarget.value = ""
        }}
      />
      {values.some((v) => !v.active) && (
        <button onClick={() => setAll(!all)}>
          {all ? "Archief sluiten" : "Archief tonen"}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
