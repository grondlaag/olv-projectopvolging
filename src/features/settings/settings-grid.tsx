import {
  actorOptions,
  actorTypeLabel,
  actorTypeForCell,
} from "../../application/services/actor-types"
import { hasResponsibilities } from "../../application/services/actor-responsibilities"
import { actorTeams } from "../../application/services/actor-removal"
import { useState, type KeyboardEvent } from "react"
import { useAppStore } from "../../app/state/app-store"
import { SettingsManagementService } from "../../application/services"
import { type Actor, type UUID, type ChoiceList } from "../../domain"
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
type Column = (typeof fields)[number] | "teams" | "active" | "type"
const collator = new Intl.Collator("nl", { numeric: true, sensitivity: "base" })
function keyFor(team: string) {
  return team.trim().toLocaleLowerCase("nl")
}
export function teamNames(actors: Actor[]) {
  const teams = new Map<string, string>()
  for (const actor of actors)
    for (const name of actor.teams ?? []) {
      if (!teams.has(keyFor(name))) teams.set(keyFor(name), name.trim())
    }
  return [...teams.values()].sort(collator.compare)
}

export function ActorGrid({
  actors,
  teams,
  teamFilter,
  status,
  open,
  selected,
  onAdded,
  onTeam,
}: {
  actors: Actor[]
  teams: string[]
  teamFilter: string
  status: string
  open: (id: UUID, transfer?: boolean) => void
  selected: UUID | undefined
  onAdded: () => void
  onTeam: (team: string) => void
}) {
  const records = useAppStore((s) => s.session!.state.records)
  const types = actorOptions(records)
  const [sort, setSort] = useState<{ field: Column; direction: 1 | -1 }>({
    field: "displayName",
    direction: 1,
  })
  const [collapsed, collapse] = useState<string[]>([])
  const [creating, create] = useState(false)
  const [notice, announce] = useState("")
  const { field, direction } = sort
  const byName = (a: Actor, b: Actor) =>
    collator.compare(a.displayName, b.displayName)
  function value(a: Actor) {
    if (field === "type") return actorTypeLabel(records, a.type)
    return field === "teams"
      ? (a.teams?.join("; ") ?? "")
      : String(a[field] ?? "")
  }
  const groups = new Map<string, Actor[]>()
  function group(team: string) {
    const key = keyFor(team)
    if (!groups.has(key)) groups.set(key, [])
    return groups.get(key)!
  }
  if (teamFilter) group(teamFilter.slice(1))
  else if (status !== "inactive") group("")
  for (const a of [...actors].sort(
    (a, b) => direction * collator.compare(value(a), value(b)) || byName(a, b),
  )) {
    for (const team of new Set(a.teams?.length ? a.teams.map(keyFor) : [""])) {
      if (!teamFilter || keyFor(teamFilter.slice(1)) === team)
        group(team).push(a)
    }
  }
  const names = new Map(teams.map((t) => [keyFor(t), t]))
  const order = [...groups.keys()].sort((a, b) =>
    !a
      ? 1
      : !b
        ? -1
        : collator.compare(a, b) * (field === "teams" ? direction : 1),
  )
  const inactive = useAppStore(
    (s) => s.session?.state.records.config[0]?.customization?.inactiveFields,
  )
  const visible = fields
    .map((key, i) => ({ key, label: labels[i] }))
    .filter(
      ({ key }) =>
        !inactive?.some((f) => f.entity === "actors" && f.key === key),
    )
  const columns: { key: Column; label: string }[] = [
    ...visible.map((v) => ({ ...v, label: v.label! })),
    { key: "type", label: "Type" },
    { key: "teams", label: "Teams" },
    { key: "active", label: "Actief" },
  ]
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
          : service.createActor(state, {
              ...actorSettingsInput(parsed.data),
              teams: patch.teams ?? [],
            })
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
  function toggle(actor: Actor) {
    const state = latest()
    if (actor.active && hasResponsibilities(state, actor.id)) {
      open(actor.id, true)
      return
    }
    if (
      actor.active &&
      state.records.config[0]?.currentActorId === actor.id &&
      !window.confirm(
        "Je werkt als " +
          actor.displayName +
          ". Inactief maken wist ook je keuze bij ‘Werken als’. Doorgaan?",
      )
    )
      return
    if (update(actor.id, { active: !actor.active }))
      announce(
        actor.displayName +
          (actor.active
            ? " is inactief. Je vindt de fiche via Inactief."
            : " is opnieuw actief."),
      )
  }
  function entry(team: string) {
    return (
      <input
        className="quick-entry"
        autoComplete="off"
        aria-label={team ? "Nieuwe actornaam · " + team : "Nieuwe actornaam"}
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
                type = "",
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
                type: actorTypeForCell(state.records, type),
                active: true,
              })
              if (!parsed.success) throw Error(parsed.error.issues[0]?.message)
              state = service.createActor(state, {
                ...actorSettingsInput(parsed.data),
                teams: [team, ...teamList.split(";")],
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
            update(undefined, {
              displayName: e.currentTarget.value,
              teams: team ? [team] : [],
            })
          )
            e.currentTarget.value = ""
          if (e.key === "Escape") e.currentTarget.value = ""
        }}
      />
    )
  }
  return (
    <>
      <div className="actor-tools">
        {creating ? (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              const input = e.currentTarget.elements.namedItem(
                "team",
              ) as HTMLInputElement
              try {
                const [name] = actorTeams([input.value])
                if (!name) throw Error("Vul een teamnaam in.")
                onTeam(names.get(keyFor(name)) ?? name)
                collapse(collapsed.filter((v) => v !== keyFor(name)))
                create(false)
                setError("")
                requestAnimationFrame(() =>
                  document
                    .querySelector<HTMLInputElement>(
                      "#settings-actors .quick-entry",
                    )
                    ?.focus(),
                )
              } catch (e) {
                setError(message(e))
              }
            }}
          >
            <input
              name="team"
              autoComplete="off"
              autoFocus
              aria-label="Nieuwe teamnaam"
              placeholder="Teamnaam"
              maxLength={80}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  e.preventDefault()
                  create(false)
                  setError("")
                }
              }}
            />
            <button type="submit">Verder</button>
            <button
              type="button"
              onClick={() => {
                create(false)
                setError("")
              }}
            >
              Annuleren
            </button>
          </form>
        ) : (
          <button onClick={() => create(true)}>+ Team</button>
        )}
        <span>
          {creating ||
          (teamFilter.startsWith("+") &&
            !names.has(keyFor(teamFilter.slice(1))))
            ? "Het team wordt bewaard zodra je de eerste actor toevoegt."
            : "Klik op een naam voor eigenschappen en overdracht. Scheid teams met een puntkomma."}
        </span>
      </div>
      {error && <p role="alert">{error}</p>}
      {notice && (
        <small className="actor-notice" role="status">
          {notice}
        </small>
      )}
      <div className="settings-grid">
        <datalist id="team-options">
          {teams.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        <table aria-label="Actoren">
          <thead>
            <tr>
              {columns.map(({ key, label }) => (
                <th
                  key={key}
                  scope="col"
                  data-column={key}
                  aria-sort={
                    field === key
                      ? direction === 1
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                >
                  <button
                    onClick={() =>
                      setSort({
                        field: key,
                        direction: field === key && direction === 1 ? -1 : 1,
                      })
                    }
                  >
                    {label}{" "}
                    <span aria-hidden>
                      {field === key ? (direction === 1 ? "↑" : "↓") : ""}
                    </span>
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          {order.map((key) => {
            const team = names.get(key) ?? teamFilter.slice(1)
            const header = team || "Zonder team"
            const members = groups.get(key)!
            const expanded = !collapsed.includes(key)
            return (
              <tbody key={key} aria-label={header}>
                <tr className="team-heading">
                  <th scope="rowgroup" colSpan={columns.length}>
                    <button
                      aria-expanded={expanded}
                      onClick={() =>
                        collapse(
                          expanded
                            ? [...collapsed, key]
                            : collapsed.filter((t) => t !== key),
                        )
                      }
                    >
                      <span aria-hidden>{expanded ? "▾" : "▸"}</span>
                      {header}
                      <small>{members.length}</small>
                    </button>
                  </th>
                </tr>
                {expanded &&
                  members.map((a) => (
                    <tr
                      key={a.id}
                      data-active={a.active}
                      data-selected={selected === a.id}
                      onClick={(event) => {
                        if (event.target instanceof HTMLTableCellElement)
                          open(a.id)
                      }}
                      onFocus={(event) => {
                        if (
                          selected &&
                          selected !== a.id &&
                          !event.target.closest(".actor-status")
                        )
                          open(a.id)
                      }}
                    >
                      {visible.map(({ key: f, label }) => (
                        <td key={f}>
                          <input
                            key={a[f] ?? ""}
                            autoComplete="off"
                            onClick={
                              f === "displayName" ? () => open(a.id) : undefined
                            }
                            title={
                              f === "displayName"
                                ? "Klik voor eigenschappen en overdracht"
                                : undefined
                            }
                            aria-label={label + " · " + a.displayName}
                            defaultValue={a[f] ?? ""}
                            onKeyDown={(e) => {
                              if (
                                f === "displayName" &&
                                e.key === "Enter" &&
                                e.currentTarget.value ===
                                  e.currentTarget.defaultValue
                              )
                                open(a.id)
                              keys(e)
                            }}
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
                            update(a.id, {
                              type: e.target.value as Actor["type"],
                            })
                          }
                        >
                          {types.map((t) => (
                            <option key={t.key} value={t.key}>
                              {t.label}
                            </option>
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
                      <td className="actor-status">
                        <button
                          role="switch"
                          aria-label={"Actief · " + a.displayName}
                          aria-checked={a.active}
                          title={
                            a.active ? "Inactief maken" : "Opnieuw activeren"
                          }
                          onClick={() => toggle(a)}
                        >
                          <span aria-hidden />
                          {a.active ? "Actief" : "Inactief"}
                        </button>
                      </td>
                    </tr>
                  ))}
                {expanded && status !== "inactive" && (
                  <tr className="team-entry">
                    <td colSpan={columns.length}>{entry(team)}</td>
                  </tr>
                )}
              </tbody>
            )
          })}
        </table>
      </div>
    </>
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
  open?: (id: UUID) => void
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
              disabled={v.system && listKey !== "meeting-type"}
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
                {open && (
                  <button
                    aria-label={"Details van " + v.label}
                    onClick={() => open(v.id)}
                  >
                    •••
                  </button>
                )}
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
