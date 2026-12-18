import { reviewDecisions } from "../../../domain"
import { z } from "zod"
import {
  workspaceDetailsSchema,
  actorTypeKey,
  customizationSchema,
  customFieldValuesSchema,
} from "../../../validation/customization"
import {
  actionStatuses,
  agendaDiscussionStatuses,
  agendaObjectTypes,
  budgetStatuses,
  budgetTypes,
  meetingScopeTypes,
  meetingStatuses,
  milestoneStatuses,
  objectTypes,
  phaseIntensities,
  planningKinds,
  planningStatuses,
  priorities,
  projectStatuses,
  projectSizes,
  projectPlanningStatuses,
  resourceTypes,
  allocationModes,
  recordStatuses,
  reportStatuses,
  topicStatuses,
  updateTypes,
  type DateTime,
} from "../../../domain"
import type { DomainCollections } from "../../../application/services/domain-state"
import {
  DATA_FILE_FORMAT,
  DATA_SCHEMA_VERSION,
} from "../../../config/data-format"
import { centsSchema, localDateSchema, uuidSchema } from "../../../validation"

export const JSON_DATA_FORMAT = DATA_FILE_FORMAT
export const JSON_DATA_SCHEMA_VERSION = DATA_SCHEMA_VERSION

const dateTimeSchema = z.iso.datetime().transform((value) => value as DateTime)

const auditSchema = z
  .object({
    createdAt: dateTimeSchema,
    createdByActorId: uuidSchema.optional(),
    updatedAt: dateTimeSchema,
    updatedByActorId: uuidSchema.optional(),
    active: z.boolean(),
  })
  .passthrough()

const audited = {
  id: uuidSchema,
  audit: auditSchema,
  customFields: customFieldValuesSchema.optional(),
}

const chapterSchema = z
  .object({
    parentGroupId: uuidSchema.nullable().optional(),
    ...audited,
    code: z.string(),
    title: z.string(),
    order: z.number().safe().int(),
    status: z.enum(recordStatuses),
  })
  .passthrough()

const clusterSchema = z
  .object({
    parentGroupId: uuidSchema.nullable().optional(),
    ...audited,
    chapterId: uuidSchema,
    code: z.string(),
    title: z.string(),
    description: z.string(),
    status: z.enum(recordStatuses),
    currentUpdateId: uuidSchema.optional(),
    order: z.number().safe().int(),
  })
  .passthrough()

const projectSchema = z
  .object({
    structureOrder: z.number().int().nonnegative().optional(),
    systemInbox: z.boolean().optional(),
    ...audited,
    chapterId: uuidSchema,
    clusterId: uuidSchema.optional(),
    code: z.string(),
    title: z.string(),
    description: z.string(),
    status: z.enum(projectStatuses),
    phase: z.string(),
    site: z.string().optional(),
    location: z.string().optional(),
    department: z.string().optional(),
    coordinatorActorId: uuidSchema.optional(),
    startDate: localDateSchema.optional(),
    plannedEndDate: localDateSchema.optional(),
    actualEndDate: localDateSchema.optional(),
    progressPercent: z.number().min(0).max(100).optional(),
    size: z.enum(projectSizes).optional(),
    planningStatus: z.enum(projectPlanningStatuses).optional(),
    currentUpdateId: uuidSchema.optional(),
    documentsUrl: z.string().optional(),
  })
  .passthrough()

const projectClusterHistorySchema = z
  .object({
    ...audited,
    projectId: uuidSchema,
    clusterId: uuidSchema,
    validFrom: localDateSchema,
    validTo: localDateSchema.optional(),
    reason: z.string().optional(),
    authorActorId: uuidSchema.optional(),
  })
  .passthrough()

const actorSchema = z
  .object({
    ...audited,
    type: actorTypeKey,
    teams: z.array(z.string().trim().min(1).max(80)).optional(),
    displayName: z.string(),
    email: z.string().optional(),
    organization: z.string().optional(),
    role: z.string().optional(),
    active: z.boolean(),
  })
  .passthrough()

const topicSchema = z
  .object({
    ...audited,
    journalDate: localDateSchema.optional(),
    parentType: z.enum(["Project", "Cluster"]),
    projectId: uuidSchema.optional(),
    clusterId: uuidSchema.optional(),
    code: z.string(),
    title: z.string(),
    context: z.string(),
    ownerActorId: uuidSchema.optional(),
    priority: z.enum(priorities),
    status: z.enum(topicStatuses),
    order: z.number().safe().int(),
    currentUpdateId: uuidSchema.optional(),
  })
  .passthrough()

const updateSchema = z
  .object({
    ...audited,
    journalKindId: uuidSchema.optional(),
    objectType: z.enum(objectTypes),
    objectId: uuidSchema,
    meetingId: uuidSchema.optional(),
    type: z.enum(updateTypes),
    date: localDateSchema,
    authorActorId: uuidSchema,
    text: z.string(),
  })
  .passthrough()

const actionSchema = z
  .object({
    ...audited,
    journalDate: localDateSchema.optional(),
    journalKindId: uuidSchema.optional(),
    objectType: z.enum(objectTypes),
    objectId: uuidSchema,
    sourceMeetingId: uuidSchema.optional(),
    code: z.string(),
    title: z.string(),
    description: z.string().optional(),
    ownerActorId: uuidSchema,
    deadline: localDateSchema.optional(),
    followUpDate: localDateSchema.optional(),
    status: z.enum(actionStatuses),
    priority: z.enum(priorities),
    completedAt: localDateSchema.optional(),
  })
  .passthrough()

const actionHistorySchema = z
  .object({
    ...audited,
    actionId: uuidSchema,
    changedAt: dateTimeSchema,
    changedByActorId: uuidSchema,
    field: z.string(),
    previousValue: z.string().optional(),
    newValue: z.string().optional(),
    reason: z.string().optional(),
  })
  .passthrough()

const evidenceSchema = z
  .object({
    ...audited,
    journalKindId: uuidSchema.optional(),
    objectType: z.enum(objectTypes),
    objectId: uuidSchema,
    type: z.string(),
    title: z.string(),
    description: z.string().optional(),
    urlOrReference: z.string().optional(),
    date: localDateSchema.optional(),
    authorActorId: uuidSchema.optional(),
  })
  .passthrough()

const planningSchema = z
  .object({
    ...audited,
    projectId: uuidSchema,
    topicId: uuidSchema.optional(),
    kind: z.enum(planningKinds),
    title: z.string(),
    startDate: localDateSchema.optional(),
    plannedEndDate: localDateSchema,
    actualEndDate: localDateSchema.optional(),
    progressPercent: z.number().min(0).max(100).optional(),
    status: z.enum(planningStatuses),
    isMilestone: z.boolean(),
    order: z.number().safe().int(),
  })
  .passthrough()

const planningDependencySchema = z
  .object({
    ...audited,
    predecessorPlanningId: uuidSchema,
    successorPlanningId: uuidSchema,
    type: z.literal("FinishToStart"),
  })
  .passthrough()

const projectPhaseSchema = z
  .object({
    ...audited,
    projectId: uuidSchema,
    name: z.string(),
    startDate: localDateSchema,
    endDate: localDateSchema,
    status: z.enum(planningStatuses),
    progressPercent: z.number().min(0).max(100),
    ownerActorId: uuidSchema.optional(),
    intensity: z.enum(phaseIntensities),
    dependsOnPhaseId: uuidSchema.optional(),
    order: z.number().safe().int(),
  })
  .passthrough()

const milestoneSchema = z
  .object({
    ...audited,
    projectId: uuidSchema,
    phaseId: uuidSchema.optional(),
    name: z.string(),
    date: localDateSchema,
    status: z.enum(milestoneStatuses),
    ownerActorId: uuidSchema.optional(),
  })
  .passthrough()

const resourceAvailabilitySchema = z
  .object({
    ...audited,
    startDate: localDateSchema,
    endDate: localDateSchema,
    availabilityPercent: z.number().min(0).max(100),
    reason: z.string(),
  })
  .passthrough()

const resourceSchema = z
  .object({
    ...audited,
    type: z.enum(resourceTypes),
    name: z.string(),
    actorId: uuidSchema.optional(),
    role: z.string().optional(),
    capacityFte: z.number().min(0),
    projectAvailabilityFte: z.number().min(0),
    weeklyCapacityHours: z.number().min(0),
    availabilityExceptions: z.array(resourceAvailabilitySchema),
  })
  .passthrough()

const resourceAssignmentSchema = z
  .object({
    ...audited,
    projectId: uuidSchema,
    phaseId: uuidSchema.optional(),
    resourceType: z.enum(resourceTypes),
    resourceId: uuidSchema.optional(),
    roleId: uuidSchema.optional(),
    startDate: localDateSchema,
    endDate: localDateSchema,
    allocation: z.number().min(0),
    allocationMode: z.enum(allocationModes),
  })
  .passthrough()

const budgetSchema = z
  .object({
    ...audited,
    projectId: uuidSchema,
    topicId: uuidSchema.optional(),
    category: z.string(),
    type: z.enum(budgetTypes),
    description: z.string(),
    amountCents: centsSchema,
    date: localDateSchema,
    status: z.enum(budgetStatuses),
    reference: z.string().optional(),
    supplierActorId: uuidSchema.optional(),
  })
  .passthrough()

const budgetMutationSchema = z
  .object({
    ...audited,
    budgetRecordId: uuidSchema,
    changeType: z.string(),
    deltaCents: z.number().safe().int().optional(),
    previousAmountCents: centsSchema.optional(),
    newAmountCents: centsSchema.optional(),
    reason: z.string(),
    date: localDateSchema,
    authorActorId: uuidSchema,
  })
  .passthrough()

const meetingSchema = z
  .object({
    ...audited,
    sourceMeetingId: uuidSchema.optional(),
    type: z.string(),
    scopeType: z.enum(meetingScopeTypes),
    scopeId: uuidSchema.optional(),
    number: z.string().optional(),
    title: z.string(),
    date: localDateSchema,
    chairActorId: uuidSchema.optional(),
    reporterActorId: uuidSchema.optional(),
    status: z.enum(meetingStatuses),
    omittedEntries: z.array(uuidSchema).optional(),
    includedEntries: z.array(uuidSchema).optional(),
    followActions: z.array(uuidSchema).optional(),
    completionHistoryIds: z.array(uuidSchema).optional(),
    reviews: z
      .array(
        z.object({
          reportId: uuidSchema,
          decision: z.enum(reviewDecisions),
          comments: z.array(
            z.object({
              itemId: uuidSchema.optional(),
              text: z.string().trim().min(1),
            }),
          ),
        }),
      )
      .optional(),
    extraSession: z.boolean().optional(),
    ignoreActions: z.array(uuidSchema).optional(),
    agendaVersions: z
      .array(
        z.object({
          id: uuidSchema,
          createdAt: dateTimeSchema,
          text: z.string(),
        }),
      )
      .optional(),
    edits: z
      .array(
        z.object({
          id: uuidSchema,
          sourceId: uuidSchema,
          before: z.string(),
          after: z.string(),
          at: dateTimeSchema,
          actorId: uuidSchema,
        }),
      )
      .optional(),
    outcomes: z
      .array(
        z.object({
          id: uuidSchema,
          requestId: uuidSchema,
          responseId: uuidSchema,
          kind: z.enum(["answer", "decision"]),
          actionId: uuidSchema.optional(),
        }),
      )
      .optional(),
    reportStyle: z.enum(["text", "table"]).optional(),
    endedAt: dateTimeSchema.optional(),
    cadence: z.enum(["week", "fortnight", "month"]).optional(),
    nextAgenda: z
      .array(
        z.object({
          id: uuidSchema,
          objectType: z.enum(["Topic", "Project"]),
          objectId: uuidSchema,
          title: z.string().trim().min(1),
          reason: z.string().optional(),
        }),
      )
      .optional(),
    nextMeetingDate: localDateSchema.optional(),
  })
  .passthrough()

const meetingParticipantSchema = z
  .object({
    ...audited,
    meetingId: uuidSchema,
    actorId: uuidSchema,
    role: z.string().optional(),
    excused: z.boolean().optional(),
    attended: z.boolean(),
  })
  .passthrough()

const agendaItemSchema = z
  .object({
    ...audited,
    meetingId: uuidSchema,
    order: z.number().safe().int(),
    title: z.string(),
    reason: z.string().optional(),
    notes: z.string().optional(),
    objectType: z.enum(agendaObjectTypes).optional(),
    objectId: uuidSchema.optional(),
    purpose: z.string().optional(),
    section: z.string().optional(),
    minutes: z.number().int().min(0).max(1440).optional(),
    recurring: z.boolean().optional(),
    discussionStatus: z.enum(agendaDiscussionStatuses),
  })
  .passthrough()

const reportSchema = z
  .object({
    ...audited,
    meetingId: uuidSchema,
    version: z.number().safe().int().positive(),
    status: z.enum(reportStatuses),
    draftDate: localDateSchema.optional(),
    finalDate: localDateSchema.optional(),
    authorActorId: uuidSchema,
    pdfReference: z.string().optional(),
  })
  .passthrough()

const reportItemSchema = z
  .object({
    entryId: uuidSchema.optional(),
    isNewInMeeting: z.boolean().optional(),
    ...audited,
    reportId: uuidSchema,
    order: z.number().safe().int(),
    section: z.string(),
    contentType: z.string(),
    objectType: z.enum(objectTypes).optional(),
    objectId: uuidSchema.optional(),
    titleSnapshot: z.string(),
    textSnapshot: z.string(),
  })
  .passthrough()

const configSchema = z
  .object({
    ...audited,
    customization: customizationSchema.optional(),
    workspace: workspaceDetailsSchema.optional(),
    schemaVersion: z.string(),
    dataSetId: uuidSchema,
    createdAt: dateTimeSchema,
    appVersion: z.string(),
    defaultCurrency: z.string(),
    planningZoom: z.enum(["week", "month", "quarter", "year"]).optional(),
    capacityStep: z.enum(["week", "month"]).optional(),
    currentActorId: uuidSchema.optional(),
  })
  .passthrough()

const choiceListSchema = z
  .object({
    ...audited,
    listKey: z.string(),
    valueKey: z.string(),
    label: z.string(),
    order: z.number().safe().int(),
    system: z.boolean(),
    active: z.boolean(),
  })
  .passthrough()

const logSchema = z
  .object({
    ...audited,
    level: z.enum(["Blocking", "Recoverable", "Warning", "Info"]),
    message: z.string(),
    objectType: z.enum(objectTypes).optional(),
    objectId: uuidSchema.optional(),
    occurredAt: dateTimeSchema,
  })
  .passthrough()

export const domainCollectionsSchema = z
  .object({
    chapters: z.array(chapterSchema),
    clusters: z.array(clusterSchema),
    projects: z.array(projectSchema),
    projectClusterHistory: z.array(projectClusterHistorySchema),
    actors: z.array(actorSchema),
    topics: z.array(topicSchema),
    updates: z.array(updateSchema),
    actions: z.array(actionSchema),
    actionHistory: z.array(actionHistorySchema),
    evidence: z.array(evidenceSchema),
    planning: z.array(planningSchema),
    planningDependencies: z.array(planningDependencySchema),
    projectPhases: z.array(projectPhaseSchema),
    milestones: z.array(milestoneSchema),
    resources: z.array(resourceSchema),
    resourceAssignments: z.array(resourceAssignmentSchema),
    budgets: z.array(budgetSchema),
    budgetMutations: z.array(budgetMutationSchema),
    meetings: z.array(meetingSchema),
    meetingParticipants: z.array(meetingParticipantSchema),
    agendaItems: z.array(agendaItemSchema),
    reports: z.array(reportSchema),
    reportItems: z.array(reportItemSchema),
    config: z.array(configSchema),
    choiceLists: z.array(choiceListSchema),
    log: z.array(logSchema),
  })
  .strict()

export const jsonDataEnvelopeSchema = z
  .object({
    format: z.literal(JSON_DATA_FORMAT),
    schemaVersion: z.literal(JSON_DATA_SCHEMA_VERSION),
    exportedAt: dateTimeSchema,
    appVersion: z.string(),
    dataSetId: uuidSchema,
    records: domainCollectionsSchema,
  })
  .strict()

export type JsonDataEnvelope = Omit<
  z.infer<typeof jsonDataEnvelopeSchema>,
  "records"
> & { records: DomainCollections }
