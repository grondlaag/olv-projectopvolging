import type { NormalizedDomainState } from "../../application/services"
import type { UUID } from "../../domain"

export function workspaceLinkForPath(
  state: NormalizedDomainState,
  pathname: string,
) {
  const topicMatch = pathname.match(
    /^\/(projects|clusters)\/([^/]+)\/topics\/([^/]+)\/?$/,
  )
  if (topicMatch?.[1] && topicMatch[2] && topicMatch[3]) {
    const topic = state.indices.topicById.get(topicMatch[3] as UUID)
    if (
      topic?.audit.active &&
      (topicMatch[1] === "projects" ? topic.projectId : topic.clusterId) ===
        topicMatch[2]
    )
      return {
        route: `/${topicMatch[1]}/${topicMatch[2]}/topics/${topic.id}`,
        label: `${topic.code} · ${topic.title}`,
        kind: "Topic" as const,
      }
  }
  if (topicMatch) return undefined
  const meetingMatch = pathname.match(/^\/meetings\/([^/]+)\/?$/)
  if (meetingMatch?.[1]) {
    const meeting = state.indices.meetingById.get(meetingMatch[1] as UUID)
    if (meeting?.audit.active)
      return {
        route: `/meetings/${meeting.id}`,
        label: meeting.title,
        kind: "Overleg" as const,
      }
  }
  const projectMatch = pathname.match(/^\/projects\/([^/]+)/)
  if (projectMatch?.[1]) {
    const project = state.indices.projectById.get(projectMatch[1] as UUID)
    if (project?.audit.active)
      return {
        route: `/projects/${project.id}`,
        label: `${project.code} · ${project.title}`,
        kind: "Project" as const,
      }
  }
  return undefined
}
