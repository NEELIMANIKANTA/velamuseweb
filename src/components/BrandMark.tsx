// The VELA MUSE emblem: navy and gold in light mode, ivory and gold in dark mode.
export function BrandMark({ size, className = '' }: { size: number; className?: string }) {
  return (
    <span className={`brand-mark ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      <img src="/emblem-sm.png" className="bm-on-light" alt="" width={size} height={size} loading="lazy" decoding="async" />
      <img src="/emblem-light-sm.png" className="bm-on-dark" alt="" width={size} height={size} loading="lazy" decoding="async" />
    </span>
  );
}
