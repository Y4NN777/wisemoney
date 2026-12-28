export type MoneyDTO = {
  readonly minorUnits: number;
  readonly currency: string;
};

export type PlannedExpensePriority = "low" | "medium" | "high";

export type PlannedExpenseStatus = "pending" | "completed" | "cancelled";

export type PlannedExpenseState = {
  id: string;
  label: string;
  estimatedAmount: MoneyDTO;
  categoryId: string;
  priority: PlannedExpensePriority;
  dueDate: number | null;
  note: string;
  status: PlannedExpenseStatus;
  createdAt: number;
  updatedAt: number;
  completedAt: number | null;
  cancelledAt: number | null;
  transactionId: string | null;
  completedAccountId: string | null;
  actualAmount: MoneyDTO | null;
};

export type AccountState = {
  id: string;
  name: string;
  type: string;
  currency: string;
  isActive: boolean;
  balance: MoneyDTO;
  initialBalance: MoneyDTO;
  /** When it was added to the app; absent in snapshots cached before it was kept. */
  openedAt?: number;
  /** Whether archiving would be accepted now (accountArchive.ts); absent in snapshots cached before it existed. */
  archivable?: boolean;
};

export type CategoryState = {
  id: string;
  name: string;
  parentId: string | null;
  isSystemDefault: boolean;
  isArchived: boolean;
};

export type BudgetState = {
  id: string;
  name: string;
  categoryId: string;
  limit: MoneyDTO;
  periodMonth: string;
  isArchived: boolean;
  spent: MoneyDTO;
};

export type GoalState = {
  id: string;
  name: string;
  targetAmount: MoneyDTO;
  targetDate: number | null;
  isArchived: boolean;
  accumulated: MoneyDTO;
};

export type RecurringItemState = {
  id: string;
  categoryId: string;
  label: string;
  amount: MoneyDTO;
  direction: "income" | "expense";
  frequency: "weekly" | "monthly" | "yearly";
  startDate: number;
  lastRealised: number | null;
  isArchived: boolean;
};

export type DebtCreditStatus = "pending" | "partial" | "settled";

export type DebtCreditKind = "receivable" | "debt";

export type DebtCreditState = {
  id: string;
  kind: DebtCreditKind;
  partyName: string;
  motive: string;
  amount: MoneyDTO;
  date: number;
  status: DebtCreditStatus;
  dueDate: number | null;
};

export type TransferState = {
  id: string;
  timestamp: number;
  fromAccountId: string;
  toAccountId: string | null;
  externalDestination: string | null;
  amount: MoneyDTO;
  destinationAmount?: MoneyDTO | null;
  note: string;
};

export type FinancialStateSnapshot = {
  version: 4;
  asOfEventId: string;
  asOfTimestamp: number;
  baseCurrency: string;
  currencyContextId: string;
  missingFxCurrencies: string[];

  accounts: AccountState[];
  categories: CategoryState[];
  budgets: BudgetState[];
  goals: GoalState[];
  recurringItems: RecurringItemState[];
  debtCredits: DebtCreditState[];
  transfers: TransferState[];
  plannedExpenses: PlannedExpenseState[];

  periodStart: number;
  periodEnd: number;

  totalBalance: MoneyDTO;
  periodIncome: MoneyDTO;
  periodExpenses: MoneyDTO;
  netCashFlow: MoneyDTO;

  categoryTotals: Record<string, MoneyDTO>;
  budgetProgress: Record<string, {
    limit: MoneyDTO;
    spent: MoneyDTO;
    percentage: number;
  }>;
  goalProgress: Record<string, {
    target: MoneyDTO;
    accumulated: MoneyDTO;
    percentage: number;
  }>;
  projectedRecurring: {
    label: string;
    amount: MoneyDTO;
    dueDate: number;
  }[];
};
