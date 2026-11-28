export function LogoMark({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="18" fill="#1e3b2f" />
      <path d="M21.5 31h21L32 55z" fill="#f4ead5" />
      <path d="M24 35l14 0M26 40l11 0" stroke="#1e3b2f" strokeWidth="1.6" strokeLinecap="round" opacity=".35" />
      <circle cx="32" cy="24" r="11.5" fill="#ff3ea5" />
      <circle cx="36.5" cy="19.5" r="3" fill="#ffd3ea" />
    </svg>
  )
}

export function Logo() {
  return (
    <a href="#/home" className="logo" aria-label="ICECREAM AI home">
      <LogoMark />
      <span className="logo-word">ICECREAM<b>AI</b></span>
    </a>
  )
}
