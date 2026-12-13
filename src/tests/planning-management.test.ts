// @vitest-environment node

import { readFile } from "node:fs/promises"
import { resolve } from "node:path"
import { beforeEach, describe, expect, it } from "vitest"
import {
  buildPortfolioPlanningModel,
  buildResourceCapacity,
  defaultGlobalPlanningFilters,
  isPlanningEntryDelayed,
  summarizePortfolioPlanning,
} from "../application/queries"
import {
  normalizeDomainState,
  PlanningManagementError,
  PlanningManagementService,
  validateDomainIntegrity,
  type PlanningEntryInput,
} from "../application/services"
import {
  hasPlanningDependencyCycle,
  type LocalDate,
  type UUID,
} from "../domain"
import { BrowserExcelWorkbookGateway } from "../infrastructure/excel"
import { createPortfolioTestSession, testIds } from "./test-data"

const service = new PlanningManagementService()
const now = new Date("2026-08-09T10:00:00.000Z")
let sequence = 0

function createUuid(): UUID {
  sequence += 1
  return `f6000000-0000-4000-8000-${String(sequence).padStart(12, "0")}` as UUID
}

function periodInput(
  patch: Partial<PlanningEntryInput> = {},
): PlanningEntryInput {
  return {
    projectId: testIds.projectOne,
    kind: "Custom",
    title: "Uitvoeringsperiode",
    startDate: "2026-08-10" as LocalDate,
    plannedEndDate: "2026-09-15" as LocalDate,
    progressPercent: 25,
    status: "Op schema",
    isMilestone: false,
    ...patch,
  }
}

beforeEach(() => {
  sequence = 0
})

describe("planningitems en topictiming", () => {
  it("ondersteunt een topic zonder planning en maakt precies één primaire entry", () => {
    const state = createPortfolioTestSession().state
    expect(
      state.indices.planningByTopic.get(testIds.topicCritical),
    ).toBeUndefined()

    const result = service.saveTopicTiming(
      state,
      testIds.topicCritical,
      {
        startDate: "2026-08-10" as LocalDate,
        plannedEndDate: "2026-09-01" as LocalDate,
        progressPercent: 10,
        status: "Op schema",
        isMilestone: false,
      },
      { now, createUuid },
    )

    expect(result.record).toMatchObject({
      topicId: testIds.topicCritical,
      projectId: testIds.projectOne,
      kind: "Topic",
      title: "Toegang spoed",
    })
    expect(
      result.state.indices.planningByTopic.get(testIds.topicCritical),
    ).toHaveLength(1)
  })

  it("weigert een tweede primaire planningentry voor hetzelfde topic", () => {
    const first = service.saveTopicTiming(
      createPortfolioTestSession().state,
      testIds.topicCritical,
      {
        startDate: "2026-08-10" as LocalDate,
        plannedEndDate: "2026-09-01" as LocalDate,
        progressPercent: 10,
        status: "Op schema",
        isMilestone: false,
      },
      { now, createUuid },
    )

    expect(() =>
      service.createEntry(
        first.state,
        periodInput({
          topicId: testIds.topicCritical,
          kind: "Topic",
          title: "Dubbele topicplanning",
        }),
        { now, createUuid },
      ),
    ).toThrow("Dit topic heeft al een primaire planningentry.")
  })

  it("maakt een duurloze mijlpaal met logische voortgang", () => {
    const result = service.createEntry(
      createPortfolioTestSession().state,
      {
        projectId: testIds.projectOne,
        kind: "Milestone",
        title: "Bevel van aanvang",
        plannedEndDate: "2026-10-01" as LocalDate,
        progressPercent: 0,
        status: "Niet gestart",
        isMilestone: true,
      },
      { now, createUuid },
    )

    expect(result.record.startDate).toBeUndefined()
    expect(result.record.progressPercent).toBe(0)
    expect(result.record.isMilestone).toBe(true)
  })

  it("maakt een geldige periode en weigert datum- en progressiefouten", () => {
    expect(
      service.createEntry(createPortfolioTestSession().state, periodInput(), {
        now,
        createUuid,
      }).record,
    ).toMatchObject({ startDate: "2026-08-10", progressPercent: 25 })

    expect(() =>
      service.createEntry(
        createPortfolioTestSession().state,
        periodInput({ plannedEndDate: "2026-08-09" as LocalDate }),
      ),
    ).toThrow(PlanningManagementError)
    expect(() =>
      service.createEntry(
        createPortfolioTestSession().state,
        periodInput({ progressPercent: 101 }),
      ),
    ).toThrow("Voortgang moet tussen 0 en 100 procent liggen.")
  })

  it("leidt vertraging af zonder de expliciete status te wijzigen", () => {
    const entry = {
      plannedEndDate: "2026-08-08" as LocalDate,
      status: "Op schema" as const,
    }
    expect(isPlanningEntryDelayed(entry, "2026-08-09")).toBe(true)
    expect(entry.status).toBe("Op schema")
    expect(
      isPlanningEntryDelayed({ ...entry, status: "Afgerond" }, "2026-08-09"),
    ).toBe(false)
  })

  it("vat de portfolio-planning samen zonder projectselectie", () => {
    const state = createPortfolioTestSession().state
    const model = buildPortfolioPlanningModel(
      state,
      defaultGlobalPlanningFilters,
      "2026-08-09",
    )

    expect(summarizePortfolioPlanning(model, "2026-08-09")).toEqual({
      totalProjects: 3,
      projectsWithPlanning: 3,
      projectsWithoutPlanning: 0,
      planningItemCount: 1,
      milestoneCount: 1,
      attentionItemCount: 1,
      indicativeFte: 0,
      unscaledProjectCount: 3,
      sizeCounts: { XS: 0, S: 0, M: 0, L: 0, XL: 0, XXL: 0 },
      earliestDate: "2025-05-01",
      latestDate: "2027-03-01",
    })
  })

  it("projecteert brongebonden acties en beslissingen en berekent omvang-VTE", () => {
    const records = structuredClone(createPortfolioTestSession().state.records)
    records.projects[0]!.size = "L"
    const state = normalizeDomainState(records)
    const model = buildPortfolioPlanningModel(
      state,
      defaultGlobalPlanningFilters,
      "2026-08-09",
    )
    const project = model
      .flatMap((chapter) => chapter.clusters)
      .flatMap((cluster) => cluster.projects)
      .find((item) => item.project.id === testIds.projectOne)!
    const summary = summarizePortfolioPlanning(model, "2026-08-09")

    expect(project.rows.some((row) => row.actionId)).toBe(true)
    expect(project.rows.some((row) => row.updateId)).toBe(true)
    expect(summary.indicativeFte).toBe(1)
    expect(summary.sizeCounts.L).toBe(1)
  })
})

describe("schema-1.1-fasering en resource-inzet", () => {
  const phaseInput = {
    projectId: testIds.projectOne,
    name: "Uitvoering",
    startDate: "2026-08-10" as LocalDate,
    endDate: "2026-09-30" as LocalDate,
    status: "Op schema" as const,
    progressPercent: 20,
    intensity: "Hoog" as const,
  }

  it("bewaakt fasevelden en verhindert verplaatsing naar een ander project", () => {
    const created = service.createPhase(
      createPortfolioTestSession().state,
      phaseInput,
      { now, createUuid },
    )

    expect(() =>
      service.updatePhase(
        created.state,
        created.record.id,
        { ...phaseInput, projectId: testIds.projectTwo },
        { now, createUuid },
      ),
    ).toThrow("kan niet naar een ander project verhuizen")
    expect(() =>
      service.updatePhase(
        created.state,
        created.record.id,
        { ...phaseInput, progressPercent: 101 },
        { now, createUuid },
      ),
    ).toThrow("Voortgang moet tussen 0 en 100 procent liggen")
  })

  it("vereist precies één correct getypeerde resourcekoppeling", () => {
    const resource = service.createResource(
      createPortfolioTestSession().state,
      {
        type: "human",
        name: "Projectleider",
        actorId: testIds.actorOne,
        capacityFte: 1,
        projectAvailabilityFte: 0.5,
        weeklyCapacityHours: 40,
      },
      { now, createUuid },
    )
    const assignmentInput = {
      projectId: testIds.projectOne,
      resourceType: "human" as const,
      resourceId: resource.record.id,
      startDate: "2026-08-10" as LocalDate,
      endDate: "2026-09-30" as LocalDate,
      allocation: 0.25,
      allocationMode: "fte" as const,
    }
    const assigned = service.createAssignment(resource.state, assignmentInput, {
      now,
      createUuid,
    })
    expect(validateDomainIntegrity(assigned.state.records)).toEqual([])

    expect(() =>
      service.createAssignment(
        resource.state,
        { ...assignmentInput, roleId: resource.record.id },
        { now, createUuid },
      ),
    ).toThrow("precies één")
  })

  it("past een sjabloon toe en signaleert overbelasting per maand", () => {
    const records = structuredClone(createPortfolioTestSession().state.records)
    records.projects[0]!.size = "L"
    const templated = service.applyTemplate(
      normalizeDomainState(records),
      testIds.projectOne,
      "renovatie-klein",
      { now, createUuid },
    )

    expect(templated.record).toHaveLength(4)
    expect(
      templated.state.indices.assignmentsByProject.get(testIds.projectOne),
    ).toHaveLength(4)
    const resource = templated.state.records.resources.at(-1)!
    const extra = service.createAssignment(
      templated.state,
      {
        projectId: testIds.projectOne,
        phaseId: templated.record[0]!.id,
        resourceType: "role",
        roleId: resource.id,
        startDate: templated.record[0]!.startDate,
        endDate: templated.record[0]!.endDate,
        allocation: 2,
        allocationMode: "fte",
      },
      { now, createUuid },
    )

    const filled = buildResourceCapacity(extra.state)
    expect(filled.some((p) => p.indicativeHours > 0)).toBe(true)
    expect(filled.some((p) => p.conflict)).toBe(false)
    const more = service.createAssignment(
      extra.state,
      {
        projectId: testIds.projectOne,
        roleId: resource.id,
        resourceType: "role",
        startDate: templated.record[0]!.startDate,
        endDate: templated.record[0]!.endDate,
        allocation: 1,
        allocationMode: "hours",
      },
      { now, createUuid },
    )
    expect(buildResourceCapacity(more.state).some((p) => p.conflict)).toBe(true)
  })

  it("bewerkt en archiveert strategische planningrecords audit-safe", () => {
    const created = service.createPhase(
      createPortfolioTestSession().state,
      phaseInput,
      { now, createUuid },
    )
    const milestone = service.createMilestone(
      created.state,
      {
        projectId: testIds.projectOne,
        phaseId: created.record.id,
        name: "Technische oplevering",
        date: "2026-09-20" as LocalDate,
        status: "Gepland",
      },
      { now, createUuid },
    )
    const updated = service.updateMilestone(
      milestone.state,
      milestone.record.id,
      {
        projectId: testIds.projectOne,
        phaseId: created.record.id,
        name: "Voorlopige oplevering",
        date: "2026-09-22" as LocalDate,
        status: "Behaald",
      },
      { now, createUuid },
    )
    const archived = service.archiveMilestone(
      updated.state,
      updated.record.id,
      { now, createUuid },
    )

    expect(updated.record.name).toBe("Voorlopige oplevering")
    expect(archived.record.audit.active).toBe(false)
    expect(() =>
      service.archivePhase(milestone.state, created.record.id, {
        now,
        createUuid,
      }),
    ).toThrow("gekoppelde fases")
  })

  it("verlaagt weekcapaciteit door afwezigheid en bewaakt één asset per actor", () => {
    const person = service.createResource(
      createPortfolioTestSession().state,
      {
        type: "human",
        name: "Anna capaciteit",
        actorId: testIds.actorOne,
        capacityFte: 1,
        projectAvailabilityFte: 1,
        weeklyCapacityHours: 40,
      },
      { now, createUuid },
    )
    expect(() =>
      service.createResource(person.state, {
        type: "human",
        name: "Dubbele Anna",
        actorId: testIds.actorOne,
        capacityFte: 1,
        projectAvailabilityFte: 1,
        weeklyCapacityHours: 40,
      }),
    ).toThrow("al aan een actieve personeelsasset")
    const assigned = service.createAssignment(
      person.state,
      {
        projectId: testIds.projectOne,
        resourceType: "human",
        resourceId: person.record.id,
        startDate: "2026-09-07" as LocalDate,
        endDate: "2026-09-11" as LocalDate,
        allocation: 0.5,
        allocationMode: "fte",
      },
      { now, createUuid },
    )
    const absent = service.addResourceAvailability(
      assigned.state,
      person.record.id,
      {
        startDate: "2026-09-07" as LocalDate,
        endDate: "2026-09-13" as LocalDate,
        availabilityPercent: 0,
        reason: "Verlof",
      },
      { now, createUuid },
    )
    const week = buildResourceCapacity(
      absent.state,
      { startDate: "2026-09-07", endDate: "2026-09-13" },
      "week",
    )[0]!

    expect(week).toMatchObject({
      capacityFte: 0,
      availabilityPercent: 0,
      conflict: true,
    })
    const restored = service.archiveResourceAvailability(
      absent.state,
      person.record.id,
      absent.record.id,
      { now, createUuid },
    )
    expect(
      buildResourceCapacity(
        restored.state,
        { startDate: "2026-09-07", endDate: "2026-09-13" },
        "week",
      )[0]?.capacityFte,
    ).toBe(1)
  })
})

describe("finish-to-start-afhankelijkheden", () => {
  function entries() {
    const first = service.createEntry(
      createPortfolioTestSession().state,
      periodInput({ title: "Voorganger" }),
      { now, createUuid },
    )
    const second = service.createEntry(
      first.state,
      periodInput({ title: "Opvolger" }),
      { now, createUuid },
    )
    return { first, second }
  }

  it("maakt uitsluitend een geldige finish-to-start-koppeling", () => {
    const { first, second } = entries()
    const result = service.createDependency(
      second.state,
      {
        predecessorPlanningId: first.record.id,
        successorPlanningId: second.record.id,
      },
      { now, createUuid },
    )
    expect(result.record.type).toBe("FinishToStart")
  })

  it("weigert self- en cross-project-afhankelijkheden", () => {
    const { first, second } = entries()
    expect(() =>
      service.createDependency(second.state, {
        predecessorPlanningId: first.record.id,
        successorPlanningId: first.record.id,
      }),
    ).toThrow("Een planningitem kan niet van zichzelf afhangen.")

    const otherProject = service.createEntry(
      second.state,
      periodInput({ projectId: testIds.projectThree, title: "Ander project" }),
      { now, createUuid },
    )
    expect(() =>
      service.createDependency(otherProject.state, {
        predecessorPlanningId: first.record.id,
        successorPlanningId: otherProject.record.id,
      }),
    ).toThrow("Afhankelijkheden moeten binnen hetzelfde project blijven.")
  })

  it("detecteert een cyclus als pure domeinfunctie en weigert de mutatie", () => {
    const { first, second } = entries()
    const dependency = service.createDependency(
      second.state,
      {
        predecessorPlanningId: first.record.id,
        successorPlanningId: second.record.id,
      },
      { now, createUuid },
    )
    expect(
      hasPlanningDependencyCycle([
        dependency.record,
        {
          predecessorPlanningId: second.record.id,
          successorPlanningId: first.record.id,
        },
      ]),
    ).toBe(true)
    expect(() =>
      service.createDependency(dependency.state, {
        predecessorPlanningId: second.record.id,
        successorPlanningId: first.record.id,
      }),
    ).toThrow("Deze afhankelijkheid zou een cyclus in de planning maken.")
  })
})

describe("planning Excelroundtrip en schaal", () => {
  it("behoudt topictiming, mijlpaal, custom item, dependency, progress en status", async () => {
    const fixturePath = resolve(
      process.cwd(),
      "src/tests/fixtures/excel/small-valid.xlsx",
    )
    const bytes = await readFile(fixturePath)
    const sourceBuffer = bytes.buffer.slice(
      bytes.byteOffset,
      bytes.byteOffset + bytes.byteLength,
    ) as ArrayBuffer
    const gateway = new BrowserExcelWorkbookGateway()
    const imported = await gateway.importBuffer(
      sourceBuffer,
      "small-valid.xlsx",
    )
    const topicEntry = imported.state.records.planning.find(
      (entry) => entry.kind === "Topic",
    )!
    const updated = service.updateEntry(
      imported.state,
      topicEntry.id,
      {
        projectId: topicEntry.projectId,
        topicId: topicEntry.topicId!,
        kind: "Topic",
        title: topicEntry.title,
        startDate: topicEntry.startDate!,
        plannedEndDate: topicEntry.plannedEndDate,
        progressPercent: 63,
        status: "Risico",
        isMilestone: false,
      },
      { now, createUuid },
    )
    const custom = service.createEntry(
      updated.state,
      periodInput({
        projectId: topicEntry.projectId,
        title: "Tijdelijke logistieke zone",
        status: "Op schema",
      }),
      { now, createUuid },
    )
    const milestone = custom.state.records.planning.find(
      (entry) => entry.kind === "Milestone",
    )!
    const dependency = service.createDependency(
      custom.state,
      {
        predecessorPlanningId: milestone.id,
        successorPlanningId: custom.record.id,
      },
      { now, createUuid },
    )
    const exported = await gateway.export(dependency.state, sourceBuffer)
    const reimported = await gateway.importBuffer(
      exported.buffer,
      exported.fileName,
    )

    expect(reimported.hasBlockingIssues).toBe(false)
    expect(
      reimported.state.indices.planningById.get(topicEntry.id),
    ).toMatchObject({ progressPercent: 63, status: "Risico" })
    expect(
      reimported.state.indices.planningById.get(custom.record.id)?.title,
    ).toBe("Tijdelijke logistieke zone")
    expect(
      reimported.state.indices.planningById.get(milestone.id)?.isMilestone,
    ).toBe(true)
    expect(
      reimported.state.indices.planningDependencyById.get(dependency.record.id),
    ).toMatchObject({
      predecessorPlanningId: milestone.id,
      successorPlanningId: custom.record.id,
      type: "FinishToStart",
    })
  }, 30_000)

  it("bouwt de portfolioquery met de gedocumenteerde performancefixture zonder geneste GUID-scans", () => {
    const base = createPortfolioTestSession().state
    const records = structuredClone(base.records)
    records.projects = []
    records.planning = []
    for (let projectIndex = 0; projectIndex < 500; projectIndex += 1) {
      const projectId =
        `c0000000-0000-4000-8000-${String(projectIndex).padStart(12, "0")}` as UUID
      records.projects.push({
        ...base.records.projects[0]!,
        id: projectId,
        code: `PERF-${projectIndex}`,
      })
      for (let itemIndex = 0; itemIndex < 10; itemIndex += 1) {
        records.planning.push({
          ...base.records.planning[0]!,
          id: `d${String(projectIndex).padStart(7, "0")}-0000-4000-8000-${String(itemIndex).padStart(12, "0")}` as UUID,
          projectId,
          kind: "Custom",
          title: `Item ${itemIndex}`,
          startDate: "2026-01-01" as LocalDate,
          isMilestone: false,
          order: itemIndex + 1,
        })
      }
    }
    const state = normalizeDomainState(records)
    const started = performance.now()
    const model = buildPortfolioPlanningModel(
      state,
      defaultGlobalPlanningFilters,
      "2026-08-09",
    )
    const duration = performance.now() - started
    expect(
      model[0]?.clusters.flatMap((cluster) => cluster.projects),
    ).toHaveLength(500)
    expect(duration).toBeLessThan(2_500)
  })
})

describe("Capaciteit in werkuren", () => {
  function scenario(
    mode: "hours" | "fte" | "total",
    allocation: number,
    start = "2026-09-07",
    end = "2026-09-11",
    partTime = false,
  ) {
    const resource = service.createResource(
      createPortfolioTestSession().state,
      {
        type: "human",
        name: "Team A",
        capacityFte: partTime ? 0.8 : 1,
        projectAvailabilityFte: partTime ? 0.52 : 0.5,
        weeklyCapacityHours: partTime ? 30.4 : 38,
      },
      { now, createUuid },
    )
    const result = service.createAssignment(
      resource.state,
      {
        resourceType: "human",
        resourceId: resource.record.id,
        projectId: testIds.projectOne,
        startDate: start as LocalDate,
        endDate: end as LocalDate,
        allocation,
        allocationMode: mode,
      },
      { now, createUuid },
    )
    return { state: result.state, id: resource.record.id }
  }
  it("toont 3 uur tekort bij 22 ingeplande uren en een halve projectweek", () => {
    const { state } = scenario("hours", 22)
    expect(buildResourceCapacity(state, undefined, "week")[0]).toMatchObject({
      availableHours: 19,
      demandHours: 22,
      balanceHours: -3,
      conflict: true,
    })
  })
  it("verdeelt 80% met 65% projecttijd over vijf werkdagen en gebruikt de laagste beschikbaarheid", () => {
    const { state, id } = scenario("fte", 0.52, undefined, undefined, true)
    expect(buildResourceCapacity(state, undefined, "week")[0]).toMatchObject({
      availableHours: 19.76,
      demandHours: 19.76,
      conflict: false,
    })
    const absence = {
      startDate: "2026-09-07" as LocalDate,
      endDate: "2026-09-08" as LocalDate,
      availabilityPercent: 50,
      reason: "Opleiding",
    }
    const partial = service.addResourceAvailability(state, id, absence, {
      now,
      createUuid,
    })
    const leave = service.addResourceAvailability(
      partial.state,
      id,
      {
        ...absence,
        endDate: absence.startDate,
        availabilityPercent: 0,
        reason: "Verlof",
      },
      { now, createUuid },
    )
    expect(
      buildResourceCapacity(leave.state, undefined, "week")[0],
    ).toMatchObject({
      availabilityPercent: 70,
      availableHours: 13.832,
      overloadDates: ["2026-09-07", "2026-09-08"],
    })
  })
  it("verdeelt totaaluren één keer over de maandgrens", () => {
    const { state } = scenario("total", 12, "2026-08-28", "2026-09-02")
    expect(buildResourceCapacity(state).map((p) => p.demandHours)).toEqual([
      6, 6,
    ])
    expect(
      buildResourceCapacity(state, undefined, "week").map((p) => p.demandHours),
    ).toEqual([3, 9])
  })
  it("houdt een dagpiek zichtbaar bij een positief maandsaldo", () => {
    const { state } = scenario("hours", 22, "2026-09-07", "2026-09-07")
    expect(buildResourceCapacity(state)[0]).toMatchObject({
      demandHours: 4.4,
      availableHours: 83.6,
      conflict: true,
      overloadDates: ["2026-09-07"],
    })
  })
  it("behoudt expliciet geboekte weekenduren bij nul dagcapaciteit", () => {
    const { state } = scenario("total", 6, "2026-09-12", "2026-09-13")
    expect(buildResourceCapacity(state)[0]).toMatchObject({
      demandHours: 6,
      overloadDates: ["2026-09-12"],
    })
  })
})

describe("Fasetabel", () => {
  const date = (value: string) => value as LocalDate
  const options = { now, createUuid }
  const input = {
    projectId: testIds.projectOne,
    name: "Ontwerp",
    startDate: date("2026-09-07"),
    endDate: date("2026-09-11"),
    status: "Op schema" as const,
    progressPercent: 0,
    intensity: "Normaal" as const,
  }
  function setup() {
    const phase = service.createPhase(
      createPortfolioTestSession().state,
      input,
      options,
    )
    const person = service.createResource(
      phase.state,
      {
        type: "human",
        name: "Team A",
        capacityFte: 1,
        projectAvailabilityFte: 0.5,
        weeklyCapacityHours: 38,
      },
      options,
    )
    const assignment = {
      projectId: input.projectId,
      phaseId: phase.record.id,
      resourceId: person.record.id,
      resourceType: "human" as const,
      startDate: input.startDate,
      endDate: input.endDate,
      allocation: 10,
      allocationMode: "hours" as const,
    }
    const full = service.createAssignment(person.state, assignment, options)
    const partial = service.createAssignment(
      full.state,
      {
        ...assignment,
        startDate: date("2026-09-08"),
        endDate: date("2026-09-09"),
      },
      options,
    )
    return { state: partial.state, phase: phase.record }
  }
  it("verplaatst toewijzingen met behoud van duur en bron-ID in één wijziging", () => {
    const { state, phase } = setup()
    const original = structuredClone(state.records)
    const next = service.updatePhase(
      state,
      phase.id,
      { ...phase, startDate: date("2026-09-14"), endDate: date("2026-09-18") },
      options,
    ).state
    expect(state.records).toEqual(original)
    expect(next.records.resourceAssignments).toMatchObject([
      {
        id: original.resourceAssignments[0]!.id,
        startDate: "2026-09-14",
        endDate: "2026-09-18",
      },
      {
        id: original.resourceAssignments[1]!.id,
        startDate: "2026-09-15",
        endDate: "2026-09-16",
      },
    ])
    expect(next.records.log.length).toBe(original.log.length + 1)
    expect(validateDomainIntegrity(next.records)).toEqual([])
  })
  it("wijzigt alleen de volledige inzet bij een andere duur en beschermt de deelinzet", () => {
    const { state, phase } = setup()
    const next = service.updatePhase(
      state,
      phase.id,
      { ...phase, endDate: date("2026-09-10") },
      options,
    ).state
    expect(next.records.resourceAssignments.map((a) => a.endDate)).toEqual([
      "2026-09-10",
      "2026-09-09",
    ])
    expect(() =>
      service.updatePhase(
        state,
        phase.id,
        { ...phase, endDate: date("2026-09-08") },
        options,
      ),
    ).toThrow("deeltoewijzing")
    expect(() =>
      service.updatePhase(
        state,
        phase.id,
        { ...phase, startDate: date("2026-02-30") },
        options,
      ),
    ).toThrow("geldige datums")
  })
  it("bewaakt beide kanten van de afhankelijkheid en kan een voorganger losmaken", () => {
    const { state, phase } = setup()
    const following = service.createPhase(
      state,
      {
        ...input,
        name: "Bouw",
        startDate: date("2026-09-12"),
        endDate: date("2026-09-15"),
        dependsOnPhaseId: phase.id,
      },
      options,
    )
    expect(() =>
      service.updatePhase(
        following.state,
        phase.id,
        { ...phase, endDate: date("2026-09-12") },
        options,
      ),
    ).toThrow("opvolger")
    expect(() =>
      service.updatePhase(
        following.state,
        following.record.id,
        { ...following.record, startDate: phase.endDate },
        options,
      ),
    ).toThrow("Start na")
    expect(() =>
      service.updatePhase(
        following.state,
        phase.id,
        { ...phase, dependsOnPhaseId: following.record.id },
        options,
      ),
    ).toThrow("cyclus")
    expect(
      service.updatePhase(
        following.state,
        following.record.id,
        { ...input, name: "Bouw" },
        options,
      ).record.dependsOnPhaseId,
    ).toBeUndefined()
  })
})
