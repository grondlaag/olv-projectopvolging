import { performance } from "node:perf_hooks"
import {
  buildActionListItems,
  buildResourceCapacity,
  buildBudgetPortfolioModel,
  buildDashboardModel,
  defaultGlobalPlanningFilters,
  buildGlobalSearchResults,
  buildPortfolioPlanningModel,
  buildPortfolioRows,
  buildProjectOverview,
} from "../src/application/queries"
import { normalizeDomainState } from "../src/application/services"
import { validateDomainIntegrity } from "../src/application/services"
import { JsonDataFileGateway } from "../src/infrastructure/json"
import { buildPerformanceFixture } from "./performance-fixture"
import { changeAction } from "../src/application/services/action-management-service"
import { createDataSessionWrite } from "../src/application/services/data-session"

function measure<T>(name: string, operation: () => T) {
  const started = performance.now()
  const value = operation()
  return { name, durationMs: performance.now() - started, value }
}

async function main() {
  const fixture = measure("fixture-opbouw", () =>
    buildPerformanceFixture(process.argv.includes("--representative")),
  )
  const normalized = measure("indices-opbouwen", () =>
    normalizeDomainState(fixture.value),
  )
  const state = normalized.value
  const projectId = state.records.projects[499]!.id
  const measurements = [
    measure("actie-wijzigen", () =>
      changeAction(state, state.records.actions[0]!.id, { priority: "Laag" }),
    ),
    measure("herstelschrijfview", () =>
      createDataSessionWrite(
        {
          state,
          fileName: "synthetic.json",
          schemaVersion: state.records.config[0]!.schemaVersion,
          format: "json",
          origin: "import",
          issues: [],
          hasBlockingIssues: false,
        },
        true,
      ),
    ),
    measure("portfolio-query", () => buildPortfolioRows(state, "2026-08-09")),
    measure("dashboard-query", () => buildDashboardModel(state, "2026-08-09")),
    measure("globaal-zoeken", () =>
      buildGlobalSearchResults(state, "TOP-500-10"),
    ),
    measure("project-openen", () =>
      buildProjectOverview(state, projectId, "2026-08-09"),
    ),
    measure("actie-query", () => buildActionListItems(state)),
    measure("portfolio-gantt", () =>
      buildPortfolioPlanningModel(
        state,
        defaultGlobalPlanningFilters,
        "2026-08-09",
      ),
    ),
    measure("weekcapaciteit", () =>
      buildResourceCapacity(state, undefined, "week"),
    ),
    measure("maandcapaciteit", () =>
      buildResourceCapacity(state, undefined, "month"),
    ),
    measure("budgetaggregatie", () => buildBudgetPortfolioModel(state)),
  ]

  const gateway = new JsonDataFileGateway()
  const validationIssues = validateDomainIntegrity(state.records)
  if (validationIssues.length) {
    console.error(JSON.stringify(validationIssues.slice(0, 20), null, 2))
    process.exitCode = 1
    return
  }
  const exportStarted = performance.now()
  const exported = gateway.export(state)
  const exportMs = performance.now() - exportStarted
  const importStarted = performance.now()
  const imported = await gateway.importText(
    exported.text,
    "performance-fixture.json",
  )
  const importMs = performance.now() - importStarted

  const counts = Object.fromEntries(
    Object.entries(state.records).map(([name, records]) => [
      name,
      records.length,
    ]),
  )
  const output = {
    generatedAt: new Date().toISOString(),
    counts,
    timingsMs: Object.fromEntries([
      [fixture.name, Number(fixture.durationMs.toFixed(1))],
      [normalized.name, Number(normalized.durationMs.toFixed(1))],
      ...measurements.map(({ name, durationMs }) => [
        name,
        Number(durationMs.toFixed(1)),
      ]),
      ["json-export", Number(exportMs.toFixed(1))],
      ["json-import", Number(importMs.toFixed(1))],
    ]),
    dataFileMegabytes: Number(
      (new TextEncoder().encode(exported.text).byteLength / 1_048_576).toFixed(
        2,
      ),
    ),
    heapMegabytes: Number(
      (process.memoryUsage().heapUsed / 1_048_576).toFixed(1),
    ),
    importBlockingIssues: imported.issues.filter(
      (issue) => issue.level === "Blocking",
    ).length,
    importedCountsMatch: Object.entries(counts).every(
      ([name, count]) =>
        imported.state.records[name as keyof typeof imported.state.records]
          .length === count,
    ),
  }
  console.log(JSON.stringify(output, null, 2))
  if (output.importBlockingIssues || !output.importedCountsMatch)
    process.exitCode = 1
}

await main()
