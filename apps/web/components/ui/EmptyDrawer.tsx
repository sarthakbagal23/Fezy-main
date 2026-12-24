/** A pulled-out drawer with nothing in it. Drawn in tokens so it suits both themes. */
export function EmptyDrawer({ className }: { className?: string }): JSX.Element {
  return (
    <svg aria-hidden="true" className={className} fill="none" viewBox="0 0 240 190">
      <ellipse className="empty-drawer__shadow" cx="120" cy="177" rx="96" ry="8" />

      {/* The cabinet, with its closed top drawer */}
      <rect className="empty-drawer__cabinet" height="138" rx="12" width="150" x="45" y="12" />
      <rect className="empty-drawer__front" height="40" rx="7" width="130" x="55" y="22" />
      <rect className="empty-drawer__handle" height="6" rx="3" width="34" x="103" y="39" />

      {/* The open one: the dark slot, the empty inside, then its front panel */}
      <rect className="empty-drawer__slot" height="66" rx="7" width="130" x="55" y="72" />
      <g className="empty-drawer__open">
        <path className="empty-drawer__inside" d="M62 92h116l17 32H45z" />
        <path className="empty-drawer__floor" d="M71 100h98l10 24H61z" />
        <path className="empty-drawer__rim" d="M62 92 45 124M178 92l17 32" />
        <rect className="empty-drawer__front" height="48" rx="8" width="162" x="39" y="122" />
        <rect className="empty-drawer__handle" height="7" rx="3.5" width="42" x="99" y="142" />
      </g>
    </svg>
  );
}
