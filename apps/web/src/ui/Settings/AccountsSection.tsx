import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog.tsx";
import { Input } from "@/components/ui/input.tsx";
import { Label } from "@/components/ui/label.tsx";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select.tsx";
import type { FinancialStateSnapshot } from "@/domain/financialState.ts";
import { useArchiveAccount, useCreateAccount, useUpdateAccount } from "@/hooks/useFinancialState.ts";
import { accountIcon } from "@/lib/accountIcon.ts";
import { actionFailureMessage } from "@/lib/actionFailure.ts";
import { formatMoney, majorUnitsInput, parseMajorUnits } from "@/money/money.ts";
import { AccountNotEmptyError } from "@/pillars/state/index.ts";
import AccountCurrencyPicker from "./AccountCurrencyPicker.tsx";
import { ARCHIVE_BLOCKED_TOAST_MS, ManagedForm, ManagedListCard, ManagedRow } from "./ManagedListCard.tsx";

type ActiveAccount = FinancialStateSnapshot["accounts"][number];

const ACCOUNT_TYPES = ["checking", "savings", "credit", "cash", "mobile_money", "investment"] as const;

function AccountTypeField({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{t("capture.manage.accountType")}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id}><SelectValue /></SelectTrigger>
        <SelectContent>
          {ACCOUNT_TYPES.map((type) => <SelectItem key={type} value={type}>{t(`capture.manage.accountTypes.${type}`)}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  );
}

export default function AccountsSection({ snapshot }: { snapshot: FinancialStateSnapshot }) {
  const { t } = useTranslation();
  const createAccount = useCreateAccount();
  const updateAccount = useUpdateAccount();
  const archiveAccount = useArchiveAccount();

  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [accountName, setAccountName] = useState("");
  const [accountType, setAccountType] = useState<string>("checking");
  const [accountCurrency, setAccountCurrency] = useState(snapshot.baseCurrency);
  const [openingBalance, setOpeningBalance] = useState("");
  const [editingAccount, setEditingAccount] = useState<ActiveAccount | null>(null);
  const [editOpeningBalance, setEditOpeningBalance] = useState("");

  /** A failed action: a known cause (concurrent change, gone, storage) gets its message, anything else the action's one. */
  const failureMessage = (failure: unknown, fallbackKey: string): string => actionFailureMessage(t, failure, fallbackKey);

  const createAccountSubmit = (event: FormEvent) => {
    event.preventDefault();
    const name = accountName.trim();
    const balance = openingBalance.trim() === "" ? 0 : parseMajorUnits(openingBalance, accountCurrency);
    if (name === "" || balance == null) { setError(t("capture.manage.errorsAccount.validBalance")); return; }
    createAccount.mutate({ name, type: accountType, initialBalance: { minorUnits: balance, currency: accountCurrency } }, {
      onSuccess: () => { setAccountName(""); setOpeningBalance(""); setCreateOpen(false); toast.success(t("capture.manage.accountCreated"), { description: name }); },
      onError: (failure) => setError(failureMessage(failure, "capture.manage.errorsAccount.failed")),
    });
  };

  const startEditingAccount = (account: ActiveAccount) => {
    setError(null);
    setEditingAccount(account);
    setAccountName(account.name);
    setAccountType(account.type);
    setEditOpeningBalance(majorUnitsInput(account.initialBalance));
  };

  const updateAccountSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (editingAccount == null || accountName.trim() === "") return;
    const account = editingAccount;
    const name = accountName.trim();
    const opening = parseMajorUnits(editOpeningBalance, account.currency);
    if (opening == null) { setError(t("capture.manage.errorsAccount.validBalance")); return; }
    updateAccount.mutate({ accountId: account.id, name, type: accountType, openingBalance: { minorUnits: opening, currency: account.currency } }, {
      onSuccess: (result) => {
        setEditingAccount(null);
        setAccountName("");
        if (result.openingBalance != null) {
          // Every movement keeps its effect: the balance moves by the difference.
          const balance = { minorUnits: account.balance.minorUnits - account.initialBalance.minorUnits + result.openingBalance.minorUnits, currency: account.currency };
          toast.success(t("capture.manage.openingBalanceCorrected", { amount: formatMoney(result.openingBalance) }), {
            description: t("capture.manage.openingBalanceCorrectedBody", { name, balance: formatMoney(balance) }),
          });
        } else if (result.detailsChanged) {
          toast.success(t("capture.manage.accountUpdated"), { description: name });
        } else {
          toast(t("capture.manage.accountUnchanged"));
        }
      },
      onError: (failure) => setError(failureMessage(failure, "capture.manage.errorsAccount.updateFailed")),
    });
  };

  // Money from real movements would vanish from the totals: say why and what to do.
  const showArchiveBlocked = (account: ActiveAccount) => {
    const key = account.balance.minorUnits > 0 ? "archiveBlockedPositive" : "archiveBlockedNegative";
    toast.error(t("capture.manage.errorsAccount.archiveBlockedTitle"), {
      description: t(`capture.manage.errorsAccount.${key}`, { name: account.name, amount: formatMoney(account.balance) }),
      duration: ARCHIVE_BLOCKED_TOAST_MS,
    });
  };

  const archiveAccountItem = (account: ActiveAccount) => {
    const { id: accountId, name } = account;
    // Known refusal: say so before asking to confirm something that cannot happen.
    if (account.archivable === false) {
      showArchiveBlocked(account);
      return;
    }
    if (!window.confirm(t("capture.manage.confirmArchiveAccount", { name }))) return;
    archiveAccount.mutate({ accountId }, {
      onSuccess: () => toast.success(t("capture.manage.accountArchived"), { description: t("capture.manage.accountArchivedBody", { name }) }),
      onError: (failure) => {
        if (failure instanceof AccountNotEmptyError) {
          showArchiveBlocked(account);
          return;
        }
        toast.error(failureMessage(failure, "capture.manage.errorsAccount.archiveFailed"));
      },
    });
  };

  const accounts = snapshot.accounts.filter((account) => account.isActive);
  const wanted = search.trim().toLowerCase();
  const visible = accounts.filter((account) => `${account.name} ${account.type} ${account.currency}`.toLowerCase().includes(wanted));
  const noMatch = accounts.length === 0 ? "capture.manage.noAccounts" : "capture.manage.noAccountMatch";

  return (
    <>
      <ManagedListCard
        title={t("capture.manage.accounts")}
        search={search}
        searchPlaceholder={t("capture.manage.searchAccounts")}
        onSearch={setSearch}
        emptyMessage={visible.length === 0 ? t(noMatch) : null}
        create={{
          title: t("capture.manage.createAccount"),
          open: createOpen,
          onOpenChange: (open) => { setCreateOpen(open); setError(null); },
          form: (
            <ManagedForm onSubmit={createAccountSubmit} error={error} submitLabel={t("capture.manage.submitAccount")} submitting={createAccount.isPending}>
              <div className="space-y-2">
                <Label htmlFor="manage-name">{t("capture.manage.accountName")}</Label>
                <Input id="manage-name" value={accountName} onChange={(event) => setAccountName(event.target.value)} required autoFocus />
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <AccountTypeField id="accType" value={accountType} onChange={setAccountType} />
                <div className="space-y-2">
                  <Label htmlFor="accCurrency">{t("capture.manage.accountCurrency")}</Label>
                  <AccountCurrencyPicker value={accountCurrency} onChange={setAccountCurrency} />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="openingBalance">{t("capture.manage.accountBalance")}</Label>
                <Input id="openingBalance" inputMode="decimal" value={openingBalance} onChange={(event) => setOpeningBalance(event.target.value)} placeholder="0.00" />
                <p className="text-xs leading-relaxed text-muted-foreground">{t("capture.manage.accountBalanceHelp")}</p>
              </div>
            </ManagedForm>
          ),
        }}
      >
        {visible.map((account) => (
          <ManagedRow
            key={account.id}
            icon={accountIcon(account.type)}
            editLabel={t("capture.manage.editAccountAria", { name: account.name })}
            onEdit={() => startEditingAccount(account)}
            archiveLabel={t("capture.manage.archiveAccountAria", { name: account.name })}
            archiving={archiveAccount.isPending}
            onArchive={() => archiveAccountItem(account)}
          >
            <p className="truncate font-semibold">{account.name}</p>
            <p className="text-sm font-bold tabular-nums">{formatMoney(account.balance)}</p>
          </ManagedRow>
        ))}
      </ManagedListCard>

      <Dialog open={editingAccount != null} onOpenChange={(open) => { if (!open) { setEditingAccount(null); setAccountName(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{t("capture.manage.editAccount")}</DialogTitle></DialogHeader>
          <ManagedForm onSubmit={updateAccountSubmit} error={error} submitLabel={t("capture.manage.saveAccount")} submitting={updateAccount.isPending}>
            <div className="space-y-2">
              <Label htmlFor="editAccountName">{t("capture.manage.accountName")}</Label>
              <Input id="editAccountName" value={accountName} onChange={(event) => setAccountName(event.target.value)} autoFocus required />
            </div>
            <AccountTypeField id="editAccountType" value={accountType} onChange={setAccountType} />
            <div className="space-y-2">
              <Label htmlFor="editOpeningBalance">{t("capture.manage.accountBalance")} ({editingAccount?.currency})</Label>
              <Input
                id="editOpeningBalance"
                inputMode="decimal"
                value={editOpeningBalance}
                onChange={(event) => setEditOpeningBalance(event.target.value)}
                aria-describedby="editOpeningBalanceHint"
              />
              <p id="editOpeningBalanceHint" className="text-xs text-muted-foreground">{t("capture.manage.openingBalanceHint")}</p>
            </div>
          </ManagedForm>
        </DialogContent>
      </Dialog>
    </>
  );
}
