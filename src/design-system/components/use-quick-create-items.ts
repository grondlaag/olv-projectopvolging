import { useMemo } from "react"
import { useLocation } from "react-router-dom"
import { currentAppRoute } from "../../app/routing"
import { useAppStore } from "../../app/state/app-store"
import type { UUID } from "../../domain"
interface QuickCreateItem {
  title: string
  description: string
  route: string
  contextual?: boolean
}

function actionCreateRoute(
  objectType: "Project" | "Cluster" | "Topic" | "Meeting",
  objectId: string,
  returnTo: string,
): string {
  const parameters = new URLSearchParams({
    nieuw: "1",
    objectType,
    objectId,
    returnTo,
  })
  return `/actions?${parameters.toString()}`
}

export function useQuickCreateItems() {
  const location = useLocation()
  const session = useAppStore((s) => s.session)
  return useMemo<readonly QuickCreateItem[]>(() => {
    const fallback: QuickCreateItem[] = [
      {
        title: "Project",
        description: "Nieuw projectdossier",
        route: "/projects/new",
      },
      {
        title: "Overleg",
        description: "Nieuw overlegmoment",
        route: "/meetings/new",
      },
    ]
    if (!session) return fallback
    if (location.pathname.replace(/\/$/, "") === "/meetings")
      return [
        fallback[1]!,
        {
          title: "Ad hoc",
          description: "Eenmalig of achteraf invoeren",
          route: "/meetings?adhoc=1",
        },
        fallback[0]!,
      ]

    const returnTo = currentAppRoute(location)
    const topicMatch = location.pathname.match(
      /^\/(?:projects|clusters)\/[^/]+\/topics\/([^/]+)$/,
    )
    const projectMatch = location.pathname.match(/^\/projects\/([^/]+)/)
    const clusterMatch = location.pathname.match(/^\/clusters\/([^/]+)/)
    const meetingMatch = location.pathname.match(/^\/meetings\/([^/]+)$/)
    const topicId = topicMatch?.[1] as UUID | undefined
    const projectId = projectMatch?.[1] as UUID | "new" | undefined
    const clusterId = clusterMatch?.[1] as UUID | undefined
    const meetingId = meetingMatch?.[1] as UUID | "new" | undefined
    const topic = topicId
      ? session.state.indices.topicById.get(topicId)
      : undefined
    const project =
      projectId && projectId !== "new"
        ? session.state.indices.projectById.get(projectId)
        : undefined
    const cluster = clusterId
      ? session.state.indices.clusterById.get(clusterId)
      : undefined
    const meeting =
      meetingId && meetingId !== "new"
        ? session.state.indices.meetingById.get(meetingId)
        : undefined
    const contextual: QuickCreateItem[] = []

    if (topic) {
      contextual.push({
        title: "Actie bij dit topic",
        description: topic.title,
        route: actionCreateRoute("Topic", topic.id, returnTo),
        contextual: true,
      })
    } else if (project) {
      contextual.push(
        {
          title: "Topic in dit project",
          description: `${project.code} · ${project.title}`,
          route: `/projects/${project.id}/topics?nieuw=1`,
          contextual: true,
        },
        {
          title: "Actie bij dit project",
          description: `${project.code} · ${project.title}`,
          route: actionCreateRoute("Project", project.id, returnTo),
          contextual: true,
        },
        {
          title: "Overleg voor dit project",
          description: "Projectscope is al ingevuld",
          route: `/meetings/new?scopeType=Project&scopeId=${project.id}`,
          contextual: true,
        },
      )
    } else if (cluster) {
      contextual.push(
        {
          title: "Topic in deze cluster",
          description: `${cluster.code} · ${cluster.title}`,
          route: `/clusters/${cluster.id}?nieuw=1`,
          contextual: true,
        },
        {
          title: "Actie bij deze cluster",
          description: `${cluster.code} · ${cluster.title}`,
          route: actionCreateRoute("Cluster", cluster.id, returnTo),
          contextual: true,
        },
        {
          title: "Overleg voor deze cluster",
          description: "Clusterscope is al ingevuld",
          route: `/meetings/new?scopeType=Cluster&scopeId=${cluster.id}`,
          contextual: true,
        },
      )
    } else if (meeting) {
      contextual.push(
        {
          title: "Actie uit dit overleg",
          description: meeting.title,
          route: actionCreateRoute("Meeting", meeting.id, returnTo),
          contextual: true,
        },
        {
          title: "Vervolgoverleg",
          description: "Neem scope en open agendapunten mee",
          route: `/meetings/new?vervolgVan=${meeting.id}`,
          contextual: true,
        },
      )
    }
    return [...contextual, ...fallback]
  }, [location, session])
}
