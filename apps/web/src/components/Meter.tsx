/** How far along, as a bar. Decorative: the figures are always written beside it. */
export default function Meter({ percentage, fill, size = "h-2", track = "bg-muted" }: { percentage: number; fill: string; size?: string; track?: string }) {
  return (
    <span aria-hidden="true" className={`block overflow-hidden rounded-full ${size} ${track}`}>
      <span className={`block h-full rounded-full ${fill}`} style={{ width: `${Math.max(0, Math.min(100, percentage))}%` }} />
    </span>
  );
}
