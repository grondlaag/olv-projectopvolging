import { useEffect, useRef, type PointerEvent, type MouseEvent } from "react"

// Leave vertical scrolling and the browser's edge gestures to the device.
export function usePhonePress(
  open: () => void,
  hold: () => void,
  swipe?: () => void,
) {
  const start = useRef<{ x: number; y: number; timer: number } | undefined>(
    undefined,
  )
  const consumed = useRef(false)
  function cancel() {
    clearTimeout(start.current?.timer)
    start.current = undefined
  }
  useEffect(() => cancel, [])
  return {
    onPointerDown(e: PointerEvent<HTMLButtonElement>) {
      if (!e.isPrimary || e.button !== 0) return
      cancel()
      consumed.current = false
      e.currentTarget.setPointerCapture(e.pointerId)
      start.current = {
        x: e.clientX,
        y: e.clientY,
        timer: window.setTimeout(() => {
          consumed.current = true
          hold()
        }, 500),
      }
    },
    onPointerMove(e: PointerEvent) {
      const p = start.current
      if (p && Math.hypot(p.x - e.clientX, p.y - e.clientY) > 10)
        clearTimeout(p.timer)
    },
    onPointerUp(e: PointerEvent) {
      const p = start.current
      cancel()
      if (!p || consumed.current) return
      const dx = p.x - e.clientX,
        dy = Math.abs(p.y - e.clientY)
      if (Math.abs(dx) > 20 || dy > 18) consumed.current = true
      if (dx > 54 && dy < 35) swipe?.()
    },
    onPointerCancel: cancel,
    onContextMenu: (e: MouseEvent) => e.preventDefault(),
    onClick(e: MouseEvent) {
      if (!consumed.current || !e.detail) open()
      consumed.current = false
    },
  }
}
