import { usePhone } from "../../design-system/components/use-phone"
import {
  minutesDetail,
  reportDateNote,
} from "../../application/queries/meeting-query"
import type { MeetingDetailModel } from "../../application/queries"
import { EditSource } from "./workflow"
import { MarkdownContent } from "../journal/markdown-content"
import "./meeting-journal.css"

export function MeetingReportHierarchy({
  model,
  editable,
}: {
  model: MeetingDetailModel
  editable: boolean
}) {
  const phone = usePhone()
  const structured = model.selectedReportItems.some(
    (i) => i.section === "Rubriek",
  )
  const note = reportDateNote(model)
  const render = (
    item: MeetingDetailModel["selectedReportItems"][number],
    index: number,
  ) =>
    item.section === "Rubriek" ? (
      <section className="minutes-chapter" key={item.id}>
        <h2>{item.titleSnapshot}</h2>
        {item.textSnapshot && <p>{item.textSnapshot}</p>}
      </section>
    ) : (
      <section
        key={item.id}
        data-section={item.section}
        data-content-type={item.contentType}
        className={item.isNewInMeeting ? "meeting-entry-new" : ""}
      >
        {!structured &&
          item.section === "Acties" &&
          model.selectedReportItems[index - 1]?.section !== "Acties" && (
            <h2>Openstaande acties per verantwoordelijke</h2>
          )}
        {item.section === "Acties" &&
          model.selectedReportItems[index - 1]?.contentType !==
            item.contentType && <h3>{item.contentType}</h3>}
        {!(
          item.contentType === "Topic" &&
          model.selectedReportItems[index - 1]?.contentType === "Agendapunt" &&
          model.selectedReportItems[index - 1]?.objectId === item.objectId
        ) && <h4>{item.titleSnapshot}</h4>}
        {item.isNewInMeeting && (
          <strong className="meeting-entry-new__label">
            Nieuw in dit overleg
          </strong>
        )}
        <MarkdownContent>
          {structured ? minutesDetail(item) : item.textSnapshot}
        </MarkdownContent>
        {editable && item.entryId && (
          <EditSource id={model.meeting.id} item={item} />
        )}
      </section>
    )
  return (
    <div
      data-style={model.meeting.reportStyle}
      className="meeting-report-items meeting-report-stream"
    >
      {note && <p>{note}</p>}
      <p>
        <strong>
          Vetgedrukte bijdragen zijn nieuw opgenomen tijdens dit overleg.
        </strong>
      </p>
      {phone ? (
        <PhoneMinutes
          key={model.selectedReport?.id}
          model={model}
          render={render}
        />
      ) : (
        model.selectedReportItems.map(render)
      )}
    </div>
  )
}

// Group only the chosen version's stored snapshots, including historical reports.
function PhoneMinutes({
  model,
  render,
}: {
  model: MeetingDetailModel
  render: (
    row: MeetingDetailModel["selectedReportItems"][number],
    index: number,
  ) => React.ReactNode
}) {
  const rows = model.selectedReportItems
  const sections: {
    title: string
    note: string
    indices: number[]
    expanded: boolean
  }[] = []
  const decisions: number[] = []
  const deferred: number[] = []
  let current: (typeof sections)[number] | undefined
  const structured = rows.some((r) => r.section === "Rubriek")
  rows.forEach((row, index) => {
    if (row.section === "Rubriek") {
      current = {
        title: row.titleSnapshot,
        note: row.textSnapshot,
        indices: [],
        expanded: row.titleSnapshot.includes("Agendajournaal"),
      }
      sections.push(current)
      return
    }
    if (!current || (!structured && row.section !== rows[index - 1]?.section)) {
      current = { title: row.section, note: "", indices: [], expanded: true }
      sections.push(current)
    }
    current.indices.push(index)
    if (row.section === "Beslissingen") decisions.push(index)
    if (
      row.contentType === "Agendapunt" &&
      row.textSnapshot.split("\n").includes("Afhandeling: Doorgeschoven")
    )
      deferred.push(index)
  })
  return (
    <div className="mc-minutes">
      {sections.map((s, i) => (
        <details key={i} open={s.expanded}>
          <summary>{s.title}</summary>
          {s.note && <p>{s.note}</p>}
          {s.indices.map((index) => (
            <div key={rows[index]!.id} id={"minute-" + index}>
              {render(rows[index]!, index)}
            </div>
          ))}
        </details>
      ))}
      {structured &&
        [
          { title: "Beslissingen", ids: decisions },
          { title: "Doorgeschoven punten", ids: deferred },
        ].map((s) => (
          <details key={s.title}>
            <summary>
              {s.title} · {s.ids.length}
            </summary>
            {!s.ids.length && <p>Geen punten in deze versie.</p>}
            {s.ids.map((i) => (
              <button
                key={i}
                onClick={() => {
                  const target = document.getElementById("minute-" + i)
                  const group = target?.closest("details")
                  if (group) group.open = true
                  target?.scrollIntoView({ block: "center" })
                }}
              >
                {s.ids === decisions
                  ? rows[i]!.textSnapshot.split("\n")[0]
                  : rows[i]!.titleSnapshot}{" "}
                ↑
              </button>
            ))}
          </details>
        ))}
    </div>
  )
}
