import { createRouter } from "@tanstack/react-router";
import { Route as rootRoute } from "./routes/__root.tsx";
import { Route as vaultLayoutRoute } from "./routes/_vault.tsx";
import { Route as indexRoute } from "./routes/index.tsx";
import { Route as accountRoute } from "./routes/account.tsx";
import { Route as monthRoute } from "./routes/month.tsx";
import { Route as captureRoute } from "./routes/capture.tsx";
import { Route as assistantRoute } from "./routes/assistant.tsx";
import { Route as learnRoute } from "./routes/learn.tsx";
import { Route as planningRoute } from "./routes/planning.tsx";
import { Route as settingsRoute } from "./routes/settings.tsx";
import { Route as budgetsRoute } from "./routes/budgets.tsx";
import { Route as goalsRoute } from "./routes/goals.tsx";
import { Route as recurringRoute } from "./routes/recurring.tsx";
import { Route as debtsRoute } from "./routes/debts.tsx";
import { Route as plannedExpensesRoute } from "./routes/plannedExpenses.tsx";
import { Route as operationsRoute } from "./routes/operations.tsx";
import { Route as helpRoute } from "./routes/help.tsx";
import { Route as updatesRoute } from "./routes/updates.tsx";
import { Route as labPushRoute } from "./routes/labPush.tsx";
import AppRouteError from "./errors/AppRouteError.tsx";

const routeTree = rootRoute.addChildren([
  helpRoute,
  updatesRoute,
  labPushRoute,
  vaultLayoutRoute.addChildren([
    indexRoute,
    accountRoute,
    monthRoute,
    captureRoute,
    assistantRoute,
    learnRoute,
    planningRoute,
    settingsRoute,
    budgetsRoute,
    goalsRoute,
    recurringRoute,
    debtsRoute,
    plannedExpensesRoute,
    operationsRoute,
  ]),
]);

export const router = createRouter({ routeTree, defaultErrorComponent: AppRouteError });
