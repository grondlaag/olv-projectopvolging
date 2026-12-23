import { act, fireEvent, render } from "@testing-library/react"
import { RouterProvider } from "react-router-dom"
import { afterEach, vi } from "vitest"
import { createAppRouter as createRouter } from "../app/routing"

const routers = new Set<ReturnType<typeof createRouter>>()
export function createAppRouter() {
  const router = createRouter()
  routers.add(router)
  return router
}

/** Load actual lazy route modules inside React's async boundary, not a query timeout. */
export async function renderRouter(router = createAppRouter()) {
  const view = render(<RouterProvider router={router} />)
  await settleRoute()
  return view
}

export async function settleRoute() {
  await act(async () => {
    await vi.dynamicImportSettled()
  })
}

export async function click(...args: Parameters<typeof fireEvent.click>) {
  fireEvent.click(...args)
  await settleRoute()
}

afterEach(() => {
  for (const router of routers) router.dispose()
  routers.clear()
})
