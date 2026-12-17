export const structureModes = [
  ["boom", "Boom"],
  ["grafisch", "Grafisch"],
  ["tabel", "Invoertabel"],
] as const
export type StructureMode = (typeof structureModes)[number][0]

export function structureMode(params: URLSearchParams) {
  return structureModes.find(([key]) => key === params.get("structuur"))?.[0]
}

// Settings always opens the entire structure, irrespective of the selected portfolio preset.
export const manageStructureRoute = "/portfolio?structuur=boom&weergave=all"
