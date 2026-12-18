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
  const structured = model.selectedReportItems.some(
    (i) => i.section === "Rubriek",
  )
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
      {model.selectedReportItems.map((item, index) =>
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
              model.selectedReportItems[index - 1]?.contentType ===
                "Agendapunt" &&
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
        ),
      )}
    </div>
  )
}
