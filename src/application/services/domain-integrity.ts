import { actorOptions } from "./actor-types"
import { historicalWork, historicalMeeting } from "./actor-responsibilities"
import { projectLayoutIssue } from "./project-fields"
import { validateGroups } from "./group-validation"
import {
  hasPlanningDependencyCycle,
  validateActionCompletion,
  validateAgendaObjectScope,
  validateBudgetAmount,
  validateBudgetMutationAmounts,
  validateMeetingScope,
  validatePlanningEntry,
  validateProject,
  validateTopicParent,
  type ObjectType,
  type UUID,
} from "../../domain"
import type { DomainCollections, DomainCollectionKey } from "./domain-state"
import {
  customization,
  fieldsFor,
  fixedFields,
  overlappingTargets,
  validateCustomValues,
  validateView,
} from "./customization-service"
import { customFieldEntities } from "../../domain"
import {
  customizationSchema,
  journalOptionsSchema,
} from "../../validation/customization"

export interface DomainIntegrityIssue {
  code: string
  message: string
  collection: DomainCollectionKey
  recordId?: UUID
}

const supportedActionContexts = new Set<ObjectType>([
  "Project",
  "Cluster",
  "Topic",
  "Meeting",
])

export function validateDomainIntegrity(
  records: DomainCollections,
): readonly DomainIntegrityIssue[] {
  const issues: DomainIntegrityIssue[] = []
  const add = (
    collection: DomainCollectionKey,
    code: string,
    message: string,
    recordId?: UUID,
  ) =>
    issues.push({
      collection,
      code,
      message,
      ...(recordId ? { recordId } : {}),
    })

  try {
    validateGroups(records)
  } catch (error) {
    add(
      "chapters",
      "groups.invalid",
      error instanceof Error ? error.message : "Ongeldige structuur",
    )
  }
  const collections = Object.entries(records) as [
    DomainCollectionKey,
    DomainCollections[DomainCollectionKey],
  ][]
  const allIds = new Map<UUID, DomainCollectionKey>()
  const settings = customization(records)
  if (!customizationSchema.safeParse(settings).success) {
    add(
      "config",
      "customization.structure.invalid",
      "De veld- of weergaveconfiguratie is ongeldig.",
    )
    return issues
  }
  if (!journalOptionsSchema.safeParse(settings).success)
    add(
      "config",
      "journal.kind.invalid",
      "Gebruik unieke namen en sleutels voor de soorten bijdragen.",
    )
  const kinds = new Map(settings.journalVariants?.map((v) => [v.id, v.base]))
  for (const key of ["actions", "updates", "evidence"] as const) {
    for (const entry of records[key]) {
      if (!entry.journalKindId) continue
      const base =
        "priority" in entry
          ? "action"
          : "text" in entry
            ? entry.type === "Beslissing"
              ? "decision"
              : "update"
            : entry.type === "DecisionRequest"
              ? "decision_request"
              : null
      if (kinds.get(entry.journalKindId) !== base)
        add(
          key,
          "journal.kind.missing",
          "Onbekende of onverenigbare soort bijdrage.",
          entry.id,
        )
    }
  }
  const layoutIssue = projectLayoutIssue(records)
  if (layoutIssue)
    add("config", "customization.projectFields.invalid", layoutIssue)
  const types = new Set(actorOptions(records).map((t) => t.key))
  for (const a of records.actors)
    if (!types.has(a.type))
      add(
        "actors",
        "actor.type.missing",
        "Onbekend actortype bij " + a.displayName + ".",
        a.id,
      )
  const groups = new Map((settings.fieldGroups ?? []).map((g) => [g.id, g]))
  const names = new Set<string>()
  for (const group of groups.values()) {
    const key = group.entity + "." + group.name.toLocaleLowerCase("nl")
    if (names.has(key))
      add(
        "config",
        "customization.group.duplicate",
        "Dubbele naam voor een veldgroep.",
      )
    names.add(key)
  }
  const nestedIds = new Set<string>()
  for (const item of [
    ...settings.fields,
    ...settings.portfolioViews,
    ...(settings.fieldGroups ?? []),
  ]) {
    if (nestedIds.has(item.id))
      add(
        "config",
        "customization.id.duplicate",
        "Dubbel ID in velden of weergaven.",
      )
    nestedIds.add(item.id)
  }
  for (const field of settings.fields) {
    if (
      field.groupId &&
      groups.get(field.groupId)?.entity !== field.entity &&
      !(
        groups.get(field.groupId)?.entity === "groups" &&
        (field.entity === "chapters" || field.entity === "clusters")
      )
    )
      add(
        "config",
        "customization.group.missing",
        "Controleer de veldgroep van " + field.name + ".",
      )
    if (
      fixedFields[field.entity].some(
        (name) =>
          name.toLocaleLowerCase("nl") === field.name.toLocaleLowerCase("nl"),
      )
    )
      add(
        "config",
        "customization.name.fixed",
        `${field.name}: deze naam is voor een vast veld gereserveerd.`,
      )
    if (
      field.type === "choice" &&
      (!field.options.length ||
        new Set(field.options).size !== field.options.length)
    )
      add(
        "config",
        "customization.options.invalid",
        `${field.name}: keuzemogelijkheden moeten uniek en niet leeg zijn.`,
      )
    if (
      settings.fields.some(
        (other) =>
          other.id !== field.id &&
          overlappingTargets(other.entity, field.entity) &&
          other.name.toLocaleLowerCase("nl") ===
            field.name.toLocaleLowerCase("nl"),
      )
    )
      add(
        "config",
        "customization.name.duplicate",
        `${field.name}: dubbele veldnaam.`,
      )
  }
  for (const entity of customFieldEntities) {
    const fields = fieldsFor(records, entity)
    for (const record of records[entity])
      for (const message of validateCustomValues(
        fields,
        record.customFields ?? {},
      ))
        add(entity, "customization.value.invalid", message, record.id)
  }
  const viewNames = new Set<string>()
  for (const view of settings.portfolioViews) {
    const name = view.name.toLocaleLowerCase("nl")
    if (viewNames.has(name))
      add(
        "config",
        "customization.view.duplicate",
        "Dubbele naam voor een portfolioweergave.",
      )
    viewNames.add(name)
    for (const message of validateView(view, settings.fields, records))
      add("config", "customization.view.invalid", message)
  }
  if (
    settings.selectedPortfolioViewId &&
    !settings.portfolioViews.some(
      (view) => view.id === settings.selectedPortfolioViewId,
    )
  )
    add(
      "config",
      "customization.view.missing",
      "De gekozen portfolioweergave bestaat niet.",
    )
  for (const [collection, values] of collections) {
    for (const record of values) {
      if (nestedIds.has(record.id))
        add(
          collection,
          "customization.id.duplicate",
          "Een veld- of weergave-ID is ook als record-ID gebruikt.",
          record.id,
        )
      if (
        record.customFields &&
        !customFieldEntities.includes(
          collection as (typeof customFieldEntities)[number],
        )
      )
        add(
          collection,
          "customization.entity.invalid",
          "Eigen velden zijn voor deze collectie niet ondersteund.",
          record.id,
        )
      const previous = allIds.get(record.id)
      if (previous) {
        add(
          collection,
          "data.guid.duplicate",
          `GUID ${record.id} komt voor in ${previous} en ${collection}.`,
          record.id,
        )
      } else {
        allIds.set(record.id, collection)
      }
    }
  }

  const chapters = new Map(records.chapters.map((item) => [item.id, item]))
  const clusters = new Map(records.clusters.map((item) => [item.id, item]))
  const projects = new Map(records.projects.map((item) => [item.id, item]))
  const topics = new Map(records.topics.map((item) => [item.id, item]))
  const updates = new Map(records.updates.map((item) => [item.id, item]))
  const completions = new Set(
    records.actionHistory
      .filter((h) => h.field === "status" && h.newValue === "Afgerond")
      .map((h) => h.id),
  )
  const actions = new Map(records.actions.map((item) => [item.id, item]))
  const actors = new Map(records.actors.map((item) => [item.id, item]))
  const planning = new Map(records.planning.map((item) => [item.id, item]))
  const phases = new Map(records.projectPhases.map((item) => [item.id, item]))
  const milestones = new Map(records.milestones.map((item) => [item.id, item]))
  const resources = new Map(records.resources.map((item) => [item.id, item]))
  const budgets = new Map(records.budgets.map((item) => [item.id, item]))
  const meetings = new Map(records.meetings.map((item) => [item.id, item]))
  const reports = new Map(records.reports.map((item) => [item.id, item]))
  const idsByType = new Map<ObjectType, ReadonlySet<UUID>>([
    ["Chapter", new Set(chapters.keys())],
    ["Cluster", new Set(clusters.keys())],
    ["Project", new Set(projects.keys())],
    ["Topic", new Set(topics.keys())],
    ["Update", new Set(updates.keys())],
    ["Action", new Set(actions.keys())],
    ["Evidence", new Set(records.evidence.map((item) => item.id))],
    ["PlanningEntry", new Set(planning.keys())],
    ["ProjectPhase", new Set(phases.keys())],
    ["Milestone", new Set(milestones.keys())],
    ["Resource", new Set(resources.keys())],
    [
      "ResourceAssignment",
      new Set(records.resourceAssignments.map((item) => item.id)),
    ],
    ["BudgetRecord", new Set(budgets.keys())],
    ["Meeting", new Set(meetings.keys())],
    ["Report", new Set(reports.keys())],
  ])

  const activeActor = (actorId: UUID | undefined) =>
    actorId
      ? actors.get(actorId)?.active === true &&
        actors.get(actorId)?.audit.active === true
      : true
  const knownActor = (actorId: UUID | undefined) =>
    actorId ? actors.has(actorId) : true
  const knownObject = (objectType: ObjectType, objectId: UUID) =>
    idsByType.get(objectType)?.has(objectId) === true
  const meetingReferences = {
    chapterIds: new Set(chapters.keys()),
    clustersById: clusters,
    projectsById: projects,
    topicsById: topics,
    actionsById: actions,
  }

  for (const cluster of records.clusters) {
    if (!chapters.has(cluster.chapterId)) {
      add(
        "clusters",
        "data.relation.cluster-chapter",
        "Cluster verwijst naar een onbekend hoofdstuk.",
        cluster.id,
      )
    }
  }

  for (const project of records.projects) {
    if (!chapters.has(project.chapterId)) {
      add(
        "projects",
        "data.relation.project-chapter",
        "Project verwijst naar een onbekend hoofdstuk.",
        project.id,
      )
    }
    const cluster = project.clusterId
      ? clusters.get(project.clusterId)
      : undefined
    for (const problem of validateProject(project, cluster)) {
      add("projects", problem.code, problem.message, project.id)
    }
    if (
      project.coordinatorActorId &&
      !(historicalWork(project) ? knownActor : activeActor)(
        project.coordinatorActorId,
      )
    ) {
      add(
        "projects",
        "data.relation.project-coordinator",
        "Projectcoördinator bestaat niet of is niet actief.",
        project.id,
      )
    }
    if (
      project.startDate &&
      project.plannedEndDate &&
      project.plannedEndDate < project.startDate
    ) {
      add(
        "projects",
        "data.project.date-order",
        "De geplande einddatum ligt vóór de startdatum.",
        project.id,
      )
    }
  }

  const openHistoryByProject = new Set<UUID>()
  for (const history of records.projectClusterHistory) {
    const project = projects.get(history.projectId)
    const cluster = clusters.get(history.clusterId)
    if (!project || !cluster) {
      add(
        "projectClusterHistory",
        "data.relation.project-cluster-history",
        "Clusterhistoriek bevat een verbroken relatie.",
        history.id,
      )
    }
    if (!history.validTo) {
      if (
        project &&
        cluster &&
        (project.clusterId !== history.clusterId ||
          project.chapterId !== cluster.chapterId)
      ) {
        add(
          "projectClusterHistory",
          "data.history.open-cluster-mismatch",
          "De open clusterhistoriek komt niet overeen met de huidige projectindeling.",
          history.id,
        )
      }
      if (openHistoryByProject.has(history.projectId)) {
        add(
          "projectClusterHistory",
          "data.history.multiple-open",
          "Een project heeft meer dan één open clusterkoppeling.",
          history.id,
        )
      }
      openHistoryByProject.add(history.projectId)
    }
    if (!knownActor(history.authorActorId)) {
      add(
        "projectClusterHistory",
        "data.relation.history-author",
        "Clusterhistoriek verwijst naar een onbekende auteur.",
        history.id,
      )
    }
  }

  const checkCurrentUpdate = (
    collection: "clusters" | "projects" | "topics",
    record: { id: UUID; currentUpdateId?: UUID },
    objectType: "Cluster" | "Project" | "Topic",
  ) => {
    if (!record.currentUpdateId) return
    const current = updates.get(record.currentUpdateId)
    if (
      !current?.audit.active ||
      current.objectType !== objectType ||
      current.objectId !== record.id
    ) {
      add(
        collection,
        "data.relation.current-update",
        "Actuele stand verwijst niet naar een eigen actieve update.",
        record.id,
      )
    }
  }
  for (const cluster of records.clusters)
    checkCurrentUpdate("clusters", cluster, "Cluster")
  for (const project of records.projects)
    checkCurrentUpdate("projects", project, "Project")

  for (const topic of records.topics) {
    for (const problem of validateTopicParent(topic)) {
      add("topics", problem.code, problem.message, topic.id)
    }
    if (
      (topic.projectId && !projects.has(topic.projectId)) ||
      (topic.clusterId && !clusters.has(topic.clusterId))
    ) {
      add(
        "topics",
        "data.topic.parent-missing",
        "Topic verwijst naar een onbekende ouder.",
        topic.id,
      )
    }
    if (
      topic.ownerActorId &&
      !(historicalWork(topic) ? knownActor : activeActor)(topic.ownerActorId)
    ) {
      add(
        "topics",
        "data.relation.topic-owner",
        "Topiceigenaar bestaat niet of is niet actief.",
        topic.id,
      )
    }
    checkCurrentUpdate("topics", topic, "Topic")
  }

  for (const update of records.updates) {
    if (!knownObject(update.objectType, update.objectId)) {
      add(
        "updates",
        "data.relation.update-object",
        "Update verwijst naar een onbekend bronobject.",
        update.id,
      )
    }
    if (!actors.has(update.authorActorId)) {
      add(
        "updates",
        "data.relation.update-author",
        "Update verwijst naar een onbekende auteur.",
        update.id,
      )
    }
    if (update.meetingId && !meetings.has(update.meetingId)) {
      add(
        "updates",
        "data.relation.update-meeting",
        "Update verwijst naar een onbekend overleg.",
        update.id,
      )
    }
  }

  for (const action of records.actions) {
    if (
      !supportedActionContexts.has(action.objectType) ||
      !knownObject(action.objectType, action.objectId)
    ) {
      add(
        "actions",
        "data.relation.action-object",
        "Actie verwijst naar een onbekende of niet-ondersteunde context.",
        action.id,
      )
    }
    if (
      !(historicalWork(action) ? knownActor : activeActor)(action.ownerActorId)
    ) {
      add(
        "actions",
        "data.relation.action-owner",
        "Actie heeft geen actieve eigenaar.",
        action.id,
      )
    }
    if (action.sourceMeetingId && !meetings.has(action.sourceMeetingId)) {
      add(
        "actions",
        "data.relation.action-meeting",
        "Actie verwijst naar een onbekend bronoverleg.",
        action.id,
      )
    }
    for (const problem of validateActionCompletion(action)) {
      add("actions", problem.code, problem.message, action.id)
    }
  }
  for (const history of records.actionHistory) {
    if (
      !actions.has(history.actionId) ||
      !actors.has(history.changedByActorId)
    ) {
      add(
        "actionHistory",
        "data.relation.action-history",
        "Actiehistoriek bevat een verbroken relatie.",
        history.id,
      )
    }
  }

  for (const evidence of records.evidence) {
    if (
      !knownObject(evidence.objectType, evidence.objectId) ||
      !knownActor(evidence.authorActorId)
    ) {
      add(
        "evidence",
        "data.relation.evidence",
        "Bewijsmetadata bevat een verbroken relatie.",
        evidence.id,
      )
    }
  }

  const plannedTopics = new Set<UUID>()
  for (const entry of records.planning) {
    const topic = entry.topicId ? topics.get(entry.topicId) : undefined
    if (
      !projects.has(entry.projectId) ||
      (entry.topicId && topic?.projectId !== entry.projectId)
    ) {
      add(
        "planning",
        "data.relation.planning",
        "Planningitem bevat een verbroken project/topicrelatie.",
        entry.id,
      )
    }
    if (entry.topicId) {
      if (plannedTopics.has(entry.topicId)) {
        add(
          "planning",
          "data.planning.duplicate-topic",
          "Topic heeft meer dan één primaire planningentry.",
          entry.id,
        )
      }
      plannedTopics.add(entry.topicId)
    }
    for (const problem of validatePlanningEntry(entry)) {
      add("planning", problem.code, problem.message, entry.id)
    }
  }
  for (const dependency of records.planningDependencies) {
    const predecessor = planning.get(dependency.predecessorPlanningId)
    const successor = planning.get(dependency.successorPlanningId)
    if (
      !predecessor ||
      !successor ||
      predecessor.id === successor.id ||
      predecessor.projectId !== successor.projectId
    ) {
      add(
        "planningDependencies",
        "data.planning.dependency",
        "Planningafhankelijkheid is ongeldig.",
        dependency.id,
      )
    }
  }
  if (hasPlanningDependencyCycle(records.planningDependencies)) {
    add(
      "planningDependencies",
      "data.planning.cycle",
      "Planningafhankelijkheden bevatten een cyclus.",
    )
  }

  for (const phase of records.projectPhases) {
    const predecessor = phase.dependsOnPhaseId
      ? phases.get(phase.dependsOnPhaseId)
      : undefined
    if (!projects.has(phase.projectId)) {
      add(
        "projectPhases",
        "data.relation.phase-project",
        "Fase verwijst naar een onbekend project.",
        phase.id,
      )
    }
    if (phase.endDate < phase.startDate) {
      add(
        "projectPhases",
        "data.phase.date-order",
        "De einddatum van de fase ligt vóór de startdatum.",
        phase.id,
      )
    }
    if (phase.progressPercent < 0 || phase.progressPercent > 100) {
      add(
        "projectPhases",
        "data.phase.progress",
        "Fasevoortgang moet tussen 0 en 100 procent liggen.",
        phase.id,
      )
    }
    if (
      phase.dependsOnPhaseId &&
      (!predecessor ||
        predecessor.projectId !== phase.projectId ||
        predecessor.id === phase.id)
    ) {
      add(
        "projectPhases",
        "data.relation.phase-dependency",
        "Faseafhankelijkheid is ongeldig.",
        phase.id,
      )
    }
    if (
      !(historicalWork(phase) ? knownActor : activeActor)(phase.ownerActorId)
    ) {
      add(
        "projectPhases",
        "data.relation.phase-owner",
        "Fase-eigenaar bestaat niet of is niet actief.",
        phase.id,
      )
    }
    const seen = new Set<UUID>([phase.id])
    let cursor = phase.dependsOnPhaseId
    while (cursor) {
      if (seen.has(cursor)) {
        add(
          "projectPhases",
          "data.phase.cycle",
          "Faseafhankelijkheden bevatten een cyclus.",
          phase.id,
        )
        break
      }
      seen.add(cursor)
      cursor = phases.get(cursor)?.dependsOnPhaseId
    }
  }

  for (const milestone of records.milestones) {
    const phase = milestone.phaseId ? phases.get(milestone.phaseId) : undefined
    if (
      !projects.has(milestone.projectId) ||
      (milestone.phaseId && phase?.projectId !== milestone.projectId)
    ) {
      add(
        "milestones",
        "data.relation.milestone",
        "Mijlpaal bevat een verbroken project/faserelatie.",
        milestone.id,
      )
    }
    if (
      !(historicalWork(milestone) ? knownActor : activeActor)(
        milestone.ownerActorId,
      )
    ) {
      add(
        "milestones",
        "data.relation.milestone-owner",
        "Mijlpaaleigenaar bestaat niet of is niet actief.",
        milestone.id,
      )
    }
  }

  for (const resource of records.resources) {
    if (resource.actorId && !actors.has(resource.actorId)) {
      add(
        "resources",
        "data.relation.resource-actor",
        "Resource verwijst naar een onbekende actor.",
        resource.id,
      )
    }
    if (
      resource.capacityFte < 0 ||
      resource.projectAvailabilityFte < 0 ||
      resource.projectAvailabilityFte > resource.capacityFte ||
      resource.weeklyCapacityHours < 0 ||
      resource.weeklyCapacityHours > resource.capacityFte * 40
    ) {
      add(
        "resources",
        "data.resource.capacity",
        "Projectbeschikbaarheid en weekuren moeten binnen de totale capaciteit liggen.",
        resource.id,
      )
    }
    if (
      resource.actorId &&
      records.resources.some(
        (other) =>
          other.id !== resource.id &&
          other.audit.active &&
          other.actorId === resource.actorId,
      )
    )
      add(
        "resources",
        "data.resource.actor-duplicate",
        "Een actor kan maar aan één actieve personeelsasset gekoppeld zijn.",
        resource.id,
      )
    for (const exception of resource.availabilityExceptions) {
      if (
        exception.endDate < exception.startDate ||
        exception.availabilityPercent < 0 ||
        exception.availabilityPercent > 100 ||
        !exception.reason.trim()
      )
        add(
          "resources",
          "data.resource.availability",
          "Een beschikbaarheidsuitzondering heeft een ongeldige periode, percentage of reden.",
          resource.id,
        )
    }
  }

  for (const assignment of records.resourceAssignments) {
    const phase = assignment.phaseId
      ? phases.get(assignment.phaseId)
      : undefined
    const resourceId = assignment.resourceId ?? assignment.roleId
    const resource = resourceId ? resources.get(resourceId) : undefined
    if (
      !projects.has(assignment.projectId) ||
      (assignment.phaseId && phase?.projectId !== assignment.projectId)
    ) {
      add(
        "resourceAssignments",
        "data.relation.assignment-project",
        "Resource-inzet bevat een verbroken project/faserelatie.",
        assignment.id,
      )
    }
    if (
      Boolean(assignment.resourceId) === Boolean(assignment.roleId) ||
      !resource ||
      (assignment.roleId && resource.type !== "role") ||
      (assignment.resourceId && resource.type === "role")
    ) {
      add(
        "resourceAssignments",
        "data.relation.assignment-resource",
        "Resource-inzet verwijst naar een onbekende of ongeldige resource.",
        assignment.id,
      )
    }
    if (
      assignment.endDate < assignment.startDate ||
      assignment.allocation < 0
    ) {
      add(
        "resourceAssignments",
        "data.assignment.range",
        "Resource-inzet heeft een ongeldige periode of hoeveelheid.",
        assignment.id,
      )
    }
  }

  for (const budget of records.budgets) {
    const topic = budget.topicId ? topics.get(budget.topicId) : undefined
    if (
      !projects.has(budget.projectId) ||
      (budget.topicId && topic?.projectId !== budget.projectId)
    ) {
      add(
        "budgets",
        "data.relation.budget",
        "Budgetrecord bevat een verbroken project/topicrelatie.",
        budget.id,
      )
    }
    if (!knownActor(budget.supplierActorId)) {
      add(
        "budgets",
        "data.relation.budget-supplier",
        "Budgetrecord verwijst naar een onbekende leverancier.",
        budget.id,
      )
    }
    for (const problem of validateBudgetAmount(budget.amountCents)) {
      add("budgets", problem.code, problem.message, budget.id)
    }
  }
  for (const mutation of records.budgetMutations) {
    if (
      !budgets.has(mutation.budgetRecordId) ||
      !actors.has(mutation.authorActorId)
    ) {
      add(
        "budgetMutations",
        "data.relation.budget-mutation",
        "Budgetmutatie bevat een verbroken relatie.",
        mutation.id,
      )
    }
    for (const problem of validateBudgetMutationAmounts(mutation)) {
      add("budgetMutations", problem.code, problem.message, mutation.id)
    }
  }

  const questions = new Set(
    records.evidence
      .filter((e) => e.type === "DecisionRequest")
      .map((e) => e.id),
  )
  const journalSource = (id: UUID) =>
    updates.has(id) || actions.has(id) || questions.has(id)
  const inboxes = records.projects.filter((p) => p.systemInbox)
  for (const p of inboxes)
    if (inboxes.length !== 1 || p.code !== "P-000" || !p.audit.active)
      add(
        "projects",
        "data.inbox",
        "Alleen één actief systeemproject P-000 is toegestaan.",
        p.id,
      )
  const reportOfItem = new Map(
    records.reportItems.map((item) => [item.id, item.reportId]),
  )
  for (const meeting of records.meetings) {
    if (meeting.completionHistoryIds?.some((key) => !completions.has(key)))
      add(
        "meetings",
        "data.meeting.completions",
        "Controleer de actiehistoriek van dit overleg.",
        meeting.id,
      )
    if (meeting.reviews?.length) {
      const seen = new Set<UUID>()
      const ancestors = new Set<UUID>()
      let parent = meeting.sourceMeetingId
      while (parent && !ancestors.has(parent)) {
        ancestors.add(parent)
        parent = meetings.get(parent)?.sourceMeetingId
      }
      for (const check of meeting.reviews) {
        const report = reports.get(check.reportId)
        if (
          !report ||
          (check.decision === "Goedgekeurd met opmerkingen" &&
            !check.comments.length) ||
          report.status === "Concept" ||
          !ancestors.has(report.meetingId) ||
          seen.has(check.reportId) ||
          check.comments.some(
            (note) =>
              note.itemId && reportOfItem.get(note.itemId) !== check.reportId,
          )
        )
          add(
            "meetings",
            "data.meeting.reviews",
            "Controleer de verwijzing naar het vorige verslag en het verslagpunt.",
            meeting.id,
          )
        seen.add(check.reportId)
      }
    }
    if (
      meeting.followActions?.some(
        (id) => !actions.has(id) || meeting.ignoreActions?.includes(id),
      ) ||
      meeting.ignoreActions?.some((id) => !actions.has(id)) ||
      meeting.includedEntries?.some(
        (id) => !journalSource(id) || meeting.omittedEntries?.includes(id),
      ) ||
      meeting.omittedEntries?.some((id) => !journalSource(id)) ||
      meeting.edits?.some(
        (x) => !journalSource(x.sourceId) || !actors.has(x.actorId),
      ) ||
      meeting.outcomes?.some(
        (x) =>
          !questions.has(x.requestId) ||
          !updates.has(x.responseId) ||
          (x.actionId && !actions.has(x.actionId)),
      )
    )
      add(
        "meetings",
        "data.meeting.workflow",
        "Ongeldige bron, actor of tegenstrijdige overlegselectie.",
        meeting.id,
      )
    for (const problem of validateMeetingScope(meeting, meetingReferences)) {
      add("meetings", problem.code, problem.message, meeting.id)
    }
    if (
      !(historicalMeeting(meeting) ? knownActor : activeActor)(
        meeting.chairActorId,
      ) ||
      !(historicalMeeting(meeting) ? knownActor : activeActor)(
        meeting.reporterActorId,
      )
    ) {
      add(
        "meetings",
        "data.relation.meeting-actor",
        "Overleg verwijst naar een onbekende of inactieve actor.",
        meeting.id,
      )
    }
    const pending = new Set<string>()
    for (const entry of meeting.nextAgenda ?? []) {
      const key = entry.objectType + ":" + entry.objectId
      if (
        !meeting.cadence ||
        pending.has(key) ||
        validateAgendaObjectScope(
          meeting,
          entry.objectType,
          entry.objectId,
          meetingReferences,
        ).length
      )
        add(
          "meetings",
          "data.meeting.queue",
          "Ongeldig of dubbel punt voor volgend overleg.",
          meeting.id,
        )
      pending.add(key)
    }
    if (meeting.sourceMeetingId) {
      const source = meetings.get(meeting.sourceMeetingId)
      if (
        !source ||
        source.id === meeting.id ||
        source.scopeType !== meeting.scopeType ||
        source.scopeId !== meeting.scopeId
      ) {
        add(
          "meetings",
          "data.relation.meeting-source",
          "Vervolgoverleg verwijst niet naar een geldig overleg met dezelfde scope.",
          meeting.id,
        )
      }
    }
  }
  const participantPairs = new Set<string>()
  for (const participant of records.meetingParticipants) {
    const pair = `${participant.meetingId}:${participant.actorId}`
    if (
      !meetings.has(participant.meetingId) ||
      !(
        participant.attended ||
          historicalMeeting(meetings.get(participant.meetingId)!)
          ? knownActor
          : activeActor
      )(participant.actorId)
    ) {
      add(
        "meetingParticipants",
        "data.relation.meeting-participant",
        "Overlegdeelnemer bevat een verbroken relatie.",
        participant.id,
      )
    }
    if (participantPairs.has(pair)) {
      add(
        "meetingParticipants",
        "data.meeting.participant-duplicate",
        "Een actor staat meer dan één keer in hetzelfde overleg.",
        participant.id,
      )
    }
    participantPairs.add(pair)
  }
  for (const agendaItem of records.agendaItems) {
    const meeting = meetings.get(agendaItem.meetingId)
    if (!meeting) {
      add(
        "agendaItems",
        "data.relation.agenda-meeting",
        "Agendapunt verwijst naar een onbekend overleg.",
        agendaItem.id,
      )
      continue
    }
    if (Boolean(agendaItem.objectType) !== Boolean(agendaItem.objectId)) {
      add(
        "agendaItems",
        "data.relation.agenda-object-pair",
        "Agendapunt heeft geen volledig objectpaar.",
        agendaItem.id,
      )
    } else if (
      meeting.status === "Concept" &&
      agendaItem.audit.active &&
      agendaItem.objectType &&
      agendaItem.objectId
    ) {
      for (const problem of validateAgendaObjectScope(
        meeting,
        agendaItem.objectType,
        agendaItem.objectId,
        meetingReferences,
      )) {
        add("agendaItems", problem.code, problem.message, agendaItem.id)
      }
    }
  }

  const reportVersions = new Set<string>()
  for (const report of records.reports) {
    if (!meetings.has(report.meetingId) || !actors.has(report.authorActorId)) {
      add(
        "reports",
        "data.relation.report",
        "Verslag bevat een verbroken relatie.",
        report.id,
      )
    }
    const key = `${report.meetingId}:${report.version}`
    if (reportVersions.has(key)) {
      add(
        "reports",
        "data.report.version-duplicate",
        "Verslagversie komt meer dan één keer voor.",
        report.id,
      )
    }
    reportVersions.add(key)
    if (
      (report.status === "Definitief" || report.status === "Gereviseerd") &&
      !report.finalDate
    ) {
      add(
        "reports",
        "data.report.final-date",
        "Definitief verslag vereist een finaledatum.",
        report.id,
      )
    }
  }
  for (const item of records.reportItems) {
    if (
      !reports.has(item.reportId) ||
      (item.entryId && !journalSource(item.entryId)) ||
      (item.objectType &&
        item.objectId &&
        !knownObject(item.objectType, item.objectId))
    ) {
      add(
        "reportItems",
        "data.relation.report-item",
        "Verslagitem bevat een verbroken relatie.",
        item.id,
      )
    }
    if (Boolean(item.objectType) !== Boolean(item.objectId)) {
      add(
        "reportItems",
        "data.relation.report-object-pair",
        "Verslagitem heeft geen volledig objectpaar.",
        item.id,
      )
    }
  }

  if (records.config.length !== 1) {
    add(
      "config",
      "data.config.single",
      "Een gegevensbestand bevat exact één configuratierecord.",
    )
  }
  for (const config of records.config) {
    if (!activeActor(config.currentActorId)) {
      add(
        "config",
        "data.config.current-actor",
        "De huidige actor bestaat niet of is niet actief.",
        config.id,
      )
    }
  }
  const choiceKeys = new Set<string>()
  for (const choice of records.choiceLists) {
    const key = `${choice.listKey.trim().toLocaleLowerCase("nl")}:${choice.valueKey.trim().toLocaleLowerCase("nl")}`
    if (choiceKeys.has(key)) {
      add(
        "choiceLists",
        "data.choice-list.duplicate",
        "Keuzelijstwaarde komt dubbel voor.",
        choice.id,
      )
    }
    choiceKeys.add(key)
  }

  for (const [collection, values] of collections) {
    for (const record of values) {
      if (
        !knownActor(record.audit.createdByActorId) ||
        !knownActor(record.audit.updatedByActorId)
      ) {
        add(
          collection,
          "data.audit.actor",
          "Auditvelden verwijzen naar een onbekende actor.",
          record.id,
        )
      }
    }
  }

  return issues
}
