import type { FinancialEventPayload, FinancialEventType } from "./eventStore.ts";
import { isAccountArchivable } from "./accountArchive.ts";
import type { DebtCreditKind, DebtCreditState, DebtCreditStatus, MoneyDTO, PlannedExpensePriority, PlannedExpenseState, RecurringItemState, TransferState } from "./financialStateTypes.ts";
import { addMoney, positiveMoney, subMoney, zeroMoney } from "./moneyMath.ts";

type AccountFold = {
  id: string;
  name: string;
  type: string;
  currency: string;
  isActive: boolean;
  balance: MoneyDTO;
  initialBalance: MoneyDTO;
  openedAt: number;
};

export type TransactionFold = {
  id: string;
  timestamp: number;
  accountId: string;
  categoryId: string;
  amount: MoneyDTO;
  direction: "income" | "expense";
};

export type Accumulator = {
  accounts: Map<string, AccountFold>;
  categories: Map<string, {
    id: string;
    name: string;
    parentId: string | null;
    isSystemDefault: boolean;
    isArchived: boolean;
  }>;
  transactions: Map<string, TransactionFold>;
  budgets: Map<string, {
    id: string;
    name: string;
    categoryId: string;
    limit: MoneyDTO;
    periodMonth: string;
    isArchived: boolean;
  }>;
  goals: Map<string, {
    id: string;
    name: string;
    targetAmount: MoneyDTO;
    targetDate: number | null;
    isArchived: boolean;
    accumulated: MoneyDTO;
  }>;
  recurringItems: Map<string, RecurringItemState>;
  debtCredits: Map<string, DebtCreditState>;
  plannedExpenses: Map<string, PlannedExpenseState>;
  /** Transfers: debit fromAccount, credit toAccount (internal) or external */
  transfers: TransferState[];
};

export function createEmptyAccumulator(): Accumulator {
  return {
    accounts: new Map(),
    categories: new Map(),
    transactions: new Map(),
    budgets: new Map(),
    goals: new Map(),
    recurringItems: new Map(),
    debtCredits: new Map(),
    plannedExpenses: new Map(),
    transfers: [],
  };
}

export function applyPayload(
  acc: Accumulator,
  type: FinancialEventType,
  payload: FinancialEventPayload,
  eventId: string,
  timestamp: number
): void {
  const missing = (entity: string, id: string): never => {
    throw new Error(`event ${eventId}: missing ${entity} ${id}`);
  };
  const required = <T>(value: T | undefined, entity: string, id: string): T =>
    value ?? missing(entity, id);
  switch (type) {
    case "account_created": {
      const p = payload as unknown as {
        name: string;
        type: string;
        initialBalance: { minorUnits: number; currency: string };
      };
      const initial = { minorUnits: p.initialBalance.minorUnits, currency: p.initialBalance.currency };
      acc.accounts.set(eventId, {
        id: eventId,
        name: p.name,
        type: p.type,
        currency: p.initialBalance.currency,
        isActive: true,
        balance: { ...initial },
        initialBalance: { ...initial },
        openedAt: timestamp,
      });
      break;
    }
    case "account_updated": {
      const p = payload as unknown as { accountId: string; name: string; type: string };
      const account = required(acc.accounts.get(p.accountId), "account", p.accountId);
      if (!account.isActive) throw new Error(`event ${eventId}: account ${p.accountId} is archived`);
      account.name = p.name;
      account.type = p.type;
      break;
    }
    case "account_archived": {
      const p = payload as unknown as { accountId: string };
      const account = required(acc.accounts.get(p.accountId), "account", p.accountId);
      // Older clients allowed this event for any account. One that holds money from real movements
      // stays visible, so its balance can be corrected and archived again; one that only holds its
      // opening balance (a setup mistake) is archived and leaves the totals.
      if (!isAccountArchivable(account, acc.transactions.values(), acc.transfers)) break;
      account.isActive = false;
      break;
    }
    case "account_opening_balance_corrected": {
      const p = payload as unknown as OpeningBalanceCorrection;
      const account = required(acc.accounts.get(p.accountId), "account", p.accountId);
      if (!account.isActive) throw new Error(`event ${eventId}: account ${p.accountId} is archived`);
      if (p.openingBalance.currency !== account.currency) {
        throw new Error(`event ${eventId}: opening balance currency mismatch`);
      }
      correctOpeningBalance(account, p.openingBalance);
      break;
    }
    case "transaction_created": {
      const p = payload as unknown as {
        accountId: string;
        categoryId: string;
        amount: { minorUnits: number; currency: string };
        direction: "income" | "expense";
        occurredAt?: number;
      };
      const amount = positiveMoney({ minorUnits: p.amount.minorUnits, currency: p.amount.currency });
      const account = required(acc.accounts.get(p.accountId), "account", p.accountId);
      const category = required(acc.categories.get(p.categoryId), "category", p.categoryId);
      if (!account.isActive) throw new Error(`event ${eventId}: account ${p.accountId} is archived`);
      if (category.isArchived) throw new Error(`event ${eventId}: category ${p.categoryId} is archived`);
      if (account.currency !== amount.currency) throw new Error(`event ${eventId}: transaction currency mismatch`);
      if (p.direction === "income") {
        account.balance = addMoney(account.balance, amount);
      } else {
        account.balance = subMoney(account.balance, amount);
      }
      acc.transactions.set(eventId, {
        id: eventId,
        timestamp: p.occurredAt ?? timestamp,
        accountId: p.accountId,
        categoryId: p.categoryId,
        amount,
        direction: p.direction,
      });
      break;
    }
    case "transaction_updated": {
      const p = payload as unknown as {
        originalEventId: string;
        accountId: string;
        categoryId: string;
        amount: { minorUnits: number; currency: string };
        direction: "income" | "expense";
      };
      const oldTx = required(
        acc.transactions.get(p.originalEventId),
        "transaction",
        p.originalEventId,
      );
      {
        const oldAccount = acc.accounts.get(oldTx.accountId);
        if (oldAccount) {
          if (oldTx.direction === "income") {
            oldAccount.balance = subMoney(oldAccount.balance, oldTx.amount);
          } else {
            oldAccount.balance = addMoney(oldAccount.balance, oldTx.amount);
          }
        }
        oldTx.accountId = p.accountId;
        oldTx.categoryId = p.categoryId;
        oldTx.amount = positiveMoney({ minorUnits: p.amount.minorUnits, currency: p.amount.currency });
        oldTx.direction = p.direction;
        const newAccount = required(acc.accounts.get(p.accountId), "account", p.accountId);
        const category = required(acc.categories.get(p.categoryId), "category", p.categoryId);
        if (!newAccount.isActive) throw new Error(`event ${eventId}: account ${p.accountId} is archived`);
        if (category.isArchived) throw new Error(`event ${eventId}: category ${p.categoryId} is archived`);
        if (newAccount.currency !== oldTx.amount.currency) throw new Error(`event ${eventId}: transaction currency mismatch`);
        if (p.direction === "income") {
          newAccount.balance = addMoney(newAccount.balance, oldTx.amount);
        } else {
          newAccount.balance = subMoney(newAccount.balance, oldTx.amount);
        }
      }
      break;
    }
    case "transaction_deleted": {
      const p = payload as unknown as { originalEventId: string };
      const tx = required(acc.transactions.get(p.originalEventId), "transaction", p.originalEventId);
      {
        const account = acc.accounts.get(tx.accountId);
        if (account) {
          if (tx.direction === "income") {
            account.balance = subMoney(account.balance, tx.amount);
          } else {
            account.balance = addMoney(account.balance, tx.amount);
          }
        }
        acc.transactions.delete(p.originalEventId);
      }
      break;
    }
    case "category_created": {
      const p = payload as unknown as { name: string; parentId?: string; isSystemDefault?: boolean };
      if (p.parentId != null) {
        const parent = required(acc.categories.get(p.parentId), "parent category", p.parentId);
        if (parent.isArchived) throw new Error(`event ${eventId}: parent category ${p.parentId} is archived`);
      }
      acc.categories.set(eventId, {
        id: eventId,
        name: p.name,
        parentId: p.parentId ?? null,
        isSystemDefault: p.isSystemDefault ?? false,
        isArchived: false,
      });
      break;
    }
    case "category_renamed": {
      const p = payload as unknown as { categoryId: string; newName: string };
      const cat = required(acc.categories.get(p.categoryId), "category", p.categoryId);
      if (cat.isArchived) throw new Error(`event ${eventId}: category ${p.categoryId} is archived`);
      cat.name = p.newName;
      break;
    }
    case "category_archived": {
      const p = payload as unknown as { categoryId: string };
      const category = required(acc.categories.get(p.categoryId), "category", p.categoryId);
      // Preserve access to legacy categories archived before dependency guards
      // existed. A later valid archive event can apply after dependencies end.
      const hasActiveDependency =
        [...acc.categories.values()].some((item) => item.parentId === p.categoryId && !item.isArchived) ||
        [...acc.budgets.values()].some((item) => item.categoryId === p.categoryId && !item.isArchived) ||
        [...acc.recurringItems.values()].some((item) => item.categoryId === p.categoryId && !item.isArchived) ||
        [...acc.plannedExpenses.values()].some(
          (item) => item.categoryId === p.categoryId && item.status === "pending"
        );
      if (hasActiveDependency) break;
      category.isArchived = true;
      break;
    }
    case "budget_created": {
      const p = payload as unknown as {
        name: string;
        categoryId: string;
        limit: { minorUnits: number; currency: string };
        periodMonth: string;
      };
      const category = required(acc.categories.get(p.categoryId), "category", p.categoryId);
      if (category.isArchived) throw new Error(`event ${eventId}: category ${p.categoryId} is archived`);
      acc.budgets.set(eventId, {
        id: eventId,
        name: p.name,
        categoryId: p.categoryId,
        limit: { minorUnits: p.limit.minorUnits, currency: p.limit.currency },
        periodMonth: p.periodMonth,
        isArchived: false,
      });
      break;
    }
    case "budget_archived": {
      const p = payload as unknown as { budgetId: string };
      const budget = required(acc.budgets.get(p.budgetId), "budget", p.budgetId);
      budget.isArchived = true;
      break;
    }
    case "goal_created": {
      const p = payload as unknown as {
        name: string;
        targetAmount: { minorUnits: number; currency: string };
        targetDate?: number;
      };
      acc.goals.set(eventId, {
        id: eventId,
        name: p.name,
        targetAmount: { minorUnits: p.targetAmount.minorUnits, currency: p.targetAmount.currency },
        targetDate: p.targetDate ?? null,
        isArchived: false,
        accumulated: zeroMoney(p.targetAmount.currency),
      });
      break;
    }
    case "goal_contribution": {
      const p = payload as unknown as {
        goalId: string;
        amount: { minorUnits: number; currency: string };
      };
      const goal = required(acc.goals.get(p.goalId), "goal", p.goalId);
      if (goal.isArchived) throw new Error(`event ${eventId}: goal ${p.goalId} is archived`);
      if (goal.targetAmount.currency !== p.amount.currency) {
        throw new Error(`event ${eventId}: goal contribution currency mismatch`);
      }
      goal.accumulated = addMoney(goal.accumulated, {
        minorUnits: Math.abs(p.amount.minorUnits),
        currency: p.amount.currency,
      });
      break;
    }
    case "goal_archived": {
      const p = payload as unknown as { goalId: string };
      const goal = required(acc.goals.get(p.goalId), "goal", p.goalId);
      goal.isArchived = true;
      break;
    }
    case "recurring_item_created": {
      const p = payload as unknown as {
        categoryId: string;
        label: string;
        amount: { minorUnits: number; currency: string };
        direction: "income" | "expense";
        frequency: "weekly" | "monthly" | "yearly";
        startDate: number;
      };
      const category = required(acc.categories.get(p.categoryId), "category", p.categoryId);
      if (category.isArchived) throw new Error(`event ${eventId}: category ${p.categoryId} is archived`);
      acc.recurringItems.set(eventId, {
        id: eventId,
        categoryId: p.categoryId,
        label: p.label,
        amount: positiveMoney({ minorUnits: p.amount.minorUnits, currency: p.amount.currency }),
        direction: p.direction,
        frequency: p.frequency,
        startDate: p.startDate,
        lastRealised: null,
        isArchived: false,
      });
      break;
    }
    case "recurring_item_archived": {
      const p = payload as unknown as { itemId: string };
      const item = required(acc.recurringItems.get(p.itemId), "recurring item", p.itemId);
      if (item.isArchived) throw new Error(`event ${eventId}: recurring item ${p.itemId} is already archived`);
      item.isArchived = true;
      break;
    }
    case "recurring_item_realised": {
      const p = payload as unknown as { itemId: string; amount?: { minorUnits: number; currency: string }; date: number };
      const item = required(acc.recurringItems.get(p.itemId), "recurring item", p.itemId);
      if (item.isArchived) throw new Error(`event ${eventId}: recurring item ${p.itemId} is archived`);
      item.lastRealised = p.date;
      if (p.amount) {
        item.amount = positiveMoney({ minorUnits: p.amount.minorUnits, currency: p.amount.currency });
      }
      break;
    }
    case "transfer_created": {
      const p = payload as unknown as {
        fromAccountId: string;
        toAccountId: string | null;
        externalDestination: string | null;
        amount: { minorUnits: number; currency: string };
        destinationAmount?: { minorUnits: number; currency: string };
        note?: string | null;
      };
      const amount = positiveMoney({ minorUnits: p.amount.minorUnits, currency: p.amount.currency });
      const destinationAmount = p.destinationAmount == null
        ? null
        : positiveMoney({ minorUnits: p.destinationAmount.minorUnits, currency: p.destinationAmount.currency });
      const from = required(acc.accounts.get(p.fromAccountId), "account", p.fromAccountId);
      if (!from.isActive) throw new Error(`event ${eventId}: account ${p.fromAccountId} is archived`);
      if (from.currency !== amount.currency) throw new Error(`event ${eventId}: transfer currency mismatch`);
      from.balance = subMoney(from.balance, amount);
      if (p.toAccountId != null) {
        const to = required(acc.accounts.get(p.toAccountId), "account", p.toAccountId);
        if (!to.isActive) throw new Error(`event ${eventId}: account ${p.toAccountId} is archived`);
        const creditedAmount = destinationAmount ?? amount;
        if (to.currency !== creditedAmount.currency) throw new Error(`event ${eventId}: transfer currency mismatch`);
        if (to.currency !== amount.currency && destinationAmount == null) {
          throw new Error(`event ${eventId}: transfer destination amount is required`);
        }
        if (to.currency === amount.currency && destinationAmount != null &&
          (destinationAmount.currency !== amount.currency || destinationAmount.minorUnits !== amount.minorUnits)) {
          throw new Error(`event ${eventId}: same-currency transfer amounts must match`);
        }
        to.balance = addMoney(to.balance, creditedAmount);
      } else if (destinationAmount != null) {
        throw new Error(`event ${eventId}: external transfer cannot have a destination amount`);
      }
      acc.transfers.push({
        id: eventId,
        timestamp,
        fromAccountId: p.fromAccountId,
        toAccountId: p.toAccountId,
        externalDestination: p.externalDestination,
        amount,
        ...(destinationAmount == null ? {} : { destinationAmount }),
        note: p.note ?? "",
      });
      break;
    }
    case "debt_credit_created": {
      const p = payload as unknown as {
        kind: DebtCreditKind;
        partyName: string;
        motive: string;
        amount: { minorUnits: number; currency: string };
        date: number;
        status: DebtCreditStatus;
        dueDate?: number | null;
      };
      acc.debtCredits.set(eventId, {
        id: eventId,
        kind: p.kind,
        partyName: p.partyName,
        motive: p.motive,
        amount: positiveMoney({ minorUnits: p.amount.minorUnits, currency: p.amount.currency }),
        date: p.date,
        status: p.status,
        dueDate: p.dueDate ?? null,
      });
      break;
    }
    case "debt_credit_status_updated": {
      const p = payload as unknown as {
        debtCreditId: string;
        status: DebtCreditStatus;
      };
      const item = required(acc.debtCredits.get(p.debtCreditId), "debt or receivable", p.debtCreditId);
      item.status = p.status;
      break;
    }
    case "debt_credit_due_date_updated": {
      const p = payload as unknown as {
        debtCreditId: string;
        dueDate: number | null;
      };
      const item = required(acc.debtCredits.get(p.debtCreditId), "debt or receivable", p.debtCreditId);
      item.dueDate = p.dueDate;
      break;
    }
    case "planned_expense_created": {
      const p = payload as unknown as {
        label: string;
        estimatedAmount: MoneyDTO;
        categoryId: string;
        priority: PlannedExpensePriority;
        dueDate: number | null;
        note: string;
      };
      const category = required(acc.categories.get(p.categoryId), "category", p.categoryId);
      if (category.isArchived) throw new Error(`event ${eventId}: category ${p.categoryId} is archived`);
      acc.plannedExpenses.set(eventId, {
        id: eventId,
        label: p.label,
        estimatedAmount: { ...p.estimatedAmount },
        categoryId: p.categoryId,
        priority: p.priority,
        dueDate: p.dueDate,
        note: p.note,
        status: "pending",
        createdAt: timestamp,
        updatedAt: timestamp,
        completedAt: null,
        cancelledAt: null,
        transactionId: null,
        completedAccountId: null,
        actualAmount: null,
      });
      break;
    }
    case "planned_expense_updated": {
      const p = payload as unknown as {
        plannedExpenseId: string;
        label: string;
        estimatedAmount: MoneyDTO;
        categoryId: string;
        priority: PlannedExpensePriority;
        dueDate: number | null;
        note: string;
      };
      const planned = required(
        acc.plannedExpenses.get(p.plannedExpenseId),
        "planned expense",
        p.plannedExpenseId,
      );
      if (planned.status !== "pending") {
        throw new Error(`event ${eventId}: planned expense ${p.plannedExpenseId} is not pending`);
      }
      const category = required(acc.categories.get(p.categoryId), "category", p.categoryId);
      if (category.isArchived) throw new Error(`event ${eventId}: category ${p.categoryId} is archived`);
      planned.label = p.label;
      planned.estimatedAmount = { ...p.estimatedAmount };
      planned.categoryId = p.categoryId;
      planned.priority = p.priority;
      planned.dueDate = p.dueDate;
      planned.note = p.note;
      planned.updatedAt = timestamp;
      break;
    }
    case "planned_expense_cancelled": {
      const p = payload as unknown as { plannedExpenseId: string };
      const planned = required(
        acc.plannedExpenses.get(p.plannedExpenseId),
        "planned expense",
        p.plannedExpenseId,
      );
      if (planned.status !== "pending") {
        throw new Error(`event ${eventId}: planned expense ${p.plannedExpenseId} is not pending`);
      }
      planned.status = "cancelled";
      planned.updatedAt = timestamp;
      planned.cancelledAt = timestamp;
      break;
    }
    case "planned_expense_completed": {
      const p = payload as unknown as {
        plannedExpenseId: string;
        transactionId: string;
        accountId: string;
        actualAmount: MoneyDTO;
        occurredAt: number;
      };
      const planned = required(
        acc.plannedExpenses.get(p.plannedExpenseId),
        "planned expense",
        p.plannedExpenseId,
      );
      if (planned.status !== "pending") {
        throw new Error(`event ${eventId}: planned expense ${p.plannedExpenseId} is not pending`);
      }
      const account = required(acc.accounts.get(p.accountId), "account", p.accountId);
      const category = required(acc.categories.get(planned.categoryId), "category", planned.categoryId);
      if (!account.isActive) throw new Error(`event ${eventId}: account ${p.accountId} is archived`);
      if (category.isArchived) throw new Error(`event ${eventId}: category ${planned.categoryId} is archived`);
      if (account.currency !== p.actualAmount.currency) {
        throw new Error(`event ${eventId}: planned expense currency mismatch`);
      }
      const transaction = required(acc.transactions.get(p.transactionId), "transaction", p.transactionId);
      if (
        transaction.accountId !== p.accountId ||
        transaction.categoryId !== planned.categoryId ||
        transaction.direction !== "expense" ||
        transaction.timestamp !== p.occurredAt ||
        transaction.amount.minorUnits !== p.actualAmount.minorUnits ||
        transaction.amount.currency !== p.actualAmount.currency
      ) {
        throw new Error(`event ${eventId}: completed transaction does not match planned expense`);
      }
      planned.status = "completed";
      planned.updatedAt = timestamp;
      planned.completedAt = p.occurredAt;
      planned.transactionId = p.transactionId;
      planned.completedAccountId = p.accountId;
      planned.actualAmount = { ...p.actualAmount };
      break;
    }
  }
}

export function validateDecryptedEventSequence(events: ReadonlyArray<{
  id: string;
  timestamp: number;
  type: FinancialEventType;
  payload: FinancialEventPayload;
}>): void {
  const accumulator = createEmptyAccumulator();
  const sorted = [...events].sort((a, b) => a.timestamp - b.timestamp || a.id.localeCompare(b.id));
  for (const event of sorted) {
    applyPayload(accumulator, event.type, event.payload, event.id, event.timestamp);
  }
}

export type OpeningBalanceCorrection = { accountId: string; openingBalance: { minorUnits: number; currency: string } };

/**
 * Corrects the opening balance given at creation; past events stay as they were, and the balance
 * moves by the difference, so every movement since keeps its effect.
 */
export function correctOpeningBalance(account: { balance: MoneyDTO; initialBalance: MoneyDTO }, openingBalance: OpeningBalanceCorrection["openingBalance"]): void {
  const corrected = { minorUnits: openingBalance.minorUnits, currency: openingBalance.currency };
  account.balance = addMoney(subMoney(account.balance, account.initialBalance), corrected);
  account.initialBalance = corrected;
}
