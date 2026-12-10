interface BrandMarkProps {
  className?: string;
  tone?: 'forest' | 'ivory';
}

export function BrandMark({ className = 'w-7 h-7', tone = 'forest' }: BrandMarkProps) {
  const stroke = tone === 'forest' ? '#173D32' : '#FAF9F6';
  const fill = tone === 'forest' ? '#DCE9DF' : '#215043';
  const accent = tone === 'forest' ? '#173D32' : '#EDE5D4';

  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="2" y="2" width="28" height="28" rx="8" fill={fill} stroke={stroke} strokeWidth="1.5" />
      <path
        d="M16 7.5C11.86 7.5 8.5 10.86 8.5 15C8.5 20.25 16 25 16 25C16 25 23.5 20.25 23.5 15C23.5 10.86 20.14 7.5 16 7.5Z"
        stroke={stroke}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="16" cy="14.5" r="2.6" fill={accent} />
    </svg>
  );
}
