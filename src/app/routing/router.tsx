import { budgetEnabled } from "../../config/features"
import { lazy } from "react"
import { createHashRouter, Navigate, useParams } from "react-router-dom"
import { AppShell, ErrorState } from "../../design-system/components"
const DashboardPage = lazy(() =>
  import("../../features/dashboard/dashboard-page").then((m) => ({
    default: m.DashboardPage,
  })),
)
const PortfolioPage = lazy(() =>
  import("../../features/portfolio/portfolio-page").then((m) => ({
    default: m.PortfolioPage,
  })),
)
const ProjectFormPage = lazy(() =>
  import("../../features/projects/project-form-page").then((m) => ({
    default: m.ProjectFormPage,
  })),
)
const ProjectWorkspacePage = lazy(() =>
  import("../../features/projects/project-journal-workspace-page").then(
    (m) => ({ default: m.ProjectWorkspacePage }),
  ),
)
const ClusterTopicsPage = lazy(() =>
  import("../../features/clusters/cluster-topics-page").then((m) => ({
    default: m.ClusterTopicsPage,
  })),
)
const ActionsPage = lazy(() =>
  import("../../features/actions/actions-page").then((m) => ({
    default: m.ActionsPage,
  })),
)

const SettingsPage = lazy(() =>
  import("../../features/settings/settings-page").then((module) => ({
    default: module.SettingsPage,
  })),
)

const PlanningPage = lazy(() =>
  import("../../features/planning/planning-page").then((module) => ({
    default: module.PlanningPage,
  })),
)

const ProjectPlanningPage = lazy(() =>
  import("../../features/planning/project-planning-page").then((module) => ({
    default: module.ProjectPlanningPage,
  })),
)

const BudgetPage = (
  import.meta.env.DEV ? budgetEnabled : import.meta.env.OLV_BUDGET_ROUTES
)
  ? lazy(() =>
      import("../../features/budget/budget-page").then((module) => ({
        default: module.BudgetPage,
      })),
    )
  : () => <Navigate replace to="/portfolio" />
function ProjectJournalRedirect() {
  const { projectId } = useParams()
  return (
    <Navigate
      replace
      to={
        projectId ? "/projects/" + encodeURIComponent(projectId) : "/portfolio"
      }
    />
  )
}

const ProjectBudgetPage = (
  import.meta.env.DEV ? budgetEnabled : import.meta.env.OLV_BUDGET_ROUTES
)
  ? lazy(() =>
      import("../../features/budget/project-budget-page").then((module) => ({
        default: module.ProjectBudgetPage,
      })),
    )
  : ProjectJournalRedirect

const MeetingsPage = lazy(() =>
  import("../../features/meetings/meetings-page").then((module) => ({
    default: module.MeetingsPage,
  })),
)

const MeetingFormPage = lazy(() =>
  import("../../features/meetings/meeting-form-page").then((module) => ({
    default: module.MeetingFormPage,
  })),
)

const MeetingDetailPage = lazy(() =>
  import("../../features/meetings/meeting-detail-page").then((module) => ({
    default: module.MeetingDetailPage,
  })),
)

function NotFoundPage() {
  return (
    <ErrorState
      title="Pagina niet gevonden"
      description="Deze route bestaat niet. Gebruik de hoofdnavigatie om verder te gaan."
    />
  )
}

export function createAppRouter() {
  return createHashRouter([
    {
      path: "/",
      element: <AppShell />,
      children: [
        { index: true, element: <DashboardPage /> },
        {
          path: "dashboard",
          element: <DashboardPage />,
        },
        {
          path: "portfolio",
          element: <PortfolioPage />,
        },
        {
          path: "projects/new",
          element: <ProjectFormPage />,
        },
        {
          path: "projects/:projectId/edit",
          element: <ProjectFormPage />,
        },
        {
          path: "projects/:projectId/planning",
          element: <ProjectPlanningPage />,
        },
        {
          path: "projects/:projectId/budget",
          element: <ProjectBudgetPage />,
        },
        {
          path: "projects/:projectId",
          element: <ProjectWorkspacePage view="journal" />,
        },
        {
          path: "projects/:projectId/actions",
          element: <ProjectWorkspacePage view="actions" />,
        },
        {
          path: "projects/:projectId/documents",
          element: <ProjectWorkspacePage view="documents" />,
        },
        {
          path: "projects/:projectId/dashboard",
          element: <ProjectWorkspacePage view="dashboard" />,
        },
        {
          path: "projects/:projectId/overview",
          element: <ProjectWorkspacePage view="dashboard" />,
        },
        {
          path: "projects/:projectId/topics",
          element: <ProjectWorkspacePage view="journal" />,
        },
        {
          path: "projects/:projectId/journal",
          element: <ProjectWorkspacePage view="journal" />,
        },
        {
          path: "projects/:projectId/topics/:topicId",
          element: <ProjectWorkspacePage view="journal" />,
        },
        {
          path: "clusters/:clusterId",
          element: <ClusterTopicsPage />,
        },
        {
          path: "clusters/:clusterId/topics/:topicId",
          element: <ClusterTopicsPage />,
        },
        {
          path: "actions",
          element: <ActionsPage />,
        },
        {
          path: "planning",
          element: <PlanningPage />,
        },
        {
          path: "budget",
          element: <BudgetPage />,
        },
        {
          path: "meetings",
          element: <MeetingsPage />,
        },
        {
          path: "meetings/new",
          element: <MeetingFormPage />,
        },
        {
          path: "meetings/:meetingId/edit",
          element: <MeetingFormPage />,
        },
        {
          path: "meetings/:meetingId",
          element: <MeetingDetailPage />,
        },
        {
          path: "settings",
          element: <SettingsPage />,
        },
        { path: "*", element: <NotFoundPage /> },
      ],
    },
  ])
}
