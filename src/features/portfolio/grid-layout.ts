export const widths: Record<string, number> = {
  code: 95,
  title: 290,
  status: 132,
  coordinator: 142,
  site: 108,
  plannedEndDate: 112,
  progressPercent: 92,
  topics: 72,
  actions: 72,
  overdue: 72,
}
export const labelOverrides: Record<string, string> = {
  code: "Code",
  title: "Project",
  status: "Status",
  progressPercent: "Gereed",
}
type Layout = {
  widths: Record<string, number>
  height: number
  pinned?: string[]
  phone?: string[]
  order?: string[]
  sort?: string
  direction?: "asc" | "desc"
}
export function layoutKey(dataset: string) {
  return "olv.grid.v1." + dataset + ".default"
}
export function readLayout(key: string): Layout {
  const empty = { widths: {}, height: 26 }
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? "null")
    if (!raw || ![26, 32, 40].includes(raw.height)) return empty
    return {
      height: raw.height,
      pinned: Array.isArray(raw.pinned)
        ? raw.pinned.filter((k: unknown) => typeof k === "string")
        : [],
      ...(Array.isArray(raw.phone)
        ? {
            phone: raw.phone
              .filter((k: unknown) => typeof k === "string")
              .slice(0, 3),
          }
        : {}),
      widths: Object.fromEntries(
        Object.entries(raw.widths ?? {}).filter(
          ([, v]) => typeof v === "number" && v >= 60 && v <= 560,
        ),
      ) as Record<string, number>,
      ...(Array.isArray(raw.order) &&
      raw.order.every((v: unknown) => typeof v === "string")
        ? { order: raw.order }
        : {}),
      ...(typeof raw.sort === "string"
        ? {
            sort: raw.sort,
            direction: raw.direction === "desc" ? "desc" : "asc",
          }
        : {}),
    }
  } catch {
    return empty
  }
}
export function saveLayout(key: string, layout: Layout) {
  try {
    localStorage.setItem(key, JSON.stringify(layout))
  } catch {
    /* Optional device preferences */
  }
}
