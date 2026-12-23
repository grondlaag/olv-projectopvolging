// @vitest-environment node
import { expect, it } from "vitest"
import {
  journalDocuments,
  legacyActionMeetings,
} from "../application/queries/evidence-query"
import { normalizeDomainState } from "../application/services/domain-state"
import { createPortfolioTestSession, testIds } from "./test-data"
import type { UUID, LocalDate } from "../domain"

it("houdt documenten bij hun bron en sluit inactief bewijs uit", () => {
  const { records } = createPortfolioTestSession().state
  const audit = records.actions[0]!.audit
  records.evidence = [testIds.projectOne, testIds.projectTwo].map(
    (objectId, index) => ({
      id: `90000000-0000-4000-8000-00000000000${index}` as UUID,
      objectId,
      objectType: "Project",
      type: "Document",
      title: "Document",
      audit,
    }),
  )
  records.evidence.push({
    ...records.evidence[0]!,
    id: "90000000-0000-4000-8000-000000000003" as UUID,
    audit: { ...audit, active: false },
  })
  expect(
    journalDocuments(normalizeDomainState(records), testIds.projectOne),
  ).toEqual([records.evidence[0]])
})

it("leest bestaande overleglinks zonder ongeldige metadata naar de UI door te geven", () => {
  const { records } = createPortfolioTestSession().state
  const action = records.actions[0]!
  const meeting = {
    id: "90000000-0000-4000-8000-000000000000" as UUID,
    type: "Werfoverleg",
    scopeType: "Project" as const,
    scopeId: testIds.projectOne,
    number: "M-1",
    title: "Overleg",
    date: "2026-12-23" as LocalDate,
    status: "Concept" as const,
    audit: action.audit,
  }
  records.meetings.push(meeting)
  records.evidence = [
    JSON.stringify({ meetingId: meeting.id }),
    "{",
    "null",
    '{"meetingId":2}',
    '{"meetingId":"unknown"}',
  ].map((description, index) => ({
    id: `90000000-0000-4000-8000-00000000001${index}` as UUID,
    objectType: "Action",
    objectId: action.id,
    type: "MeetingLink",
    title: "Link",
    description,
    audit: action.audit,
  }))
  expect(
    legacyActionMeetings(normalizeDomainState(records), action.id),
  ).toEqual([meeting])
})
