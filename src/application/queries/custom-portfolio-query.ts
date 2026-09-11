import type { CustomFieldDefinition, PortfolioView } from "../../domain"
import type { PortfolioProjectRow } from "./portfolio-query"
import { valueLabel } from "../services/customization-service"

export function columnValue(
  row: PortfolioProjectRow,
  key: string,
): string | number | boolean | undefined {
  if (key.startsWith("custom:")) return row.project.customFields?.[key.slice(7)]
  switch (key) {
    case "project":
      return `${row.project.code} ${row.project.title}`
    case "coordinator":
      return row.coordinator?.displayName
    case "chapter":
      return row.chapter.title
    case "cluster":
      return row.cluster?.title
    case "topics":
      return row.openTopicCount
    case "actions":
      return row.openActionCount
    case "overdue":
      return row.overdueActionCount
    default: {
      const value = row.project[key as keyof typeof row.project]
      return typeof value === "string" || typeof value === "number"
        ? value
        : undefined
    }
  }
}
export function sortAndFilterRows(
  rows: readonly PortfolioProjectRow[],
  view: PortfolioView,
  fields: readonly CustomFieldDefinition[],
) {
  const active = new Set(
    fields
      .filter((f) => !f.archived && f.availableInPortfolio)
      .map((f) => f.id as string),
  )
  const sortBy =
    view.sortBy.startsWith("custom:") && !active.has(view.sortBy.slice(7))
      ? "project"
      : view.sortBy
  const filters = Object.entries(view.customFilters)
    .filter(([id, value]) => active.has(id) && value)
    .map(([id, value]) => [id, value.toLocaleLowerCase("nl")] as const)
  return rows
    .filter((row) =>
      filters.every(
        ([id, filter]) =>
          !active.has(id) ||
          !filter ||
          valueLabel(row.project.customFields?.[id])
            .toLocaleLowerCase("nl")
            .includes(filter),
      ),
    )
    .sort((a, b) => {
      const left = columnValue(a, sortBy),
        right = columnValue(b, sortBy)
      if (left === undefined) return right === undefined ? 0 : 1
      if (right === undefined) return -1
      const diff =
        typeof left === "number" && typeof right === "number"
          ? left - right
          : String(left).localeCompare(String(right), "nl", { numeric: true })
      return diff * (view.sortDirection === "asc" ? 1 : -1)
    })
}
