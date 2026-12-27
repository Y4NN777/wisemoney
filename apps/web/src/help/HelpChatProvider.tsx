import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { SurfaceId } from "./corpus.ts";
import type { AppFaultCode, HelpEntryPoint } from "./context.ts";
import type { HelpChatRequest } from "@/ui/Help/HelpChatHost.tsx";

// The panel and the help corpus are not needed to paint a page: they load right after it.
const HelpChatHost = lazy(() => import("@/ui/Help/HelpChatHost.tsx"));

export type HelpChatOpenInput = {
  entryPoint?: HelpEntryPoint;
  surfaceId?: SurfaceId;
  taskId?: string;
  faultCode?: AppFaultCode;
  prompt?: string;
};

type HelpChatContextValue = {
  isOpen: boolean;
  openHelpChat: (input?: HelpChatOpenInput) => void;
  closeHelpChat: () => void;
  /** Hides the floating launcher until the returned function is called. */
  hideLauncher: () => () => void;
};

const HelpChatContext = createContext<HelpChatContextValue | null>(null);
const HELP_CHAT_OPEN_EVENT = "wisemoney:help-chat-open";

export function requestHelpChat(input: HelpChatOpenInput = {}): void {
  window.dispatchEvent(new CustomEvent<HelpChatOpenInput>(HELP_CHAT_OPEN_EVENT, { detail: input }));
}

export function HelpChatProvider({ children, vaultUnlocked }: { children: ReactNode; vaultUnlocked: boolean }) {
  const { i18n } = useTranslation();
  const locale = (i18n.resolvedLanguage ?? i18n.language).toLowerCase().startsWith("fr") ? "fr" : "en";
  const [isOpen, setIsOpen] = useState(false);
  const [launcherHolds, setLauncherHolds] = useState(0);
  const [request, setRequest] = useState<HelpChatRequest>(() => ({
    id: 0,
    prompt: "",
    taskId: null,
    surfaceId: "help",
  }));

  const openHelpChat = useCallback((input: HelpChatOpenInput = {}) => {
    setRequest((current) => ({
      id: current.id + 1,
      prompt: input.prompt ?? "",
      taskId: input.taskId ?? null,
      ...(input.entryPoint == null ? {} : { entryPoint: input.entryPoint }),
      ...(input.surfaceId == null ? {} : { surfaceId: input.surfaceId }),
      ...(input.faultCode == null ? {} : { faultCode: input.faultCode }),
    }));
    setIsOpen(true);
  }, []);

  const closeHelpChat = useCallback(() => setIsOpen(false), []);
  const hideLauncher = useCallback(() => {
    setLauncherHolds((count) => count + 1);
    return () => setLauncherHolds((count) => Math.max(0, count - 1));
  }, []);

  useEffect(() => {
    const openFromEvent = (event: Event) => openHelpChat((event as CustomEvent<HelpChatOpenInput>).detail ?? {});
    window.addEventListener(HELP_CHAT_OPEN_EVENT, openFromEvent);
    return () => window.removeEventListener(HELP_CHAT_OPEN_EVENT, openFromEvent);
  }, [openHelpChat]);
  const value = useMemo(() => ({ isOpen, openHelpChat, closeHelpChat, hideLauncher }), [closeHelpChat, hideLauncher, isOpen, openHelpChat]);

  return (
    <HelpChatContext.Provider value={value}>
      {children}
      <Suspense fallback={null}>
        <HelpChatHost
          locale={locale}
          request={request}
          vaultUnlocked={vaultUnlocked}
          launcherHidden={launcherHolds > 0}
          onOpenChange={setIsOpen}
        />
      </Suspense>
    </HelpChatContext.Provider>
  );
}

export function useHelpChat(): HelpChatContextValue {
  const value = useContext(HelpChatContext);
  if (value == null) throw new Error("useHelpChat must be used within HelpChatProvider");
  return value;
}

/**
 * Hides the floating WiseHelp launcher while the caller is mounted. The app shell uses it: inside
 * the app the launcher covered page content at phone width, so WiseHelp opens from
 * the header help button.
 */
export function useHideHelpChatLauncher(): void {
  const { hideLauncher } = useHelpChat();
  useEffect(() => hideLauncher(), [hideLauncher]);
}
