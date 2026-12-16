import { describe, expect, it } from "vitest"
import {
  SettingsManagementError,
  SettingsManagementService,
} from "../application/services"
import { JsonDataFileGateway } from "../infrastructure/json"
import { createPortfolioTestSession, testIds } from "./test-data"

describe("instellingenbeheer", () => {
  it("beheert hoofdstuk, cluster, actor, huidige actor en keuzelijst", () => {
    const service = new SettingsManagementService()
    let state = new JsonDataFileGateway().createNewSession().state

    const chapter = service.createChapter(state, {
      code: "H6",
      title: "Digitale infrastructuur",
      active: true,
    })
    state = chapter.state
    const cluster = service.createCluster(state, {
      chapterId: chapter.record.id,
      code: "CL-DIG",
      title: "Digitale werkplek",
      description: "Beheerbare cluster",
      active: true,
    })
    state = cluster.state
    const actor = service.createActor(state, {
      displayName: "Beheerder JSON",
      type: "Intern",
      email: "beheerder@example.test",
      active: true,
    })
    state = actor.state
    const choice = service.createChoice(state, {
      listKey: "site",
      valueKey: "campus-west",
      label: "Campus West",
      active: true,
    })
    state = choice.state
    const general = service.updateGeneral(state, {
      defaultCurrency: "eur",
      currentActorId: actor.record.id,
    })

    expect(
      general.state.indices.chapterById.get(chapter.record.id)?.title,
    ).toBe("Digitale infrastructuur")
    expect(
      general.state.indices.clusterById.get(cluster.record.id)?.chapterId,
    ).toBe(chapter.record.id)
    expect(general.state.indices.actorById.get(actor.record.id)?.active).toBe(
      true,
    )
    expect(general.state.records.choiceLists).toContainEqual(choice.record)
    expect(general.record.defaultCurrency).toBe("EUR")
    expect(general.record.currentActorId).toBe(actor.record.id)
  })

  it("bewaakt unieke codes en verhindert onveilige deactivatie", () => {
    const service = new SettingsManagementService()
    const state = createPortfolioTestSession().state

    expect(() =>
      service.createChapter(state, {
        code: "H1",
        title: "Dubbel",
        active: true,
      }),
    ).toThrow("Deze hoofdstukcode bestaat al.")

    expect(() =>
      service.updateChapter(state, testIds.chapter, {
        code: "H1",
        title: "Gebouw en ruimte",
        active: false,
      }),
    ).toThrow(SettingsManagementError)

    expect(() =>
      service.updateActor(state, testIds.actorOne, {
        displayName: "Anna Coördinator",
        type: "Intern",
        active: false,
      }),
    ).toThrow("Deze actor kan niet worden gedeactiveerd")
  })

  it("laat een ongebruikt record veilig deactiveren en opnieuw activeren", () => {
    const service = new SettingsManagementService()
    let state = new JsonDataFileGateway().createNewSession().state
    const created = service.createChapter(state, {
      code: "TMP",
      title: "Tijdelijk",
      active: true,
    })
    state = created.state
    const disabled = service.updateChapter(state, created.record.id, {
      code: "TMP",
      title: "Tijdelijk",
      active: false,
    })
    expect(disabled.record.audit.active).toBe(false)
    expect(disabled.record.status).toBe("Inactive")

    const enabled = service.updateChapter(disabled.state, created.record.id, {
      code: "TMP",
      title: "Tijdelijk",
      active: true,
    })
    expect(enabled.record.audit.active).toBe(true)
    expect(enabled.record.status).toBe("Active")
  })
})
it("verwijdert ongebruikte actoren en draagt rollen over zonder historische auteurs te vervangen", async () => {
  const { removeActor } = await import("../application/services/actor-removal")
  const service = new SettingsManagementService()
  const gateway = new JsonDataFileGateway()
  const empty = gateway.createNewSession().state
  const first = service.createActor(empty, {
    displayName: "A",
    type: "Intern",
    active: true,
  })
  expect(
    removeActor(first.state, first.record.id).state.records.actors,
  ).toHaveLength(0)
  const second = service.createActor(first.state, {
    displayName: "B",
    type: "Intern",
    active: true,
  })
  const active = service.updateGeneral(second.state, {
    defaultCurrency: "EUR",
    currentActorId: first.record.id,
  })
  const third = service.createActor(active.state, {
    displayName: "C",
    type: "Intern",
    active: true,
  })
  const removed = removeActor(third.state, first.record.id, second.record.id)
  expect(removed.archive).toBe(true)
  expect(
    removed.state.indices.actorById.get(third.record.id)?.audit
      .createdByActorId,
  ).toBe(first.record.id)
  const fixture = createPortfolioTestSession().state
  const from = fixture.records.projects.find(
    (p) => p.coordinatorActorId,
  )!.coordinatorActorId!
  const successor = service.createActor(fixture, {
    displayName: "D",
    type: "Intern",
    active: true,
  })
  expect(() => removeActor(successor.state, from)).toThrow()
  const result = removeActor(successor.state, from, successor.record.id)
  expect(
    result.state.records.projects.some(
      (p) => p.coordinatorActorId === successor.record.id,
    ),
  ).toBe(true)
  const file = gateway.export(result.state)
  expect(
    (await gateway.importText(file.text, file.fileName)).hasBlockingIssues,
  ).toBe(false)
})

it("ontdubbelt uitnodigingen zonder bestaande aanwezigheid te veranderen en bewaart teams", async () => {
  const { MeetingManagementService } = await import("../application/services")
  const { removeActor } = await import("../application/services/actor-removal")
  const gateway = new JsonDataFileGateway()
  const source = createPortfolioTestSession().state
  const a = testIds.actorOne,
    b = testIds.actorTwo
  const settings = new SettingsManagementService()
  let state = settings.updateActor(source, b, {
    ...source.indices.actorById.get(b)!,
    teams: ["Bouw", "Bouw", "Controle"],
  }).state
  for (const attended of [true, false]) {
    const result = new MeetingManagementService().createMeeting(state, {
      title: "Overleg " + String(attended),
      date: "2027-01-21" as import("../domain").LocalDate,
      scopeId: testIds.projectOne,
      scopeType: "Project",
      status: "Concept",
      type: "Projectoverleg",
      chairActorId: a,
      reporterActorId: b,
      participants: [
        { actorId: a, role: "Voorzitter", attended },
        { actorId: b, role: "Verslaggever", attended: false },
      ],
    })
    state = result.state
  }
  const next = removeActor(state, a, b, "transfer")
  expect(state.records.meetingParticipants).toHaveLength(4)
  expect(next.state.records.meetingParticipants).toHaveLength(3)
  expect(
    next.state.records.meetingParticipants.filter((p) => p.actorId === b),
  ).toHaveLength(2)
  expect(
    next.state.records.meetingParticipants.find((p) => p.actorId === a)
      ?.attended,
  ).toBe(true)
  expect(next.state.indices.actorById.get(a)?.active).toBe(false)
  const service = new MeetingManagementService()
  const held = next.state.records.meetings.find(
    (m) => m.title === "Overleg true",
  )!
  const edited = service.updateMeeting(next.state, held.id, {
    ...held,
    title: "Bevestigd",
    participants: [{ actorId: b, attended: false }],
  })
  expect(
    edited.state.indices.meetingParticipantsByMeeting
      .get(held.id)
      ?.find((p) => p.actorId === a)?.attended,
  ).toBe(true)
  const { closeMeeting } =
    await import("../application/services/meeting-workflow")
  const following = closeMeeting(edited.state, held.id, "2027-01-28", false)
  const newId = following.records.meetings.at(-1)!.id
  expect(
    following.indices.meetingParticipantsByMeeting
      .get(newId)
      ?.map((p) => p.actorId),
  ).toEqual([b])
  const file = gateway.export(following)
  const imported = await gateway.importText(file.text, file.fileName)
  expect(imported.hasBlockingIssues).toBe(false)
  expect(imported.state.indices.actorById.get(b)?.teams).toEqual([
    "Bouw",
    "Controle",
  ])
})
it("voegt een foutieve fiche met teams samen zonder een inactief dubbel achter te laten", async () => {
  const { removeActor } = await import("../application/services/actor-removal")
  const service = new SettingsManagementService()
  const first = service.createActor(
    new JsonDataFileGateway().createNewSession().state,
    {
      displayName: "A",
      type: "Intern",
      active: true,
      teams: ["A"],
      email: "test@example.invalid",
    },
  )
  const second = service.createActor(first.state, {
    displayName: "B",
    type: "Intern",
    active: true,
    teams: ["B"],
  })
  const result = removeActor(
    second.state,
    first.record.id,
    second.record.id,
    "merge",
  )
  expect(result.archive).toBe(false)
  expect(result.state.records.actors).toHaveLength(1)
  expect(result.state.records.actors[0]).toMatchObject({
    displayName: "B",
    teams: ["B", "A"],
    email: first.record.email,
  })
})

it("draagt uitsluitend open werk over en bewaart de oude eigenaar bij heropening van het bestand", async () => {
  const { removeActor } = await import("../application/services/actor-removal")
  const { changeAction } =
    await import("../application/services/action-management-service")
  const { withSessionActor } =
    await import("../application/services/session-actor")
  const { validateDomainIntegrity } =
    await import("../application/services/domain-integrity")
  const state = createPortfolioTestSession().state
  const { actorOne: a, actorTwo: b } = testIds
  const original = JSON.stringify(state.records)
  const result = removeActor(state, a, b, "transfer")
  expect(JSON.stringify(state.records)).toBe(original)
  expect(result.moving.get("Acties")).toHaveLength(2)
  expect(result.retained.get("Acties")).toEqual([
    expect.stringContaining("Afgeronde actie"),
  ])
  expect(result.retained.get("Projecten")).toEqual([
    expect.stringContaining("Afgeronde onthaalstudie"),
  ])
  expect(result.count).toBe(3)
  expect(result.state.records.config[0]?.currentActorId).toBeUndefined()
  expect(
    result.state.records.actionHistory.filter(
      (h) =>
        h.field === "ownerActorId" &&
        h.previousValue === state.indices.actorById.get(a)?.displayName &&
        h.newValue === state.indices.actorById.get(b)?.displayName,
    ),
  ).toHaveLength(2)
  const gateway = new JsonDataFileGateway()
  const file = gateway.export(result.state)
  const imported = await gateway.importText(file.text, file.fileName)
  expect(imported.hasBlockingIssues).toBe(false)
  const reopened = withSessionActor(imported.state, b)
  expect(reopened.indices.actorById.get(a)?.active).toBe(false)
  expect(
    reopened.indices.projectById.get(testIds.projectTwo)?.coordinatorActorId,
  ).toBe(a)
  expect(
    reopened.indices.projectById.get(testIds.projectOne)?.coordinatorActorId,
  ).toBe(b)
  const closed = reopened.records.actions.find((x) => x.status === "Afgerond")!
  expect(closed.ownerActorId).toBe(a)
  expect(
    changeAction(reopened, closed.id, {
      priority: "Hoog",
    }).indices.actionById.get(closed.id)?.ownerActorId,
  ).toBe(a)
  expect(() => changeAction(reopened, closed.id, { status: "Open" })).toThrow(
    "actieve actor",
  )
  expect(
    changeAction(reopened, closed.id, {
      status: "Open",
      ownerActorId: b,
    }).indices.actionById.get(closed.id)?.ownerActorId,
  ).toBe(b)
  expect(
    validateDomainIntegrity({
      ...reopened.records,
      actors: reopened.records.actors.filter((x) => x.id !== a),
    }),
  ).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ code: "data.relation.action-owner" }),
    ]),
  )
})

it("laat een actor met enkel historiek uit dienst gaan en bewaart zijn fiche", async () => {
  const settings = new SettingsManagementService()
  const state = createPortfolioTestSession().state
  const { actorOne: a, actorTwo: b } = testIds
  for (const p of state.records.projects)
    if (p.status !== "Afgesloten") p.coordinatorActorId = b
  for (const x of state.records.actions)
    if (x.status !== "Afgerond") x.ownerActorId = b
  const topic = state.indices.topicById.get(testIds.topicClosed)!
  topic.ownerActorId = a
  const actor = state.indices.actorById.get(a)!
  const next = settings.updateActor(state, a, { ...actor, active: false })
  expect(next.state.records.config[0]?.currentActorId).toBeUndefined()
  expect(next.record.audit.active).toBe(false)
  expect(next.state.records.updates[0]?.authorActorId).toBe(a)
  const { TopicManagementService } =
    await import("../application/services/topic-management-service")
  const service = new TopicManagementService()
  expect(() => service.setTopicStatus(next.state, topic.id, "Open")).toThrow(
    "actieve eigenaar",
  )
  const { ProjectJournalService } =
    await import("../application/services/project-journal-service")
  const { withSessionActor } =
    await import("../application/services/session-actor")
  const added = new ProjectJournalService().addEntry(
    withSessionActor(next.state, b),
    topic.id,
    "action",
    "Nieuwe opvolging",
  )
  expect(added.state.records.actions.at(-1)?.ownerActorId).toBe(b)
  const restored = settings.updateActor(next.state, a, {
    ...actor,
    active: true,
  })
  expect(restored.record.id).toBe(a)
  expect(restored.state.records.config[0]?.currentActorId).toBeUndefined()
  expect(
    service.setTopicStatus(restored.state, topic.id, "Open").record
      .ownerActorId,
  ).toBe(a)
})

it("behoudt de koppeling met Planning tot de personeelsasset is aangepast", async () => {
  const { removeActor } = await import("../application/services/actor-removal")
  const { PlanningManagementService } =
    await import("../application/services/planning-management-service")
  const state = createPortfolioTestSession().state
  const { actorOne: a, actorTwo: b } = testIds
  const resource = new PlanningManagementService().createResource(state, {
    type: "human",
    name: "Bouwteam",
    actorId: a,
    capacityFte: 1,
    projectAvailabilityFte: 1,
    weeklyCapacityHours: 38,
  })
  expect(() => removeActor(resource.state, a, b, "transfer")).toThrow(
    /Planning.*Bouwteam/,
  )
  expect(resource.state.records.resources[0]?.actorId).toBe(a)
})
