import { Fragment, useState } from "react"
import { useAppStore } from "../../app/state/app-store"
import {
  actorOptions,
  newActorOption,
  saveActorOptions,
} from "../../application/services/actor-types"
import {
  objectCatalog,
  type ObjectKey,
} from "../../application/services/object-catalog"
import { configurable, type ActorTypeOption } from "../../domain"
import { Button } from "../../design-system/components"
import { ChoiceGrid } from "../settings/settings-grid"
import { FieldGroup } from "./field-group"

function ActorChoices({
  close,
  mark,
}: {
  close: () => void
  mark: (key: string, dirty: boolean) => void
}) {
  const records = useAppStore((s) => s.session!.state.records)
  const [initial] = useState(() => actorOptions(records))
  const [rows, set] = useState<readonly ActorTypeOption[]>(initial)
  const [fresh, add] = useState("")
  const [error, fail] = useState("")
  const counts = new Map<string, number>()
  for (const actor of records.actors)
    counts.set(actor.type, (counts.get(actor.type) ?? 0) + 1)
  function append(input: string) {
    mark("actor-types", true)
    const names = input
      .split(/[\r\n\t]/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (names.length) set([...rows, ...names.map(newActorOption)])
    add("")
  }
  return (
    <form
      className="sys-choices"
      onChange={() => mark("actor-types", true)}
      onSubmit={(e) => {
        e.preventDefault()
        try {
          const store = useAppStore.getState()
          const current = store.session!.state
          if (
            JSON.stringify(actorOptions(current.records)) !==
            JSON.stringify(initial)
          )
            throw Error(
              "De types zijn intussen gewijzigd. Open de lijst opnieuw.",
            )
          store.replaceDomainState(
            saveActorOptions(
              current,
              fresh.trim() ? [...rows, newActorOption(fresh)] : rows,
            ),
          )
          close()
        } catch (error) {
          fail((error as Error).message)
        }
      }}
    >
      <p>
        Wijzig de naam op de rij. Alle gekoppelde actoren volgen de nieuwe naam.
      </p>
      {rows.map((row, i) => (
        <label key={row.key}>
          <input
            autoComplete="off"
            maxLength={80}
            aria-label={"Actortype " + (i + 1)}
            value={row.label}
            onChange={(e) =>
              set(
                rows.map((r, j) =>
                  i === j ? { ...r, label: e.target.value } : r,
                ),
              )
            }
          />
          <small>
            {row.key === "Intern" ? "Standaard · " : ""}
            {counts.get(row.key) ?? 0}{" "}
            {counts.get(row.key) === 1 ? "actor" : "actoren"}
          </small>
        </label>
      ))}
      <label>
        <input
          autoComplete="off"
          maxLength={80}
          placeholder="＋ Actortype of plak uit Excel"
          aria-label="Nieuw actortype"
          value={fresh}
          onChange={(e) => add(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault()
              append(fresh)
            }
          }}
          onPaste={(e) => {
            const t = e.clipboardData.getData("text/plain")
            if (/[\r\n\t]/.test(t)) {
              e.preventDefault()
              append(t)
            }
          }}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <div className="custom-fields-toolbar">
        <Button type="submit">Keuzes opslaan</Button>
        <Button variant="tertiary" onClick={close}>
          Annuleren
        </Button>
      </div>
    </form>
  )
}

const descriptions: Record<string, string> = {
  type: "Bepaalt de indeling van actoren.",
  currentUpdateId: "Volgt de actuele stand in het journaal.",
  planningStatus: "Volgt de voortgang van de planning.",
  completedAt: "Wordt ingevuld bij het afronden van de actie.",
  sourceMeetingId: "Verwijst naar het overleg waarin de actie is ontstaan.",
  cadence: "Bepaalt het ritme van de overlegreeks.",
  meetingId: "Koppelt de bijdrage aan het overleg waar ze aan bod kwam.",
  requestedFromIds: "Geeft aan van wie je een antwoord verwacht.",
  dueDate: "Geeft aan tegen wanneer je een antwoord verwacht.",
  urlOrReference: "Verwijst naar het document of de foto.",
  date: "Geeft aan wanneer het document of de foto is vastgelegd.",
  authorActorId: "Vermeldt wie het document of de foto toevoegde.",
  description: "Geeft extra uitleg bij de bijlage.",
  nextMeetingDate: "Stelt de datum van het vervolgoverleg voor.",
  role: "Beschrijft de verantwoordelijkheid binnen dit overleg of de planning.",
  objectId: "Koppelt het punt aan het oorspronkelijke dossier.",
  purpose: "Geeft aan wat je met het agendapunt wil bereiken.",
  section: "Groepeert de punten op de agenda.",
  minutes: "Reserveert het aantal minuten voor dit punt.",
  reason: "Licht toe waarom het punt op de agenda staat.",
  recurring: "Neemt het punt mee naar een vervolgoverleg.",
  notes: "Bewaart de notities bij de bespreking.",
  draftDate: "Geeft aan wanneer het concept werd opgesteld.",
  finalDate: "Geeft aan wanneer het verslag definitief werd.",
  pdfReference: "Verwijst naar het bewaarde verslag.",
  progressPercent: "Toont welk deel van het werk klaar is.",
  intensity: "Geeft aan hoe intensief je in deze fase aan het project werkt.",
  ownerActorId: "Verwijst naar de verantwoordelijke voor de opvolging.",
  dependsOnPhaseId: "Geeft aan na welke fase dit werk kan beginnen.",
  startDate: "Markeert de start van het geplande werk.",
  actualEndDate: "Legt vast wanneer het werk klaar was.",
  topicId: "Verbindt de planning met een onderwerp uit het journaal.",
  phaseId: "Verbindt dit item met de bijbehorende fase.",
  actorId: "Koppelt de capaciteit aan een actor.",
  availabilityExceptions:
    "Legt tijdelijke wijzigingen in beschikbaarheid vast.",
  reportStyle: "Bepaalt de presentatie van het verslag.",
}
export function SystemFields({
  entity,
  mark,
}: {
  entity: ObjectKey
  mark: (key: string, dirty: boolean) => void
}) {
  const records = useAppStore((s) => s.session!.state.records)
  const item = objectCatalog[entity]
  const [expanded, toggle] = useState(false)
  const [dirty, setDirty] = useState(false)
  const meeting = entity === "meetings"
  const choices = meeting
    ? records.choiceLists
        .filter((c) => c.listKey === "meeting-type")
        .sort((a, b) => a.order - b.order)
    : []
  const rows = [
    ...item.core,
    ...Object.entries(item.extra)
      .filter(([key]) => !configurable(entity, key))
      .map(
        ([key, name]) =>
          [
            key,
            name,
            "Systeem",
            descriptions[key] ??
              "Onderdeel van " + item.label.toLocaleLowerCase("nl") + ".",
          ] as const,
      ),
  ]
  function edit(open: boolean) {
    toggle(open)
    if (entity === "actors" && !open) {
      mark("actor-types", false)
      setDirty(false)
    }
  }
  return (
    <FieldGroup
      scope={"settings." + entity}
      title="Systeemvelden"
      count={rows.length}
    >
      <p>{item.hint}</p>
      <table
        className="catalog-table system-fields"
        aria-label={"Systeemvelden voor " + item.label}
      >
        <thead>
          <tr>
            <th>Veld</th>
            <th>Bij aanmaak</th>
            <th>Gebruik</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([key, name, source, note]) => {
            const editable = (entity === "actors" || meeting) && key === "type"
            return (
              <Fragment key={key}>
                <tr>
                  <th scope="row">{name}</th>
                  <td data-input={source === "Invullen" || source === "Kiezen"}>
                    {editable ? (
                      <button
                        type="button"
                        className="system-edit"
                        aria-expanded={expanded}
                        aria-label={"Keuzes voor " + name}
                        onClick={() => {
                          if (!dirty) edit(!expanded)
                          else if (
                            window.confirm(
                              "De lijst sluiten zonder op te slaan?",
                            )
                          )
                            edit(false)
                        }}
                      >
                        Keuzes (
                        {meeting
                          ? choices.filter((x) => x.active).length
                          : actorOptions(records).length}
                        ) {expanded ? "▴" : "▾"}
                      </button>
                    ) : (
                      source
                    )}
                  </td>
                  <td>{note}</td>
                </tr>
                {editable && expanded && (
                  <tr className="system-editor">
                    <td colSpan={3}>
                      {meeting ? (
                        <>
                          <p>
                            Een nieuwe naam geldt ook voor open concepten.
                            Afgelopen en definitieve overleggen behouden hun
                            oorspronkelijke naam.
                          </p>
                          <ChoiceGrid
                            values={choices}
                            listKey="meeting-type"
                            title="Overlegtype"
                          />
                        </>
                      ) : (
                        <ActorChoices
                          mark={(key, value) => {
                            mark(key, value)
                            setDirty(value)
                          }}
                          close={() => edit(false)}
                        />
                      )}
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
    </FieldGroup>
  )
}
