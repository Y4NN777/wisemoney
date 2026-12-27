import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import { useArchiveCategory, useCreateCategory, useRenameCategory } from "@/hooks/useFinancialState.ts";
import { actionFailureMessage, hasValidationMessage } from "@/lib/actionFailure.ts";
import { categoryIcon } from "@/lib/categoryIcon.ts";
import { categoryDisplayName } from "@/lib/categoryName.ts";
import { REFUSAL } from "@/pillars/state/index.ts";
import { ARCHIVE_BLOCKED_TOAST_MS, ManagedForm, ManagedListCard, ManagedRow } from "./ManagedListCard.tsx";

export default function CategoriesSection({ snapshot }: { snapshot: FinancialStateSnapshot }) {
  const { t } = useTranslation();
  const createCategory = useCreateCategory();
  const renameCategory = useRenameCategory();
  const archiveCategory = useArchiveCategory();

  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);

  /** A failed action: a known cause (concurrent change, gone, storage) gets its message, anything else the action's one. */
  const failureMessage = (failure: unknown, fallbackKey: string): string => actionFailureMessage(t, failure, fallbackKey);

  const createCategorySubmit = (event: FormEvent) => {
    event.preventDefault();
    const name = categoryName.trim();
    if (name === "") return;
    createCategory.mutate({ name }, {
      onSuccess: () => { setCategoryName(""); setCreateOpen(false); toast.success(t("capture.manage.categoryCreated"), { description: name }); },
      onError: (failure) => setError(failureMessage(failure, "capture.manage.errors.failed")),
    });
  };

  const renameCategorySubmit = (event: FormEvent) => {
    event.preventDefault();
    if (renaming == null || categoryName.trim() === "") return;
    renameCategory.mutate({ categoryId: renaming.id, newName: categoryName.trim() }, {
      onSuccess: () => { setRenaming(null); setCategoryName(""); toast.success(t("capture.manage.categoryRenamed")); },
      onError: (failure) => setError(failureMessage(failure, "capture.manage.errors.renameCategoryFailed")),
    });
  };

  const archiveCategoryItem = (categoryId: string, name: string) => {
    if (!window.confirm(t("capture.manage.confirmArchiveCategory", { name }))) return;
    archiveCategory.mutate({ categoryId }, {
      onSuccess: () => toast.success(t("capture.manage.categoryArchived"), { description: name }),
      onError: (failure) => {
        // Something still uses the category: name it and say where to release it.
        const blocked = categoryArchiveBlocker(failure, categoryId);
        if (blocked != null && blocked.names.length > 0) {
          toast.error(t("capture.manage.errors.archiveBlockedTitle", { name }), {
            description: t(`capture.manage.errors.${blocked.key}`, { count: blocked.names.length, names: blocked.names.join(", ") }),
            duration: ARCHIVE_BLOCKED_TOAST_MS,
          });
          return;
        }
        toast.error(failureMessage(failure, "capture.manage.errors.archiveCategoryFailed"));
      },
    });
  };

  /** Which active items keep a category from being archived, from the domain refusal and this snapshot. */
  const categoryArchiveBlocker = (failure: unknown, categoryId: string): { key: string; names: string[] } | null => {
    if (hasValidationMessage(failure, REFUSAL.categoryUsedByBudget)) {
      return { key: "archiveBlockedBudget", names: snapshot.budgets.filter((budget) => budget.categoryId === categoryId && !budget.isArchived).map((budget) => budget.name) };
    }
    if (hasValidationMessage(failure, REFUSAL.categoryHasChildren)) {
      return { key: "archiveBlockedChildren", names: snapshot.categories.filter((category) => category.parentId === categoryId && !category.isArchived).map((category) => categoryDisplayName(category, t)) };
    }
    if (hasValidationMessage(failure, REFUSAL.categoryUsedByRecurringItem)) {
      return { key: "archiveBlockedRecurring", names: snapshot.recurringItems.filter((item) => item.categoryId === categoryId && !item.isArchived).map((item) => item.label) };
    }
    if (hasValidationMessage(failure, REFUSAL.categoryUsedByPlannedExpense)) {
      return { key: "archiveBlockedPlanned", names: snapshot.plannedExpenses.filter((item) => item.categoryId === categoryId && item.status === "pending").map((item) => item.label) };
    }
    return null;
  };

  const categories = snapshot.categories.filter((category) => !category.isArchived);
  const visible = categories.filter((category) => categoryDisplayName(category, t).toLowerCase().includes(search.trim().toLowerCase()));
  const noMatch = categories.length === 0 ? "capture.manage.noCategories" : "capture.manage.noCategoryMatch";

  return (
    <>
      <ManagedListCard
        title={t("capture.manage.categories")}
        search={search}
        searchPlaceholder={t("capture.manage.searchCategories")}
        onSearch={setSearch}
        emptyMessage={visible.length === 0 ? t(noMatch) : null}
        create={{
          title: t("capture.manage.createCategory"),
          open: createOpen,
          onOpenChange: (open) => { setCreateOpen(open); setError(null); },
          form: (
            <ManagedForm onSubmit={createCategorySubmit} error={error} submitLabel={t("capture.manage.submit")} submitting={createCategory.isPending}>
              <div className="space-y-2">
                <Label htmlFor="manage-name">{t("capture.manage.categoryName")}</Label>
                <Input id="manage-name" value={categoryName} onChange={(event) => setCategoryName(event.target.value)} required autoFocus />
              </div>
            </ManagedForm>
          ),
        }}
      >
        {visible.map((category) => {
          const name = categoryDisplayName(category, t);
          return (
            <ManagedRow
              key={category.id}
              icon={categoryIcon(category)}
              editLabel={t("capture.manage.renameCategoryAria", { name })}
              onEdit={() => { setError(null); setRenaming({ id: category.id, name: category.name }); setCategoryName(category.name); }}
              archiveLabel={t("capture.manage.archiveCategoryAria", { name })}
              archiving={archiveCategory.isPending}
              onArchive={() => archiveCategoryItem(category.id, name)}
            >
              <span className="block truncate font-medium">{name}</span>
            </ManagedRow>
          );
        })}
      </ManagedListCard>

      <Dialog open={renaming != null} onOpenChange={(open) => { if (!open) { setRenaming(null); setCategoryName(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t("capture.manage.renameCategory")}</DialogTitle></DialogHeader>
          <ManagedForm onSubmit={renameCategorySubmit} error={error} submitLabel={t("capture.manage.saveRename")} submitting={renameCategory.isPending}>
            <div className="space-y-2">
              <Label htmlFor="renameCategoryName">{t("capture.manage.categoryName")}</Label>
              <Input id="renameCategoryName" value={categoryName} onChange={(event) => setCategoryName(event.target.value)} autoFocus required />
            </div>
          </ManagedForm>
        </DialogContent>
      </Dialog>
    </>
  );
}
