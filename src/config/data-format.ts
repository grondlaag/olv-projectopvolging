export const DATA_FILE_FORMAT = "olv-projectopvolging" as const
export const DATA_SCHEMA_VERSION = "1.4.0" as const

export const LEGACY_DATA_SCHEMA_VERSIONS: readonly string[] = [
  "1.0.0",
  "1.1.0",
  "1.2.0",
  "1.3.0",
]

export function supportsDataSchema(version: string): boolean {
  return (
    version === DATA_SCHEMA_VERSION ||
    LEGACY_DATA_SCHEMA_VERSIONS.includes(version)
  )
}
