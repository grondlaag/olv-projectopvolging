import {
  current,
  lookup,
  type Workspace,
  type Period,
  type Meeting,
} from "../domain/journal"
import { priorities, statuses } from "./topics"
import { minutes } from "./workspace"
export const labels = {
  update: "Update",
  decision: "Beslissing",
  question: "Vraag",
  action: "Actie",
}

export function today(date = new Date()) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10)
}
function valid(value: string) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  )
}
export function plan(w: Workspace, id: string, period: Period): Workspace {
  lookup(w.projects, id)
  if ([period.start, period.end].some((v) => v && !valid(v)))
    throw Error("Controleer de datums.")
  if (period.start && period.end && period.end < period.start)
    throw Error("Het einde ligt vóór de start.")
  const periods = new Map(w.periods)
  if (!period.start && !period.end) periods.delete(id)
  else periods.set(id, period)
  return { ...w, periods }
}
export function rename(w: Workspace, id: string, name: string): Workspace {
  const person = lookup(w.people, id)
  if (!name.trim()) throw Error("Vul een naam in.")
  if (
    Array.from(w.people.values()).some(
      (p) =>
        p.id !== id &&
        p.name.localeCompare(name.trim(), "nl", { sensitivity: "accent" }) ===
          0,
    )
  )
    throw Error("Die naam bestaat al.")
  return {
    ...w,
    people: new Map(w.people).set(id, { ...person, name: name.trim() }),
  }
}
export function rows(w: Workspace) {
  return Array.from(w.entries.values(), (entry) => {
    const item = current(entry)
    const topic = lookup(w.topics, item.topicId)
    const project = lookup(w.projects, topic.projectId)
    const source =
      project.code +
      " " +
      project.title +
      " · " +
      topic.code +
      " " +
      topic.title
    const owner =
      item.kind === "action" ? lookup(w.people, item.ownerId).name : ""
    const search = [source, item.text, owner].join(" ").toLocaleLowerCase("nl")
    return { entry, item, topic, project, source, search }
  }).reverse()
}
export type Row = ReturnType<typeof rows>[number]
export function actions(list: Row[], owner?: string) {
  return list
    .filter(
      ({ item }) =>
        item.kind === "action" && (!owner || item.ownerId === owner),
    )
    .sort((a, b) => {
      const date = (r: Row) =>
        r.item.kind === "action" ? r.item.deadline || "9999" : "9999"
      return date(a).localeCompare(date(b))
    })
}
export function meetingText(w: Workspace, m: Meeting) {
  if (m.finalText !== undefined) return m.finalText
  const { points, followUp } = minutes(w, m.selection)
  const lines = [m.title, m.date.split("-").reverse().join("/")]
  for (const point of points) {
    const item = current(lookup(w.entries, point.id))
    const t = lookup(w.topics, item.topicId)
    lines.push(
      "",
      lookup(w.projects, t.projectId).title + " · " + t.title,
      labels[item.kind] + " — " + point.text,
    )
  }
  if (followUp.length)
    lines.push("", "Openstaande acties per verantwoordelijke")
  for (const group of followUp) {
    lines.push("", group.name)
    for (const action of group.actions) {
      const item = current(lookup(w.entries, action.id))
      if (item.kind === "action")
        lines.push(
          "• " +
            action.text +
            " — " +
            [
              action.project,
              action.topic,
              statuses[item.status ?? "open"][1],
              priorities[item.priority ?? "normal"][1],
              item.deadline?.split("-").reverse().join("/"),
            ]
              .filter(Boolean)
              .join(" · "),
        )
    }
  }
  return lines.join("\n")
}
export function storeMeeting(
  w: Workspace,
  m: Meeting,
  final = false,
): Workspace {
  if (w.meetings?.get(m.id)?.finalText !== undefined)
    throw Error("Dit verslag is definitief.")
  if (!m.title.trim() || !valid(m.date))
    throw Error("Geef het overleg een naam en datum.")
  const selection = [...new Set(m.selection)]
  for (const id of selection) lookup(w.entries, id)
  const record = { id: m.id, title: m.title.trim(), date: m.date, selection }
  if (final) {
    const result = minutes(w, selection)
    if (!result.points.length && !result.followUp.length)
      throw Error("Voeg eerst een bijdrage of open actie toe.")
  }
  return {
    ...w,
    meetings: new Map(w.meetings).set(
      m.id,
      final ? { ...record, finalText: meetingText(w, record) } : record,
    ),
  }
}
