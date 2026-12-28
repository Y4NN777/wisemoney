const COLORS = ["bg-hare-stage dark:bg-ocean-primary", "bg-ochre", "bg-ocean-primary/45"];

/** By rank in the month; past the first three, one quiet colour. The same on Home and on the month's page. */
export function categoryColor(rank: number): string {
  return COLORS[rank] ?? "bg-muted-foreground";
}
