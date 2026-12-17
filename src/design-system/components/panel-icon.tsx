export function PanelIcon({
  open,
  left = false,
}: {
  open: boolean
  left?: boolean
}) {
  return (
    <svg
      style={left ? { transform: "scaleX(-1)" } : undefined}
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="2" y="3" width="16" height="14" rx="2" />
      <path d="M12.5 3v14" />
      <path d={open ? "m6 7 3 3-3 3" : "m9 7-3 3 3 3"} />
    </svg>
  )
}
