import { Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { CircleHelp, House, List, Plus, Target, Settings as SettingsIcon } from "lucide-react";
import CaptureSheet, { useOpenCaptureSheet } from "@/ui/CaptureSheet/index.tsx";
import Logo from "@/components/Logo.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { useHideHelpChatLauncher, useHelpChat } from "@/help/HelpChatProvider.tsx";
import { surfaceFromPathname } from "@/help/context.ts";
import { Suspense } from "react";
import { useTranslation } from "react-i18next";
import ReminderCenter, { type ReminderViewModel } from "./ReminderCenter.tsx";
import { ReminderProvider, useReminders } from "@/reminders/ReminderProvider.tsx";
import { CoachProvider } from "@/coach/CoachProvider.tsx";

/**
 * The unlocked application: providers, header, bottom navigation and the capture sheet. Loaded
 * as its own chunk by the vault layout route, so the landing page does not pay for it.
 */
export default function VaultShell() {
  return (
    <ReminderProvider>
      <CoachProvider>
        <RootLayout />
        <CaptureSheet />
      </CoachProvider>
    </ReminderProvider>
  );
}

function reminderUrgency(type: ReminderViewModel["type"], dueAt: number, now = Date.now()): ReminderViewModel["urgency"] {
  if (type === "weekly_review" || type === "budget_threshold") return "info";
  const due = new Date(dueAt);
  const today = new Date(now);
  due.setHours(0, 0, 0, 0);
  today.setHours(0, 0, 0, 0);
  if (due.getTime() < today.getTime()) return "overdue";
  if (due.getTime() === today.getTime()) return "today";
  return "upcoming";
}

/** Adds a movement: a round key at the end of the bottom bar on a phone, a named one in the header on a wide screen. */
function CaptureNavItem({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const openCapture = useOpenCaptureSheet();
  return (
    <Button
      type="button"
     
      aria-label={t("nav.captureAria")}
      onClick={() => openCapture("transaction")}
      className={compact ? "mb-1 h-12 w-12 justify-self-center rounded-full p-0 [&_svg]:size-6" : "mb-1 mr-2 hidden px-4 text-[0.9375rem] lg:inline-flex [&_svg]:size-5"}
    >
      <Plus aria-hidden="true" />
      <span className={compact ? "sr-only" : ""}>{t("nav.capture")}</span>
    </Button>
  );
}

function RootLayout() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  // Home, a month and an account open on a deep blue head that carries the woven band itself.
  const opensOnStage = pathname === "/" || pathname === "/month" || pathname.startsWith("/accounts/");
  const { reminders, markRead, dismiss, settings: reminderSettings, updateSettings: updateReminderSettings } = useReminders();
  const helpChat = useHelpChat();
  // Inside the app WiseHelp opens from the header's help button; the floating launcher, which
  // sat over page content, is kept for the screens without a header (landing, unlock, help).
  useHideHelpChatLauncher();
  const reminderViews: ReminderViewModel[] = reminders.map((reminder) => ({
    id: reminder.id,
    type: reminder.type,
    label: reminder.label,
    dueAt: reminder.dueAt,
    read: reminder.readAt != null,
    urgency: reminderUrgency(reminder.type, reminder.dueAt),
  }));

  const openReminder = (reminder: ReminderViewModel) => {
    if (reminder.type === "planned_expense") void navigate({ to: "/planned-expenses" });
    else if (reminder.type === "recurring_item") void navigate({ to: "/recurring" });
    else if (reminder.type === "budget_threshold") void navigate({ to: "/budgets" });
    else if (reminder.type === "debt_due" || reminder.type === "receivable_due") void navigate({ to: "/debts" });
    else void navigate({ to: "/" });
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className={`sticky top-0 z-40 shrink-0 bg-background px-3 md:px-6 ${opensOnStage ? "border-b border-border" : "woven-foot pb-[7px]"}`}>
        <div className="mx-auto flex min-h-14 w-full max-w-5xl flex-wrap items-center justify-between gap-1 py-2">
          <Link to="/" className="flex min-h-11 items-center gap-3">
            <Logo variant="icon" className="h-9 w-9" />
          </Link>
          <nav aria-label={t("nav.mainAria")} className="ml-3 hidden items-center gap-1 lg:flex">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                activeOptions={{ exact: item.exact }}
                className={`${TAB} h-11 gap-2 px-3.5 text-[0.9375rem]`}
                activeProps={TAB_CURRENT}
                inactiveProps={item.to === "/" && opensOnStage ? TAB_CURRENT : TAB_OTHER}
              >
                <item.icon className="h-5 w-5" aria-hidden="true" />
                {t(item.labelKey)}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center justify-end gap-1">
            <CaptureNavItem />
            <ReminderCenter
              reminders={reminderViews}
              onMarkRead={markRead}
              onDismiss={dismiss}
              onOpenReminder={openReminder}
              enabled={reminderSettings.enabled}
              onEnable={() => updateReminderSettings({ ...reminderSettings, enabled: true })}
            />
            <button
              type="button"
              onClick={() => helpChat.openHelpChat({ entryPoint: "manual", surfaceId: surfaceFromPathname(pathname) })}
              aria-label={t("helpPage.chat.open")}
              title={t("helpPage.chat.open")}
              className="interactive-surface flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground"
            >
              <CircleHelp className="h-5 w-5" />
            </button>
            <Link
              to="/settings"
              aria-label={t("nav.settings")}
              title={t("nav.settings")}
              className="interactive-surface flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground"
              activeProps={{ className: "bg-ocean-wash/70 text-ocean-dark" }}
            >
              <SettingsIcon className="h-5 w-5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-x-hidden overflow-y-auto px-4 pb-[calc(5rem+var(--safe-area-bottom))] pt-4 md:px-6 md:pt-6 lg:pb-8">
        <div key={pathname} className="route-transition mx-auto w-full max-w-5xl">
          <Suspense fallback={<Skeleton className="h-40 w-full" />}>
            <Outlet />
          </Suspense>
        </div>
      </main>

      <nav
        aria-label={t("nav.primaryAria")}
        className="fixed inset-x-0 bottom-0 z-50 border-t border-border bg-background lg:hidden"
        style={{ paddingBottom: "var(--safe-area-bottom)" }}
      >
        <div className="mx-auto grid h-16 max-w-lg grid-cols-[repeat(3,1fr)_4.5rem] items-center gap-1 px-2">
          {navItems.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: item.exact }}
              className={`${TAB} h-13 flex-col justify-center gap-0.5 text-xs`}
              activeProps={TAB_CURRENT}
              inactiveProps={item.to === "/" && opensOnStage ? TAB_CURRENT : TAB_OTHER}
            >
              <item.icon className="h-[1.375rem] w-[1.375rem]" aria-hidden="true" />
              {t(item.labelKey)}
            </Link>
          ))}
          <CaptureNavItem compact />
        </div>
      </nav>
    </div>
  );
}

const TAB = "flex items-center rounded-xl transition-colors duration-150";
const TAB_CURRENT = { className: "font-bold text-ocean-dark" };
const TAB_OTHER = { className: "font-medium text-muted-foreground hover:text-foreground" };

// Three destinations; adding is a button, not a route. Settings lives in the header.
const navItems = [
  { to: "/", labelKey: "nav.home", icon: House, exact: true },
  { to: "/operations", labelKey: "nav.activity", icon: List, exact: false },
  { to: "/planning", labelKey: "nav.plan", icon: Target, exact: false },
] as const;
