// HYQANOT RADAR product identity: an original radar mark (concentric range rings, a sweep and a
// single contact) and a wordmark. This is product branding only; the challenge partner
// (Uzbekistan Airways) is named separately and is not represented by this mark.

export function RadarMark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7" fill="var(--navy)" />
      <g fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="1">
        <circle cx="16" cy="16" r="10.5" />
        <circle cx="16" cy="16" r="6" />
      </g>
      <path d="M16 16 L16 5.5 A10.5 10.5 0 0 1 25.4 11.3 Z" fill="#3fbf9a" fillOpacity=".38" />
      <path d="M16 16 L25.4 11.3" stroke="#3fbf9a" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="16" cy="16" r="1.6" fill="#fff" />
      <circle cx="21.2" cy="9.6" r="1.7" fill="#fff" />
    </svg>
  );
}

export function Wordmark() {
  return (
    <span className="brand-name">
      HYQANOT <b>RADAR</b>
    </span>
  );
}

