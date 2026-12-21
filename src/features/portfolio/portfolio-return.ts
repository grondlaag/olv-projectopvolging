import type { PortfolioView, UUID } from "../../domain"

// Stored in the current history entry only, never in the JSON file.
export interface PortfolioReturn {
  dataset: string
  route: string
  ids: UUID[]
  view: PortfolioView
  top: number
  left: number
  phoneTab?: string
  level: number
  exceptions: string[]
  kanban: boolean
  filters: Record<string, string>
}
export function portfolioReturn(
  state: unknown,
  dataset: string,
): PortfolioReturn | undefined {
  const item = (state as { portfolio?: PortfolioReturn } | null)?.portfolio
  return item?.dataset === dataset &&
    /^\/portfolio(?:\?|$)/.test(item.route) &&
    Array.isArray(item.ids)
    ? item
    : undefined
}
