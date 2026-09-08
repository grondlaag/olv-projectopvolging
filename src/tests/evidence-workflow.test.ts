import { describe, expect, it } from "vitest"
import { EvidenceManagementService } from "../application/services/evidence-management-service"
import {
  ProjectJournalService,
  TopicManagementService,
} from "../application/services"
import { JsonDataFileGateway } from "../infrastructure/json"
import { createPortfolioTestSession, testIds } from "./test-data"

describe("bewijs en bronidentiteit", () => {
  it("bewaart oude bestandsversies en externe metadata bij een correctie en JSON-roundtrip", async () => {
    const service = new EvidenceManagementService()
    const input = {
      objectType: "Project" as const,
      objectId: testIds.projectOne,
      title: "Verslag.pdf",
      type: "PDF",
      urlOrReference: "https://example.com/v1.pdf",
      description: "Eerste versie",
    }
    const first = service.save(createPortfolioTestSession().state, input)
    const old = structuredClone(first.record)
    const next = service.save(
      first.state,
      {
        ...input,
        urlOrReference: "https://example.com/v2.pdf",
        description: "Gecorrigeerde versie",
      },
      first.record.id,
    )
    expect(
      next.state.records.evidence.find((item) => item.id === old.id),
    ).toEqual(old)
    expect(
      next.state.records.evidence.some(
        (item) =>
          item.type === "Bestandsversie" &&
          item.objectId === old.id &&
          item.urlOrReference?.includes(next.record.id),
      ),
    ).toBe(true)
    const gateway = new JsonDataFileGateway()
    const reopened = await gateway.importText(
      gateway.export(next.state).text,
      "versions.json",
    )
    expect(reopened.hasBlockingIssues).toBe(false)
    expect(reopened.state.records.evidence).toEqual(next.state.records.evidence)
    expect(() =>
      service.save(first.state, {
        ...input,
        urlOrReference: "javascript:alert(1)",
      }),
    ).toThrow("https-link")
  })

  it("maakt één afgeleide actie per bron en bewaart topiccodes", () => {
    const service = new ProjectJournalService()
    const state = createPortfolioTestSession().state
    const topic = state.indices.topicById.get(testIds.topicCritical)!
    const update = state.records.updates.find(
      (item) => item.objectId === topic.id,
    )!
    // The source fixture may have no topic update; create one through the canonical composer.
    const written = update
      ? { state, record: update }
      : service.executeComposer(state, topic.id, "/update Bespreking")
    const sourceId = (written.record as { id: typeof topic.id }).id
    const first = service.deriveAction(
      written.state,
      sourceId,
      topic.id,
      "Volg op",
    )
    const second = service.deriveAction(
      first.state,
      sourceId,
      topic.id,
      "Volg op",
    )
    expect(second.record?.id).toBe(first.record?.id)
    expect(second.state.records.actions).toHaveLength(
      first.state.records.actions.length,
    )
    expect(() =>
      new TopicManagementService().updateTopic(state, topic.id, {
        ...topic,
        code: "T-999",
      }),
    ).toThrow("vaste referentie")
  })
})
