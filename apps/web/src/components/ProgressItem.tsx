import type { ReactNode } from "react";
import { Archive, type LucideIcon } from "lucide-react";
import { Button } from "./ui/button.tsx";
import { Card, CardContent } from "./ui/card.tsx";
import { Progress } from "./ui/progress.tsx";

const BARS = { calm: "", near: "[&>div]:bg-attention", over: "[&>div]:bg-negative" } as const;

type ProgressItemProps = {
  icon: LucideIcon;
  title: string;
  detail?: string | undefined;
  /** The one figure that answers "where am I?". */
  headline?: string | undefined;
  /** What the bar measures, under it. */
  measure?: string | undefined;
  percentage?: number | undefined;
  tone?: keyof typeof BARS;
  archiveLabel: string;
  archiving: boolean;
  onArchive: () => void;
  children?: ReactNode;
};

/** Something that fills up: a budget, a goal. */
export default function ProgressItem({ icon: Icon, title, detail, headline, measure, percentage, tone = "calm", archiveLabel, archiving, onArchive, children }: ProgressItemProps) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-attention-wash text-attention"><Icon className="h-5 w-5" /></span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate font-semibold">{title}</h3>
            {detail != null && <p className="truncate text-sm text-muted-foreground">{detail}</p>}
          </div>
          <Button variant="ghost" size="icon" className="-mr-2 shrink-0 text-muted-foreground" onClick={onArchive} disabled={archiving} aria-label={archiveLabel} title={archiveLabel}>
            <Archive className="h-4 w-4" />
          </Button>
        </div>
        {percentage != null && (
          <>
            <p className={`mt-3 text-lg font-bold tabular-nums ${tone === "over" ? "text-negative" : ""}`}>{headline}</p>
            <Progress value={Math.min(percentage, 100)} aria-label={title} className={`mt-2 ${BARS[tone]}`} />
            <p className="mt-2 text-sm tabular-nums text-muted-foreground">{measure}</p>
          </>
        )}
        {children}
      </CardContent>
    </Card>
  );
}
