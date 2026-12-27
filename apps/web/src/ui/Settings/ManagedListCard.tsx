import type { FormEvent, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Pencil, Plus, Search, Trash2, type LucideIcon } from "lucide-react";
import IconTile from "@/components/IconTile.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card.tsx";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";

/** An archive refusal carries an instruction to follow, so it stays up longer than a plain toast. */
export const ARCHIVE_BLOCKED_TOAST_MS = 10_000;

type ManagedListCardProps = {
  title: string;
  search: string;
  searchPlaceholder: string;
  onSearch: (value: string) => void;
  /** The "New" dialog, opened from the card's header. */
  create: { title: string; open: boolean; onOpenChange: (open: boolean) => void; form: ReactNode };
  /** Said instead of the list when there is nothing to show. */
  emptyMessage: string | null;
  children: ReactNode;
};

/** The card shared by accounts and categories in Settings: a title, "New", a search box and a list. */
export function ManagedListCard({ title, search, searchPlaceholder, onSearch, create, emptyMessage, children }: ManagedListCardProps) {
  const { t } = useTranslation();
  return (
    <Card>
      <CardHeader className="pb-0">
        <CardTitle className="flex items-center justify-between text-lg">
          {title}
          <Dialog open={create.open} onOpenChange={create.onOpenChange}>
            <DialogTrigger asChild>
              <Button variant="outline" size="sm"><Plus className="mr-1 h-4 w-4" />{t("capture.manage.new")}</Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-xl">
              <DialogHeader><DialogTitle>{create.title}</DialogTitle></DialogHeader>
              {create.form}
            </DialogContent>
          </Dialog>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={search} onChange={(event) => onSearch(event.target.value)} placeholder={searchPlaceholder} className="pl-9" />
        </div>
        {emptyMessage != null
          ? <p className="empty-state">{emptyMessage}</p>
          : <ul className="divide-y divide-border">{children}</ul>}
      </CardContent>
    </Card>
  );
}

type ManagedRowProps = {
  icon: LucideIcon;
  children: ReactNode;
  editLabel: string;
  onEdit: () => void;
  archiveLabel: string;
  archiving: boolean;
  onArchive: () => void;
};

export function ManagedRow({ icon, children, editLabel, onEdit, archiveLabel, archiving, onArchive }: ManagedRowProps) {
  return (
    <li className="flex items-center gap-3 py-3">
      <IconTile icon={icon} />
      <div className="min-w-0 flex-1">{children}</div>
      <div className="flex shrink-0">
        <Button variant="ghost" size="icon" aria-label={editLabel} onClick={onEdit}><Pencil /></Button>
        <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" aria-label={archiveLabel} disabled={archiving} onClick={onArchive}>
          <Trash2 />
        </Button>
      </div>
    </li>
  );
}

type ManagedFormProps = {
  onSubmit: (event: FormEvent) => void;
  error: string | null;
  submitLabel: string;
  submitting: boolean;
  children: ReactNode;
};

/** The body of the create and edit dialogs: the error first, the fields, one button. */
export function ManagedForm({ onSubmit, error, submitLabel, submitting, children }: ManagedFormProps) {
  return (
    <form onSubmit={onSubmit} className="space-y-4 pt-4">
      {error != null && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {children}
      <Button type="submit" disabled={submitting} className="w-full sm:w-auto">{submitLabel}</Button>
    </form>
  );
}
