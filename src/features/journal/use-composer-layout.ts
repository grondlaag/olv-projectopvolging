import { useEffect, type RefObject } from "react"

// Losing focus collapses the toolbar. Keep the next button under the pointer
// until it has received the click, in both the project and meeting journal.
export function useComposerLayout(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    let held: Element | null = null
    function release() {
      held?.removeAttribute("data-hold")
      held = null
    }
    function hold() {
      release()
      held =
        root.current?.querySelector(".journal-composer:focus-within") ?? null
      held?.setAttribute("data-hold", "")
    }
    document.addEventListener("pointerdown", hold, true)
    document.addEventListener("click", release, true)
    document.addEventListener("pointercancel", release, true)
    document.addEventListener("dragend", release, true)
    return () => {
      release()
      document.removeEventListener("pointerdown", hold, true)
      document.removeEventListener("click", release, true)
      document.removeEventListener("pointercancel", release, true)
      document.removeEventListener("dragend", release, true)
    }
  }, [root])
}
