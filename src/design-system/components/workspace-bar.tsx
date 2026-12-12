import { useContext, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { WorkspaceSlot } from "./workspace-slot"

export function WorkspaceBar({ children }: { children: ReactNode }) {
  const slot = useContext(WorkspaceSlot)
  return slot ? createPortal(children, slot) : children
}
