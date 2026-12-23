import type { MeetingDetailModel } from "../queries"
import {
  buildMeetingAgendaHierarchy,
  minutesDetail,
  reportDateNote,
} from "../queries/meeting-query"
import { formatLocalDate } from "../../utils"

export type MeetingDocumentKind = "agenda" | "report"

export interface MeetingDocument {
  title: string
  fileName: string
  plainText: string
  html: string
  lines: readonly { text: string; level: 0 | 1 | 2; bold?: boolean }[]
}

export interface MeetingDocumentPort {
  pdf(document: MeetingDocument): Promise<void>
  copy(document: MeetingDocument): Promise<void>
}

export class MeetingDocumentService {
  constructor(private readonly port: MeetingDocumentPort) {}

  async export(
    model: MeetingDetailModel,
    kind: MeetingDocumentKind,
    operation: keyof MeetingDocumentPort,
    reconstruction?: MeetingDocument["lines"],
    version?: number,
  ) {
    const document = buildMeetingDocument(model, kind, reconstruction)
    if (version)
      document.fileName = document.fileName.replace(
        /\.pdf$/,
        `-v${version}.pdf`,
      )
    await this.port[operation](document)
  }
}

function safeFileName(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9-_]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLocaleLowerCase("nl")
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;")
}

function agendaLines(model: MeetingDetailModel) {
  const lines: MeetingDocument["lines"][number][] = buildMeetingAgendaHierarchy(
    model.agendaGroups,
  ).flatMap((chapter) => [
    { text: chapter.chapter?.title ?? "Zonder hoofdstuk", level: 1 as const },
    ...chapter.clusters.flatMap((cluster) => [
      { text: cluster.cluster?.title ?? "Zonder cluster", level: 2 as const },
      ...cluster.groups.flatMap((group) => [
        { text: group.label, level: 2 as const },
        ...group.items.flatMap((item) => [
          {
            text: [
              `${item.order}. ${item.title} [${item.discussionStatus}]`,
              item.section,
              item.purpose,
              item.minutes ? item.minutes + " min" : "",
              item.recurring ? "Vast" : "",
            ]
              .filter(Boolean)
              .join(" · "),
            level: 0 as const,
          },
          ...(item.reason
            ? [{ text: `Aanleiding: ${item.reason}`, level: 0 as const }]
            : []),
        ]),
      ]),
    ]),
  ])
  if (model.followUpGroups.length)
    lines.push({ text: "Openstaande acties per verantwoordelijke", level: 1 })
  for (const group of model.followUpGroups) {
    lines.push({
      text: group.owner?.displayName ?? "Onbekende actor",
      level: 2,
    })
    for (const { action, contextLabel } of group.actions)
      lines.push({
        text: [
          action.code,
          action.title,
          contextLabel,
          action.status,
          model.actionAgenda.get(action.id)?.reason,
          action.deadline
            ? "Deadline: " + formatLocalDate(action.deadline)
            : "",
        ]
          .filter(Boolean)
          .join(" · "),
        level: 0,
      })
  }
  return lines
}

function reportLines(model: MeetingDetailModel) {
  if (!model.selectedReport)
    return [
      { text: "Er is nog geen conceptverslag opgebouwd.", level: 0 as const },
    ]
  const lines: { text: string; level: 0 | 1 | 2; bold?: boolean }[] = [
    {
      text: "Vetgedrukte bijdragen zijn nieuw opgenomen tijdens dit overleg.",
      level: 0,
    },
  ]
  const note = reportDateNote(model)
  if (note) lines.unshift({ text: note, level: 0 })
  const structured = model.selectedReportItems.some(
    (i) => i.section === "Rubriek",
  )
  let section = ""
  let owner = ""
  for (const [index, item] of model.selectedReportItems.entries()) {
    if (item.section === "Rubriek") {
      lines.push({ text: item.titleSnapshot, level: 1 })
      if (item.textSnapshot) lines.push({ text: item.textSnapshot, level: 0 })
      continue
    }
    const detail = structured ? minutesDetail(item) : item.textSnapshot
    if (
      !(structured && item.section === "Acties") &&
      item.section !== section &&
      ["Deelnemers", "Acties", "Revisie"].includes(item.section)
    ) {
      section = item.section
      lines.push({
        text:
          section === "Acties"
            ? "Openstaande acties per verantwoordelijke"
            : section,
        level: 1,
      })
    }
    if (item.section === "Acties" && item.contentType !== owner) {
      owner = item.contentType
      lines.push({ text: owner, level: 2 })
    }
    if (model.meeting.reportStyle === "table" && item.entryId) {
      lines.push({
        text: [item.titleSnapshot, detail].join("  |  "),
        level: 0,
        bold: !!item.isNewInMeeting,
      })
      continue
    }
    const previous = model.selectedReportItems[index - 1]
    if (!(
      (item.section === "Deelnemers" &&
        item.titleSnapshot === item.section &&
        previous?.section !== item.section) ||
      (item.contentType === "Topic" &&
        previous?.contentType === "Agendapunt" &&
        previous.objectId === item.objectId)
    ))
      lines.push({
        text: item.titleSnapshot,
        level: item.contentType === "Hoofdstuk" ? 1 : 2,
        bold: Boolean(item.isNewInMeeting),
      })
    if (detail)
      lines.push({
        text: detail,
        level: 0,
        bold: Boolean(item.isNewInMeeting),
      })
  }
  return lines
}

export function buildMeetingDocument(
  model: MeetingDetailModel,
  kind: MeetingDocumentKind,
  reconstruction?: MeetingDocument["lines"],
): MeetingDocument {
  const title = `${reconstruction ? "Reconstructie" : kind === "agenda" ? "Agenda" : "Verslag"} · ${model.meeting.title}`
  const lines: MeetingDocument["lines"] = [
    { text: title, level: 1 as const },
    {
      text: `${formatLocalDate(model.meeting.date)} · ${model.scopeLabel}`,
      level: 0 as const,
    },
    {
      text: `Voorzitter: ${model.chair?.displayName ?? "—"} · Verslaggever: ${model.reporter?.displayName ?? "—"}`,
      level: 0 as const,
    },
    ...(reconstruction ??
      (kind === "agenda" ? agendaLines(model) : reportLines(model))),
  ]
  const plainText = lines
    .map((line) => `${line.level === 2 ? "- " : ""}${line.text}`)
    .join("\n")
  const html = `<article style="max-width:760px;font-family:Aptos,Arial,sans-serif;color:#24342d;line-height:1.55;background:#fff"><header style="padding:28px 32px;background:#004c3f;color:#fff;border-radius:6px 6px 0 0"><div style="font-size:12px;letter-spacing:.12em;text-transform:uppercase;opacity:.8">OLV Projectopvolging</div><h1 style="margin:8px 0 0;font-size:26px;line-height:1.2">${escapeHtml(title)}</h1></header><div style="padding:14px 32px;background:#eff6f5;border-bottom:1px solid #d7e0de"><strong>${escapeHtml(formatLocalDate(model.meeting.date))}</strong><span style="margin:0 10px;color:#6b7f7b">·</span>${escapeHtml(model.scopeLabel)}<br><span style="font-size:13px;color:#526b66">Voorzitter: ${escapeHtml(model.chair?.displayName ?? "—")} &nbsp;&nbsp; Verslaggever: ${escapeHtml(model.reporter?.displayName ?? "—")}</span></div><main style="padding:20px 32px 32px">${lines
    .slice(3)
    .map((line) => {
      const text = escapeHtml(line.text).replaceAll("\n", "<br>")
      if (line.level === 1)
        return `<h2 style="margin:24px 0 8px;padding-bottom:6px;border-bottom:2px solid #5fa8a6;color:#004c3f;font-size:18px;font-weight:${line.bold === false ? 400 : 700}">${text}</h2>`
      if (line.level === 2)
        return `<h3 style="margin:14px 0 4px;padding-left:12px;border-left:3px solid #dcedec;font-size:15px;font-weight:${line.bold === false ? 400 : 700}">${text}</h3>`
      return `<p style="margin:4px 0 12px;color:#334a46">${line.bold ? `<strong>${text}</strong>` : text}</p>`
    })
    .join("")}</main></article>`
  return {
    title,
    fileName: `${reconstruction ? "reconstructie" : kind === "agenda" ? "agenda" : "verslag"}-${safeFileName(model.meeting.number ?? model.meeting.title)}.pdf`,
    plainText,
    html,
    lines,
  }
}
