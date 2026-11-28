/**
 * Geometric VERITAS brand mark matching the approved double-chevron V identity.
 */
export default function VeritasLogo({ size = 28, showText = true, subtitle = null }) {
  return (
    <div className="veritas-brand">
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="veritas-brand__mark"
      >
        {/* Left outer structural wing */}
        <path d="M2 3H8.5L18 24.5L14.8 30L2 3Z" fill="currentColor" fillOpacity="0.92" />
        {/* Left inner secondary facet */}
        <path d="M10.2 3H14.5L18 11.2L15.8 16.2L10.2 3Z" fill="currentColor" fillOpacity="0.45" />
        <path d="M27.5 3H34L18 30L14.8 24.5L27.5 3Z" fill="var(--accent)" />
        <path d="M21.5 3H25.8L18 16.5L15.8 11.8L21.5 3Z" fill="var(--ice)" />
      </svg>
      {showText && (
        <div className="veritas-brand__text">
          <span className="veritas-brand__name">VERITAS</span>
          {subtitle && <span className="veritas-brand__sub">{subtitle}</span>}
        </div>
      )}
    </div>
  )
}
