import { expect, it } from "vitest"
import { startWorkspace, current, write, lookup } from "../domain/journal"
import { capture, minutes, relocate } from "./workspace"
import {
  newTopic,
  indexTopics,
  togglePin,
  changeStatus,
  type Action,
} from "./topics"

it("behoudt eigenaar, deadline en revisies bij verplaatsen, afronden en heropenen", () => {
  let i = 0
  const { workspace: w, authorId } = startWorkspace(() => String(++i), "Test")
  const t = newTopic(w, w.inboxId, "topic", "Deuren")
  const pinned = togglePin(t, "topic")
  expect(
    indexTopics(pinned)
      .get(w.inboxId)
      ?.map((x) => x.code),
  ).toEqual(["001", "000"])
  const stamp = { authorId, at: "2026-12-14T09:00:00Z" }
  const content: Action = {
    kind: "action",
    ownerId: authorId,
    text: "Opmeting",
    priority: "high",
    deadline: "2027-01-21",
  }
  const a = capture(pinned, { ...stamp, id: "a", content })
  const moved = relocate(a, "a", 1, "topic", stamp)
  const done = changeStatus(content, "done", stamp.at)
  const closed = write(moved, "a", { ...stamp, ...done, topicId: "topic" }, 2)
  expect(minutes(closed, ["a"]).followUp).toEqual([])
  const open = write(
    closed,
    "a",
    { ...stamp, ...changeStatus(done, "busy", stamp.at), topicId: "topic" },
    3,
  )
  const entry = lookup(open.entries, "a")
  expect(entry.history).toHaveLength(4)
  expect(current(entry)).toMatchObject({
    ...content,
    topicId: "topic",
    status: "busy",
  })
  expect(current(entry)).not.toHaveProperty("completedAt")
  expect(minutes(open, ["a"]).followUp[0]?.actions[0]?.topic).toBe("Deuren")
  expect(() =>
    write(
      open,
      "a",
      { ...stamp, ...content, topicId: "topic", deadline: "2027-02-31" },
      4,
    ),
  ).toThrow()
})
