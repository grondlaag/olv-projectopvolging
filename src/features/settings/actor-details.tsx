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
export function ActorDetails({
  actor,
  onClose,
}: {
  actor: Actor
  onClose: () => void
}) {
  const state = useAppStore((s) => s.session!.state)
  const replace = useAppStore((s) => s.replaceDomainState)
  const [query, search] = useState("")
  const [to, choose] = useState<UUID>()
  const [error, fail] = useState("")
  const [mode, select] = useState<ActorOperation>()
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
  const options = r.actors
    .filter(
      (a) =>
        a.id !== actor.id &&
        a.active &&
        a.audit.active &&
        [a.displayName, a.organization, a.email, ...(a.teams ?? [])]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) => a.displayName.localeCompare(b.displayName, "nl"))
  const roles = [
    [
      "Projecten",
      r.projects.filter((p) => p.coordinatorActorId === actor.id).length,
    ],
    ["Acties", r.actions.filter((a) => a.ownerActorId === actor.id).length],
    ["Topics", r.topics.filter((t) => t.ownerActorId === actor.id).length],
    [
      "Overleg",
      r.meetingParticipants.filter((p) => p.actorId === actor.id).length,
    ],
  ]
  return (
    <div className="actor-detail">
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
      <section>
        <h3>Koppelingen</h3>
        <dl>
          {roles.map(([name, total]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{total}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <h3>Actor beheren</h3>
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
        {mode && mode !== "remove" && (
          <>
            <p>
              {mode === "merge"
                ? "Kies de fiche die je behoudt. De ingevulde contactgegevens van die fiche krijgen voorrang. Teams en ontbrekende gegevens worden aangevuld."
                : "De opvolger neemt de verantwoordelijkheden over. De oorspronkelijke actor wordt inactief."}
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
              {options.map((a) => (
                <button
                  key={a.id}
                  aria-pressed={to === a.id}
                  onClick={() => choose(a.id)}
                >
                  <strong>{a.displayName}</strong>
                  <small>
                    {[a.organization, a.email, ...(a.teams ?? [])]
                      .filter(Boolean)
                      .join(" · ") || a.type}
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
              <h3>
                {destination ? "Naar " + destination.displayName : "Controle"}
              </h3>
              <dl>
                {[...preview.summary].map(([label, n]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{n}</dd>
                  </div>
                ))}
              </dl>
              {preview.meetings.length > 0 && (
                <ul>
                  {preview.meetings.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              )}
              {!!preview.remaining.length && (
                <p>
                  De fiche blijft inactief bewaard voor verwijzingen in{" "}
                  {preview.remaining.map((k) => labels[k] ?? k).join(", ")}.
                </p>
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
                        actor.displayName +
                          (preview.archive
                            ? " inactief maken"
                            : " definitief verwijderen") +
                          (destination
                            ? " en " +
                              preview.count +
                              " koppelingen overdragen aan " +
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
    </div>
  )
}
