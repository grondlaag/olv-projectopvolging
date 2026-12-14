// The journal owns the entries. Projects and meetings refer to their stable IDs.
export type Id = string
export type Content =
  | { kind: "update" | "question" | "decision"; text: string }
  | {
      kind: "action"
      text: string
      ownerId: Id
      completedAt?: string
      status?: "open" | "busy" | "waiting" | "decision" | "done"
      priority?: "low" | "normal" | "high" | "critical"
      deadline?: string
    }

export type Revision = Readonly<
  Content & { topicId: Id; at: string; authorId: Id }
>
export type Entry = Readonly<{ id: Id; history: readonly Revision[] }>
export type Project = Readonly<{
  id: Id
  chapterId: Id
  code: string
  title: string
  generalTopicId: Id
  location?: string
}>
export type Topic = Readonly<{
  id: Id
  projectId: Id
  pinned?: boolean
  code: string
  title: string
}>
type Person = Readonly<{ id: Id; name: string; active: boolean }>
export type Meeting = Readonly<{
  id: Id
  title: string
  date: string
  selection: readonly Id[]
  finalText?: string
}>
export type Period = Readonly<{ start: string; end: string }>
export interface Workspace {
  readonly periods?: ReadonlyMap<Id, Period>
  readonly meetings?: ReadonlyMap<Id, Meeting>
  readonly chapters: ReadonlyMap<Id, string>
  readonly projects: ReadonlyMap<Id, Project>
  readonly topics: ReadonlyMap<Id, Topic>
  readonly people: ReadonlyMap<Id, Person>
  readonly entries: ReadonlyMap<Id, Entry>
  readonly inboxId: Id
}

function required(value: string) {
  if (!value.trim()) throw Error("Een waarde ontbreekt.")
  return value.trim()
}
export function lookup<T>(records: ReadonlyMap<Id, T>, id: Id): T {
  const record = records.get(id)
  if (record === undefined) throw Error("Onbekende verwijzing.")
  return record
}
function insert<T>(records: ReadonlyMap<Id, T>, id: Id, value: T) {
  if (records.has(required(id))) throw Error("Dubbele identificatie.")
  return new Map(records).set(id, value)
}
function codeOf(code: string) {
  return required(code).toUpperCase()
}
export function addChapter(w: Workspace, id: Id, title: string): Workspace {
  return { ...w, chapters: insert(w.chapters, id, required(title)) }
}
export function addPerson(w: Workspace, id: Id, name: string): Workspace {
  return {
    ...w,
    people: insert(w.people, id, { id, name: required(name), active: true }),
  }
}
export function addTopic(w: Workspace, topic: Topic): Workspace {
  lookup(w.projects, topic.projectId)
  const code = codeOf(topic.code)
  for (const other of w.topics.values())
    if (other.projectId === topic.projectId && other.code === code)
      throw Error("Topiccode bestaat al in dit project.")
  return {
    ...w,
    topics: insert(w.topics, topic.id, {
      ...topic,
      code,
      title: required(topic.title),
    }),
  }
}
export function addProject(w: Workspace, project: Project): Workspace {
  lookup(w.chapters, project.chapterId)
  const code = codeOf(project.code)
  for (const other of w.projects.values())
    if (other.code === code) throw Error("Projectcode bestaat al.")
  const projects = insert(w.projects, project.id, {
    ...project,
    code,
    title: required(project.title),
  })
  return addTopic(
    { ...w, projects },
    {
      id: project.generalTopicId,
      projectId: project.id,
      code: "000",
      title: "Algemeen",
    },
  )
}

export function startWorkspace(newId: () => Id, name: string) {
  const chapterId = newId(),
    inboxId = newId(),
    authorId = newId()
  const empty: Workspace = {
    chapters: new Map(),
    projects: new Map(),
    topics: new Map(),
    people: new Map(),
    entries: new Map(),
    inboxId,
  }
  const workspace = addProject(
    addChapter(addPerson(empty, authorId, name), chapterId, "Algemeen"),
    {
      id: inboxId,
      code: "000",
      title: "Algemeen",
      chapterId,
      generalTopicId: newId(),
    },
  )
  return { workspace, authorId }
}

export function current(entry: Entry): Revision {
  const last = entry.history.at(-1)
  if (!last) throw Error("Bijdrage zonder inhoud.")
  return last
}

export function write(
  w: Workspace,
  id: Id,
  revision: Revision,
  expectedVersion: number,
): Workspace {
  required(id)
  const previous = w.entries.get(id)?.history ?? []
  if (previous.length !== expectedVersion)
    throw Error("Bijdrage is intussen gewijzigd.")
  lookup(w.topics, revision.topicId)
  if (!lookup(w.people, revision.authorId).active)
    throw Error("Auteur is niet actief.")
  if (!Number.isFinite(Date.parse(revision.at)))
    throw Error("Ongeldig tijdstip.")
  if (revision.kind === "action") {
    if (
      revision.status &&
      (revision.status === "done") !== !!revision.completedAt
    )
      throw Error("Status en afronddatum komen niet overeen.")
    if (
      revision.deadline &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(revision.deadline) ||
        !Number.isFinite(Date.parse(revision.deadline)) ||
        new Date(revision.deadline).toISOString().slice(0, 10) !==
          revision.deadline)
    )
      throw Error("Ongeldige deadline.")
    if (!lookup(w.people, revision.ownerId).active)
      throw Error("Verantwoordelijke is niet actief.")
    if (
      revision.completedAt !== undefined &&
      !Number.isFinite(Date.parse(revision.completedAt))
    )
      throw Error("Ongeldige afronddatum.")
  }
  const next = Object.freeze({ ...revision, text: required(revision.text) })
  const entry = { id, history: Object.freeze([...previous, next]) }
  return { ...w, entries: new Map(w.entries).set(id, entry) }
}
