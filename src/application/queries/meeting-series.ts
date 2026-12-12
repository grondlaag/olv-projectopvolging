import type { Meeting } from "../../domain"
export function followingDate(meeting: Meeting, fallback: string) {
  if (meeting.nextMeetingDate) return meeting.nextMeetingDate
  if (!meeting.cadence) return fallback
  const d = new Date(meeting.date + "T00:00:00Z")
  if (meeting.cadence === "month") {
    const day = d.getUTCDate()
    d.setUTCMonth(d.getUTCMonth() + 1, 1)
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))
    d.setUTCDate(Math.min(day, last.getUTCDate()))
  } else d.setUTCDate(d.getUTCDate() + (meeting.cadence === "week" ? 7 : 14))
  return d.toISOString().slice(0, 10)
}
export function followingNumber(number?: string) {
  return number?.match(/\d+$/)
    ? number.replace(/\d+$/, (n) =>
        String(Number(n) + 1).padStart(n.length, "0"),
      )
    : ""
}
