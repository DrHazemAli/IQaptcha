export function BrandMark({ inverted = false, className = 'h-8 w-8' }: { inverted?: boolean; className?: string }) {
  const bg = inverted ? '#F6F0E4' : '#171A1F';
  const fg = inverted ? '#171A1F' : '#F6F0E4';
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="30" height="30" rx="9.5" fill={bg} />
      <circle cx="14.6" cy="15.8" r="6.6" fill="none" stroke={fg} strokeWidth="2.9" />
      <path d="M18.6 20l4.8 4.8" fill="none" stroke={fg} strokeWidth="2.9" strokeLinecap="round" />
      <circle cx="25" cy="7.4" r="2.5" fill="#E4572E" />
    </svg>
  );
}
