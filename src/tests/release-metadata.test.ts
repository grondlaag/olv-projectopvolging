import { describe, expect, it } from "vitest"
import { version } from "../../package.json"
import { DATA_SCHEMA_VERSION } from "../config/data-format"
import { JsonDataFileGateway } from "../infrastructure/json"

describe("Versies van de toepassing en het gegevensbestand", () => {
  it("bewaart de pakketversie en de schemaversie afzonderlijk bij heropenen", async () => {
    const gateway = new JsonDataFileGateway()
    const session = gateway.createNewSession()
    const exported = gateway.export(session.state)
    expect(JSON.parse(exported.text)).toMatchObject({
      appVersion: version,
      schemaVersion: DATA_SCHEMA_VERSION,
      records: {
        config: [{ appVersion: version, schemaVersion: DATA_SCHEMA_VERSION }],
      },
    })

    const reopened = await gateway.importText(exported.text, exported.fileName)
    expect(reopened.hasBlockingIssues).toBe(false)
    expect(reopened.schemaVersion).toBe(DATA_SCHEMA_VERSION)
    expect(reopened.state.records.config[0]?.dataSetId).toBe(
      session.state.records.config[0]?.dataSetId,
    )
  })
})
