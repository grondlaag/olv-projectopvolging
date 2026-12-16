// Re-selecting a row must also restore a collapsed or previously covered panel.
export function revealInspector(panel: HTMLElement | null) {
  if (panel)
    panel.dispatchEvent(
      new CustomEvent("inspector-reveal", { detail: panel, bubbles: true }),
    )
}
