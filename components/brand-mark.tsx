// Nurse Academy logo (Batch 17, Ahmed 2026-12-19): nurse cap with a
// mint medical cross over an open book, on the lavender identity
// gradient. Same art as public/nurse-academy-logo.svg and the PWA
// app icons (lib/app-icons.ts).
export function BrandMark({ className = "brand-mark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 512 512" role="img" aria-label="Nurse Academy">
      <defs>
        <linearGradient id="na-logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8A76F2" />
          <stop offset="1" stopColor="#5B4BC4" />
        </linearGradient>
        <linearGradient id="na-logo-cap" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#EFEAFF" />
        </linearGradient>
      </defs>
      <rect x="8" y="8" width="496" height="496" rx="116" fill="url(#na-logo-bg)" />
      <circle cx="428" cy="82" r="132" fill="#FFFFFF" opacity="0.08" />
      <circle cx="66" cy="448" r="112" fill="#FFFFFF" opacity="0.07" />
      <path d="M256 356c-44-22-92-27-134-15v66c42-12 90-7 134 15Z" fill="#EFEAFF" />
      <path d="M256 356c44-22 92-27 134-15v66c-42-12-90-7-134 15Z" fill="#FFFFFF" />
      <path d="M256 356v66" stroke="#B7A6F2" strokeWidth="7" strokeLinecap="round" />
      <path d="M146 362c30-6 62-3 90 8M276 370c28-11 60-14 90-8" fill="none" stroke="#C9BBF5" strokeWidth="8" strokeLinecap="round" />
      <path d="M124 204c40-40 84-58 132-58s92 18 132 58l-24 96c-34 16-70 24-108 24s-74-8-108-24Z" fill="url(#na-logo-cap)" />
      <path d="M148 300c34 16 70 24 108 24s74-8 108-24l-7 28c-32 14-66 21-101 21s-69-7-101-21Z" fill="#DCD3FF" />
      <rect x="238" y="188" width="36" height="92" rx="11" fill="#1FA98A" />
      <rect x="210" y="216" width="92" height="36" rx="11" fill="#1FA98A" />
    </svg>
  );
}
