import { describe, expect, it } from "vitest"
import {
  createDataSessionSnapshot,
  restoreDataSession,
  ProjectManagementService,
} from "../application/services"
import { JsonDataFileGateway } from "../infrastructure/json"
import { createPortfolioTestSession } from "./test-data"

describe("verliesloos werkruimteherstel", () => {
  it("bewaart onbekende metadata en collecties tijdens bewerken, herstel en twee roundtrips", async () => {
    const gateway = new JsonDataFileGateway()
    const source = JSON.parse(
      gateway.export(createPortfolioTestSession().state).text,
    )
    source.externalMetadata = { revision: 7, labels: ["één", "twee"] }
    source.records.fileVersions = [{ filename: "dossier.pdf", version: 2 }]
    source.records.projects[0].externalKey = { id: "extern-123" }
    source.records.projects[0].audit.importedBy = "migratie"
    const imported = await gateway.importText(
      JSON.stringify(source),
      "extended.json",
    )
    expect(imported.hasBlockingIssues).toBe(false)
    const project = imported.state.records.projects[0]!
    const edited = new ProjectManagementService().updateProject(
      imported.state,
      project.id,
      { ...project, title: "Bijgewerkt dossier" },
    )
    const restored = restoreDataSession(
      createDataSessionSnapshot({ ...imported, state: edited.state }, true),
    )
    const first = gateway.export(restored.state, restored.preservation)
    const reopened = await gateway.importText(first.text, first.fileName)
    const final = JSON.parse(
      gateway.export(reopened.state, reopened.preservation).text,
    )
    expect(final.externalMetadata).toEqual(source.externalMetadata)
    expect(final.records.fileVersions).toEqual(source.records.fileVersions)
    expect(final.records.projects[0].externalKey).toEqual(
      source.records.projects[0].externalKey,
    )
    expect(final.records.projects[0].audit.importedBy).toBe("migratie")
    expect(final.records.projects[0].title).toBe("Bijgewerkt dossier")
    expect(final.records.projects[0].id).toBe(project.id)
  })

  it("normaliseert oude snapshots met ontbrekende planningcollecties zonder inputmutatie", () => {
    const snapshot = createDataSessionSnapshot(
      createPortfolioTestSession(),
      true,
    )
    snapshot.schemaVersion = "1.0.0"
    snapshot.records.config[0]!.schemaVersion = "1.0.0"
    for (const key of [
      "projectPhases",
      "milestones",
      "resources",
      "resourceAssignments",
    ] as const)
      Reflect.deleteProperty(snapshot.records, key)
    const restored = restoreDataSession(snapshot)
    expect(restored.state.records.resources).toEqual([])
    expect(snapshot.records).not.toHaveProperty("resources")
    expect(restored.state.records.projects).toEqual(snapshot.records.projects)
  })

  it("weigert onbekende snapshotversies en corrupte relaties", () => {
    const snapshot = createDataSessionSnapshot(
      createPortfolioTestSession(),
      true,
    )
    snapshot.schemaVersion = "99.0.0"
    expect(() => restoreDataSession(snapshot)).toThrow("onbekende schemaversie")
    snapshot.schemaVersion = "1.2.0"
    snapshot.records.config[0]!.schemaVersion = "1.2.0"
    snapshot.records.actors = []
    expect(() => restoreDataSession(snapshot)).toThrow(
      "Lokale back-up kan niet worden hersteld",
    )
  })
})
