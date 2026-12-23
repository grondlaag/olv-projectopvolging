// @vitest-environment node
import { describe, expect, it } from "vitest"
import {
  DATA_SCHEMA_VERSION,
  LEGACY_DATA_SCHEMA_VERSIONS,
} from "../config/data-format"
import {
  createDataSessionSnapshot,
  restoreDataSession,
} from "../application/services/data-session"
import { removeActor } from "../application/services/actor-removal"
import { compareDomainStates } from "../application/services/semantic-comparison"
import { changeAction } from "../application/services/action-management-service"
import { withSessionActor } from "../application/services/session-actor"
import { JsonDataFileGateway } from "../infrastructure/json"
import { createPortfolioTestSession, testIds } from "./test-data"

const gateway = new JsonDataFileGateway()
const versions = [...LEGACY_DATA_SCHEMA_VERSIONS, DATA_SCHEMA_VERSION]

describe("versies, herstel en traceerbare overdracht", () => {
  it.each(versions)(
    "herstelt schema %s zonder historie of extensies te verliezen",
    async (version) => {
      const source = createPortfolioTestSession()
      source.preservation = {
        envelope: { organization: "Synthetische uitbreiding" },
        collections: { extension: [{ value: 42 }] },
      }
      const snapshot = createDataSessionSnapshot(
        source,
        true,
        "2026-12-22T11:00:00.000Z",
      )
      snapshot.schemaVersion = version
      snapshot.records.config[0]!.schemaVersion = version
      const before = structuredClone(snapshot)
      const recovered = restoreDataSession(snapshot)
      expect(snapshot).toEqual(before)
      expect(recovered.schemaVersion).toBe(DATA_SCHEMA_VERSION)
      expect(recovered.preservation).toEqual(source.preservation)
      expect(snapshot.dirty).toBe(true)
      expect(snapshot.lastSavedAt).toBe("2026-12-22T11:00:00.000Z")
      const active = withSessionActor(recovered.state, testIds.actorOne)
      const changed = changeAction(active, active.records.actions[0]!.id, {
        priority: "Laag",
      })
      const exported = gateway.export(changed, recovered.preservation)
      const reopened = await gateway.importText(
        exported.text,
        exported.fileName,
      )
      expect(reopened.hasBlockingIssues).toBe(false)
      expect(compareDomainStates(changed, reopened.state).equal).toBe(true)
      expect(reopened.preservation).toEqual(recovered.preservation)
    },
  )

  it.each(versions)(
    "blokkeert afwijkende configuratie vóór migratie van %s",
    async (version) => {
      for (const other of [
        "9.9.9",
        version === DATA_SCHEMA_VERSION ? "1.3.0" : DATA_SCHEMA_VERSION,
      ]) {
        const envelope = JSON.parse(
          gateway.export(createPortfolioTestSession().state).text,
        )
        envelope.schemaVersion = version
        envelope.records.config[0].schemaVersion = other
        const opened = await gateway.importText(
          JSON.stringify(envelope),
          "synthetisch.json",
        )
        expect(opened.hasBlockingIssues).toBe(true)
        expect(opened.issues[0]?.code).toBe("json.schema-version.mismatch")
      }
    },
  )

  it("weigert een ongeldige lokale schema-combinatie en een onbekende versie", () => {
    const snapshot = createDataSessionSnapshot(
      createPortfolioTestSession(),
      true,
    )
    snapshot.schemaVersion = "1.3.0"
    expect(() => restoreDataSession(snapshot)).toThrow("komt niet overeen")
    snapshot.schemaVersion = "9.9.9"
    expect(() => restoreDataSession(snapshot)).toThrow("onbekende schemaversie")
  })

  it("weigert anonieme overdracht zonder de invoer te veranderen", async () => {
    const exported = gateway.export(createPortfolioTestSession().state)
    const opened = await gateway.importText(exported.text, exported.fileName)
    const before = structuredClone(opened.state.records)
    expect(() =>
      removeActor(opened.state, testIds.actorOne, testIds.actorTwo, "transfer"),
    ).toThrow("Kies je naam")
    expect(opened.state.records).toEqual(before)
  })

  it("bewaart de uitvoerder en auditvelden voor alle overgedragen open verantwoordelijkheden", async () => {
    const state = createPortfolioTestSession().state
    const result = removeActor(
      state,
      testIds.actorOne,
      testIds.actorTwo,
      "transfer",
    )
    const changed = result.state.records.actions.filter(
      (a) =>
        a.ownerActorId !== state.indices.actionById.get(a.id)?.ownerActorId,
    )
    expect(changed).toHaveLength(2)
    for (const action of changed) {
      expect(action.audit.updatedByActorId).toBe(testIds.actorOne)
      expect(action.audit.updatedAt).not.toBe(
        state.indices.actionById.get(action.id)!.audit.updatedAt,
      )
      expect(result.state.indices.actionHistoryByAction.get(action.id)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            field: "ownerActorId",
            changedByActorId: testIds.actorOne,
          }),
        ]),
      )
    }
    const project = result.state.indices.projectById.get(testIds.projectOne)!
    expect(project.audit.updatedByActorId).toBe(testIds.actorOne)
    expect(project.audit.updatedAt).not.toBe(
      state.indices.projectById.get(project.id)!.audit.updatedAt,
    )
    const exported = gateway.export(result.state)
    const reopened = await gateway.importText(exported.text, exported.fileName)
    expect(reopened.hasBlockingIssues).toBe(false)
    expect(compareDomainStates(result.state, reopened.state).equal).toBe(true)
  })
})
