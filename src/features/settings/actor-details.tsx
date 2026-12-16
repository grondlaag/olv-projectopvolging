import { actorTypeLabel } from "../../application/services/actor-types"
import { actorWork } from "../../application/services/actor-responsibilities"
import { useState, useMemo } from "react"
import { useAppStore } from "../../app/state/app-store"
import {
  removeActor,
  type ActorOperation,
  actorTeams,
} from "../../application/services/actor-removal"
import { SettingsManagementService } from "../../application/services"
import type { Actor, UUID } from "../../domain"
import { Button } from "../../design-system/components"
import { CustomFieldRecordEditor } from "../custom-fields/custom-field-inputs"

const labels: Record<string, string> = {
  projects: "Projecten",
  chapters: "Groepen",
  clusters: "Subgroepen",
  projectClusterHistory: "Groepshistoriek",
  actors: "Actoren",
  topics: "Topics",
  updates: "Bijdragen",
  actions: "Acties",
  actionHistory: "Actiehistoriek",
  evidence: "Documenten",
  planning: "Planning",
  planningDependencies: "Afhankelijkheden",
  projectPhases: "Fasen",
  milestones: "Mijlpalen",
  resources: "Capaciteit",
  resourceAssignments: "Toewijzingen",
  budgets: "Historiek",
  budgetMutations: "Historiek",
  meetings: "Overleg",
  meetingParticipants: "Deelnames",
  agendaItems: "Agendapunten",
  reports: "Verslagen",
  reportItems: "Verslagregels",
  config: "Instellingen",
  choiceLists: "Keuzes",
  log: "Logboek",
}
function Links({ items }: { items: Map<string, string[]> }) {
  return (
    <>
      {[...items].map(([label, rows]) => (
        <details key={label} open={rows.length <= 4}>
          <summary>
            {label} <strong>{rows.length}</strong>
          </summary>
          <ul>
            {rows.map((detail, i) => (
              <li key={i}>{detail}</li>
            ))}
          </ul>
        </details>
      ))}
    </>
  )
}
export function ActorDetails({
  transfer,
  actor,
  onClose,
}: {
  transfer: boolean
  actor: Actor
  onClose: () => void
}) {
  const state = useAppStore((s) => s.session!.state)
  const replace = useAppStore((s) => s.replaceDomainState)
  const [query, search] = useState("")
  const [to, choose] = useState<UUID>()
  const [error, fail] = useState("")
  const [mode, select] = useState<ActorOperation | undefined>(
    transfer ? "transfer" : undefined,
  )
  const r = state.records
  const destination = to && state.indices.actorById.get(to)
  const preview = useMemo(() => {
    if (!mode || (mode !== "remove" && !to)) return
    try {
      return removeActor(state, actor.id, to, mode)
    } catch (e) {
      return e instanceof Error ? e : Error("Controleer de koppelingen.")
    }
  }, [actor.id, mode, state, to])
  function updateTeams(names: string[]) {
    try {
      const teams = actorTeams(names)
      replace(
        new SettingsManagementService().updateActor(state, actor.id, {
          ...actor,
          teams,
        }).state,
      )
      fail("")
    } catch (e) {
      fail(e instanceof Error ? e.message : "Controleer de teamnaam.")
    }
  }
  const options =
    mode && mode !== "remove"
      ? r.actors
          .filter(
            (a) =>
              a.id !== actor.id &&
              a.active &&
              a.audit.active &&
              [
                a.displayName,
                a.organization,
                a.email,
                actorTypeLabel(r, a.type),
                ...(a.teams ?? []),
              ]
                .join(" ")
                .toLowerCase()
                .includes(query.trim().toLowerCase()),
          )
          .sort((a, b) => a.displayName.localeCompare(b.displayName, "nl"))
      : []
  const roles = useMemo(() => {
    const roles = new Map<string, string[]>()
    function link(label: string, title: string) {
      const rows = roles.get(label) ?? []
      rows.push(title)
      roles.set(label, rows)
    }
    for (const item of actorWork(r, actor.id)) link(item.label, item.detail)
    for (const m of r.meetings) {
      const name = m.date + " · " + m.title
      if (m.chairActorId === actor.id) link("Voorzitter", name)
      if (m.reporterActorId === actor.id) link("Verslaggever", name)
      if (
        state.indices.meetingParticipantsByMeeting
          .get(m.id)
          ?.some((p) => p.actorId === actor.id)
      )
        link("Deelnames", name)
    }
    return roles
  }, [state, actor.id, r])
  const resources = r.resources.filter(
    (x) => x.actorId === actor.id && x.audit.active,
  )
  return (
    <div className="actor-detail">
      <section>
        <h3>
          {actor.active ? "Actief" : "Inactief"} ·{" "}
          {actorTypeLabel(r, actor.type)}
        </h3>
        <details>
          <summary>
            Koppelingen (
            {[...roles.values()].reduce((sum, rows) => sum + rows.length, 0)})
          </summary>
          {roles.size ? (
            <Links items={roles} />
          ) : (
            <p>Geen dossiers, taken of overlegrollen.</p>
          )}
        </details>
        {resources.length > 0 && (
          <p role="alert">
            Wijzig eerst de personeelskoppeling voor{" "}
            {resources.map((x) => x.name).join(", ")} in Planning. Zo vermijd je
            dubbele capaciteit.
          </p>
        )}
      </section>
      <section>
        <h3>Actor beheren</h3>
        {transfer && (
          <p className="handoff-warning" role="status">
            Deze actor heeft nog open werk of een actieve koppeling. De fiche
            blijft actief tot je dit hebt afgehandeld.
          </p>
        )}
        <p>
          Neemt een collega het werk over? Kies <strong>Overdragen</strong>.
          Staat dezelfde persoon er twee keer in? Kies{" "}
          <strong>Samenvoegen</strong>.
        </p>
        <div className="actor-operations">
          {(["transfer", "merge", "remove"] as const).map((op, i) => (
            <button
              type="button"
              key={op}
              aria-pressed={mode === op}
              onClick={() => {
                choose(undefined)
                search("")
                select(op === mode ? undefined : op)
              }}
            >
              {["Overdragen", "Samenvoegen", "Verwijderen"][i]}
            </button>
          ))}
        </div>
        {mode === "remove" && (
          <p>
            Alleen een fiche zonder koppelingen kan definitief weg. Bij
            historiek blijft ze inactief bewaard.
          </p>
        )}
        {mode && mode !== "remove" && (
          <>
            <p>
              {mode === "merge"
                ? "Kies de fiche die je behoudt. De ingevulde contactgegevens van die fiche krijgen voorrang. Teams en ontbrekende gegevens worden aangevuld."
                : "De opvolger krijgt het open werk en de uitnodigingen. De oorspronkelijke fiche wordt inactief en behoudt haar teams, contactgegevens en historiek."}
            </p>
            <label>
              {mode === "merge" ? "Te behouden actor" : "Opvolger"}
              <input
                autoComplete="off"
                type="search"
                placeholder="Naam, team, organisatie of e-mail"
                value={query}
                onChange={(e) => {
                  search(e.target.value)
                  choose(undefined)
                }}
              />
            </label>
            <div className="actor-results">
              {(destination ? [destination] : options).map((a) => (
                <button
                  key={a.id}
                  aria-pressed={to === a.id}
                  onClick={() => choose(to === a.id ? undefined : a.id)}
                >
                  <strong>
                    {a.displayName}
                    {to === a.id ? " · Wijzigen" : ""}
                  </strong>
                  <small>
                    {[a.organization, a.email, ...(a.teams ?? [])]
                      .filter(Boolean)
                      .join(" · ") || actorTypeLabel(r, a.type)}
                  </small>
                </button>
              ))}
              {!options.length && <p>Geen passende actieve actor.</p>}
            </div>
          </>
        )}
        {preview instanceof Error ? (
          <p role="alert">{preview.message}</p>
        ) : (
          preview && (
            <>
              {destination && (
                <div className="actor-impact">
                  <h3>
                    Naar {destination.displayName} · {preview.count}
                  </h3>
                  {preview.count ? (
                    <Links items={preview.moving} />
                  ) : (
                    <p>Geen open werk of uitnodigingen.</p>
                  )}
                  {preview.moving.has("Acties") &&
                    !r.config[0]?.currentActorId && (
                      <p>
                        Je werkt zonder naam. Kies eerst ‘Werken als’ als je de
                        overdracht in de actiehistoriek wilt registreren.
                      </p>
                    )}
                  {mode === "merge" && (
                    <>
                      <h3>Fiche van {destination.displayName}</h3>
                      {preview.profile.length ? (
                        <ul>
                          {preview.profile.map((detail, i) => (
                            <li key={i}>{detail}</li>
                          ))}
                        </ul>
                      ) : (
                        <p>Alle gegevens zijn al aanwezig.</p>
                      )}
                    </>
                  )}
                </div>
              )}
              {preview.archive && (
                <div className="actor-impact">
                  <h3>Blijft bij {actor.displayName}</h3>
                  <Links items={preview.retained} />
                  <p>
                    De fiche blijft inactief. Eerdere bijdragen, verslagen en
                    wijzigingen behouden hun auteur.
                  </p>
                  {preview.remaining.size > 0 && (
                    <details>
                      <summary>
                        Alle bewaarde verwijzingen per onderdeel
                      </summary>
                      <p>
                        Inclusief auteurschap en wijzigingshistoriek. Elk record
                        telt één keer per onderdeel.
                      </p>
                      <dl>
                        {[...preview.remaining].map(([key, n]) => (
                          <div key={key}>
                            <dt>{labels[key] ?? key}</dt>
                            <dd>{n}</dd>
                          </div>
                        ))}
                      </dl>
                    </details>
                  )}
                </div>
              )}
              {r.config[0]?.currentActorId === actor.id && (
                <p>Je keuze bij ‘Werken als’ wordt gewist.</p>
              )}
              {!preview.archive && (
                <p>De oorspronkelijke fiche wordt definitief verwijderd.</p>
              )}
              {mode === "remove" && preview.archive && !actor.active ? (
                <p>
                  Definitief verwijderen kan pas als alle koppelingen zijn
                  afgehandeld.
                </p>
              ) : (
                <Button
                  onClick={() => {
                    if (useAppStore.getState().session?.state !== state) return
                    if (
                      !window.confirm(
                        mode === "merge" && destination
                          ? actor.displayName +
                              " samenvoegen met " +
                              destination.displayName +
                              "? De oorspronkelijke fiche wordt " +
                              (preview.archive
                                ? "inactief bewaard."
                                : "definitief verwijderd.")
                          : actor.displayName +
                              (preview.archive
                                ? " inactief maken"
                                : " definitief verwijderen") +
                              (destination
                                ? " en " +
                                  preview.count +
                                  (preview.count === 1
                                    ? " koppeling"
                                    : " koppelingen") +
                                  " overdragen aan " +
                                  destination.displayName
                                : "") +
                              "?",
                      )
                    )
                      return
                    replace(preview.state)
                    onClose()
                  }}
                >
                  {mode === "merge"
                    ? "Samenvoegen bevestigen"
                    : preview.archive
                      ? destination
                        ? "Overdragen en inactief maken"
                        : "Inactief maken"
                      : "Definitief verwijderen"}
                </Button>
              )}
            </>
          )
        )}
      </section>
      <section>
        <h3>Teams</h3>
        <div className="team-chips">
          {actor.teams?.map((t) => (
            <button
              type="button"
              key={t}
              aria-label={"Uit team " + t + " halen"}
              onClick={() => updateTeams(actor.teams!.filter((v) => v !== t))}
            >
              {t} ×
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const node = e.currentTarget.elements.namedItem(
              "team",
            ) as HTMLInputElement
            if (node.value.trim()) {
              updateTeams([...(actor.teams ?? []), ...node.value.split(";")])
              node.value = ""
            }
          }}
        >
          <input
            name="team"
            list="team-options"
            autoComplete="off"
            placeholder="Kies of typ een team"
            aria-label="Team toevoegen"
          />
          <Button type="submit" variant="secondary">
            Toevoegen
          </Button>
        </form>
        {error && <p role="alert">{error}</p>}
      </section>
      <CustomFieldRecordEditor entity="actors" recordId={actor.id} />
    </div>
  )
}
