import { MeetingDocumentService } from "../../application/services/meeting-document"

// Composition root: load the browser/PDF adapter only for an export action.
export const meetingDocuments = new MeetingDocumentService({
  async pdf(document) {
    const adapter =
      await import("../../infrastructure/files/meeting-document-service")
    await adapter.downloadMeetingPdf(document)
  },
  async copy(document) {
    const adapter =
      await import("../../infrastructure/files/meeting-document-service")
    await adapter.copyMeetingRichText(document)
  },
})
