export function BrandMark({ className = "brand-mark" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 48 48" role="img" aria-label="Nurse Academy">
      <rect x="1" y="1" width="46" height="46" rx="16" fill="#173B65" />
      <path d="M11 15.5c4.7-.7 8.8.3 13 3.2 4.2-2.9 8.3-3.9 13-3.2v17.2c-4.7-.7-8.8.3-13 3.2-4.2-2.9-8.3-3.9-13-3.2V15.5Z" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M24 18.8v17M15.2 20.5c2.5.1 4.6.8 6.4 2M32.8 20.5c-2.5.1-4.6.8-6.4 2" fill="none" stroke="#8ed0d2" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
