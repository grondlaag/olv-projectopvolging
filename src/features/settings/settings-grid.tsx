import { useState, type KeyboardEvent } from "react"
import { useAppStore } from "../../app/state/app-store"
import { SettingsManagementService } from "../../application/services"
import {
  actorTypes,
  type Actor,
  type UUID,
  type ChoiceList,
} from "../../domain"
import { actorSettingsSchema, actorSettingsInput } from "./settings-form-schema"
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
  teams,
  open,
  selected,
  descending,
  sort,
  onAdded,
}: {
  actors: Actor[]
  teams: string[]
  open: (id: UUID) => void
  selected: UUID | undefined
  descending: boolean
  sort: () => void
  onAdded: () => void
}) {
  const inactive = useAppStore(
    (s) => s.session?.state.records.config[0]?.customization?.inactiveFields,
  )
  const visible = fields
    .map((key, i) => ({ key, label: labels[i] }))
    .filter(
      ({ key }) =>
        !inactive?.some((f) => f.entity === "actors" && f.key === key),
    )
  const [error, setError] = useState("")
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
          ? service.updateActor(state, id, {
              ...actorSettingsInput(parsed.data),
              ...(patch.teams ? { teams: patch.teams } : {}),
            })
          : service.createActor(state, actorSettingsInput(parsed.data))
        ).state,
      )
      if (!id) onAdded()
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
      <datalist id="team-options">
        {teams.map((t) => (
          <option key={t} value={t} />
        ))}
      </datalist>
      <table aria-label="Actoren">
        <thead>
          <tr>
            <th aria-sort={descending ? "descending" : "ascending"}>
              <button onClick={sort}>Naam {descending ? "↓" : "↑"}</button>
            </th>
            {[
              ...visible.slice(1).map((f) => f.label),
              "Type",
              "Teams",
              "Actief",
              "",
            ].map((v) => (
              <th key={v}>{v}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {actors.map((a) => (
            <tr
              key={a.id}
              data-selected={selected === a.id}
              onClick={(event) => {
                if (selected || event.target instanceof HTMLTableCellElement)
                  open(a.id)
              }}
              onFocus={() => {
                if (selected && selected !== a.id) open(a.id)
              }}
            >
              {visible.map(({ key: f, label }) => (
                <td key={f}>
                  <input
                    key={a[f] ?? ""}
                    autoComplete="off"
                    aria-label={label + " · " + a.displayName}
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
                  list="team-options"
                  autoComplete="off"
                  key={a.teams?.join("; ") ?? ""}
                  defaultValue={a.teams?.join("; ") ?? ""}
                  aria-label={"Teams · " + a.displayName}
                  title="Scheid meerdere teams met een puntkomma"
                  onKeyDown={keys}
                  onBlur={(e) => {
                    const el = e.currentTarget
                    if (
                      el.value !== el.defaultValue &&
                      !update(a.id, { teams: el.value.split(";") })
                    )
                      el.value = el.defaultValue
                  }}
                />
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
                <button
                  className="actor-open"
                  title="Teams, eigenschappen en overdracht"
                  aria-label={"Details van " + a.displayName}
                  onClick={() => open(a.id)}
                >
                  {selected === a.id ? "✓" : "›"}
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
        title="Naam, organisatie, rol, e-mail, type en teams, zonder kolomkoppen"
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
                teamList = "",
                ...extra
              ] = row.split("\t").map((x) => x.trim())
              if (extra.length) throw Error("Maximaal zes kolommen per rij.")
              if (
                inactive?.some(
                  (f) =>
                    f.entity === "actors" &&
                    Reflect.get({ email, organization, role }, f.key),
                )
              )
                throw Error(
                  "Een verborgen actorkolom bevat gegevens. Laat die kolom leeg of herstel het veld.",
                )
              const parsed = actorSettingsSchema.safeParse({
                displayName,
                organization,
                role,
                email,
                type: type || "Intern",
                active: true,
              })
              if (!parsed.success) throw Error(parsed.error.issues[0]?.message)
              state = service.createActor(state, {
                ...actorSettingsInput(parsed.data),
                teams: teamList.split(";"),
              }).state
            }
            commit(state)
            onAdded()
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
