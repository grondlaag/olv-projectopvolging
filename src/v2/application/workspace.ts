import {
  current,
  lookup,
  write,
  type Content,
  type Id,
  type Workspace,
} from "../domain/journal"

type Change = { authorId: Id; at: string }
export function capture(
  w: Workspace,
  input: Change & { id: Id; projectId?: Id; topicId?: Id; content: Content },
) {
  const topic =
    input.topicId === undefined ? undefined : lookup(w.topics, input.topicId)
  const project = lookup(
    w.projects,
    input.projectId ?? topic?.projectId ?? w.inboxId,
  )
  if (topic && topic.projectId !== project.id)
    throw Error("Topic hoort bij een ander project.")
  return write(
    w,
    input.id,
    {
      ...input.content,
      topicId: topic?.id ?? project.generalTopicId,
      authorId: input.authorId,
      at: input.at,
    },
    0,
  )
}

export function relocate(
  w: Workspace,
  id: Id,
  version: number,
  topicId: Id,
  change: Change,
) {
  return write(
    w,
    id,
    { ...current(lookup(w.entries, id)), ...change, topicId },
    version,
  )
}

export function closeAction(
  w: Workspace,
  id: Id,
  version: number,
  change: Change,
) {
  const revision = current(lookup(w.entries, id))
  if (revision.kind !== "action" || revision.completedAt)
    throw Error("Geen open actie.")
  return write(
    w,
    id,
    { ...revision, ...change, status: "done", completedAt: change.at },
    version,
  )
}

// Only the selected entries belong to this meeting. No implicit inclusion of siblings.
export function minutes(w: Workspace, selection: readonly Id[]) {
  const points: { id: Id; text: string; kind: string }[] = []
  const owners = new Map<
    Id,
    {
      name: string
      actions: { id: Id; text: string; project: string; topic: string }[]
    }
  >()
  for (const id of new Set(selection)) {
    const entry = current(lookup(w.entries, id))
    if (entry.kind !== "action") {
      points.push({ id, text: entry.text, kind: entry.kind })
      continue
    }
    if (entry.completedAt) continue
    const topic = lookup(w.topics, entry.topicId)
    const project = lookup(w.projects, topic.projectId)
    const person = lookup(w.people, entry.ownerId)
    const group = owners.get(person.id) ?? { name: person.name, actions: [] }
    group.actions.push({
      id,
      text: entry.text,
      project: project.title,
      topic: topic.title,
    })
    owners.set(person.id, group)
  }
  return {
    points,
    followUp: [...owners.values()].sort((a, b) =>
      a.name.localeCompare(b.name, "nl"),
    ),
  }
}
