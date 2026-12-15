import { describe, expect, it } from "vitest"
import { createPortfolioTestSession } from "./test-data"
import {
  fieldRecords,
  moveCustomField,
  pasteFields,
  pasteValues,
} from "../application/services/custom-field-table"
import {
  fieldsFor,
  saveField,
} from "../application/services/customization-service"

describe("Tabelinvoer eigen velden", () => {
  it("voegt een blok velden toe of weigert de volledige plakactie", () => {
    const initial = createPortfolioTestSession().state
    for (const text of [
      "Kleur\nkleur",
      "Kleur\nTitel",
      "Kleur\nGewicht\tOnbekend",
      "Kleur\nRichting\tKeuzelijst\tZ;Z",
    ]) {
      expect(() => pasteFields(initial, "projects", text)).toThrow(/Rij 2/)
      expect(fieldsFor(initial.records, "projects")).toEqual([])
    }
    const state = pasteFields(
      initial,
      "actors",
      "Regio\tKeuzelijst\tOost;West\tWerkgebied\r\nToestel\r\n",
    )
    const [a, b] = fieldsFor(state.records, "actors")
    expect(a).toMatchObject({
      name: "Regio",
      options: ["Oost", "West"],
      description: "Werkgebied",
    })
    const reordered = moveCustomField(state, "actors", b!.id, a!.id)
    expect(fieldsFor(reordered.records, "actors").map((f) => f.name)).toEqual([
      "Toestel",
      "Regio",
    ])
  })
  it("behoudt voorloopnullen, leest lokale datums, getallen en ja/nee en weigert een ongeldig bereik", () => {
    const state = pasteFields(
      createPortfolioTestSession().state,
      "projects",
      "Referentie\nMaat\tGetal\nControle\tDatum\nGekeurd\tJa/nee\nRegio\tKeuzelijst\tWest;Oost",
    )
    const fields = fieldsFor(state.records, "projects")
    const rows = fieldRecords(state.records, "projects")
    const block =
      "001\t1,5\t1/2/2027\tJa\tWest\r\n002\t0\t2026-03-16\tNee\tOost\r\n"
    for (const bad of [
      block.replace("Oost", "Centrum"),
      block.replace("Nee", "?"),
      block.replace("2026-03-16", "2026-13-16"),
      "001\t2\n002\tgeen",
    ]) {
      expect(() => pasteValues(state, rows, fields, bad)).toThrow()
      expect(fieldRecords(state.records, "projects")[0]!.values).toEqual({})
    }
    expect(() => pasteValues(state, rows.slice(0, 1), fields, block)).toThrow(
      /past niet/,
    )
    expect(() => pasteValues(state, rows, fields.slice(1), block)).toThrow(
      /past niet/,
    )
    expect(() =>
      pasteValues(state, rows, fields, '"lijn 1\nlijn 2"\t2'),
    ).toThrow(/regeleinden/)
    const next = pasteValues(state, rows, fields, block)
    const result = fieldRecords(next.records, "projects")
    expect(fields.map((f) => result[0]!.values[f.id])).toEqual([
      "001",
      1.5,
      "2027-02-01",
      true,
      "West",
    ])
    expect(fields.map((f) => result[1]!.values[f.id])).toEqual([
      "002",
      0,
      "2026-03-16",
      false,
      "Oost",
    ])
  })
  it("schrijft gedeelde groepswaarden per niveau en respecteert beperkt bereik", () => {
    const state = pasteFields(
      pasteFields(createPortfolioTestSession().state, "groups", "Regio"),
      "chapters",
      "Oud veld",
    )
    const fields = fieldsFor(state.records, "groups")
    const rows = fieldRecords(state.records, "groups")
    expect(() => pasteValues(state, rows, fields, "ABC\t1\nXYZ\t2")).toThrow(
      /niet beschikbaar/,
    )
    const next = pasteValues(state, rows, fields, "ABC\nXYZ")
    expect(next.records.chapters[0]?.customFields?.[fields[0]!.id]).toEqual(
      "ABC",
    )
    expect(next.records.clusters[0]?.customFields?.[fields[0]!.id]).toEqual(
      "XYZ",
    )
  })
  it("bewaart de actiehistoriek en gearchiveerde waarden en toetst alleen bewerkte verplichte velden", () => {
    let state = pasteFields(
      createPortfolioTestSession().state,
      "actions",
      "Label\nVersie\nRapport",
    )
    const fields = fieldsFor(state.records, "actions")
    state = saveField(state, { ...fields[2]!, required: true })
    const rows = fieldRecords(state.records, "actions")
    const first = pasteValues(state, rows, fields, "A\t1")
    expect(first.records.actionHistory.length).toBe(
      state.records.actionHistory.length + 2,
    )
    const archived = saveField(first, { ...fields[0]!, archived: true })
    const next = pasteValues(
      archived,
      fieldRecords(archived.records, "actions"),
      fields.slice(1),
      "",
    )
    expect(next.records.actions[0]!.customFields).toEqual({
      [fields[0]!.id]: "A",
    })
    expect(next.records.actionHistory.at(-1)).toMatchObject({
      previousValue: "1",
      field: "custom:" + fields[1]!.id,
    })
    expect(() =>
      pasteValues(next, rows, fieldsFor(next.records, "actions").slice(2), ""),
    ).toThrow(/verplicht/)
  })
})
