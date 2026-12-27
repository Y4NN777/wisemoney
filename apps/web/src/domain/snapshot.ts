import type { CurrencyContext } from "./currencyStore.ts";
import { convertUsingContext } from "./currencyStore.ts";
import { isAccountArchivable } from "./accountArchive.ts";
import type { Accumulator, TransactionFold } from "./eventReducer.ts";
import type { AccountState, BudgetState, CategoryState, DebtCreditState, FinancialStateSnapshot, GoalState, MoneyDTO, PlannedExpenseState, RecurringItemState } from "./financialStateTypes.ts";
import { getMonthBounds, getPeriodBounds, toPeriodMonth } from "./periods.ts";
import { addMoney, percentage, subMoney, zeroMoney } from "./moneyMath.ts";
import { computeNextDueDates } from "./recurrence.ts";

export function computeSnapshot(
  acc: Accumulator,
  asOfEventId: string,
  asOfTimestamp: number,
  currencyContext?: CurrencyContext
): FinancialStateSnapshot {
  const { start, end } = getPeriodBounds(asOfTimestamp);

  const accounts: AccountState[] = [];
  const categories: CategoryState[] = [];
  const budgetsList: BudgetState[] = [];
  const goalsList: GoalState[] = [];
  const recurringList: RecurringItemState[] = [];
  const debtCreditList: DebtCreditState[] = [];
  const plannedExpenseList: PlannedExpenseState[] = [];
  const transactionsList = [...acc.transactions.values()];
  const transactionsByCategory = new Map<string, TransactionFold[]>();
  for (const transaction of transactionsList) {
    const categoryTransactions = transactionsByCategory.get(transaction.categoryId);
    if (categoryTransactions == null) {
      transactionsByCategory.set(transaction.categoryId, [transaction]);
    } else {
      categoryTransactions.push(transaction);
    }
  }

  let inferredCurrency: string | null = null;

  for (const a of acc.accounts.values()) {
    accounts.push({ ...a, archivable: isAccountArchivable(a, acc.transactions.values(), acc.transfers) });
    if (inferredCurrency == null && a.isActive) inferredCurrency = a.currency;
  }

  for (const c of acc.categories.values()) {
    categories.push({ ...c });
  }

  const contextBaseCurrency = currencyContext?.baseCurrency;
  const baseCurrency = contextBaseCurrency != null && contextBaseCurrency !== ""
    ? contextBaseCurrency
    : inferredCurrency ?? accounts[0]?.currency ?? "XOF";
  const effectiveCurrencyContext: CurrencyContext = currencyContext ?? {
    baseCurrency,
    rates: new Map(),
    fingerprint: baseCurrency,
  };
  const rateFingerprintIndex = currencyContext?.fingerprint.indexOf("|") ?? -1;
  const rateFingerprint = rateFingerprintIndex >= 0
    ? currencyContext?.fingerprint.slice(rateFingerprintIndex) ?? ""
    : "";
  const currencyContextId = `${baseCurrency}${rateFingerprint}`;
  const missingFxCurrencies = new Set<string>();
  const convertForAggregate = (amount: MoneyDTO, targetCurrency: string): MoneyDTO | null => {
    const converted = convertUsingContext(amount, targetCurrency, effectiveCurrencyContext);
    if (converted == null) missingFxCurrencies.add(amount.currency);
    return converted;
  };

  for (const b of acc.budgets.values()) {
    const budgetPeriod = getMonthBounds(b.periodMonth);
    const periodTxs = (transactionsByCategory.get(b.categoryId) ?? []).filter(
      (t) =>
        t.categoryId === b.categoryId &&
        t.timestamp >= budgetPeriod.start &&
        t.timestamp <= budgetPeriod.end
    );
    let spent = zeroMoney(b.limit.currency);
    for (const transaction of periodTxs) {
      if (transaction.direction !== "expense") continue;
      const converted = convertForAggregate(transaction.amount, b.limit.currency);
      if (converted != null) spent = addMoney(spent, converted);
    }
    budgetsList.push({
      ...b,
      spent,
    });
  }

  for (const g of acc.goals.values()) {
    goalsList.push({ ...g });
  }

  for (const r of acc.recurringItems.values()) {
    recurringList.push({ ...r });
  }

  for (const item of acc.debtCredits.values()) {
    debtCreditList.push({ ...item, amount: { ...item.amount } });
  }

  for (const item of acc.plannedExpenses.values()) {
    plannedExpenseList.push({
      ...item,
      estimatedAmount: { ...item.estimatedAmount },
      actualAmount: item.actualAmount == null ? null : { ...item.actualAmount },
    });
  }

  const periodTxs = transactionsList.filter(
    (t) => t.timestamp >= start && t.timestamp <= end
  );

  let totalBalance = zeroMoney(baseCurrency);
  for (const account of accounts) {
    if (!account.isActive) continue;
    const converted = convertForAggregate(account.balance, baseCurrency);
    if (converted != null) totalBalance = addMoney(totalBalance, converted);
  }

  let periodIncome = zeroMoney(baseCurrency);
  let periodExpenses = zeroMoney(baseCurrency);
  for (const transaction of periodTxs) {
    const converted = convertForAggregate(transaction.amount, baseCurrency);
    if (converted == null) continue;
    if (transaction.direction === "income") {
      periodIncome = addMoney(periodIncome, converted);
    } else {
      periodExpenses = addMoney(periodExpenses, converted);
    }
  }

  const netCashFlow = subMoney(periodIncome, periodExpenses);

  const categoryTotals: Record<string, MoneyDTO> = {};
  for (const t of periodTxs) {
    if (t.direction !== "expense") continue;
    const converted = convertForAggregate(t.amount, baseCurrency);
    if (converted == null) continue;
    const existing = categoryTotals[t.categoryId];
    categoryTotals[t.categoryId] = existing
      ? addMoney(existing, converted)
      : converted;
  }

  const budgetProgress: Record<string, {
    limit: MoneyDTO;
    spent: MoneyDTO;
    percentage: number;
  }> = {};
  for (const b of budgetsList) {
    if (!b.isArchived && b.periodMonth === toPeriodMonth(asOfTimestamp)) {
      budgetProgress[b.id] = {
        limit: b.limit,
        spent: b.spent,
        percentage: percentage(b.spent.minorUnits, b.limit.minorUnits),
      };
    }
  }

  const goalProgress: Record<string, {
    target: MoneyDTO;
    accumulated: MoneyDTO;
    percentage: number;
  }> = {};
  for (const g of goalsList) {
    if (!g.isArchived) {
      goalProgress[g.id] = {
        target: g.targetAmount,
        accumulated: g.accumulated,
        percentage: percentage(g.accumulated.minorUnits, g.targetAmount.minorUnits),
      };
    }
  }

  const projectedRecurring: {
    label: string;
    amount: MoneyDTO;
    dueDate: number;
  }[] = [];
  for (const r of recurringList) {
    if (r.isArchived) continue;
    const after = Math.max(asOfTimestamp, r.lastRealised ?? Number.MIN_SAFE_INTEGER);
    const nextDates = computeNextDueDates(r.frequency, r.startDate, after, 3);
    for (const d of nextDates) {
      projectedRecurring.push({
        label: r.label,
        amount: r.amount,
        dueDate: d,
      });
    }
  }

  return {
    version: 4,
    asOfEventId,
    asOfTimestamp,
    baseCurrency,
    currencyContextId,
    missingFxCurrencies: [...missingFxCurrencies].sort(),

    accounts,
    categories,
    budgets: budgetsList,
    goals: goalsList,
    recurringItems: recurringList,
    debtCredits: debtCreditList,
    transfers: [...acc.transfers].sort((a, b) => b.timestamp - a.timestamp || b.id.localeCompare(a.id)),
    plannedExpenses: plannedExpenseList,

    periodStart: start,
    periodEnd: end,

    totalBalance,
    periodIncome,
    periodExpenses,
    netCashFlow,

    categoryTotals,
    budgetProgress,
    goalProgress,
    projectedRecurring,
  };
}
