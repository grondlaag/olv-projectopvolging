import type {
  ActionStatus,
  AgendaDiscussionStatus,
  AgendaObjectType,
  ActorType,
  AuditFields,
  BudgetStatus,
  BudgetType,
  DateTime,
  LocalDate,
  MeetingScopeType,
  MeetingStatus,
  MilestoneStatus,
  ObjectType,
  PlanningDependencyType,
  PlanningKind,
  PlanningStatus,
  PhaseIntensity,
  Priority,
  ProjectStatus,
  ProjectSize,
  ProjectPlanningStatus,
  RecordStatus,
  ReportStatus,
  ResourceType,
  AllocationMode,
  TopicParentType,
  TopicStatus,
  UUID,
  UpdateType,
} from "../value-objects"

export interface Entity {
  id: UUID
}

export interface AuditedEntity extends Entity {
  audit: AuditFields
  customFields?: import("./customization").CustomFieldValues
}

export interface Chapter extends AuditedEntity {
  parentGroupId?: UUID | null
  code: string
  title: string
  order: number
  status: RecordStatus
}

export interface Cluster extends AuditedEntity {
  parentGroupId?: UUID | null
  chapterId: UUID
  code: string
  title: string
  description: string
  status: RecordStatus
  currentUpdateId?: UUID
  order: number
}

export interface Project extends AuditedEntity {
  structureOrder?: number
  systemInbox?: boolean
  chapterId: UUID
  clusterId?: UUID
  code: string
  title: string
  description: string
  status: ProjectStatus
  phase: string
  site?: string
  location?: string
  department?: string
  coordinatorActorId?: UUID
  startDate?: LocalDate
  plannedEndDate?: LocalDate
  actualEndDate?: LocalDate
  progressPercent?: number
  size?: ProjectSize
  planningStatus?: ProjectPlanningStatus
  currentUpdateId?: UUID
  documentsUrl?: string
}

export interface ProjectClusterHistory extends AuditedEntity {
  projectId: UUID
  clusterId: UUID
  validFrom: LocalDate
  validTo?: LocalDate
  reason?: string
  authorActorId?: UUID
}

export interface Actor extends AuditedEntity {
  teams?: string[]
  type: ActorType
  displayName: string
  email?: string
  organization?: string
  role?: string
  active: boolean
}

export interface Topic extends AuditedEntity {
  journalDate?: LocalDate
  parentType: TopicParentType
  projectId?: UUID
  clusterId?: UUID
  code: string
  title: string
  context: string
  ownerActorId?: UUID
  priority: Priority
  status: TopicStatus
  order: number
  currentUpdateId?: UUID
}

export interface Update extends AuditedEntity {
  journalKindId?: UUID
  objectType: ObjectType
  objectId: UUID
  meetingId?: UUID
  type: UpdateType
  date: LocalDate
  authorActorId: UUID
  text: string
}

export interface Action extends AuditedEntity {
  journalDate?: LocalDate
  journalKindId?: UUID
  objectType: ObjectType
  objectId: UUID
  sourceMeetingId?: UUID
  code: string
  title: string
  description?: string
  ownerActorId: UUID
  deadline?: LocalDate
  followUpDate?: LocalDate
  status: ActionStatus
  priority: Priority
  completedAt?: LocalDate
}

export interface ActionHistory extends AuditedEntity {
  actionId: UUID
  changedAt: DateTime
  changedByActorId: UUID
  field: string
  previousValue?: string
  newValue?: string
  reason?: string
}

export interface Evidence extends AuditedEntity {
  journalKindId?: UUID
  objectType: ObjectType
  objectId: UUID
  type: string
  title: string
  description?: string
  urlOrReference?: string
  date?: LocalDate
  authorActorId?: UUID
}

export interface PlanningEntry extends AuditedEntity {
  projectId: UUID
  topicId?: UUID
  kind: PlanningKind
  title: string
  startDate?: LocalDate
  plannedEndDate: LocalDate
  actualEndDate?: LocalDate
  progressPercent?: number
  status: PlanningStatus
  isMilestone: boolean
  order: number
}

export interface PlanningDependency extends AuditedEntity {
  predecessorPlanningId: UUID
  successorPlanningId: UUID
  type: PlanningDependencyType
}

export interface ProjectPhase extends AuditedEntity {
  projectId: UUID
  name: string
  startDate: LocalDate
  endDate: LocalDate
  status: PlanningStatus
  progressPercent: number
  ownerActorId?: UUID
  intensity: PhaseIntensity
  dependsOnPhaseId?: UUID
  order: number
}

export interface Milestone extends AuditedEntity {
  projectId: UUID
  phaseId?: UUID
  name: string
  date: LocalDate
  status: MilestoneStatus
  ownerActorId?: UUID
}

export interface Resource extends AuditedEntity {
  type: ResourceType
  name: string
  actorId?: UUID
  role?: string
  capacityFte: number
  projectAvailabilityFte: number
  weeklyCapacityHours: number
  availabilityExceptions: ResourceAvailabilityException[]
}

export interface ResourceAvailabilityException extends AuditedEntity {
  startDate: LocalDate
  endDate: LocalDate
  availabilityPercent: number
  reason: string
}

export interface ResourceAssignment extends AuditedEntity {
  projectId: UUID
  phaseId?: UUID
  resourceType: ResourceType
  resourceId?: UUID
  roleId?: UUID
  startDate: LocalDate
  endDate: LocalDate
  allocation: number
  allocationMode: AllocationMode
}

export interface BudgetRecord extends AuditedEntity {
  projectId: UUID
  topicId?: UUID
  category: string
  type: BudgetType
  description: string
  amountCents: number
  date: LocalDate
  status: BudgetStatus
  reference?: string
  supplierActorId?: UUID
}

export interface BudgetMutation extends AuditedEntity {
  budgetRecordId: UUID
  changeType: string
  deltaCents?: number
  previousAmountCents?: number
  newAmountCents?: number
  reason: string
  date: LocalDate
  authorActorId: UUID
}

export const reviewDecisions = [
  "Nog niet behandeld",
  "Goedgekeurd",
  "Goedgekeurd met opmerkingen",
  "Uitgesteld",
] as const
export interface MinutesReview {
  reportId: UUID
  decision: (typeof reviewDecisions)[number]
  comments: { itemId?: UUID; text: string }[]
}
export interface Meeting extends AuditedEntity {
  completionHistoryIds?: UUID[]
  reviews?: MinutesReview[]
  omittedEntries?: UUID[]
  includedEntries?: UUID[]
  followActions?: UUID[]
  extraSession?: boolean
  ignoreActions?: UUID[]
  agendaVersions?: { id: UUID; createdAt: string; text: string }[]
  edits?: {
    id: UUID
    sourceId: UUID
    before: string
    after: string
    at: string
    actorId: UUID
  }[]
  outcomes?: {
    id: UUID
    requestId: UUID
    responseId: UUID
    kind: "answer" | "decision"
    actionId?: UUID
  }[]
  reportStyle?: "text" | "table"
  endedAt?: string
  sourceMeetingId?: UUID
  type: string
  scopeType: MeetingScopeType
  scopeId?: UUID
  number?: string
  title: string
  date: LocalDate
  chairActorId?: UUID
  reporterActorId?: UUID
  status: MeetingStatus
  cadence?: "week" | "fortnight" | "month"
  nextAgenda?: {
    id: UUID
    objectType: "Topic" | "Project"
    objectId: UUID
    title: string
    reason?: string
  }[]
  nextMeetingDate?: LocalDate
}

export interface MeetingParticipant extends AuditedEntity {
  meetingId: UUID
  actorId: UUID
  role?: string
  excused?: boolean
  attended: boolean
}

export interface AgendaItem extends AuditedEntity {
  section?: string
  purpose?: string
  minutes?: number
  recurring?: boolean
  meetingId: UUID
  order: number
  title: string
  reason?: string
  notes?: string
  objectType?: AgendaObjectType
  objectId?: UUID
  discussionStatus: AgendaDiscussionStatus
}

export interface Report extends AuditedEntity {
  meetingId: UUID
  version: number
  status: ReportStatus
  draftDate?: LocalDate
  finalDate?: LocalDate
  authorActorId: UUID
  pdfReference?: string
}

export interface ReportItem extends AuditedEntity {
  entryId?: UUID
  isNewInMeeting?: boolean
  reportId: UUID
  order: number
  section: string
  contentType: string
  objectType?: ObjectType
  objectId?: UUID
  titleSnapshot: string
  textSnapshot: string
}

export interface ChoiceList extends AuditedEntity {
  listKey: string
  valueKey: string
  label: string
  order: number
  system: boolean
  active: boolean
}

export interface WorkspaceDetails {
  name: string
  organization: string
  description: string
  filePrefix: string
}
export interface Config extends AuditedEntity {
  workspace?: WorkspaceDetails
  customization?: import("./customization").DataCustomization
  schemaVersion: string
  dataSetId: UUID
  createdAt: DateTime
  appVersion: string
  defaultCurrency: string
  planningZoom?: "week" | "month" | "quarter" | "year"
  capacityStep?: "week" | "month"
  currentActorId?: UUID
}
export * from "./customization"

export interface LogEntry extends AuditedEntity {
  level: "Blocking" | "Recoverable" | "Warning" | "Info"
  message: string
  objectType?: ObjectType
  objectId?: UUID
  occurredAt: DateTime
}
