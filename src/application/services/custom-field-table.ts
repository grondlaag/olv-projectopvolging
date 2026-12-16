import {
  customFieldTypes,
  type CustomFieldDefinition as Field,
  type CustomFieldTarget,
  type CustomFieldEntity,
  type CustomFieldValues,
  type UUID,
} from "../../domain"
import {
  customization,
  commitCustomization,
  fieldTypeLabels,
  fieldsFor,
  saveField,
  saveCustomRows,
} from "./customization-service"
import type {
  DomainCollections,
  NormalizedDomainState as State,
} from "./domain-state"

export function emptyField(entity: CustomFieldTarget, order: number): Field {
  return {
    id: crypto.randomUUID() as UUID,
    entity,
    name: "",
    type: "text",
    order,
    description: "",
    required: false,
    showInDetail: true,
    availableInPortfolio: entity === "projects",
    options: [],
    archived: false,
  }
}
export function nextOrder(fields: Field[]) {
  return fields.reduce((n, f) => Math.max(n, f.order + 1), 0)
}
export function parseChoices(value: string) {
  return value
    .split(/\r?\n|\t/)
    .map((x) => x.trim())
    .filter(Boolean)
}

function cells(text: string) {
  // Excel quotes cells containing line breaks or tabs. Never spill them into adjacent records.
  if (/(?:^|[\t\n])"(?:[^"]|"")*[\t\r\n](?:[^"]|"")*"(?=$|[\t\r\n])/.test(text))
    throw Error("Plak alleen cellen zonder interne regeleinden of tabs.")
  // Only the terminal newline is a spreadsheet delimiter. Empty cells clear values.
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\n$/, "")
    .split("\n")
    .map((line) => line.split("\t"))
}
export function pasteFields(
  state: State,
  entity: CustomFieldTarget,
  text: string,
  groupId?: UUID,
) {
  const first = nextOrder(fieldsFor(state.records, entity))
  return cells(text).reduce((next, row, i) => {
    const [name = "", raw = "", options = "", description = ""] = row
    const type = customFieldTypes.find((t) =>
      [t, fieldTypeLabels[t].toLowerCase()].includes(
        raw.trim().toLowerCase() || "text",
      ),
    )
    try {
      if (
        !name.trim() ||
        !type ||
        row.length > 4 ||
        (options.trim() && type !== "choice")
      )
        throw Error("Controleer naam, type, keuzes en toelichting.")
      return saveField(next, {
        ...emptyField(entity, first + i),
        ...(groupId ? { groupId } : {}),
        name,
        type,
        options: options
          .split(";")
          .map((s) => s.trim())
          .filter(Boolean),
        description,
      })
    } catch (e) {
      throw Error("Rij " + (i + 1) + " · " + (e as Error).message, { cause: e })
    }
  }, state)
}

export function moveCustomField(
  state: State,
  entity: CustomFieldTarget,
  key: string,
  target: string,
) {
  const order = fieldsFor(state.records, entity).map((f) => String(f.id))
  const from = order.indexOf(key),
    to = order.indexOf(target)
  if (from < 0 || to < 0) throw Error("Veld niet gevonden.")
  order.splice(from, 1)
  order.splice(to, 0, key)
  const indices = new Map(order.map((id, i) => [id, i]))
  const data = customization(state.records)
  return commitCustomization(state, {
    ...data,
    fields: data.fields.map((f) =>
      indices.has(f.id) ? { ...f, order: indices.get(f.id)! } : f,
    ),
  })
}

export function fieldRecords(
  records: DomainCollections,
  target: CustomFieldTarget,
) {
  function collect(entity: CustomFieldEntity) {
    return records[entity]
      .filter(
        (r) =>
          r.audit.active &&
          !(entity === "chapters" && "code" in r && r.code === "H-000"),
      )
      .map((r) => ({
        entity,
        id: r.id,
        values: r.customFields ?? {},
        title:
          "displayName" in r
            ? r.displayName
            : ("code" in r ? r.code + " · " : "") + r.title,
      }))
  }
  return target === "groups"
    ? [...collect("chapters"), ...collect("clusters")]
    : collect(target)
}
type RecordRow = ReturnType<typeof fieldRecords>[number]
export function accepts(field: Field, row: RecordRow) {
  return (
    !field.archived &&
    (field.entity === row.entity ||
      (field.entity === "groups" &&
        (row.entity === "chapters" || row.entity === "clusters")))
  )
}
function parseValue(field: Field, text: string) {
  const raw = text.trim()
  if (!raw) {
    if (field.required) throw Error(field.name + " is verplicht.")
    return undefined
  }
  if (field.type === "text") return text
  if (field.type === "number" && /^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(raw))
    return Number(raw.replace(",", "."))
  if (field.type === "date") {
    const d = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(raw)
    return d
      ? d[3] + "-" + d[2]!.padStart(2, "0") + "-" + d[1]!.padStart(2, "0")
      : raw
  }
  if (field.type === "boolean") {
    if (/^(ja|1|true)$/i.test(raw)) return true
    if (/^(nee|0|false)$/i.test(raw)) return false
  }
  if (field.type === "choice" && field.options.includes(raw)) return raw
  throw Error(
    field.name +
      " · verwacht " +
      (field.type === "choice"
        ? field.options.join(", ")
        : fieldTypeLabels[field.type].toLowerCase()) +
      ".",
  )
}
export function pasteValues(
  state: State,
  rows: RecordRow[],
  fields: Field[],
  text: string,
) {
  const changes = cells(text).map((cells, i) => {
    const row = rows[i]
    if (!row || cells.length > fields.length)
      throw Error("De selectie past niet in de zichtbare tabel.")
    const values: CustomFieldValues = {}
    const changed = new Set<string>()
    try {
      cells.forEach((cell, j) => {
        const field = fields[j]!
        if (!accepts(field, row))
          throw Error(field.name + " is hier niet beschikbaar.")
        const value = parseValue(field, cell)
        if (value !== undefined) values[field.id] = value
        changed.add(field.id)
      })
    } catch (e) {
      throw Error(row.title + " · " + (e as Error).message, { cause: e })
    }
    return { entity: row.entity, id: row.id, values, changed }
  })
  return saveCustomRows(state, changes)
}
