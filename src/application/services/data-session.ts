import { sharedConfig } from "./session-actor"
import {
  DATA_SCHEMA_VERSION,
  supportsDataSchema,
} from "../../config/data-format"
import {
  createEmptyDomainCollections,
  normalizeDomainState,
  type DomainCollections,
} from "./domain-state"
import { validateDomainIntegrity } from "./domain-integrity"
import type { DataFileSession, DataValidationIssue } from "./data-file-service"

export interface DataSessionSnapshot {
  preservation?: DataFileSession["preservation"]
  version: 2
  savedAt: string
  fileName: string
  schemaVersion: string
  records: DomainCollections
  issues: readonly DataValidationIssue[]
  hasBlockingIssues: boolean
  dirty: boolean
  lastSavedAt?: string
}

export interface LegacyWorkbookSessionSnapshot {
  version: 1
  savedAt: string
  fileName: string
  schemaVersion?: string
  sourceBuffer?: ArrayBuffer
  records: DomainCollections
  issues?: readonly DataValidationIssue[]
  hasBlockingIssues?: boolean
  dirty: boolean
  lastExportAt?: string
  tables?: readonly unknown[]
  missingTables?: readonly string[]
  unknownTables?: readonly string[]
}

export type RecoverableSessionSnapshot =
  DataSessionSnapshot | LegacyWorkbookSessionSnapshot

export interface SessionSnapshotRepository {
  load(): Promise<RecoverableSessionSnapshot | undefined>
  save(snapshot: DataSessionSnapshot): Promise<void>
  clear(): Promise<void>
}

export function createDataSessionSnapshot(
  session: DataFileSession,
  dirty: boolean,
  lastSavedAt?: string,
): DataSessionSnapshot {
  return structuredClone(createDataSessionWrite(session, dirty, lastSavedAt))
}

/** Immutable session view for immediate IndexedDB writes. IDB put() owns the copy. */
export function createDataSessionWrite(
  session: DataFileSession,
  dirty: boolean,
  lastSavedAt?: string,
): DataSessionSnapshot {
  return {
    version: 2,
    savedAt: new Date().toISOString(),
    fileName: session.fileName,
    schemaVersion: session.schemaVersion,
    records: {
      ...session.state.records,
      config: session.state.records.config.map(sharedConfig),
    },
    ...(session.preservation ? { preservation: session.preservation } : {}),
    issues: session.issues,
    hasBlockingIssues: session.hasBlockingIssues,
    dirty,
    ...(lastSavedAt ? { lastSavedAt } : {}),
  }
}

function recoveredJsonName(fileName: string): string {
  return fileName.replace(/\.(xlsx|xlsm|xls)$/iu, "_hersteld.json")
}

export function restoreDataSession(
  snapshot: RecoverableSessionSnapshot,
): DataFileSession {
  const legacy = snapshot.version === 1
  if (snapshot.version !== 1 && snapshot.version !== 2)
    throw new Error("Deze versie van de lokale back-up wordt niet ondersteund.")
  if (snapshot.schemaVersion && !supportsDataSchema(snapshot.schemaVersion))
    throw new Error("De lokale back-up gebruikt een onbekende schemaversie.")
  if (
    !legacy &&
    snapshot.records.config[0]?.schemaVersion !== snapshot.schemaVersion
  )
    throw new Error(
      "De schema-versie van de lokale back-up komt niet overeen met de configuratie.",
    )
  const schemaUpgrade = snapshot.schemaVersion !== DATA_SCHEMA_VERSION
  const records = structuredClone(snapshot.records)
  if (schemaUpgrade) {
    const empty = createEmptyDomainCollections()
    for (const key of [
      "projectPhases",
      "milestones",
      "resources",
      "resourceAssignments",
    ] as const) {
      if (records[key] === undefined)
        Object.assign(records, { [key]: empty[key] })
    }
  }
  if (schemaUpgrade) {
    records.resources = records.resources.map((resource) => ({
      ...resource,
      weeklyCapacityHours:
        typeof resource.weeklyCapacityHours === "number"
          ? resource.weeklyCapacityHours
          : resource.capacityFte * 40,
      availabilityExceptions: Array.isArray(resource.availabilityExceptions)
        ? resource.availabilityExceptions
        : [],
    }))
    if (records.config[0])
      records.config[0] = {
        ...records.config[0],
        schemaVersion: DATA_SCHEMA_VERSION,
      }
  }
  records.config = records.config.map(sharedConfig)
  const integrityIssues = validateDomainIntegrity(records)
  if (integrityIssues.length)
    throw new Error(
      `Lokale back-up kan niet worden hersteld: ${integrityIssues[0]!.message}`,
    )
  return {
    state: normalizeDomainState(records),
    ...(!legacy && snapshot.preservation
      ? { preservation: structuredClone(snapshot.preservation) }
      : {}),
    fileName: legacy ? recoveredJsonName(snapshot.fileName) : snapshot.fileName,
    schemaVersion: schemaUpgrade
      ? DATA_SCHEMA_VERSION
      : (snapshot.schemaVersion ?? DATA_SCHEMA_VERSION),
    format: "json",
    origin: legacy ? "legacy-recovery" : "recovery",
    issues: legacy
      ? [
          {
            level: "Warning",
            code: "session.legacy-excel-recovered",
            message:
              "Een bestaande lokale Excel-sessie is hersteld. Sla ze voortaan op als JSON.",
          },
        ]
      : [
          ...structuredClone(snapshot.issues),
          ...(schemaUpgrade
            ? [
                {
                  level: "Info" as const,
                  code: "session.schema-upgraded",
                  message:
                    "De lokale sessie is bijgewerkt naar het huidige gegevensschema.",
                },
              ]
            : []),
        ],
    hasBlockingIssues: legacy
      ? Boolean(snapshot.hasBlockingIssues)
      : snapshot.hasBlockingIssues,
  }
}

export function snapshotLastSavedAt(
  snapshot: RecoverableSessionSnapshot,
): string | undefined {
  return snapshot.version === 1 ? snapshot.lastExportAt : snapshot.lastSavedAt
}
