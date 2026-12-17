import { reportDateNote } from "../../application/queries/meeting-query"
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
  const note = reportDateNote(model)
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
      {model.selectedReportItems.map((item, index) => (
        <section
          key={item.id}
          data-content-type={item.contentType}
          className={item.isNewInMeeting ? "meeting-entry-new" : ""}
        >
          {item.section === "Acties" &&
            model.selectedReportItems[index - 1]?.section !== "Acties" && (
              <h2>Openstaande acties per verantwoordelijke</h2>
            )}
          {item.section === "Acties" &&
            model.selectedReportItems[index - 1]?.contentType !==
              item.contentType && <h3>{item.contentType}</h3>}
          {!(
            item.contentType === "Topic" &&
            model.selectedReportItems[index - 1]?.contentType ===
              "Agendapunt" &&
            model.selectedReportItems[index - 1]?.objectId === item.objectId
          ) && <h4>{item.titleSnapshot}</h4>}
          {item.isNewInMeeting && (
            <strong className="meeting-entry-new__label">
              Nieuw in dit overleg
            </strong>
          )}
          <MarkdownContent>{item.textSnapshot}</MarkdownContent>
          {editable && item.entryId && (
            <EditSource id={model.meeting.id} item={item} />
          )}
        </section>
      ))}
    </div>
  )
}
