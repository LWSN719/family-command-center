/*
 * BrandMark -- the Family Command Center logo.
 *
 * A house whose windows form a 2x2 grid of panels (the "command center"),
 * with one window lit. Purely presentational. Colors come from the parent
 * through currentColor, so it works on the marigold tile in the sidebar
 * (.brand-mark) and anywhere else.
 *
 *   <span className="brand-mark"><BrandMark /></span>
 */
export default function BrandMark(props) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        d="M3.5 10.4 12 3.5l8.5 6.9V20.5h-17z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <rect x="7.75" y="11" width="3.75" height="3.5" rx="0.5" fill="currentColor" />
      <rect x="12.5" y="11" width="3.75" height="3.5" rx="0.5" fill="currentColor" opacity="0.35" />
      <rect x="7.75" y="15.5" width="3.75" height="3.5" rx="0.5" fill="currentColor" />
      <rect x="12.5" y="15.5" width="3.75" height="3.5" rx="0.5" fill="currentColor" />
    </svg>
  )
}
