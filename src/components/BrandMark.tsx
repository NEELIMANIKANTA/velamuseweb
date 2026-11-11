// The VELA MUSE emblem: navy and gold in light mode, ivory and gold in dark mode.
export function BrandMark({ size, className = '' }: { size: number; className?: string }) {
  return (
    <span className={`brand-mark ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      <img src="/emblem.png" className="bm-on-light" alt="" />
      <img src="/emblem-light.png" className="bm-on-dark" alt="" />
    </span>
  );
}
