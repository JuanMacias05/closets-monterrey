// The BZRS wordmark, in the site's serif, in spaced capitals: the four capitals set tight in
// this serif read as a blur. Its text is the brand name, so links and headings that wrap it are
// named "BZRS".
export function BrandWordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-baseline whitespace-nowrap font-serif normal-case tracking-[0.14em] ${className}`}>
      BZRS
    </span>
  );
}
